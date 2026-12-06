// The Moth Jukebox's needle (midi.mjs) under Node, checked against midiforge.py's own reading of the same records.
// node projects/moth-jukebox/test/midi.test.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseMidi, pairNotes, tempos, tempoMap, buildSong, readVlq, NeedleSkip, mothVoiceFor, freqOf, pitchName } from '../midi.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const forge = join(repo, 'projects/midi-forge');
const tracksDir = join(forge, 'tracks');
const files = readdirSync(tracksDir).filter(f => f.endsWith('.mid')).sort();

let n = 0, failed = 0;
function t(name, fn) {
  n++;
  try { fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + String(e.message || e)); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const ok = (c, what) => { if (!c) throw new Error(what || 'not ok'); };
const skips = (fn, re) => {
  try { fn(); } catch (e) { ok(e instanceof NeedleSkip, 'expected a NeedleSkip, got ' + e); ok(re.test(e.message), `message ${JSON.stringify(e.message)} should match ${re}`); return; }
  throw new Error('expected the needle to skip');
};

// ---- midiforge.py's reading (read-only: -B so no __pycache__ is written) ----
let py = null;
try {
  const code = `
import sys, json
sys.path.insert(0, ${JSON.stringify(forge)})
import midiforge as m
out = {}
for f in sys.argv[1:]:
    mf = m.parse(open(f, 'rb').read())
    out[f.split('/')[-1]] = {
        'format': mf.format, 'ppq': mf.ppq, 'tracks': len(mf.tracks),
        'events': [len(t) for t in mf.tracks],
        'notes': [list(x) for x in mf.notes()],
        'tempos': [int.from_bytes(e['data'], 'big') for e in mf.find('meta') if e['meta'] == 0x51],
        'bends': len(mf.find('pitch bend')),
        'running': sum(1 for a in mf.annotations if a[2].startswith('(running status)')),
    }
print(json.dumps(out))`;
  py = JSON.parse(execFileSync('python3', ['-B', '-c', code, ...files.map(f => join(tracksDir, f))], { encoding: 'utf8' }));
} catch (e) {
  console.log('  (python3 or midiforge.py unavailable, so the side-by-side checks are skipped: ' + String(e.message).split('\n')[0] + ')');
}
const info = f => { try { return execFileSync('python3', ['-B', join(forge, 'midiforge.py'), 'info', join(tracksDir, f)], { encoding: 'utf8' }); } catch { return null; } };

console.log('The Moth Jukebox needle, under Node');

t('VLQs: the textbook examples from the SMF spec', () => {
  const cases = [[[0x00], 0], [[0x40], 0x40], [[0x7F], 0x7F], [[0x81, 0x00], 0x80], [[0xC0, 0x00], 0x2000], [[0xFF, 0x7F], 0x3FFF],
    [[0x81, 0x80, 0x00], 0x4000], [[0xFF, 0xFF, 0x7F], 0x1FFFFF], [[0x81, 0x80, 0x80, 0x00], 0x200000], [[0xFF, 0xFF, 0xFF, 0x7F], 0x0FFFFFFF]];
  for (const [bytes, v] of cases) eq(readVlq(Uint8Array.from(bytes), 0), [v, bytes.length], bytes.join(','));
  skips(() => readVlq(Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x00]), 0), /more than 4 bytes/);
  skips(() => readVlq(Uint8Array.from([0x81]), 0), /ends in the middle of a number/);
});

t(`there are four records on the shelf (${files.join(', ')})`, () => {
  eq(files, ['bin-day-march.mid', 'bloops-lullaby.mid', 'lamp-bonk-waltz.mid', 'porch-light.mid']);
});

for (const f of files) {
  const data = readFileSync(join(tracksDir, f));
  const mf = parseMidi(data);
  t(`${f}: same format, ppq, tracks and events per track as midiforge.py`, () => {
    if (!py) return;
    const p = py[f];
    eq([mf.format, mf.ppq, mf.tracks.length], [p.format, p.ppq, p.tracks]);
    eq(mf.tracks.map(tr => tr.length), p.events, 'events per track');
  });
  t(`${f}: every paired note matches midiforge.py exactly (track, channel, pitch, start, length, velocity)`, () => {
    if (!py) return;
    const mine = pairNotes(mf).map(x => [x.track, x.ch, x.pitch, x.start, x.dur, x.vel]);
    eq(mine.length, py[f].notes.length, 'note count');
    eq(mine, py[f].notes);
  });
  t(`${f}: same tempos, pitch bends and running-status events as midiforge.py`, () => {
    if (!py) return;
    eq(tempos(mf).map(x => x.us), py[f].tempos, 'tempos');
    eq(mf.tracks.flat().filter(e => e.type === 'pitch bend').length, py[f].bends, 'bends');
    eq(mf.tracks.flat().filter(e => e.running).length, py[f].running, 'running status');
  });
  t(`${f}: the note count matches \`midiforge.py info\``, () => {
    const out = info(f); if (!out) return;
    const m = /(\d+) notes, ~([\d.]+)s/.exec(out);
    ok(m, out);
    eq(pairNotes(mf).length, +m[1]);
    const s = buildSong(mf);
    ok(Math.abs(s.duration - +m[2]) < 0.06, `duration ${s.duration} vs ${m[2]}`); // these records keep one tempo
  });
}

