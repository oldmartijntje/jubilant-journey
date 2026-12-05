"""MIDI FORGE: Standard MIDI Files, hammered out one byte at a time.

No MIDI libraries. Just struct, bytes and a moth with a small hammer.

    python3 midiforge.py build                     # forge the album into tracks/
    python3 midiforge.py info tracks/*.mid         # what's inside each file
    python3 midiforge.py explain tracks/porch-light.mid   # annotated hex dump, every byte
    python3 midiforge.py render                    # tracks/*.mid -> recordings/*.ogg (file only, never speakers)
"""
import os, re, shutil, struct, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))

# --------------------------------------------------------------------------
# Variable-length quantities: 7 bits per byte, top bit says "more coming".
# --------------------------------------------------------------------------

def vlq(n):
    """Encode a non-negative int as a MIDI variable-length quantity."""
    if not 0 <= n <= 0x0FFFFFFF:
        raise ValueError(f'{n} does not fit in a MIDI VLQ (0..0x0FFFFFFF)')
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append(0x80 | (n & 0x7F))
        n >>= 7
    return bytes(reversed(out))


def read_vlq(data, pos):
    """Decode a VLQ at data[pos]. Returns (value, new_pos)."""
    value = 0
    for i in range(4):
        if pos >= len(data):
            raise ValueError('VLQ ran off the end of the data')
        b = data[pos]
        pos += 1
        value = (value << 7) | (b & 0x7F)
        if not b & 0x80:
            return value, pos
    raise ValueError('VLQ longer than 4 bytes (Bloop suspects foul play)')


# --------------------------------------------------------------------------
# Notes: 'c4' is middle C (60), 'f#5', 'bb3', 'r' is a rest.
# --------------------------------------------------------------------------

SEMITONES = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def note_number(name):
    name = name.strip().lower()
    letter, rest = name[0], name[1:]
    if letter not in SEMITONES:
        raise ValueError(f'{name!r}: no such note (try a to g)')
    semi = SEMITONES[letter]
    if rest[:1] == '#':
        semi, rest = semi + 1, rest[1:]
    elif rest[:1] == 'b' and len(rest) > 1:
        semi, rest = semi - 1, rest[1:]
    try:
        octave = int(rest)
    except ValueError:
        raise ValueError(f'{name!r}: needs an octave, like c4') from None
    n = 12 * (octave + 1) + semi
    if not 0 <= n <= 127:
        raise ValueError(f'{name!r} is outside MIDI range')
    return n


# --------------------------------------------------------------------------
# The writer.
# --------------------------------------------------------------------------

META_TEXT, META_NAME, META_INSTRUMENT, META_MARKER = 0x01, 0x03, 0x04, 0x06
META_TEMPO, META_TIMESIG, META_KEYSIG, META_END = 0x51, 0x58, 0x59, 0x2F


