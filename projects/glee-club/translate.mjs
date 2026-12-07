#!/usr/bin/env node
// The node understudy: reads songs.rb (a plain subset of the Ruby DSL in
// glee_club.rb) and writes score.js for the WebAudio songbook page.
//
//   node translate.mjs           rewrite score.js
//   node translate.mjs --check   exit 1 if score.js is out of date
//
// The Ruby test suite (in CI) evaluates songs.rb for real and checks that
// it gets exactly the score in score.js, so the two cannot drift apart.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const WAVES = ['square', 'triangle', 'saw', 'sine', 'noise', 'purr'];
const STEPS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NUM = '(-?\\d+(?:\\.\\d+)?)';

export function midi(name) {
  const m = /^([a-g])(s|f)?(\d)$/.exec(name);
  if (!m) throw new Error(`Not a note: ${name}`);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === 's' ? 1 : m[2] === 'f' ? -1 : 0);
}

// Characters outside double-quoted strings, so "#" and ";" in titles are safe.
function outsideQuotes(line, fn) {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"' && line[i - 1] !== '\\') quoted = !quoted;
    else if (!quoted && fn(line[i], i) === false) return;
  }
}

function statements(line) {
  let cut = line.length;
  outsideQuotes(line, (ch, i) => { if (ch === '#') { cut = i; return false; } });
  const code = line.slice(0, cut);
  const parts = [];
  let from = 0;
  outsideQuotes(code, (ch, i) => { if (ch === ';') { parts.push(code.slice(from, i)); from = i + 1; } });
  parts.push(code.slice(from));
  return parts.map((s) => s.trim()).filter(Boolean);
}

function noteArgs(text, fail) {
  const notes = [];
  let beats = 1;
  for (const tok of text.split(',').map((s) => s.trim())) {
    let m;
    if ((m = /^:([a-g][sf]?\d)$/.exec(tok))) notes.push(m[1]);
    else if ((m = new RegExp(`^beats:\\s*${NUM}$`).exec(tok))) beats = Number(m[1]);
    else fail(`cannot read "${tok}"`);
  }
  if (!notes.length) fail('needs at least one note');
  return { notes, beats };
}

// songs.rb text -> a tree of songs, voices and statements.
export function parse(src) {
  const book = { kind: 'book', children: [] };
  const stack = [book];
  const lines = src.split('\n');
  lines.forEach((raw, i) => {
    const line = i + 1;
    for (const stmt of statements(raw)) {
      const top = stack[stack.length - 1];
      const fail = (msg) => { throw new Error(`songs.rb:${line}: ${msg}: ${stmt}`); };
      const inVoice = top.kind === 'voice' || top.kind === 'repeat';
      let m;
      if (stmt === 'end') {
        if (stack.length === 1) fail('end without a block');
        stack.pop().endLine = line;
      } else if ((m = /^song\s+"([^"]*)",\s*tempo:\s*(\d+),\s*by:\s*"([^"]*)"\s+do$/.exec(stmt))) {
        if (top.kind !== 'book') fail('a song must be at the top level');
        const node = { kind: 'song', title: m[1], tempo: Number(m[2]), by: m[3], line, children: [] };
        top.children.push(node);
        stack.push(node);
      } else if ((m = /^voice\s+:(\w+)(.*?)\s+do$/.exec(stmt))) {
        if (top.kind !== 'song') fail('a voice must be inside a song');
        const node = { kind: 'voice', name: m[1], wave: 'square', volume: 0.3, pan: 0, children: [] };
        for (const opt of m[2].split(',').map((s) => s.trim()).filter(Boolean)) {
          let o;
          if ((o = /^wave:\s*:(\w+)$/.exec(opt))) node.wave = o[1];
          else if ((o = new RegExp(`^(volume|pan):\\s*${NUM}$`).exec(opt))) node[o[1]] = Number(o[2]);
          else fail(`cannot read voice option "${opt}"`);
        }
        top.children.push(node);
        stack.push(node);
      } else if (!inVoice) {
        fail('expected song, voice or end here');
      } else if ((m = /^repeat\s+(\d+)\s+do$/.exec(stmt))) {
        const node = { kind: 'repeat', times: Number(m[1]), children: [] };
        top.children.push(node);
        stack.push(node);
      } else if ((m = /^(honk|chord)\s+(.+)$/.exec(stmt))) {
        top.children.push({ kind: m[1], ...noteArgs(m[2], fail) });
      } else if ((m = new RegExp(`^rest(?:\\s+${NUM})?$`).exec(stmt))) {
        top.children.push({ kind: 'rest', beats: m[1] === undefined ? 1 : Number(m[1]) });
      } else if ((m = new RegExp(`^crunch(?:\\s+(\\d+)(?:\\.times)?)?(?:\\s*,\\s*beats:\\s*${NUM})?$`).exec(stmt))) {
        top.children.push({ kind: 'crunch', times: m[1] === undefined ? 1 : Number(m[1]), beats: m[2] === undefined ? 0.5 : Number(m[2]) });
      } else if ((m = new RegExp(`^([a-g][sf]?\\d)(?:\\s+${NUM})?$`).exec(stmt))) {
        top.children.push({ kind: 'honk', notes: [m[1]], beats: m[2] === undefined ? 1 : Number(m[2]) });
      } else {
        fail('the understudy does not know this line');
      }
    }
  });
  if (stack.length > 1) throw new Error(`songs.rb: a ${stack[stack.length - 1].kind} block was never closed`);
  return { book, lines };
}

