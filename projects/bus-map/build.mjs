// Builds bus-map.svg: the Night Bus route map, a poster with no JavaScript in it.
// The stops and hop times are read from ../night-bus/NightBus.java, so the map
// and the timetable cannot drift apart. Run: node projects/bus-map/build.mjs
// By Dusty. Node 18+, no packages.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

// ------------------------------------------------------------ the timetable
export function readTimetable(javaPath = join(here, "..", "night-bus", "NightBus.java")) {
  const src = readFileSync(javaPath, "utf8");
  const stops = [...src.match(/STOPS\s*=\s*\{([^}]*)\}/)[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const hops = src.match(/HOPS\s*=\s*\{([^}]*)\}/)[1].split(",").map((s) => parseInt(s, 10));
  const [, h, m] = src.match(/DEPART\s*=\s*(\d+)\s*\*\s*60\s*\+\s*(\d+)/);
  return { stops, hops, depart: +h * 60 + +m };
}

export const clock = (t) => {
  t = ((t % 1440) + 1440) % 1440;
  return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
};

/** One minute of the timetable is this many seconds of animation. */
export const SECONDS_PER_MINUTE = 1;

// ------------------------------------------------------------- the geometry
// The route is straight lines at 0, 45 and 90 degrees, like a proper transit
// map. A waypoint with `stop: i` is where stop i stands. Between Museum Café
// and The Cloakroom the line goes once round Gerald's Pond (a balloon loop).
const WAYPOINTS = [
  { x: 110, y: 640, stop: 0 },          // The Porch
  { x: 270, y: 640, stop: 1 },          // Gift Shop
  { x: 360, y: 550 },
  { x: 420, y: 550, stop: 2 },          // Museum Café
  { x: 539, y: 550 },                   // into the loop
  { x: 621, y: 550 },
  { x: 680, y: 491 },
  { x: 680, y: 409 },
  { x: 621, y: 350 },
  { x: 580, y: 350, stop: 3 },          // Gerald's Pond, at the top of the loop
  { x: 539, y: 350 },
  { x: 480, y: 409 },
  { x: 480, y: 491 },
  { x: 539, y: 550 },                   // and out again
  { x: 639, y: 650 },
  { x: 700, y: 650, stop: 4 },          // The Cloakroom
  { x: 820, y: 650 },
  { x: 920, y: 550 },
  { x: 920, y: 380, stop: 5 },          // Observatory Steps
  { x: 920, y: 300 },
  { x: 1000, y: 220 },
  { x: 1060, y: 220, stop: 6 },         // Lamp Row
  { x: 1140, y: 300 },
  { x: 1140, y: 480, stop: 7 },         // Bloop's Burrow
  { x: 1140, y: 680, stop: 8 },         // Dawn Depot
];

// Where each stop's name and time go: [dx, dy, text-anchor].
const LABELS = [
  [0, 44, "middle"], [0, 44, "middle"], [0, -42, "middle"], [0, -40, "middle"],
  [0, 44, "middle"], [-24, 4, "end"], [0, -38, "middle"], [-24, 4, "end"], [-24, 4, "end"],
];

export function routeLengths(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  return cum;
}

// ------------------------------------------------------------ small helpers
const r3 = (n) => +n.toFixed(4);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let seed = 20261205;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

