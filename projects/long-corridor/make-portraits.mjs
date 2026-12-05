#!/usr/bin/env node
// The Very Long Corridor: portrait workshop.
// Draws every resident as SVG at three levels of artistic ambition, then has
// ImageMagick rasterise each one to WebP at the width it is meant for:
//
//   160w  -> "stick"  : a crayon stick figure on ruled notebook paper
//   480w  -> "sketch" : a pencil study with a watercolour wash
//   1200w -> "oil"    : a pompous oil painting, gilt frame, brass plaque,
//                       craquelure, and a tiny Bloop hiding in the corner
//
// Two crops of each: "wide" (4:3, the corridor wall) and "tall" (3:4, for
// narrow screens, picked by <picture><source media=...>).
//
// Run:  node make-portraits.mjs        (needs `magick` or `convert` on PATH)
// SVG intermediates go to work/svg (gitignored); WebP goes to portraits/.

import { mkdirSync, writeFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "portraits");
const SVG = join(here, "work", "svg");

export const LEVELS = [
  { level: "stick", width: 160 },
  { level: "sketch", width: 480 },
  { level: "oil", width: 1200 },
];
export const SHAPES = { wide: [400, 300], tall: [300, 400] };

export const RESIDENTS = [
  { id: "founder", name: "Sir Barnabas Wigglesworth I", title: "The Founder", dates: "1702 – 1789 (moths are vague)",
    motto: "LUX ET LANA", kid: "GRANDAD MOTH", kind: "moth", body: "#8a7458", wing: "#c9b48a", spot: "#5b3f6e",
    acc: ["wig", "ruff", "monocle"], bg: ["#4a3158", "#1c1024"] },
  { id: "gerald", name: "Gerald", title: "Goose of the Realm", dates: "Hatched: disputed",
    motto: "HONK, ETERNALLY HONK", kid: "GERALD (BAD)", kind: "goose", bg: ["#2f5a4a", "#0f1f1a"] },
  { id: "bloop", name: "Bloop", title: "Devourer of Semicolons", dates: "Appeared one Tuesday",
    motto: "NOM;", kid: "BLOOP!!", kind: "bloop", bg: ["#2a4d6b", "#0b1824"] },
  { id: "mittens", name: "His Worship Mayor Mittens", title: "Mayor of Snowglobe Town", dates: "Since the sunbeam moved",
    motto: "EX SOLE AUCTORITAS", kid: "MAYOR CAT", kind: "cat", bg: ["#6b3a2a", "#24120c"] },
  { id: "quireworth", name: "Mrs Quireworth", title: "Haberdasher", dates: "Open 9 till Gossip",
    motto: "MEASURE TWICE, CUT ONCE", kid: "SHOP LADY", kind: "lady", bg: ["#3d4a2a", "#141a0c"] },
  { id: "dusty", name: "Dusty", title: "Moth (Sensible)", dates: "Emerged in a cardigan",
    motto: "COSINESS IS A VIRTUE", kid: "DUSTY :)", kind: "moth", body: "#9a8270", wing: "#d8c7a8", spot: "#a0522d",
    acc: ["scarf", "teacup"], bg: ["#5a3d2a", "#1f140c"] },
  { id: "flutter", name: "Flutter", title: "Moth (Rapid)", dates: "Here a moment ago",
    motto: "ALREADY ELSEWHERE", kid: "FLUTER", kind: "moth", body: "#7d8a9a", wing: "#b8c8d8", spot: "#2d5aa0",
    acc: ["zoom"], bg: ["#2a3d5a", "#0c141f"] },
  { id: "bartholomew", name: "Sir Bartholomew Wigglesworth III", title: "Moth, Knight, Descendant", dates: "Grandson of the Founder (allegedly)",
    motto: "NOBLESSE FLUTTERE", kid: "SIR BARF", kind: "moth", body: "#6e5a48", wing: "#b9a07a", spot: "#7a1f2b",
    acc: ["tophat", "monocle"], bg: ["#5a2a35", "#1f0c10"] },
  { id: "wick", name: "Wick", title: "The Lantern", dates: "Lit when needed",
    motto: "WE LIGHT THE WAY (MOSTLY)", kid: "LAMP", kind: "lantern", bg: ["#3a3020", "#100c06"] },
  { id: "gerald-again", name: "Gerald, Again", title: "He Insisted", dates: "Not commissioned",
    motto: "HONK (SECOND EDITION)", kid: "GERALD AGAIN?!", kind: "goose", again: true, bg: ["#5a2a4a", "#1f0c1a"] },
];