class Track:
    """A bag of (tick, order, bytes) events, serialised with delta times.

    order sorts events that share a tick: meta first, then note-offs, then
    everything else, so a note can end and restart on the same tick.
    """

    def __init__(self, name=None, ppq=480):
        self.ppq = ppq
        self.events = []
        if name:
            self.meta(0, META_NAME, name.encode('latin-1'))

    def ticks(self, beats):
        return round(beats * self.ppq)

    # raw event helpers (time in ticks)
    def meta(self, tick, kind, payload):
        self.events.append((tick, 0, bytes([0xFF, kind]) + vlq(len(payload)) + payload))

    def channel_event(self, tick, status, ch, *data, order=2):
        if not 0 <= ch <= 15:
            raise ValueError(f'channel {ch} (0-based) does not exist; there are 16')
        for d in data:
            if not 0 <= d <= 127:
                raise ValueError(f'data byte {d} is over 127')
        self.events.append((tick, order, bytes([status | ch, *data])))

    # musical helpers (time in beats)
    def tempo(self, beat, bpm):
        us = round(60_000_000 / bpm)
        self.meta(self.ticks(beat), META_TEMPO, us.to_bytes(3, 'big'))

    def time_signature(self, beat, num, den):
        self.meta(self.ticks(beat), META_TIMESIG, bytes([num, den.bit_length() - 1, 24, 8]))

    def text(self, beat, words, kind=META_TEXT):
        self.meta(self.ticks(beat), kind, words.encode('latin-1'))

    def program(self, beat, ch, prog):
        self.channel_event(self.ticks(beat), 0xC0, ch, prog, order=1)

    def control(self, beat, ch, cc, value):
        self.channel_event(self.ticks(beat), 0xB0, ch, cc, value, order=1)

    def bend(self, beat, ch, value):
        """value -8192..8191, 0 is no bend."""
        v = max(0, min(16383, value + 8192))
        self.channel_event(self.ticks(beat), 0xE0, ch, v & 0x7F, v >> 7)

    def note(self, beat, ch, pitch, beats, vel=96, gate=0.92):
        if isinstance(pitch, str):
            pitch = note_number(pitch)
        start = self.ticks(beat)
        end = start + max(1, round(self.ticks(beats) * gate))
        self.channel_event(start, 0x90, ch, pitch, vel)
        self.channel_event(end, 0x80, ch, pitch, 64, order=1)

    def tune(self, beat, ch, score, vel=96, gate=0.92):
        """Play 'c5:1 e5:0.5 c4+e4+g4:2 r:1' from beat. Returns the end beat."""
        for tok in score.split():
            name, _, dur = tok.partition(':')
            dur = float(dur) if dur else 1.0
            if name != 'r':
                for p in name.split('+'):
                    self.note(beat, ch, p, dur, vel, gate)
            beat += dur
        return beat

    def encode(self, running_status=True, zero_velocity_offs=False):
        """Serialise to an MTrk chunk (header included)."""
        body = bytearray()
        last_tick, last_status = 0, None
        evs = sorted(self.events, key=lambda e: (e[0], e[1]))
        end_tick = evs[-1][0] if evs else 0
        for tick, _, raw in evs + [(end_tick, 9, b'\xFF\x2F\x00')]:
            if zero_velocity_offs and raw[0] & 0xF0 == 0x80:
                raw = bytes([0x90 | (raw[0] & 0x0F), raw[1], 0])
            body += vlq(tick - last_tick)
            last_tick = tick
            status = raw[0]
            if status >= 0xF0:
                last_status = None        # meta/sysex cancel running status
                body += raw
            elif running_status and status == last_status:
                body += raw[1:]           # same status as before: skip it
            else:
                body += raw
                last_status = status
        return b'MTrk' + struct.pack('>I', len(body)) + bytes(body)


def write_smf(tracks, fmt=None, ppq=480, **encode_opts):
    """Build a whole Standard MIDI File as bytes."""
    if fmt is None:
        fmt = 0 if len(tracks) == 1 else 1
    if fmt == 0 and len(tracks) != 1:
        raise ValueError('format 0 holds exactly one track')
    header = b'MThd' + struct.pack('>IHHH', 6, fmt, len(tracks), ppq)
    return header + b''.join(t.encode(**encode_opts) for t in tracks)


# --------------------------------------------------------------------------
# The reader (and annotator). Every event remembers where its bytes lived.
# --------------------------------------------------------------------------

META_NAMES = {0x00: 'sequence number', 0x01: 'text', 0x02: 'copyright', 0x03: 'track name',
              0x04: 'instrument name', 0x05: 'lyric', 0x06: 'marker', 0x07: 'cue point',
              0x20: 'channel prefix', 0x2F: 'end of track', 0x51: 'tempo',
              0x54: 'SMPTE offset', 0x58: 'time signature', 0x59: 'key signature'}
CHANNEL_NAMES = {0x80: 'note off', 0x90: 'note on', 0xA0: 'aftertouch', 0xB0: 'control change',
                 0xC0: 'program change', 0xD0: 'channel pressure', 0xE0: 'pitch bend'}