export function build() {
  const { stops, hops, depart } = readTimetable();
  const stopPoints = WAYPOINTS.filter((w) => w.stop !== undefined);
  if (stopPoints.length !== stops.length || hops.length !== stops.length - 1) {
    throw new Error("the map has " + stopPoints.length + " stops but NightBus.java has " + stops.length);
  }
  const total = hops.reduce((a, b) => a + b, 0);
  const dur = total * SECONDS_PER_MINUTE;
  const cum = routeLengths(WAYPOINTS);
  const length = cum[cum.length - 1];

  const times = [depart];
  hops.forEach((h, i) => times.push(times[i] + h));
  const keyTimes = times.map((t) => r3((t - depart) / total));
  const keyPoints = WAYPOINTS.map((w, i) => (w.stop !== undefined ? r3(cum[i] / length) : null)).filter((k) => k !== null);
  const d = "M" + WAYPOINTS.map((w) => w.x + " " + w.y).join(" L");
  const loopFrac = (t) => r3(t / total);   // timetable minute -> fraction of the loop

  const out = [];
  const o = (s) => out.push(s);

  o(`<?xml version="1.0" encoding="UTF-8"?>`);
  o(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1240 780" width="1240" height="780" role="img" aria-labelledby="map-title map-desc">`);
  o(`<title id="map-title">The Night Bus, Route N: The Porch to Dawn Depot</title>`);
  o(`<desc id="map-desc">A transit map of the museum's Night Bus. An amber line runs from The Porch (${clock(times[0])}) past the Gift Shop and the Museum Café, once round Gerald's Pond, where a goose is swimming, then past The Cloakroom and the Night Bakery, whose window glows and whose chimney steams, up to the Observatory Steps under twinkling stars, along Lamp Row, down past Bloop's Burrow, to Dawn Depot (${clock(times[times.length - 1])}). A little bus with a glowing roof lamp drives the route, one second for every minute of the timetable, and the porch light clicks on each time it sets off. Snow falls.</desc>`);

  // --- style: the reduced-motion rule swaps every moving thing for a still one
  o(`<style>
  text { font-family: "DejaVu Sans Mono", "Menlo", "Consolas", monospace; }
  .stop-name, .stop-time { paint-order: stroke; stroke: #0b1030; stroke-width: 4px; stroke-linejoin: round; }
  .stop-name { fill: #f6ecd8; font-size: 17px; font-weight: bold; }
  .stop-time { fill: #ffc861; font-size: 15px; }
  .small { fill: #9aa6c8; font-size: 13px; }
  .still { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .moving { display: none; }
    .still { display: inline; }
  }
</style>`);

  // --- defs
  o(`<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0b1030"/><stop offset="0.7" stop-color="#18204a"/><stop offset="1" stop-color="#232a52"/>
  </linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0.95"/><stop offset="0.35" stop-color="#ffc861" stop-opacity="0.45"/><stop offset="1" stop-color="#ffc861" stop-opacity="0"/></radialGradient>
  <radialGradient id="pondwater" cx="0.45" cy="0.4"><stop offset="0" stop-color="#2f4f86"/><stop offset="1" stop-color="#1b2c55"/></radialGradient>
  <path id="star" d="M0 -6 L1.5 -1.5 L6 0 L1.5 1.5 L0 6 L-1.5 1.5 L-6 0 L-1.5 -1.5 Z"/>
  <g id="goose">
    <path d="M-16 4 Q-18 -6 -6 -6 L8 -6 Q12 -6 12 -10 L12 -22 Q12 -28 17 -28 Q22 -28 22 -24 L27 -22 L21 -20 Q18 -20 18 -16 L18 -4 Q18 6 6 8 L-10 8 Q-16 8 -16 4 Z" fill="#0b1030"/>
  </g>
  <g id="bus">
    <rect x="-26" y="-15" width="52" height="26" rx="7" fill="#e85d4a" stroke="#0b1030" stroke-width="2.5"/>
    <rect x="-20" y="-10" width="10" height="9" rx="2" fill="#ffe9a8"/>
    <rect x="-6" y="-10" width="10" height="9" rx="2" fill="#ffe9a8"/>
    <rect x="8" y="-10" width="12" height="9" rx="2" fill="#ffe9a8"/>
    <text x="0" y="8" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#0b1030">N</text>
    <circle cx="-15" cy="12" r="4.5" fill="#0b1030"/><circle cx="15" cy="12" r="4.5" fill="#0b1030"/>
    <rect x="-4" y="-20" width="8" height="5" rx="2" fill="#0b1030"/>
    <circle cx="0" cy="-22" r="4" fill="#ffe08a"/>
  </g>
</defs>`);

  // --- sky and ground
  o(`<rect width="1240" height="780" fill="url(#sky)"/>`);
  o(`<path d="M0 700 Q300 670 620 700 T1240 690 L1240 780 L0 780 Z" fill="#e9eef8" opacity="0.9"/>`);
  o(`<path d="M0 730 Q400 715 760 735 T1240 728 L1240 780 L0 780 Z" fill="#ffffff"/>`);

  // --- heading and the small print
  o(`<g id="heading">
  <rect x="34" y="30" width="56" height="56" rx="10" fill="#ffb347"/>
  <text x="62" y="71" text-anchor="middle" font-size="38" font-weight="bold" fill="#0b1030">N</text>
  <text x="106" y="58" font-size="30" font-weight="bold" fill="#f6ecd8">THE NIGHT BUS</text>
  <text x="106" y="82" class="small">Route N, nightly after the porch light. Fare: 2 semicolons. Geese ride free, they say.</text>
  <text x="106" y="102" class="small">Kale may not be carried.</text>
</g>`);

  // --- stars over the Observatory Steps: still ones always, glints that twinkle
  const starSpots = [[800, 150, 1], [846, 120, 0.7], [880, 175, 0.8], [935, 135, 1.1], [985, 160, 0.6], [760, 205, 0.6], [1010, 110, 0.9], [905, 95, 0.6], [960, 205, 0.5]];
  o(`<g id="stars" fill="#fff6d6">`);
  starSpots.forEach(([x, y, s]) => o(`  <use xlink:href="#star" transform="translate(${x} ${y}) scale(${s})" opacity="0.55"/>`));
  o(`  <g class="moving">`);
  starSpots.forEach(([x, y, s], i) => {
    const t = (2.2 + (i % 4) * 0.7).toFixed(1);
    o(`    <use xlink:href="#star" transform="translate(${x} ${y}) scale(${s * 1.3})" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="${t}s" begin="-${(i * 0.53).toFixed(2)}s" repeatCount="indefinite"/></use>`);
  });
  o(`  </g>`);
  o(`</g>`);

  // --- the observatory, on its steps
  o(`<g id="observatory" transform="translate(0 -30)">
  <path d="M820 330 L940 330 L940 345 L820 345 Z" fill="#3a4378"/>
  <path d="M830 330 L830 290 L930 290 L930 330 Z" fill="#4a548f"/>
  <path d="M830 290 A50 50 0 0 1 930 290 Z" fill="#6b76b5"/>
  <path d="M884 248 L904 228 L912 236 L892 256 Z" fill="#c5cbe8"/>
  <path d="M850 345 h70 v8 h-62 v8 h-54 z" fill="#2c3466"/>
</g>`);

  // --- Gerald's Pond, inside the loop, with a goose who glides round it
  o(`<g id="pond">
  <ellipse cx="580" cy="452" rx="74" ry="62" fill="url(#pondwater)" stroke="#7d9bd1" stroke-width="2"/>
  <path d="M538 470 q10 -5 20 0 M590 440 q10 -5 20 0 M560 495 q8 -4 16 0" stroke="#7d9bd1" stroke-width="2" fill="none" opacity="0.7"/>
  <path id="goose-path" d="M560 470 C540 460 545 430 575 428 C605 426 620 450 605 470 C595 485 575 480 560 470 Z" fill="none"/>
  <g class="still"><use xlink:href="#goose" transform="translate(575 470) scale(0.9)"/></g>
  <g class="moving">
    <g><use xlink:href="#goose" transform="scale(0.9)"/><animateMotion dur="17s" repeatCount="indefinite"><mpath xlink:href="#goose-path"/></animateMotion></g>
  </g>
</g>`);

  // --- the Night Bakery, beside the route, its window glowing, its chimney steaming
  o(`<g id="night-bakery">
  <rect x="728" y="540" width="76" height="62" fill="#6b4a3a" stroke="#0b1030" stroke-width="2"/>
  <path d="M720 542 L766 506 L812 542 Z" fill="#8a3b2e" stroke="#0b1030" stroke-width="2"/>
  <rect x="788" y="498" width="12" height="26" fill="#5a3a2c" stroke="#0b1030" stroke-width="2"/>
  <circle cx="766" cy="571" r="30" fill="url(#glow)" opacity="0.7"/>
  <rect x="740" y="556" width="34" height="28" rx="3" fill="#ffd27a" stroke="#0b1030" stroke-width="2"/>
  <g class="moving"><rect x="740" y="556" width="34" height="28" rx="3" fill="#fff2c4" opacity="0"><animate attributeName="opacity" values="0;0.65;0.2;0.8;0" dur="5s" repeatCount="indefinite"/></rect></g>
  <path d="M757 556 v28 M740 570 h34" stroke="#0b1030" stroke-width="2"/>
  <rect x="780" y="566" width="16" height="36" fill="#3d2a20"/>
  <text x="766" y="533" text-anchor="middle" font-size="9" font-weight="bold" fill="#f6ecd8">BAKERY</text>
  <text x="766" y="622" text-anchor="middle" class="small">Night Bakery</text>
  <g class="moving" fill="#dfe6f5">`);
  [0, 1.3, 2.6].forEach((b) =>
    o(`    <circle cx="794" cy="496" r="5" opacity="0"><animate attributeName="cy" values="496;440" dur="3.9s" begin="-${b}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="3.9s" begin="-${b}s" repeatCount="indefinite"/><animate attributeName="r" values="4;11" dur="3.9s" begin="-${b}s" repeatCount="indefinite"/><animate attributeName="cx" values="794;800;790;797" dur="3.9s" begin="-${b}s" repeatCount="indefinite"/></circle>`));
  o(`  </g>
</g>`);

  // --- Lamp Row's lamps (Flutter bonks every one)
  o(`<g id="lamp-row">`);
  [[1010, 262], [1035, 256], [1060, 262]].forEach(([x, y], i) => {
    o(`  <path d="M${x} ${y + 26} V${y}" stroke="#4a548f" stroke-width="3"/><circle cx="${x}" cy="${y}" r="11" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="3" fill="#ffe08a"/>`);
  });
  o(`</g>`);

  // --- Bloop's Burrow, a hole with two eyes in it
  o(`<g id="burrow"><ellipse cx="1190" cy="500" rx="24" ry="15" fill="#0b1030" stroke="#3a4378" stroke-width="3"/><circle cx="1183" cy="500" r="2.5" fill="#9fffb0"/><circle cx="1195" cy="500" r="2.5" fill="#9fffb0"/></g>`);

  // --- The Porch, with its porch light, which clicks on as each bus sets off
  const on = loopFrac(0.25), off = loopFrac(total - 0.5);
  o(`<g id="porch">
  <path d="M78 600 L110 572 L142 600 Z" fill="#8a3b2e" stroke="#0b1030" stroke-width="2"/>
  <rect x="84" y="600" width="52" height="26" fill="#4a548f" stroke="#0b1030" stroke-width="2"/>
  <rect x="104" y="608" width="12" height="18" fill="#2c3466"/>
  <circle cx="128" cy="606" r="4" fill="#3a3f5c"/>
  <g class="still"><circle cx="128" cy="606" r="22" fill="url(#glow)"/><circle cx="128" cy="606" r="4" fill="#ffe08a"/></g>
  <g class="moving" opacity="0">
    <circle cx="128" cy="606" r="22" fill="url(#glow)"/><circle cx="128" cy="606" r="4" fill="#ffe08a"/>
    <animate id="porch-light" attributeName="opacity" values="0;0;1;1;0" keyTimes="0;${loopFrac(0.05)};${on};${off};1" dur="${dur}s" repeatCount="indefinite"/>
  </g>
</g>`);

  // --- the route itself
  o(`<g id="route" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="${d}" stroke="#0b1030" stroke-width="16"/>
  <path id="route-line" d="${d}" stroke="#ffb347" stroke-width="10"/>
</g>`);

  // --- stops, names and times, in timetable order
  o(`<g id="stops">`);
  stopPoints.forEach((p, i) => {
    const [dx, dy, anchor] = LABELS[i];
    const terminus = i === 0 || i === stops.length - 1;
    o(`  <g class="stop" data-stop="${i}">`);
    o(`    <circle cx="${p.x}" cy="${p.y}" r="${terminus ? 11 : 8}" fill="#f6ecd8" stroke="#0b1030" stroke-width="${terminus ? 5 : 4}"/>`);
    o(`    <text class="stop-name" x="${p.x + dx}" y="${p.y + dy}" text-anchor="${anchor}">${esc(stops[i])}</text>`);
    o(`    <text class="stop-time" x="${p.x + dx}" y="${p.y + dy + 18}" text-anchor="${anchor}">${clock(times[i])}</text>`);
    o(`  </g>`);
  });
  o(`</g>`);

  // --- the bus. One second per timetable minute; keyTimes are the timetable,
  //     keyPoints are where the stops lie along the route.
  o(`<g id="night-bus">
  <g class="still"><use xlink:href="#bus" transform="translate(${stopPoints[0].x + 40} ${stopPoints[0].y})"/></g>
  <g class="moving">
    <g>
      <circle cx="0" cy="-22" r="16" fill="url(#glow)"><animate attributeName="r" values="12;19;12" dur="2.4s" repeatCount="indefinite"/></circle>
      <use xlink:href="#bus"/>
      <circle cx="0" cy="-22" r="4" fill="#fff6d6"><animate attributeName="opacity" values="0.4;1;0.4" dur="2.4s" repeatCount="indefinite"/></circle>
      <animateMotion id="bus-motion" dur="${dur}s" repeatCount="indefinite" calcMode="linear" keyPoints="${keyPoints.join(";")}" keyTimes="${keyTimes.join(";")}" path="${d}"/>
      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;${loopFrac(0.2)};${loopFrac(total - 0.3)};1" dur="${dur}s" repeatCount="indefinite"/>
    </g>
  </g>
</g>`);

  // --- snow: falling flakes, or (for reduced motion) flakes that stay put
  o(`<g id="snow" fill="#ffffff">`);
  o(`  <g class="moving">`);
  for (let i = 0; i < 48; i++) {
    const x = Math.round(rand() * 1240), r = (1 + rand() * 2).toFixed(1), t = (9 + rand() * 9).toFixed(1);
    const sway = Math.round(8 + rand() * 18), b = (rand() * t).toFixed(1), op = (0.5 + rand() * 0.5).toFixed(2);
    o(`    <circle cx="${x}" cy="-10" r="${r}" opacity="${op}"><animate attributeName="cy" values="-10;790" dur="${t}s" begin="-${b}s" repeatCount="indefinite"/><animate attributeName="cx" values="${x};${x + sway};${x - sway};${x}" dur="${t}s" begin="-${b}s" repeatCount="indefinite"/></circle>`);
  }
  o(`  </g>`);
  o(`  <g class="still">`);
  for (let i = 0; i < 40; i++) {
    o(`    <circle cx="${Math.round(rand() * 1240)}" cy="${Math.round(rand() * 760)}" r="${(1 + rand() * 1.8).toFixed(1)}" opacity="0.7"/>`);
  }
  o(`  </g>`);
  o(`</g>`);

  o(`<text x="1216" y="766" text-anchor="end" class="small" style="fill:#5a6390">1 minute of timetable = ${SECONDS_PER_MINUTE} second of bus. The roof lamp is Wick.</text>`);
  o(`</svg>`);
  return out.join("\n") + "\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(here, "bus-map.svg"), build());
  console.log("wrote projects/bus-map/bus-map.svg");
}