// ----------------------------------------------------------------- helpers
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// how a filled shape is painted at each level
function paint(L, color, sw = 1) {
  if (L === "oil") return `fill="${color}" stroke="#1d130b" stroke-width="${2.2 * sw}" stroke-linejoin="round" stroke-linecap="round"`;
  return `fill="${color}" fill-opacity="0.32" stroke="#4a4a4a" stroke-width="${1.5 * sw}" stroke-linejoin="round" stroke-linecap="round"`;
}
const line = (L, color = "#1d130b", w = 2) =>
  L === "oil" ? `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"` : `fill="none" stroke="#4a4a4a" stroke-width="${w * 0.75}" stroke-linecap="round"`;
const shine = (L, d) => (L === "oil" ? d : "");

// ----------------------------------------------------------------- residents, full drawings (core 300 x 300)
function moth(L, r) {
  const acc = new Set(r.acc || []);
  let s = "";
  if (acc.has("zoom")) s += shine(L, `<g stroke="#e8f0ff" stroke-width="3" opacity=".5" stroke-linecap="round"><path d="M10 120h50M0 160h60M15 200h45M240 120h55M245 160h55M240 200h50"/></g>`)
    + (L === "sketch" ? `<path d="M10 140h40M5 180h45M250 140h40M250 180h45" ${line(L)}/>` : "");
  // wings
  for (const sx of [1, -1]) {
    const t = `transform="translate(150 0) scale(${sx} 1)"`;
    s += `<g ${t}><path d="M10 120 C60 40 140 50 135 120 C130 160 70 170 10 160Z" ${paint(L, r.wing)}/>`
      + `<path d="M10 170 C60 170 120 190 100 240 C80 270 30 240 10 200Z" ${paint(L, r.wing)}/>`
      + `<circle cx="80" cy="115" r="16" ${paint(L, r.spot, 0.7)}/><circle cx="62" cy="215" r="10" ${paint(L, r.spot, 0.7)}/>`
      + shine(L, `<circle cx="80" cy="115" r="6" fill="#fff6" /><path d="M30 95 C70 70 110 75 120 100" fill="none" stroke="#fff5" stroke-width="3"/>`)
      + `</g>`;
  }
  // body and head
  s += `<ellipse cx="150" cy="180" rx="24" ry="62" ${paint(L, r.body)}/>`;
  for (let y = 140; y < 236; y += 16) s += `<path d="M130 ${y} q20 8 40 0" ${line(L, "#3b2a1a", 1.4)}/>`;
  s += `<path d="M140 88 C120 50 105 40 92 34 M160 88 C180 50 195 40 208 34" ${line(L, "#3b2a1a", 2.4)}/>`;
  if (L === "oil") for (let i = 0; i < 6; i++) s += `<path d="M${118 - i * 4} ${60 - i * 4} l-8 -6 M${182 + i * 4} ${60 - i * 4} l8 -6" stroke="#3b2a1a" stroke-width="1.4"/>`;
  s += `<circle cx="150" cy="104" r="28" ${paint(L, r.body)}/>`;
  s += `<circle cx="139" cy="100" r="5" fill="#111"/><circle cx="161" cy="100" r="5" fill="#111"/>` + shine(L, `<circle cx="141" cy="98" r="1.6" fill="#fff"/><circle cx="163" cy="98" r="1.6" fill="#fff"/>`);
  s += `<path d="M141 116 q9 7 18 0" ${line(L, "#2a1a0a", 2)}/>`;
  if (acc.has("wig")) {
    for (const [x, y] of [[122, 82], [130, 70], [143, 64], [157, 64], [170, 70], [178, 82], [118, 98], [182, 98], [116, 114], [184, 114]])
      s += `<circle cx="${x}" cy="${y}" r="10" ${paint(L, "#f2efe8", 0.8)}/>`;
  }
  if (acc.has("ruff")) {
    let d = "M";
    for (let i = 0; i <= 24; i++) { const a = Math.PI * (i / 24); const rr = i % 2 ? 34 : 44; d += `${150 - Math.cos(a) * rr * 1.2} ${132 + Math.sin(a) * rr * 0.45} `; }
    s += `<path d="${d}Z" ${paint(L, "#fbfaf4", 0.8)}/>`;
  }
  if (acc.has("monocle")) s += `<circle cx="161" cy="100" r="10" ${line(L, "#c9a227", 2.4)}/><path d="M171 102 C185 130 178 150 170 168" ${line(L, "#c9a227", 1.2)}/>`
    + shine(L, `<circle cx="158" cy="97" r="3" fill="#fff8"/>`);
  if (acc.has("tophat")) s += `<rect x="118" y="70" width="64" height="8" rx="3" ${paint(L, "#151515")}/><rect x="128" y="22" width="44" height="50" rx="3" ${paint(L, "#202020")}/><rect x="128" y="58" width="44" height="8" ${paint(L, "#7a1f2b", 0.6)}/>`;
  if (acc.has("scarf")) s += `<path d="M124 128 q26 16 52 0 l4 12 q-30 18 -60 0Z" ${paint(L, "#b5523b")}/><path d="M164 138 l10 46 l-14 2 l-6 -44Z" ${paint(L, "#b5523b")}/>`
    + `<path d="M168 160 l9 -1 M170 170 l9 -1" ${line(L, "#f2d0a0", 1.5)}/>`;
  if (acc.has("teacup")) s += `<path d="M186 196 h34 l-5 24 h-24Z" ${paint(L, "#e8e2f2")}/><path d="M220 202 q10 2 4 12" ${line(L, "#7a6a8a", 2)}/><ellipse cx="203" cy="224" rx="24" ry="4" ${paint(L, "#e8e2f2", 0.7)}/>`
    + shine(L, `<path d="M196 190 q4 -8 0 -14 M208 190 q4 -8 0 -14" stroke="#fff7" stroke-width="2" fill="none"/>`);
  return s;
}