DATA_LEN = {0x80: 2, 0x90: 2, 0xA0: 2, 0xB0: 2, 0xC0: 1, 0xD0: 1, 0xE0: 2}
NOTE_NAMES = 'C C# D D# E F F# G G# A A# B'.split()


def pitch_name(n):
    return f'{NOTE_NAMES[n % 12]}{n // 12 - 1}'


class MidiFile:
    def __init__(self, fmt, ppq, tracks, annotations):
        self.format, self.ppq, self.tracks, self.annotations = fmt, ppq, tracks, annotations

    def notes(self):
        """Pair note-ons and offs: [(track, ch, pitch, start_tick, dur_ticks, vel)]."""
        out = []
        for ti, events in enumerate(self.tracks):
            open_notes = {}
            for ev in events:
                if ev['type'] not in ('note on', 'note off'):
                    continue
                key = (ev['channel'], ev['data'][0])
                if ev['type'] == 'note on' and ev['data'][1] > 0:
                    open_notes.setdefault(key, []).append((ev['tick'], ev['data'][1]))
                elif open_notes.get(key):
                    start, vel = open_notes[key].pop(0)
                    out.append((ti, key[0], key[1], start, ev['tick'] - start, vel))
        return sorted(out, key=lambda n: (n[3], n[0], n[1], n[2]))

    def find(self, type_):
        return [ev for tr in self.tracks for ev in tr if ev['type'] == type_]


def parse(data):
    """Read SMF bytes. Returns a MidiFile. Raises ValueError on nonsense."""
    notes = []   # (offset, bytes, explanation)
    def note(start, end, text):
        notes.append((start, data[start:end], text))

    if data[:4] != b'MThd':
        raise ValueError('not a MIDI file: no MThd at the start')
    (hlen,) = struct.unpack('>I', data[4:8])
    if hlen < 6:
        raise ValueError(f'MThd length {hlen} is too short (should be 6)')
    fmt, ntracks, division = struct.unpack('>HHH', data[8:14])
    if division & 0x8000:
        raise ValueError('SMPTE timing: Bloop only speaks ticks-per-beat')
    note(0, 4, 'MThd: "here is a MIDI file"')
    note(4, 8, f'header length = {hlen}')
    note(8, 10, f'format {fmt} ({["one track", "several tracks played together", "several independent songs"][fmt] if fmt < 3 else "???"})')
    note(10, 12, f'{ntracks} track{"s" if ntracks != 1 else ""}')
    note(12, 14, f'{division} ticks per quarter note')
    pos = 8 + hlen
    tracks = []
    for ti in range(ntracks):
        if data[pos:pos + 4] != b'MTrk':
            raise ValueError(f'track {ti}: expected MTrk at byte {pos}, found {data[pos:pos+4]!r}')
        (tlen,) = struct.unpack('>I', data[pos + 4:pos + 8])
        note(pos, pos + 4, f'MTrk: track {ti} starts')
        note(pos + 4, pos + 8, f'track length = {tlen} bytes')
        end = pos + 8 + tlen
        if end > len(data):
            raise ValueError(f'track {ti} claims {tlen} bytes but the file ends first')
        pos += 8
        tick, status, events = 0, None, []
        while pos < end:
            start = pos
            delta, pos = read_vlq(data, pos)
            tick += delta
            note(start, pos, f'delta time +{delta}  (tick {tick})')
            ev_start = pos
            b = data[pos]
            if b == 0xFF:
                kind = data[pos + 1]
                length, p2 = read_vlq(data, pos + 2)
                payload = data[p2:p2 + length]
                pos = p2 + length
                ev = {'tick': tick, 'type': 'meta', 'meta': kind, 'data': payload}
                status = None
                note(ev_start, pos, describe_meta(kind, payload))
                if kind == META_END:
                    events.append(ev)
                    break
            elif b in (0xF0, 0xF7):
                length, p2 = read_vlq(data, pos + 1)
                pos = p2 + length
                ev = {'tick': tick, 'type': 'sysex', 'data': data[p2:pos]}
                status = None
                note(ev_start, pos, f'sysex, {length} bytes')
            else:
                running = not b & 0x80
                if running:
                    if status is None:
                        raise ValueError(f'byte {pos}: data byte with no status to run on')
                else:
                    status = b
                    pos += 1
                hi, ch = status & 0xF0, status & 0x0F
                n = DATA_LEN[hi]
                d = tuple(data[pos:pos + n])
                pos += n
                kind = CHANNEL_NAMES[hi]
                ev = {'tick': tick, 'type': kind, 'channel': ch, 'data': d}
                note(ev_start, pos, describe_channel(hi, ch, d, running))
            events.append(ev)
        if pos != end:
            raise ValueError(f'track {ti}: events ended at byte {pos} but the chunk ends at {end}')
        if not events or events[-1].get('meta') != META_END:
            raise ValueError(f'track {ti} has no end-of-track event')
        tracks.append(events)
    return MidiFile(fmt, division, tracks, notes)


