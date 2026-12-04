#!/usr/bin/env node
// aquarium: the repo's files, swimming. Zero dependencies.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const FRAMES = flag('--frames') ? +args[args.indexOf('--frames') + 1] || 1 : 0;
const ONCE = flag('--once'), COLOR = !flag('--no-color') && !process.env.NO_COLOR;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// ---- seeded rng + repo files ----
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function loadFiles() {
  let names = [];
  try { names = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean); } catch {}
  const all = names.map((n) => {
    let lines = 1;
    try { lines = readFileSync(resolve(root, n), 'utf8').split('\n').length; } catch {}
    return { name: /^(index\.html|README\.md)$/.test(basename(n)) ? basename(dirname(n)) + '/' + basename(n) : basename(n), ext: extname(n) || '.', lines };
  }).sort((a, b) => b.lines - a.lines);
  const pick = all.slice(0, 8), seen = new Set(pick.map((f) => f.ext));
  for (const f of all.slice(8)) if (pick.length < 25 && !seen.has(f.ext)) { pick.push(f); seen.add(f.ext); }
  for (const f of all.slice(8)) if (pick.length < 25 && !pick.includes(f) && rnd() < 0.3) pick.push(f);
  return pick.length ? pick : [{ name: 'empty.txt', ext: '.txt', lines: 3 }];
}
const COL = { '.md': 36, '.mjs': 33, '.js': 33, '.html': 31, '.css': 35, '.svg': 32, '.json': 93, '.py': 34 };

// ---- art (right-facing) and mirroring ----
const ART = [
  ['><>'],
  ['><(((°>'],
  ['     .-""-.   ', '><(((  °  )))>', '     `-..-\'   '],
];
const MIR = { '<': '>', '>': '<', '(': ')', ')': '(', '/': '\\', '\\': '/', '`': "'", "'": '`', '[': ']', ']': '[' };
const mirror = (rows) => rows.map((r) => [...r].reverse().map((c) => MIR[c] || c).join(''));

const files = loadFiles();
const maxL = Math.max(...files.map((f) => f.lines));
const fish = files.map((f, i) => {
  const tier = f.lines > 100 && i < 5 ? 2 : f.lines > 25 ? 1 : 0;
  return { ...f, tier, rows: ART[tier], color: COL[f.ext] ?? 37,
    speed: 0.25 + rnd() * 0.9 - tier * 0.15, phase: rnd() * 1000, lane: rnd(), bob: rnd() * 6, label: i < 4 };
});

// ---- crumbs fed to Bloop (gremlin/state.json, read-only) sink into the tank ----
const GLYPH = { pizza: '◣', semicolons: ';', bugs: 'ж' };
let crumbs = [];
try {
  const st = JSON.parse(readFileSync(resolve(root, 'projects/gremlin/state.json'), 'utf8'));
  crumbs = (st.crumbs || []).filter((c) => Date.now() - c.at < 864e5).slice(-5);
} catch {}
const foods = crumbs.map((c, i) => ({ glyph: GLYPH[c.food] ?? '*', kale: c.food === 'kale', t0: i * 6, fx: 0.15 + ((i * 37 + 11) % 60) / 100, nom: -1 }));