function goose(L, r) {
  let s = "";
  s += `<path d="M120 268 l-12 14 h22Z M170 268 l-6 14 h22Z" ${paint(L, "#f08a24")}/>`;
  s += `<path d="M120 252v18M172 252v18" ${line(L, "#f08a24", 4)}/>`;
  s += `<ellipse cx="150" cy="210" rx="92" ry="52" ${paint(L, "#f6f4ee")}/>`;
  s += `<path d="M90 200 C120 180 170 186 200 214 C170 236 120 236 90 200Z" ${paint(L, "#e2ded4", 0.7)}/>`;
  s += `<path d="M232 200 l30 -18 l-8 28Z" ${paint(L, "#f6f4ee")}/>`;
  s += `<path d="M80 190 C70 140 70 90 96 70 C118 56 140 70 128 92 C116 112 104 140 112 180" ${paint(L, "#f6f4ee")}/>`;
  s += `<path d="M58 78 l-30 10 l30 8Z" ${paint(L, "#f08a24")}/>`;
  s += `<path d="M64 68 C70 54 100 52 110 66 C104 84 76 92 60 92Z" ${paint(L, "#f6f4ee")}/>`;
  s += `<circle cx="86" cy="72" r="4.5" fill="#111"/>` + shine(L, `<circle cx="87.5" cy="70.5" r="1.4" fill="#fff"/>`);
  s += `<path d="M78 62 l16 4" ${line(L, "#111", 2.6)}/>`; // the eyebrow of menace
  s += shine(L, `<path d="M110 186 C140 172 190 178 214 196" stroke="#fff9" stroke-width="5" fill="none"/>`);
  if (r.again) {
    s += `<path d="M150 20 h120 a12 12 0 0 1 12 12 v34 a12 12 0 0 1 -12 12 h-80 l-26 20 l6 -20 h-20 a12 12 0 0 1 -12 -12 v-34 a12 12 0 0 1 12 -12Z" ${paint(L, "#fffbe8")}/>`
      + `<text x="210" y="62" text-anchor="middle" font-family="Noto Serif, serif" font-weight="700" font-size="30" fill="${L === "oil" ? "#7a1f2b" : "#555"}">HONK</text>`
      + `<path d="M96 122 l18 6 l-6 12 l-14 -4Z" ${paint(L, "#c9a227", 0.7)}/>`; // a stolen medal
  }
  return s;
}