function check(ok, msg) { if (!ok) throw new Error(msg); }

// Plays the tree the way glee_club.rb does: a cursor in beats per voice.
function perform(voiceNode, where) {
  const events = [];
  let cursor = 0;
  const beat = (b) => { check(typeof b === 'number' && b > 0, `${where}: beats must be positive, not ${b}`); return b; };
  const walk = (children) => {
    for (const st of children) {
      if (st.kind === 'honk') for (const n of st.notes) { events.push([cursor, beat(st.beats), midi(n)]); cursor += st.beats; }
      else if (st.kind === 'chord') { beat(st.beats); for (const n of st.notes) events.push([cursor, st.beats, midi(n)]); cursor += st.beats; }
      else if (st.kind === 'rest') cursor += beat(st.beats);
      else if (st.kind === 'crunch') {
        check(st.times > 0, `${where}: crunch needs a positive count`);
        for (let k = 0; k < st.times; k++) { events.push([cursor, beat(st.beats), 'noise']); cursor += st.beats; }
      } else if (st.kind === 'repeat') for (let k = 0; k < st.times; k++) walk(st.children);
    }
  };
  walk(voiceNode.children);
  return { events, beats: cursor };
}

export function translate(src) {
  const { book, lines } = parse(src);
  const songs = book.children.map((s) => {
    check(s.tempo >= 30 && s.tempo <= 300, `${s.title}: tempo must be in 30..300`);
    const names = new Set();
    const voices = s.children.map((v) => {
      const where = `${s.title}/${v.name}`;
      check(WAVES.includes(v.wave), `${where}: unknown wave ${v.wave}`);
      check(v.volume >= 0 && v.volume <= 1, `${where}: volume must be in 0..1`);
      check(v.pan >= -1 && v.pan <= 1, `${where}: pan must be in -1..1`);
      check(!names.has(v.name), `${s.title}: two voices called ${v.name}`);
      names.add(v.name);
      const { events, beats } = perform(v, where);
      return { name: v.name, wave: v.wave, volume: v.volume, pan: v.pan, beats, events };
    });
    const body = lines.slice(s.line - 1, s.endLine);
    return { title: s.title, by: s.by, tempo: s.tempo, source: body.join('\n'), voices };
  });
  return { generatedFrom: 'songs.rb', songs };
}

const J = (x) => JSON.stringify(x);

export function renderScoreJs(score) {
  const songs = score.songs.map((s) => {
    const voices = s.voices.map((v) =>
      `    {"name": ${J(v.name)}, "wave": ${J(v.wave)}, "volume": ${J(v.volume)}, "pan": ${J(v.pan)}, "beats": ${J(v.beats)},\n` +
      `     "events": ${J(v.events)}}`).join(',\n');
    return `  {"title": ${J(s.title)}, "by": ${J(s.by)}, "tempo": ${J(s.tempo)},\n   "source": ${J(s.source)},\n   "voices": [\n${voices}\n   ]}`;
  }).join(',\n');
  return '// Generated by translate.mjs from songs.rb: do not edit by hand, run `node translate.mjs`.\n' +
    `globalThis.GLEE_SCORE = {"generatedFrom": ${J(score.generatedFrom)}, "songs": [\n${songs}\n]};\n`;
}

export function build() {
  return renderScoreJs(translate(readFileSync(join(here, 'songs.rb'), 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(here, 'score.js');
  const text = build();
  if (process.argv.includes('--check')) {
    const current = (() => { try { return readFileSync(out, 'utf8'); } catch { return ''; } })();
    if (current !== text) { console.error('score.js is out of date: run node translate.mjs'); process.exit(1); }
    console.log('score.js matches songs.rb');
  } else {
    writeFileSync(out, text);
    console.log(`wrote score.js (${translate(readFileSync(join(here, 'songs.rb'), 'utf8')).songs.length} songs)`);
  }
}