const read = f => parseMidi(readFileSync(join(tracksDir, f)));
t('Porch Light: format 0, 96 ppq, 100 BPM, E5 then C5, note-offs written as note-on velocity 0', () => {
  const mf = read('porch-light.mid');
  eq([mf.format, mf.ppq], [0, 96]);
  eq(tempos(mf), [{ tick: 0, us: 600000 }]);
  const s = buildSong(mf);
  eq(s.notes.map(x => [pitchName(x.pitch), +x.t.toFixed(3), +x.dur.toFixed(3)]), [['E5', 0, 0.6], ['C5', 0.6, 1.2]]);
  ok(mf.tracks[0].some(e => e.type === 'note on' && e.data[1] === 0), 'zero-velocity offs');
  eq(s.channels.map(c => [c.instrument, c.voice]), [['Tubular Bells', 0]]);
});
t("Bloop's Lullaby: 66 BPM, three channels, the strings quieted by CC7 = 52, a *gulp* marker", () => {
  const s = buildSong(read('bloops-lullaby.mid'));
  eq(Math.round(s.bpm), 66);
  eq(s.channels.map(c => c.instrument), ['Music Box', 'String Ensemble 1', 'Bassoon']);
  eq(s.channels.map(c => c.voice), [0, 3, 2]);
  const str = s.notes.find(x => x.ch === 1);
  ok(Math.abs(str.amp - 50 / 127 * 52 / 100) < 1e-9, 'strings amp ' + str.amp);
  eq(s.markers.map(m => m.text), ['*gulp*']);
  ok(s.texts[0].includes('semicolons'));
});
t('Lamp Bonk Waltz: drums on channel 10 become the lamp bonk; RPN 0 sets a 12-semitone bend, so the dizzy wobbles are big', () => {
  const s = buildSong(read('lamp-bonk-waltz.mid'));
  eq(s.channels.find(c => c.ch === 9).voice, 'bonk');
  eq(s.channels.find(c => c.ch === 9).notes, 7);
  eq(s.bends.length, 50);
  const biggest = Math.max(...s.bends.map(b => Math.abs(b.semis)));
  ok(Math.abs(biggest - 1150 / 8192 * 12) < 1e-6, 'biggest bend ' + biggest);
  eq(s.bends.at(-1).semis, 0, 'and it settles');
  eq(s.markers.map(m => m.text), ['BONK', 'BONK', 'BONK BONK BONK']);
});
t('Bin Day March: format 1, five tracks; the conductor track sets the tempo for all; track names name the band', () => {
  const mf = read('bin-day-march.mid');
  eq([mf.format, mf.tracks.length], [1, 5]);
  const s = buildSong(mf);
  eq(s.title, "Gerald's Bin Day March");
  eq(Math.round(s.bpm), 116);
  eq(s.channels.map(c => [c.ch, c.instrument, c.voice, c.track]), [
    [0, 'Trumpet', 1, 'Trumpet (Dusty)'], [1, 'Tuba', 2, 'Tuba (Sir Bartholomew)'],
    [2, 'Glockenspiel', 0, 'Glockenspiel (Flutter)'], [9, 'Drums', 'bonk', 'Drums (the bin lid)']]);
  ok(mf.tracks[4].filter(e => e.running).length > 50, 'the drum track leans on running status');
  eq(s.markers.map(m => m.text), ['Gerald located', 'LID']);
});

// ---- hand-built records for the corners ----
const vlq = v => { const out = [v & 0x7F]; while ((v >>= 7)) out.unshift((v & 0x7F) | 0x80); return out; };
const chunk = (id, body) => [...id].map(c => c.charCodeAt(0)).concat([body.length >>> 24, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255], body);
const smf = (fmt, ppq, ...tracks) => Uint8Array.from([...chunk('MThd', [0, fmt, 0, tracks.length, ppq >> 8, ppq & 255]), ...tracks.flatMap(b => chunk('MTrk', b))]);
const EOT = [0, 0xFF, 0x2F, 0];