def describe_meta(kind, payload):
    name = META_NAMES.get(kind, f'meta 0x{kind:02X}')
    if kind == META_TEMPO:
        us = int.from_bytes(payload, 'big')
        return f'meta: tempo {us} us per beat = {60_000_000 / us:g} BPM'
    if kind == META_TIMESIG:
        return f'meta: time signature {payload[0]}/{2 ** payload[1]}'
    if kind == META_END:
        return 'meta: end of track'
    if 0x01 <= kind <= 0x07:
        return f'meta: {name} "{payload.decode("latin-1")}"'
    return f'meta: {name} ({len(payload)} bytes)'


def describe_channel(hi, ch, d, running):
    prefix = '(running status) ' if running else ''
    c = f'ch {ch + 1}'
    if hi == 0x90 and d[1] == 0:
        return f'{prefix}note off {pitch_name(d[0])} on {c} (a note-on with velocity 0)'
    if hi in (0x80, 0x90):
        return f'{prefix}{CHANNEL_NAMES[hi]} {pitch_name(d[0])} on {c}, velocity {d[1]}'
    if hi == 0xC0:
        return f'{prefix}program change on {c}: {GM_NAMES.get(d[0], "#%d" % d[0])}'
    if hi == 0xE0:
        return f'{prefix}pitch bend on {c}: {(d[0] | d[1] << 7) - 8192:+d}'
    if hi == 0xB0:
        return f'{prefix}control change on {c}: controller {d[0]} = {d[1]}'
    return f'{prefix}{CHANNEL_NAMES[hi]} on {c} {d}'


def hexdump(data):
    """Annotated hex dump: one line per field."""
    mf = parse(data)
    lines = []
    for off, raw, text in mf.annotations:
        hx = ' '.join(f'{b:02X}' for b in raw)
        if len(hx) > 35:
            hx = hx[:32] + '...'
        lines.append(f'{off:04X}  {hx:<35}  {text}')
    return '\n'.join(lines)


# --------------------------------------------------------------------------
# General MIDI programs we actually use (0-based) and some drums (channel 10).
# --------------------------------------------------------------------------

GM_NAMES = {0: 'Acoustic Grand Piano', 8: 'Celesta', 9: 'Glockenspiel', 10: 'Music Box',
            14: 'Tubular Bells', 32: 'Acoustic Bass', 48: 'String Ensemble 1',
            56: 'Trumpet', 58: 'Tuba', 70: 'Bassoon', 72: 'Piccolo', 115: 'Woodblock'}
GM = {v: k for k, v in GM_NAMES.items()}
KICK, SNARE, HAT, OPEN_HAT, CRASH, SPLASH, WOOD_HI, WOOD_LO = 36, 38, 42, 46, 49, 55, 76, 77
DRUMS = 9   # channel 10, counted from zero


