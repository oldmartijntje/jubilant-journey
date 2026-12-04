#!/usr/bin/env node
// lamplight: one moth, one lamp, one evening. By Sir Bartholomew Wigglesworth III.
// usage: node lamplight.mjs [seed-word] [--slow]
import { setTimeout as sleep } from "node:timers/promises";

const args = process.argv.slice(2);
const slow = args.includes("--slow") && process.stdout.isTTY;
const seed = args.find((a) => !a.startsWith("--")) ?? "evening";

let h = 2166136261;
for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) / 4294967296);

const W = 41, H = 15, cx = 20, cy = 7;
const steps = 24;
let r = 9, a = rnd() * Math.PI * 2;
const frames = [];
for (let i = 0; i < steps; i++) {
  r = Math.max(2.2, r - 0.1 - rnd() * 0.3 + (rnd() < 0.2 ? 0.5 : 0));
  a += 0.55 + rnd() * 0.3;
  frames.push([Math.round(cx + Math.cos(a) * r * 1.8), Math.round(cy + Math.sin(a) * r * 0.75)]);
}
const notes = [
  "The lamp is, I believe, a very great light.",
  "I shall merely observe it from a respectful distance.",
  "The distance is shrinking. I have not decided this.",
  "One does not approach. One is approached.",
  "It is warm. I shall write that down, later.",
  "Ah. Still here. Still circling. Still dignified.",
];
const trail = [];
const draw = (i) => {
  const g = Array.from({ length: H }, () => Array(W).fill(" "));
  for (const [x, y] of trail) if (g[y]?.[x] === " ") g[y][x] = ".";
  g[cy][cx] = "*";
  g[cy - 1][cx] = "|"; g[cy + 1][cx] = "_";
  const [x, y] = frames[i];
  if (g[y]?.[x] !== undefined && !(x === cx && y === cy)) g[y][x] = "w";
  return g.map((row) => row.join("").trimEnd()).join("\n");
};

const out = [];
for (let i = 0; i < steps; i++) {
  trail.push(frames[i]);
  if (slow) { console.clear(); console.log(draw(i)); await sleep(150); }
  else if (i === 0 || i === 11 || i === steps - 1) out.push(draw(i), "");
}
const bump = frames.filter(([x, y]) => Math.abs(x - cx) < 4 && Math.abs(y - cy) < 3).length;
if (slow) console.log("");
else console.log(`Lamplight, for "${seed}": frames 1, 12 and ${steps}\n\n${out.join("\n")}`);
console.log(notes.map((n, i) => (i < notes.length ? n : "")).slice(0, 3).join(" "));
console.log(`${steps} orbits. ${bump} close calls. The moth was, at all times, a gentleman.`);
console.log(bump > 6 ? "He was last seen very near the glass, content." : "He went home at dawn, and was not even singed.");
