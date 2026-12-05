// Bloop's Raid: the tasting logic. Plain functions, so Node can test them (test.mjs) and the page can use them.
// Bloop only LOOKS. Nothing here writes, uploads or deletes anything.

export const TEXTY = /\.(c|h|cc|cpp|hpp|cs|java|js|mjs|cjs|ts|tsx|jsx|css|scss|php|rs|go|swift|kt|scala|dart|sql|pl|pm|sh|bash|lua|py|rb|html?|json|md|txt|vue|svelte|ya?ml|toml|ini|cfg|xml|svg|bl)$/i;
export const SKIP = new Set(['node_modules', '.git', 'target', 'bin', 'obj', 'dist', 'build', '__pycache__', '.venv', 'venv', '.next', '.cache']);
export const MAX_BYTES = 512 * 1024; // Bloop has a small mouth
export const MAX_FILES = 4000;       // and a bedtime

// Count the semicolons in a text. Line-end ones are "crunchy", the rest (for(;;), CSS in one line...) are "chewy".
export function taste(text) {
  let total = 0, crunchy = 0, kale = 0, best = { line: 0, count: 0 };
  const lines = text.split('\n');
  lines.forEach((l, i) => {
    const n = (l.match(/;/g) || []).length;
    total += n;
    if (/;\s*$/.test(l)) crunchy++;
    if (n > best.count) best = { line: i + 1, count: n };
    if (/\bkale\b/i.test(l)) kale++;
  });
  return { total, crunchy, chewy: total - crunchy, kale, best, lines: lines.length };
}

export const ext = name => (name.match(/\.([^.\/]+)$/) || [, '(none)'])[1].toLowerCase();

// Bloop's verdict on one file.
export function nibble(name, t) {
  if (t.kale) return `${name}: mentions kale. Bloop backs away slowly.`;
  if (t.total === 0) {
    if (ext(name) === 'py') return `${name}: Python. Famously semicolon-free. Cruel.`;
    return `${name}: nothing. not one crumb.`;
  }
  if (t.best.count >= 5) return `${name}: line ${t.best.line} has ${t.best.count} semicolons. A BUFFET.`;
  if (t.total > 200) return `${name}: ${t.total} semicolons. Bloop needs a lie-down.`;
  if (t.crunchy / t.total > 0.9) return `${name}: ${t.total}, nearly all crunchy. chef's kiss.`;
  return `${name}: ${t.total} semicolons, ${t.chewy} of them chewy.`;
}

// Fold the per-file tastings into one raid report.
export function report(files) {
  const byExt = {};
  let total = 0, kaleFiles = 0, empty = 0, top = null;
  for (const f of files) {
    total += f.t.total;
    if (f.t.kale) kaleFiles++;
    if (!f.t.total) empty++;
    if (!f.t.kale && (!top || f.t.total > top.t.total)) top = f;
    const e = ext(f.name);
    byExt[e] = (byExt[e] || 0) + f.t.total;
  }
  const kinds = Object.entries(byExt).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return { files: files.length, total, kaleFiles, empty, top, kinds, mood: mood(total, files.length, kaleFiles) };
}

export function mood(total, files, kaleFiles) {
  if (!files) return ['(o_o )', 'an empty folder. Bloop checks under the rug. nothing.'];
  if (kaleFiles && kaleFiles >= files / 2) return ['(>_<)', 'this folder is mostly kale. betrayal.'];
  if (total === 0) return ['(-_-")', 'not one semicolon. is this a Python house?'];
  if (total < 50) return ['(o_o )', 'a light snack. Bloop is still peckish.'];
  if (total < 1000) return ['(^w^)', 'a proper meal. Bloop pats its tummy.'];
  if (total < 10000) return ['(^q^)~', 'a FEAST. Bloop has loosened its belt (it has no belt).'];
  return ['(x___x)', `${total.toLocaleString('en')} semicolons. Bloop has achieved a higher plane of being.`];
}