# --------------------------------------------------------------------------
# THE ALBUM
# --------------------------------------------------------------------------

def porch_light():
    """The smallest possible song: the porch light goes on. Ding. Dong."""
    t = Track('Porch Light', ppq=96)
    t.tempo(0, 100)
    t.program(0, 0, GM['Tubular Bells'])
    t.note(0, 0, 'e5', 1, vel=100, gate=1)
    t.note(1, 0, 'c5', 2, vel=80, gate=1)
    return write_smf([t], ppq=96, zero_velocity_offs=True)


def bloops_lullaby():
    """6/8, a music box rocking Bloop to sleep. Bloop eats one last semicolon."""
    t = Track("Bloop's Lullaby")
    t.text(0, 'For Bloop, who has eaten enough semicolons for one day.')
    t.tempo(0, 66)
    t.time_signature(0, 6, 8)
    t.program(0, 0, GM['Music Box'])
    t.program(0, 1, GM['String Ensemble 1'])
    t.program(0, 2, GM['Bassoon'])
    t.control(0, 1, 7, 52)                     # strings quietly, please
    melody = ('c5:1 a4:0.5 f4:1.5  g4:0.5 a4:0.5 bb4:0.5 a4:1.5 '
              'c5:1 a4:0.5 f5:1.5  e5:0.5 d5:0.5 c5:0.5 c5:1.5 '
              'd5:1 bb4:0.5 g4:1.5  c5:1 a4:0.5 f4:1.5 '
              'g4:0.5 e4:0.5 c4:0.5 f4:1.5  f4:3')
    end = t.tune(0, 0, melody, vel=84, gate=0.98)
    t.tune(0, 1, ' '.join(c + ':3' for c in
           ['f3+a3+c4', 'f3+bb3+d4', 'f3+a3+c4', 'e3+g3+c4',
            'd3+g3+bb3', 'f3+a3+c4', 'e3+g3+bb3', 'f3+a3+c4']), vel=50, gate=1)
    t.text(end - 1.5, '*gulp*', META_MARKER)
    t.note(end - 1.5, 2, 'f2', 0.5, vel=70, gate=0.7)   # the semicolon goes down
    return write_smf([t])


def lamp_bonk_waltz():
    """3/4. A moth waltzes. Every fourth bar: BONK. Then the pitch goes dizzy."""
    t = Track('Lamp Bonk Waltz')
    t.text(0, 'Choreography: Flutter. Injuries: also Flutter.')
    t.tempo(0, 168)
    t.time_signature(0, 3, 4)
    t.program(0, 0, GM['Acoustic Grand Piano'])
    t.program(0, 1, GM['Acoustic Grand Piano'])
    t.control(0, 0, 101, 0); t.control(0, 0, 100, 0); t.control(0, 0, 6, 12)  # bend range: 12 semitones, for maximum dizzy
    melody = ('e5:2 g5:1 c6:3 b5:1 a5:1 g5:1 f5:3 '
              'd5:2 f5:1 b5:3 a5:1 g5:1 f5:1 e5:3 '
              'e5:2 g5:1 c6:2 e6:1 d6:1 c6:1 a5:1 g5:1 e5:1 d5:1 c5:3')
    t.tune(0, 0, melody, vel=90)
    bass = ['c3', 'c3', 'g2', 'g2', 'g2', 'g2', 'd3', 'c3', 'c3', 'c3', 'f2', 'g2', 'c3']
    chords = ['e3+g3+c4', 'e3+g3+c4', 'b2+d3+g3', 'b2+d3+f3+g3', 'b2+d3+f3+g3', 'b2+d3+f3+g3',
              'd3+f3+a3', 'e3+g3+c4', 'e3+g3+c4', 'e3+g3+c4', 'f3+a3+c4', 'b2+d3+f3+g3', 'e3+g3+c4']
    for bar, (root, chord) in enumerate(zip(bass, chords)):
        b0 = bar * 3
        t.note(b0, 1, root, 1, vel=80)
        if bar < 12:
            t.tune(b0 + 1, 1, f'{chord}:1 {chord}:1', vel=58, gate=0.6)
    for bar in (3, 7):                  # BONK, then dizzy
        b0 = bar * 3
        t.text(b0, 'BONK', META_MARKER)
        t.note(b0, DRUMS, WOOD_HI, 0.25, vel=127)
        t.note(b0, DRUMS, KICK, 0.25, vel=110)
        steps = 24
        for i in range(steps):
            wobble = [0, 1, 0, -1][i % 4] * int(1200 * (1 - i / steps))
            t.bend(b0 + 0.25 + i * 2.5 / steps, 0, wobble)
        t.bend(b0 + 2.9, 0, 0)
    t.text(36, 'BONK BONK BONK', META_MARKER)
    for i, w in enumerate((WOOD_HI, WOOD_LO, KICK)):
        t.note(36 + i, DRUMS, w, 0.5, vel=127 - 15 * i)
    return write_smf([t])