t('a tempo change halfway through is honoured (120 BPM, then 60 BPM)', () => {
  const tr = [0, 0xFF, 0x51, 3, 0x07, 0xA1, 0x20, 0, 0x90, 60, 100, ...vlq(480), 0x80, 60, 0, 0, 0xFF, 0x51, 3, 0x0F, 0x42, 0x40,
    0, 0x90, 62, 100, ...vlq(480), 62, 0, ...EOT]; // the last note-off rides running status: 0x90 with velocity 0
  const mf = parseMidi(smf(0, 480, tr));
  const sec = tempoMap(mf);
  eq([sec(0), sec(480), sec(960)], [0, 0.5, 1.5]);
  const s = buildSong(mf);
  eq(s.notes.map(x => [x.pitch, x.t, x.dur]), [[60, 0, 0.5], [62, 0.5, 1]]);
});
t('running status carries across notes, and a meta event cancels it (a data byte after one skips the needle)', () => {
  const ok1 = [0, 0x90, 60, 90, 0, 64, 90, 0, 67, 90, ...vlq(96), 60, 0, 0, 64, 0, 0, 67, 0, ...EOT];
  const mf = parseMidi(smf(0, 96, ok1));
  eq(pairNotes(mf).map(x => x.pitch), [60, 64, 67]);
  eq(mf.tracks[0].filter(e => e.running).length, 5);
  const bad = [0, 0x90, 60, 90, 0, 0xFF, 0x01, 1, 0x41, 0, 60, 0, ...EOT];
  skips(() => parseMidi(smf(0, 96, bad)), /no status to run on/);
});
t('format 1 tracks are merged into one timeline, sorted by time then track', () => {
  const cond = [0, 0xFF, 0x51, 3, 0x07, 0xA1, 0x20, ...EOT];
  const a = [...vlq(96), 0x91, 72, 80, ...vlq(96), 0x81, 72, 0, ...EOT];
  const b = [0, 0x92, 48, 80, ...vlq(192), 0x82, 48, 0, ...EOT];
  const s = buildSong(parseMidi(smf(1, 96, cond, a, b)));
  eq(s.notes.map(x => [x.ch, x.pitch, x.t, x.dur]), [[2, 48, 0, 1], [1, 72, 0.5, 0.5]]);
});
t('unknown chunks between tracks are skipped politely; sysex is read and forgotten', () => {
  const tr = [0, 0xF0, 3, 0x7E, 0x09, 0xF7, 0, 0x90, 60, 64, 10, 0x80, 60, 0, ...EOT];
  const bytes = smf(0, 96, tr);
  const withJunk = Uint8Array.from([...bytes.slice(0, 14), ...chunk('XFIH', [1, 2, 3]), ...bytes.slice(14)]);
  const mf = parseMidi(withJunk);
  eq(mf.tracks[0][0].type, 'sysex');
  eq(pairNotes(mf).length, 1);
});
t('broken records skip the needle with a friendly sentence, never a stack trace', () => {
  skips(() => parseMidi(new Uint8Array(0)), /empty/);
  skips(() => parseMidi(new TextEncoder().encode('Dear jukebox, this is a poem, not a song.')), /isn't a MIDI file/);
  skips(() => parseMidi(Uint8Array.from([...chunk('MThd', [0, 0, 0, 1, 0xE7, 0x28])])), /SMPTE/);
  skips(() => parseMidi(smf(0, 96, [0, 0x90, 60, 64, ...EOT]).slice(0, 26)), /record ends first|cut short/);
  skips(() => parseMidi(Uint8Array.from([...chunk('MThd', [0, 1, 0, 3, 0, 96]), ...chunk('MTrk', EOT)])), /promised 3 tracks/);
  skips(() => parseMidi(smf(0, 96, [0, 0x90, 60, 64])), /end-of-track/);
  skips(() => parseMidi(smf(0, 96, [0, 0x90, 60, ...EOT])), /data byte|ends in the middle/);
  skips(() => parseMidi(smf(0, 96, [0, 0xF8, ...EOT])), /system message/);
  skips(() => parseMidi(smf(7, 96, EOT)), /format 7/);
  const real = readFileSync(join(tracksDir, 'lamp-bonk-waltz.mid'));
  skips(() => parseMidi(real.subarray(0, real.length - 40)), /record ends first|cut short/);
});
t('the four moth voices are dealt out by General MIDI family', () => {
  eq([10, 14, 9].map(p => mothVoiceFor(p, 0)), [0, 0, 0], 'bells and music boxes hum');
  eq([56, 81].map(p => mothVoiceFor(p, 0)), [1, 1], 'brass and leads are kazoos');
  eq([58, 70, 32].map(p => mothVoiceFor(p, 0)), [2, 2, 2], 'tuba, bassoon and bass are bees');
  eq([0, 48, 72].map(p => mothVoiceFor(p, 0)), [3, 3, 3], 'piano, strings and piccolo are recorders');
  eq(mothVoiceFor(0, 9), 'bonk');
  ok(Math.abs(freqOf(69) - 440) < 1e-9 && Math.abs(freqOf(60) - 261.6256) < 1e-3);
});

console.log('\n' + (n - failed) + '/' + n + ' passed' + (failed ? ', ' + failed + ' fizzled' : '. The needle found every groove.'));
process.exit(failed ? 1 : 0);
