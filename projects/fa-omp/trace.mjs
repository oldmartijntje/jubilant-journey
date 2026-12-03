// Needs: npm i potrace  (and ImageMagick). Input must be white glyphs on black.
// node trace.mjs <binary.png (white glyphs on black)> <groups.json> <outDir>
// groups.json: [{name, ids:[ccId...]}, ...]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
const potrace = createRequire(import.meta.url)("potrace");

const [bin, groupsFile, outDir] = process.argv.slice(2);
const groups = JSON.parse(readFileSync(groupsFile, "utf8"));
mkdirSync(outDir, { recursive: true });
const work = join(process.argv[1], "..", "work");
mkdirSync(work, { recursive: true });

// component table: id -> bbox
const cc = execFileSync("magick", [bin, "-define", "connected-components:verbose=true",
  "-define", "connected-components:area-threshold=20", "-connected-components", "8", "null:"]).toString();
const box = {};
for (const m of cc.matchAll(/^\s*(\d+): (\d+)x(\d+)\+(\d+)\+(\d+)/gm))
  box[m[1]] = { w: +m[2], h: +m[3], x: +m[4], y: +m[5] };

const bboxOf = (ids) => {
  const bs = ids.map((i) => box[i]);
  const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
};
const S = Math.ceil(Math.max(...groups.map((g) => { const b = bboxOf(g.ids); return Math.max(b.w, b.h); })) * 1.08);

const trace = (file) => new Promise((res, rej) =>
  potrace.trace(file, { threshold: 128, turdSize: 30, optTolerance: 0.3, color: "#000" },
    (e, svg) => (e ? rej(e) : res(svg))));

for (const g of groups) {
  const b = bboxOf(g.ids);
  const png = join(work, g.name + ".png");
  execFileSync("magick", [bin,
    "-crop", `${b.w}x${b.h}+${b.x0}+${b.y0}`, "+repage",
    "-background", "black", "-gravity", "center", "-extent", `${S}x${S}`,
    "-threshold", "50%", "-negate", png]);
  const svg = await trace(png);
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(" ");
  writeFileSync(join(outDir, g.name + ".svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><path fill-rule="evenodd" d="${d}"/></svg>\n`);
  console.log(g.name, `${b.w}x${b.h}`, "→", d.length, "chars");
}