function bloop(L) {
  let s = "";
  s += `<path d="M60 250 C40 200 60 120 110 100 C150 80 210 90 236 140 C262 190 250 250 230 262 C200 280 90 282 60 250Z" ${paint(L, "#4fb3a0")}/>`;
  s += shine(L, `<path d="M90 140 C110 110 150 104 176 112" stroke="#fff8" stroke-width="10" fill="none" stroke-linecap="round"/>`);
  s += `<ellipse cx="124" cy="168" rx="20" ry="24" ${paint(L, "#fff")}/><ellipse cx="186" cy="168" rx="20" ry="24" ${paint(L, "#fff")}/>`;
  s += `<circle cx="130" cy="172" r="9" fill="#111"/><circle cx="190" cy="172" r="9" fill="#111"/>` + shine(L, `<circle cx="133" cy="168" r="3" fill="#fff"/><circle cx="193" cy="168" r="3" fill="#fff"/>`);
  s += `<path d="M126 222 C140 240 176 240 192 222 C176 230 142 230 126 222Z" ${paint(L, "#1f4d44")}/>`;
  // the semicolon, held lovingly
  s += `<circle cx="248" cy="214" r="7" ${paint(L, "#222")}/><path d="M248 232 c4 0 6 6 2 14 l-6 6 l3 -10 c-4 -2 -3 -10 1 -10Z" ${paint(L, "#222")}/>`;
  s += `<path d="M232 230 C240 228 244 222 244 218" ${line(L, "#2f7a6c", 5)}/>`;
  return s;
}

function cat(L) {
  let s = "";
  s += shine(L, `<path d="M0 0 L120 0 L300 300 L130 300Z" fill="#ffe9a0" opacity=".18"/>`); // the sunbeam, obviously
  s += `<path d="M220 262 C280 260 290 210 260 200" ${line(L, "#7d7d82", 12)}/>`;
  s += `<path d="M80 268 C70 200 90 150 150 146 C210 150 230 200 220 268Z" ${paint(L, "#8e8e94")}/>`;
  s += `<path d="M120 268 C118 220 130 190 150 186 C170 190 182 220 180 268Z" ${paint(L, "#e8e8ec", 0.7)}/>`;
  s += `<ellipse cx="118" cy="268" rx="22" ry="12" ${paint(L, "#fafafa")}/><ellipse cx="182" cy="268" rx="22" ry="12" ${paint(L, "#fafafa")}/>`;
  s += `<path d="M96 156 L210 238" ${L === "oil" ? 'stroke="#b3202a" stroke-width="16"' : 'stroke="#b3202a" stroke-opacity=".35" stroke-width="14"'} fill="none"/>`;
  s += `<text x="0" y="0" transform="translate(130 186) rotate(35)" font-family="Noto Serif, serif" font-size="11" font-weight="700" fill="${L === "oil" ? "#f3d27a" : "#666"}">MAYOR</text>`;
  s += `<path d="M98 92 L104 40 L132 72Z M202 92 L196 40 L168 72Z" ${paint(L, "#8e8e94")}/>`;
  s += shine(L, `<path d="M104 52 L108 76 L124 74Z M196 52 L192 76 L176 74Z" fill="#e7a3a8"/>`);
  s += `<ellipse cx="150" cy="104" rx="56" ry="48" ${paint(L, "#8e8e94")}/>`;
  s += `<path d="M138 70 l4 -12 l8 10 l8 -10 l4 12" ${line(L, "#3e3e44", 3)}/>`; // M is for Mayor
  s += `<path d="M120 102 q10 -8 20 0 M160 102 q10 -8 20 0" ${line(L, "#111", 3)}/>`; // blissful sunbeam eyes
  s += `<path d="M145 118 h10 l-5 6Z" ${paint(L, "#e7a3a8", 0.6)}/><path d="M150 124 q-6 8 -14 4 M150 124 q6 8 14 4" ${line(L, "#3e3e44", 1.6)}/>`;
  s += `<path d="M120 120 l-34 -4 M120 126 l-32 6 M180 120 l34 -4 M180 126 l32 6" ${line(L, "#eee", 1.2)}/>`;
  return s;
}