// ---- scene ----
function scene(W, H, t) {
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => [' ', 0]));
  const put = (x, y, s, c = 0) => { x = Math.round(x); y = Math.round(y);
    if (y < 0 || y >= H) return; [...s].forEach((ch, i) => { const xx = x + i; if (xx >= 0 && xx < W && ch !== ' ') g[y][xx] = [ch, c]; }); };
  const sandY = H - 2;
  for (let x = 0; x < W; x++) { put(x, 0, '~', 34 + ((x + (t >> 1)) % 2 ? 0 : 60)); put(x, sandY, (x * 7) % 5 ? '.' : ':', 33); put(x, H - 1, (x * 3) % 4 ? ':' : '.', 33); }
  // seaweed
  for (let x = 4; x < W - 2; x += 9 + (x % 4)) { const h = 3 + (x % 4);
    for (let k = 0; k < h; k++) put(x + Math.round(Math.sin(t / 5 + x + k * 0.8) * (k > 0 ? 1 : 0)), sandY - 1 - k, k % 2 ? ')' : '(', 32); }
  // sandcastle
  const cx = Math.max(2, Math.floor(W * 0.72));
  put(cx, sandY - 3, '  |>', 31); put(cx, sandY - 2, ' [^^^]', 33); put(cx, sandY - 1, '[_o_o_]', 33);
  // bubbles
  for (let i = 0; i < Math.max(4, W >> 3); i++) {
    const sp = 0.15 + ((i * 37) % 10) / 40, y = sandY - 1 - ((t * sp + i * 13) % (sandY - 1));
    put((i * 29) % W + Math.round(Math.sin(t / 7 + i)), y, ['o', '°', '.', 'O'][i % 4], 36);
  }
  // fish: painter's algorithm, back (small tier) to front (big tier); sprites opaque inside silhouette
  const putSolid = (x, y, s, c) => { x = Math.round(x); y = Math.round(y);
    if (y < 0 || y >= H) return; const a = s.search(/\S/), b = s.search(/\s*$/);
    for (let i = Math.max(a, 0); i < b; i++) { const xx = x + i; if (xx >= 0 && xx < W) g[y][xx] = [s[i], c]; } };
  const fy = (d) => Math.min(sandY - 1, 1 + (t - d.t0) * 0.15);
  const live = foods.filter((d) => d.nom < 0 && t >= d.t0).map((d) => ({ d, x: Math.round(d.fx * (W - 12)) + 2, y: fy(d) }));
  const tags = []; // name tags are drawn last so no fish (or Bloop's sub) swims over them
  for (const f of [...fish].sort((a, b) => a.tier - b.tier || a.phase - b.phase)) {
    const w = Math.max(...f.rows.map((r) => r.length)), h = f.rows.length, span = Math.max(1, W - w);
    const p = ((f.phase + t * f.speed) % (2 * span)); let right = p < span; const x = right ? p : 2 * span - p;
    const top = 1 + f.lane * Math.max(0, sandY - h - 2) + Math.sin(t / 6 + f.bob) * 0.8;
    for (const o of live) { const dx = o.x - (x + w / 2), dy = o.y - (top + h / 2);
      if (Math.abs(dx) > 8 || Math.abs(dy) > 3) continue;
      right = o.d.kale ? dx < 0 : dx > 0;
      if (!o.d.kale && Math.abs(dx) <= w / 2 + 1 && Math.abs(dy) <= h / 2 + 1) o.d.nom = t; }
    const rows = right ? f.rows : mirror(f.rows);
    rows.forEach((r, k) => putSolid(x, top + k, r, f.color));
    if (f.label) { // keep the tag inside the tank: truncate with an ellipsis, clamp to the edges, stay above the sand
      const room = Math.max(1, W - 2), name = f.name.length > room ? f.name.slice(0, Math.max(0, room - 1)) + '…' : f.name;
      const tx = Math.min(Math.max(1, Math.round(x + (w - name.length) / 2)), Math.max(0, W - name.length - 1));
      tags.push([tx, Math.min(Math.round(top + h), sandY - 1), name]);
    }
  }
  for (const d of foods) {
    if (d.nom >= 0 && t - d.nom < 6) put(Math.round(d.fx * (W - 12)) + 2, Math.round(fy(d)), 'nom', 93);
    else if (d.nom < 0 && t >= d.t0) { const x = Math.round(d.fx * (W - 12)) + 2, y = Math.round(fy(d));
      put(x, y, d.glyph, d.kale ? 32 : 93); put(x + 1, y, d.kale ? ' kale (Bloop hates it)' : ' from Bloop', 2); }
  }
  // Bloop in a sub / rubber duck, occasional
  const bc = t % 500; if (bc < 120) { const x = bc / 120 * (W + 14) - 12, y = Math.floor(H / 2);
    put(x, y - 1, '  _|_ ', 33); put(x, y, '~[o_o]=>', 32); put(x, y + 1, ' `---\'', 33); put(x + 1, y - 2, 'Bloop!', 2); }
  const dc = (t + 250) % 600; if (dc < 150) { const x = W - dc / 150 * (W + 8);
    put(x, 0, '__', 33); put(x - 1, 0, '<(·)', 93); put(x, 1, '~~~', 34); }
  for (const [tx, ty, name] of tags) put(tx, ty, name, 2);
  return g.map((row) => { let s = '', cur = 0;
    for (const [ch, c] of row) { if (COLOR && c !== cur) { s += `\x1b[0${c ? ';' + c : ''}m`; cur = c; } s += ch; }
    return s + (COLOR && cur ? '\x1b[0m' : ''); }).join('\n');
}

// ---- run ----
const tty = process.stdout.isTTY;
const size = () => [tty ? process.stdout.columns : 80, tty ? process.stdout.rows : 24];
const out = (s) => process.stdout.write(s);
if (ONCE) { const [W, H] = size(); out(scene(W, ONCE && !tty ? 24 : H - 1, 40) + '\n'); process.exit(0); }

let restored = false;
const restore = () => { if (restored) return; restored = true; if (tty) out('\x1b[?25h\x1b[?1049l'); };
process.on('exit', restore);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (err) => { restore(); console.error(err); process.exit(1); });
if (tty) out('\x1b[?1049h\x1b[?25l\x1b[2J');
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true); process.stdin.resume();
  process.stdin.on('data', (d) => { if (/q|Q|\x03/.test(d.toString())) process.exit(0); });
}
let t = 0, resized = false;
process.stdout.on('resize', () => { resized = true; });
const tick = () => {
  const [W, H] = size();
  out((tty ? (resized ? '\x1b[2J' : '') + '\x1b[H' : '') + scene(W, H - (tty ? 1 : 0), t++) + (tty ? '' : '\n'));
  resized = false;
  if (FRAMES && t >= FRAMES) process.exit(0);
};
tick(); setInterval(tick, 100);
