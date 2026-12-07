// Just enough PDF reading to count pages and read each MediaBox. No packages: node:zlib for object streams.
import { inflateSync } from 'node:zlib';

const num = '(-?[\\d.]+)';
const boxRe = new RegExp(`/MediaBox\\s*\\[\\s*${num}\\s+${num}\\s+${num}\\s+${num}\\s*\\]`);

// returns { pages: [[x0, y0, width, height], ...] } in PDF points
export function readPdf(buf) {
  const text = buf.toString('latin1');
  const dicts = [];
  // plain objects
  for (const m of text.matchAll(/\d+\s+\d+\s+obj\b([\s\S]*?)endobj/g)) dicts.push(m[1]);
  // objects packed inside compressed object streams
  for (const m of text.matchAll(/\/Type\s*\/ObjStm[\s\S]*?stream\r?\n/g)) {
    const start = m.index + m[0].length, end = text.indexOf('endstream', start);
    try { dicts.push(...inflateSync(buf.subarray(start, end)).toString('latin1').split(/(?=<<\s*\/Type)/)); } catch { /* not flate: skip */ }
  }
  const box = d => { const b = d.match(boxRe); return b && b.slice(1).map(Number); };
  const tree = dicts.find(d => /\/Type\s*\/Pages\b/.test(d) && box(d));
  const inherited = tree ? box(tree) : null;
  const pages = dicts.filter(d => /\/Type\s*\/Page(?![a-zA-Z])/.test(d)).map(d => {
    const [x0, y0, x1, y1] = box(d) || inherited || [0, 0, 0, 0];
    return [x0, y0, x1 - x0, y1 - y0];
  });
  return { pages };
}