def bin_day_march():
    """Format 1, five tracks: conductor, trumpet, tuba, glockenspiel, drums.
    Gerald is in the bin again. The band has been informed."""
    ppq = 480
    cond = Track("Gerald's Bin Day March")
    cond.text(0, 'Performed by the Museum Marching Band. Gerald declined to comment from inside the bin.')
    cond.tempo(0, 116)
    cond.time_signature(0, 4, 4)
    cond.text(16, 'Gerald located', META_MARKER)
    cond.text(32, 'LID', META_MARKER)

    melody = ('c5:1 c5:0.5 c5:0.5 f5:1 a5:1  g5:1.5 f5:0.5 e5:1 c5:1 '
              'd5:1 d5:0.5 d5:0.5 g5:1 bb5:1  a5:2 r:1 c5:1 '
              'f5:1 f5:0.5 g5:0.5 a5:1 f5:1  bb5:1 a5:1 g5:1 e5:1 '
              'f5:1 a5:1 g5:1 e5:1  f5:3 r:1')
    tpt = Track('Trumpet (Dusty)')
    tpt.program(0, 0, GM['Trumpet'])
    tpt.tune(0, 0, melody, vel=100, gate=0.85)
    tpt.tune(32, 0, 'f4+c5+f5:0.5', vel=120, gate=0.5)

    tuba = Track('Tuba (Sir Bartholomew)')
    tuba.program(0, 1, GM['Tuba'])
    halves = ['f2 c3', 'c3 g2', 'g2 d3', 'f2 c3', 'f2 c3', 'bb2 c3', 'f2 c3', 'f2 f2']
    for bar, pair in enumerate(halves):
        for h, root in enumerate(pair.split()):
            tuba.note(bar * 4 + h * 2, 1, root, 1, vel=96, gate=0.8)
    tuba.note(32, 1, 'f1', 0.5, vel=120)

    glock = Track('Glockenspiel (Flutter)')
    glock.program(0, 2, GM['Glockenspiel'])
    second_half = melody.split()[17:]          # bars 5-8, an octave up, sparkling
    up = ' '.join(re.sub(r'(\d)(?=:)', lambda m: str(int(m[1]) + 1), tok) for tok in second_half)
    glock.tune(16, 2, up, vel=70, gate=0.5)

    drums = Track('Drums (the bin lid)')
    for bar in range(8):
        b0 = bar * 4
        for beat in range(4):
            drums.note(b0 + beat, DRUMS, KICK if beat % 2 == 0 else SNARE, 0.25, vel=100 if beat == 0 else 84)
        for e in range(8):
            drums.note(b0 + e / 2, DRUMS, HAT, 0.25, vel=60)
        if bar == 3:                          # snare roll into the second half
            for s in range(4):
                drums.note(b0 + 3 + s / 4, DRUMS, SNARE, 0.25, vel=70 + 10 * s)
    drums.note(0, DRUMS, CRASH, 1, vel=100)
    drums.note(16, DRUMS, CRASH, 1, vel=100)
    for d in (CRASH, SPLASH, OPEN_HAT, KICK):    # the bin lid slams
        drums.note(32, DRUMS, d, 1, vel=127)
    return write_smf([cond, tpt, tuba, glock, drums], fmt=1, ppq=ppq)