function lady(L) {
  let s = "";
  s += `<path d="M150 136 C110 140 92 180 80 284 H220 C208 180 190 140 150 136Z" ${paint(L, "#6b3f7a")}/>`;
  s += `<path d="M150 150 v130" ${line(L, "#3f2050", 1.6)}/>`;
  for (let y = 160; y < 270; y += 22) s += `<circle cx="150" cy="${y}" r="3" ${paint(L, "#c9a227", 0.5)}/>`;
  // tape measure draped round the neck
  s += `<path d="M118 142 C110 190 112 230 106 262 l12 2 C124 230 124 190 130 146Z" ${paint(L, "#f2d14a", 0.8)}/>`;
  s += `<path d="M182 142 C190 180 192 200 196 226 l-12 2 C180 200 176 180 170 146Z" ${paint(L, "#f2d14a", 0.8)}/>`;
  for (let i = 0; i < 9; i++) s += `<path d="M${117 - i * 0.2} ${156 + i * 12} h7" ${line(L, "#333", 1)}/>`;
  s += `<circle cx="150" cy="104" r="34" ${paint(L, "#f2cfb0")}/>`;
  s += `<circle cx="150" cy="58" r="20" ${paint(L, "#9a9aa2")}/><path d="M116 98 C116 70 184 70 184 98 C176 80 124 80 116 98Z" ${paint(L, "#9a9aa2")}/>`;
  s += `<path d="M138 50 l24 16 M162 50 l-24 16" ${line(L, "#c9a227", 1.6)}/>`; // knitting needles in the bun
  s += `<circle cx="137" cy="104" r="10" ${line(L, "#333", 2)}/><circle cx="163" cy="104" r="10" ${line(L, "#333", 2)}/><path d="M147 104 h6" ${line(L, "#333", 2)}/>`;
  s += `<circle cx="137" cy="105" r="3" fill="#222"/><circle cx="163" cy="105" r="3" fill="#222"/>`;
  s += `<path d="M140 122 q10 6 20 0" ${line(L, "#7a3a3a", 2)}/>`;
  s += shine(L, `<circle cx="128" cy="116" r="6" fill="#e88" opacity=".35"/><circle cx="172" cy="116" r="6" fill="#e88" opacity=".35"/>`);
  // pincushion
  s += `<ellipse cx="236" cy="236" rx="22" ry="16" ${paint(L, "#b3202a")}/>`;
  for (const [x, y] of [[228, 222], [240, 220], [248, 228]]) s += `<path d="M${x} ${y} l${(x - 236) / 3} -14" ${line(L, "#aaa", 1.4)}/><circle cx="${x + (x - 236) / 3}" cy="${y - 14}" r="2.6" fill="${["#3a6", "#36c", "#fc3"][x % 3]}"/>`;
  return s;
}

function lantern(L) {
  let s = "";
  s += shine(L, `<circle cx="150" cy="170" r="130" fill="url(#glow)"/>`);
  s += `<path d="M150 20 a26 26 0 1 1 -0.1 0" ${line(L, "#8a6a2a", 5)}/>`;
  s += `<path d="M104 70 h92 l-14 -16 h-64Z" ${paint(L, "#b8892f")}/>`;
  s += `<rect x="100" y="70" width="100" height="14" ${paint(L, "#c9a227")}/>`;
  s += `<rect x="108" y="84" width="84" height="150" ${paint(L, "#fff3c4", 0.8)}/>`;
  s += `<path d="M108 84 v150 M192 84 v150 M150 84 v150" ${line(L, "#8a6a2a", 4)}/>`;
  s += `<rect x="98" y="234" width="104" height="18" ${paint(L, "#b8892f")}/><path d="M110 252 h80 l-10 14 h-60Z" ${paint(L, "#8a6a2a")}/>`;
  // the flame, who has a face
  s += `<path d="M150 118 C176 150 172 196 150 204 C128 196 124 150 150 118Z" ${paint(L, "#ff9a2a")}/>`;
  s += `<path d="M150 146 C162 166 160 192 150 196 C140 192 138 166 150 146Z" ${paint(L, "#ffe066", 0.6)}/>`;
  s += `<circle cx="144" cy="176" r="2.6" fill="#3a1a00"/><circle cx="156" cy="176" r="2.6" fill="#3a1a00"/><path d="M145 186 q5 4 10 0" ${line(L, "#3a1a00", 1.6)}/>`;
  return s;
}

const DRAW = { moth, goose, bloop: (L, r) => bloop(L, r), cat: (L) => cat(L), lady: (L) => lady(L), lantern: (L) => lantern(L) };

// ----------------------------------------------------------------- stick figures (core 300 x 300, fat crayon lines)
function stick(r) {
  const c = `fill="none" stroke="#222" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
  const person = `<circle cx="150" cy="90" r="30" ${c}/><path d="M150 120 v90 M150 210 l-36 60 M150 210 l36 60 M150 150 l-50 -10 M150 150 l50 -10" ${c}/>`;
  switch (r.kind) {
    case "moth": return `<path d="M150 150 L60 90 L70 210Z M150 150 L240 90 L230 210Z" fill="#${r.id === "flutter" ? "9cf" : r.id === "dusty" ? "fc9" : "dcb"}" stroke="#222" stroke-width="6" stroke-linejoin="round"/>`
      + person + `<path d="M140 62 l-24 -40 M160 62 l24 -40" ${c}/>`
      + (r.acc.includes("tophat") ? `<path d="M126 58 h48 M136 58 v-36 h28 v36" ${c}/>` : "")
      + (r.acc.includes("wig") ? `<path d="M116 80 q-10 -30 10 -40 q20 -20 48 0 q20 10 10 40" fill="#fff" stroke="#222" stroke-width="6"/>` : "");
    case "goose": return `<ellipse cx="170" cy="210" rx="80" ry="40" fill="#fff" stroke="#222" stroke-width="7"/><path d="M100 200 C80 140 90 90 110 80" ${c}/><circle cx="110" cy="74" r="20" fill="#fff" stroke="#222" stroke-width="7"/><path d="M90 70 l-36 6 l36 8Z" fill="#f80" stroke="#222" stroke-width="5"/><path d="M150 250 v30 M190 250 v30" ${c}/>`
      + (r.again ? `<text x="200" y="80" font-family="Comic Neue, Comic Sans MS, sans-serif" font-size="40" font-weight="700" fill="#c00">HONK</text>` : "");
    case "bloop": return `<path d="M70 250 C50 180 90 110 150 110 C220 110 250 180 230 250Z" fill="#6c9" stroke="#222" stroke-width="7"/><circle cx="125" cy="170" r="8" fill="#222"/><circle cx="180" cy="170" r="8" fill="#222"/><path d="M125 215 q30 20 60 0" ${c}/>`;
    case "cat": return person + `<path d="M126 72 l-6 -34 l22 22 M174 72 l6 -34 l-22 22" ${c}/><path d="M120 100 h-30 M180 100 h30" stroke="#222" stroke-width="4"/>`;
    case "lady": return `<circle cx="150" cy="90" r="30" ${c}/><circle cx="150" cy="50" r="14" fill="#999" stroke="#222" stroke-width="6"/><path d="M150 120 L100 250 H200Z" fill="#c9f" stroke="#222" stroke-width="7" stroke-linejoin="round"/><path d="M130 250 v30 M170 250 v30 M125 160 l-40 10 M175 160 l40 10" ${c}/>`;
    case "lantern": return `<rect x="105" y="90" width="90" height="140" fill="#ffd" stroke="#222" stroke-width="7"/><path d="M150 90 v-30 M150 60 m-20 0 a20 20 0 1 1 40 0" ${c}/><path d="M150 140 C175 170 165 200 150 200 C135 200 125 170 150 140Z" fill="#f90" stroke="#222" stroke-width="5"/>`;
  }
}

// ----------------------------------------------------------------- compositions
function frameAndPlaque(r, W, H, tall) {
  const f = 24;
  let s = `<path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z M${f} ${f}V${H - f}H${W - f}V${f}Z" fill="url(#gold)" stroke="#4a3208" stroke-width="2"/>`;
  s += `<rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#fff3c0" stroke-opacity=".5" stroke-width="1.5"/>`;
  s += `<rect x="${f - 4}" y="${f - 4}" width="${W - 2 * f + 8}" height="${H - 2 * f + 8}" fill="none" stroke="#5a3d0a" stroke-width="3"/>`;
  for (let x = 30; x < W - 20; x += 14) s += `<circle cx="${x}" cy="12" r="2.4" fill="#fbe6a0" stroke="#7a5a1a" stroke-width=".6"/><circle cx="${x}" cy="${H - 12}" r="2.4" fill="#fbe6a0" stroke="#7a5a1a" stroke-width=".6"/>`;
  for (const [x, y] of [[12, 12], [W - 12, 12], [12, H - 12], [W - 12, H - 12]])
    s += `<circle cx="${x}" cy="${y}" r="10" fill="url(#gold)" stroke="#4a3208" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="4" fill="#7a1f2b"/>`;
  const pw = tall ? 210 : 190, ph = tall ? 44 : 36, px = (W - pw) / 2, py = H - (tall ? 64 : 48);
  s += `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="3" fill="url(#brass)" stroke="#3d2a06" stroke-width="1.5"/>`;
  s += `<circle cx="${px + 6}" cy="${py + ph / 2}" r="1.8" fill="#3d2a06"/><circle cx="${px + pw - 6}" cy="${py + ph / 2}" r="1.8" fill="#3d2a06"/>`;
  const nameSize = Math.min(10.5, (pw - 14) / (r.name.length * 0.56));
  const sub = Math.min(7, (pw - 22) / ((r.title.length + r.dates.length + 3) * 0.5));
  s += `<text x="${W / 2}" y="${py + 13}" text-anchor="middle" font-family="Noto Serif, serif" font-weight="700" font-size="${nameSize}" fill="#2a1a04">${esc(r.name)}</text>`;
  s += `<text x="${W / 2}" y="${py + 23}" text-anchor="middle" font-family="Noto Serif, serif" font-style="italic" font-size="${sub.toFixed(2)}" fill="#2a1a04">${esc(r.title)} · ${esc(r.dates)}</text>`;
  s += `<text x="${W / 2}" y="${py + (tall ? 37 : 32)}" text-anchor="middle" font-family="Noto Serif, serif" font-size="6" letter-spacing="1.5" fill="#4a3208">“${esc(r.motto)}”</text>`;
  return s;
}

// a very small Bloop, hiding. You need the 1200w painting to see him.
function tinyBloop(x, y) {
  return `<g transform="translate(${x} ${y}) scale(.09)"><path d="M60 250 C40 200 60 120 110 100 C150 80 210 90 236 140 C262 190 250 250 230 262 C200 280 90 282 60 250Z" fill="#4fb3a0" stroke="#10302a" stroke-width="10"/>`
    + `<circle cx="124" cy="168" r="22" fill="#fff"/><circle cx="186" cy="168" r="22" fill="#fff"/><circle cx="132" cy="172" r="11" fill="#111"/><circle cx="194" cy="172" r="11" fill="#111"/>`
    + `<circle cx="280" cy="214" r="12" fill="#111"/><path d="M280 240 c8 0 10 10 3 22 l-10 10 l5 -16 c-7 -3 -5 -16 2 -16Z" fill="#111"/></g>`;
}

function craquelure(W, H) {
  let s = "";
  for (let i = 0; i < 26; i++) {
    let x = 30 + rnd() * (W - 60), y = 30 + rnd() * (H - 60), d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.5) * 30; d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; }
    s += `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".5"/>`;
  }
  return s;
}