ALBUM = [
    ('porch-light.mid', 'Porch Light (Ding, Dong, Bedtime)', porch_light),
    ('bloops-lullaby.mid', "Bloop's Lullaby", bloops_lullaby),
    ('lamp-bonk-waltz.mid', 'Lamp Bonk Waltz', lamp_bonk_waltz),
    ('bin-day-march.mid', "Gerald's Bin Day March", bin_day_march),
]


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def info(data):
    mf = parse(data)
    ns = mf.notes()
    last = max([n[3] + n[4] for n in ns] + [0])
    tempo = mf.find('meta')
    tempos = [int.from_bytes(e['data'], 'big') for e in tempo if e['meta'] == META_TEMPO] or [500000]
    secs = last / mf.ppq * tempos[0] / 1e6
    chans = sorted({n[1] + 1 for n in ns})
    progs = sorted({GM_NAMES.get(e['data'][0], str(e['data'][0])) for e in mf.find('program change')})
    return (f'format {mf.format}, {len(mf.tracks)} track(s), {mf.ppq} ppq, {len(data)} bytes, '
            f'{len(ns)} notes, ~{secs:.1f}s, channels {chans}\n    instruments: {", ".join(progs) or "-"}'
            + ('  + drums' if 10 in chans else ''))


def find_soundfont():
    cands = [os.environ.get('MIDIFORGE_SF2', ''), '/usr/share/soundfonts/FluidR3_GM.sf2',
             '/usr/share/soundfonts/default.sf2', '/usr/share/sounds/sf2/FluidR3_GM.sf2']
    return next((c for c in cands if c and os.path.isfile(c)), None)


def render(sf2):
    """Render every track to an .ogg FILE. -F means fast offline render: no audio device is opened."""
    out = os.path.join(HERE, 'recordings')
    os.makedirs(out, exist_ok=True)
    for fname, _, _ in ALBUM:
        mid = os.path.join(HERE, 'tracks', fname)
        wav = os.path.join(out, fname[:-4] + '.wav')
        ogg = wav[:-4] + '.ogg'
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.6', '-r', '44100', '-F', wav, sf2, mid],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', 'silenceremove=stop_periods=1:stop_duration=1.5:stop_threshold=-60dB',
                        '-ac', '1', '-c:a', 'libvorbis', '-q:a', '1', ogg], check=True)
        os.remove(wav)
        print(f'rendered {os.path.relpath(ogg, HERE)} ({os.path.getsize(ogg) // 1024} KB)')


def main(argv):
    cmd = argv[0] if argv else 'build'
    if cmd == 'build':
        os.makedirs(os.path.join(HERE, 'tracks'), exist_ok=True)
        for fname, title, fn in ALBUM:
            data = fn()
            with open(os.path.join(HERE, 'tracks', fname), 'wb') as f:
                f.write(data)
            print(f'{fname:<22} {title}\n    {info(data)}')
    elif cmd in ('info', 'explain'):
        for path in argv[1:]:
            with open(path, 'rb') as f:
                data = f.read()
            print(f'== {path}')
            print(info(data) if cmd == 'info' else hexdump(data))
    elif cmd == 'render':
        sf2 = find_soundfont()
        if not sf2 or not shutil.which('fluidsynth') or not shutil.which('ffmpeg'):
            sys.exit('no soundfont / fluidsynth / ffmpeg found; the album stays silent (which is also fine)')
        render(sf2)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