export function svgFor(r, L, shape, pxWidth) {
  seed = [...r.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2147483646 + 1;
  const [W, H] = SHAPES[shape];
  const tall = shape === "tall";
  const pxH = Math.round(pxWidth * H / W);
  const defs = `<defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="${r.bg[0]}"/><stop offset="1" stop-color="${r.bg[1]}"/></radialGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2a0"/><stop offset=".3" stop-color="#c9973a"/><stop offset=".55" stop-color="#f3d27a"/><stop offset=".8" stop-color="#9a6a1c"/><stop offset="1" stop-color="#e8c66a"/></linearGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d48a"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#9a7a2a"/></linearGradient>
    <radialGradient id="paper" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#f7f0de"/><stop offset="1" stop-color="#e2d4b4"/></radialGradient>
  </defs>`;
  let body = "";
  if (L === "stick") {
    body += `<rect width="${W}" height="${H}" fill="#fdfdf6"/>`;
    for (let y = 30; y < H; y += 26) body += `<path d="M0 ${y}H${W}" stroke="#9cc3e6" stroke-width="2"/>`;
    body += `<path d="M34 0V${H}" stroke="#e88" stroke-width="2.5"/>`;
    const s = tall ? 0.85 : 0.8, tx = (W - 300 * s) / 2, ty = tall ? 20 : 6;
    body += `<g transform="translate(${tx} ${ty}) scale(${s})">${stick(r)}</g>`;
    body += `<circle cx="${W - 32}" cy="32" r="16" fill="#ffd23f" stroke="#222" stroke-width="4"/>`; // obligatory crayon sun
    body += `<text x="${W / 2}" y="${H - 18}" text-anchor="middle" font-family="Comic Neue, Comic Sans MS, sans-serif" font-weight="700" font-size="${tall ? 34 : 38}" fill="#c0392b">${esc(r.kid)}</text>`;
  } else if (L === "sketch") {
    body += `<rect width="${W}" height="${H}" fill="url(#paper)"/>`;
    body += `<path d="M${W / 2} 10V${H - 10}M10 ${H / 2 - 10}H${W - 10}" stroke="#8a7a5a" stroke-opacity=".25" stroke-width=".8" stroke-dasharray="4 6"/>`;
    const s = tall ? 0.9 : 0.86, tx = (W - 300 * s) / 2, ty = tall ? 24 : 6;
    const art = DRAW[r.kind]("sketch", r);
    body += `<g transform="translate(${tx} ${ty}) scale(${s})"><g transform="translate(1.6 1.1)" opacity=".35">${art.replace(/fill-opacity="0.32"/g, 'fill-opacity="0"')}</g>${art}</g>`;
    // a little hatching, for shadow
    for (let i = 0; i < 14; i++) body += `<path d="M${W / 2 - 70 + i * 10} ${H - (tall ? 76 : 30)} l14 -10" stroke="#555" stroke-opacity=".5" stroke-width="1"/>`;
    body += `<text x="${W - 16}" y="${H - 12}" text-anchor="end" font-family="Noto Serif, serif" font-style="italic" font-size="${tall ? 13 : 12}" fill="#5a5048">study for “${esc(r.name)}”, no. ${3 + r.id.length}</text>`;
  } else {
    body += `<rect width="${W}" height="${H}" fill="url(#bg)"/>`;
    body += `<path d="M24 ${H * 0.72} Q${W / 2} ${H * 0.66} ${W - 24} ${H * 0.72} V${H - 24} H24Z" fill="#000" opacity=".22"/>`; // the floor the sitter stands on
    const s = tall ? 0.84 : 0.8, tx = (W - 300 * s) / 2, ty = tall ? 34 : 26;
    body += `<ellipse cx="${W / 2}" cy="${ty + 280 * s}" rx="${110 * s}" ry="${12 * s}" fill="#000" opacity=".35"/>`;
    body += `<g transform="translate(${tx} ${ty}) scale(${s})">${DRAW[r.kind]("oil", r)}</g>`;
    body += `<path d="M24 24 H${W - 24} V${H - 24} H24Z" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="18" />`; // shadow under the frame lip
    body += craquelure(W, H);
    body += tinyBloop(30, H - (tall ? 92 : 52));
    body += frameAndPlaque(r, W, H, tall);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxWidth}" height="${pxH}" viewBox="0 0 ${W} ${H}">${defs}${body}</svg>`;
}

export const fileName = (id, shape, width) => `${id}-${shape}-${width}.webp`;

// ----------------------------------------------------------------- main
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const magick = (() => { try { execFileSync("magick", ["-version"], { stdio: "ignore" }); return "magick"; } catch { return "convert"; } })();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  mkdirSync(SVG, { recursive: true });
  let total = 0, n = 0;
  for (const r of RESIDENTS) for (const shape of Object.keys(SHAPES)) for (const { level, width } of LEVELS) {
    const base = `${r.id}-${shape}-${width}`;
    const svgPath = join(SVG, base + ".svg");
    writeFileSync(svgPath, svgFor(r, level, shape, width));
    const out = join(OUT, fileName(r.id, shape, width));
    execFileSync(magick, ["-background", "none", svgPath, "-quality", level === "oil" ? "78" : "82", "-define", "webp:method=6", out]);
    total += statSync(out).size; n++;
  }
  console.log(`Hung ${n} paintings in portraits/ (${(total / 1024).toFixed(0)} KiB in all, ${readdirSync(OUT).length} files).`);
}
