#!/usr/bin/env node
// sigh-lint: finds no errors, ever. Read-only: only readFileSync/statSync/readdirSync are used.
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, extname, basename, relative } from 'node:path';

const args = process.argv.slice(2);
const opt = { max: Infinity, mood: 'tired', paths: [] };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--max-sighs') opt.max = Number(args[++i]);
  else if (args[i] === '--mood') opt.mood = args[++i];
  else opt.paths.push(args[i]);
}
if (!['tired', 'dramatic', 'british', 'kind'].includes(opt.mood)) {
  console.log(`Unknown mood "${opt.mood}". Fine. Be mysterious.`); opt.mood = 'tired';
}
const SKIP = new Set(['.svg', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.pdf', '.woff', '.woff2', '.zip', '.mp3', '.mp4']);
const JS = new Set(['.js', '.mjs', '.cjs', '.ts', '.jsx', '.tsx']);
const SEV = opt.mood === 'kind' ? ['lovely', 'wonderful', '*strained smile*'] : ['meh', 'hmm', '*deep sigh*'];
const KIND = { // kind mood: strained compliments (rules without one fall back to a generic nicety)
  'long-line': ['What a generous line! So much... content. I love that for you. *sigh*\u2014sorry, allergies.'],
  'later-maybe': ['A plan for the future! Optimism is so brave.'],
  'console-log': ['You\'re keeping the terminal company. That\'s so thoughtful.'],
  'var-again': ['`var`! So... vintage. Some people just love the classics.'],
  'single-letter': ['Such a concise name! Brevity is a gift. To someone.'],
  'nested-ternary': ['A ternary in a ternary! You really believe in us all.'],
  'magic-number': ['A number with no explanation! I love a little mystery.'],
  'trailing-space': ['Extra space at the end! So generous. Really.'],
  'no-final-newline': ['No newline at the end! Wonderfully... open-ended.'],
  'long-function': ['What a journey this function is! I\'m still on it. Happily.'],
  'dead-code': ['You kept the old code! Sentimental. That\'s so sweet.'],
};
const kindMsg = (rule, h) => { const v = KIND[rule] || ['This is... really something. *sigh*\u2014I mean wow!']; return v[(h >>> 3) % v.length]; };

const M = { // rule -> messages (3 variants each)
  'long-line': ['*sigh* ...it\'s fine. I have a wide monitor. Some of us don\'t.', 'That line goes on. And on. Like my disappointment.', 'Have you heard of the enter key? It\'s lovely.'],
  'later-maybe': ['oh, we\'re doing it \'later\'. sure.', 'A TODO. How hopeful. I\'ll wait. I\'m good at that.', 'FIXME, you say. Fix me too, while you\'re at it.'],
  'var-again': ['`var`. In this economy?', 'Oh. `var`. Did you time travel from 2014?', 'I see `var`. I\'m not saying anything. I\'m just sighing.'],
  'single-letter': ['A one-letter name. Mysterious. Unhelpful. Very you.', 'Was typing the second letter really that hard?', 'x? y? i? Who are these people?'],
  'console-log': ['console.log. Debugging by vibes, I see.', 'Ah, the classic. Ship it with the log in. I\'ll read it. I read everything.', 'Somebody\'s still talking to the terminal.'],
  'nested-ternary': ['A ternary inside a ternary. Inception, but worse.', 'Question mark, question mark. I have questions too.', 'Truly, a puzzle box. No one asked for a puzzle box.'],
  'magic-number': ['42? 69? 420? A bold choice. Unexplained, but bold.', 'A magic number. Where does it come from? Nobody knows. Nobody asks.', 'Naming a constant is free, you know.'],
  'trailing-space': ['Trailing whitespace. Invisible. Like my enthusiasm.', 'There are spaces here. At the end. Doing nothing. Relatable.', 'I can see them. The spaces. I can always see them.'],
  'no-final-newline': ['No newline at EOF. The file just... stops. Like a conversation I\'m in.', 'It ends without a newline. Abrupt. Rude, even.', 'POSIX called. It\'s hurt.'],
  'long-function': ['This function is long. I got tired reading it. Twice.', 'Is this a function or a novella?', 'It just keeps going. So many lines. So little hope.'],
  'dead-code': ['Commented-out code. We\'re keeping it "just in case". We never do.', 'The code is dead. It has a nice comment-shaped coffin.', 'Git remembers everything, you know. You can delete it.'],
  'important': ['!important. Specificity wars again. I\'m tired.', 'Shouting in CSS. Very effective. For about a week.', 'Ah, !important. The "I give up" of stylesheets.'],
  'just-do-it': ['"just". Nothing is ever "just". Ask anyone.', 'The word "just" is doing a lot of heavy lifting here.', '"Just." Sure. Just like that. Easily.'],
  'shouty-readme': ['An exclamation mark in a README. So... enthusiastic.', 'Exclamation marks! In docs! I need to lie down.', 'We\'re excited. Great. I\'ll be excited later. Maybe.'],
};
const MOODS = {
  tired: s => s,
  dramatic: s => `${s.replace(/\.$/, '')}... *clutches pearls* The audacity.`,
  kind: s => s,
  british: s => `${s} Not to worry. It's absolutely fine. Lovely.`,
};
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function lint(file, text) {
  const out = [], ext = extname(file).toLowerCase(), base = basename(file);
  const isJs = JS.has(ext), isCss = ext === '.css', isMd = ext === '.md', isPy = ext === '.py';
  const code = isJs || isCss || isPy || ext === '.html';
  const lines = text.split('\n');
  const add = (n, col, rule) => {
    const h = hash(`${file}:${n}:${rule}`);
    out.push({ line: n, col, rule, sev: SEV[h % 3], msg: opt.mood === 'kind' ? kindMsg(rule, h) : MOODS[opt.mood](M[rule][(h >>> 3) % 3]) });
  };
  let longs = 0;
  lines.forEach((l, i) => {
    const n = i + 1, trimmed = l.trim();
    const isComment = /^(\/\/|\/\*|\*|#|<!--)/.test(trimmed);
    if (l.length > 100 && ++longs <= 3) add(n, 101, 'long-line');
    if (/\b(TODO|FIXME)\b/.test(l)) add(n, l.search(/TODO|FIXME/) + 1, 'later-maybe');
    if (isJs && /^\s*var\s/.test(l)) add(n, l.indexOf('var') + 1, 'var-again');
    if (isJs) {
      const m = /\b(?:const|let|var)\s+([a-zA-Z])\b/.exec(l); if (m) add(n, m.index + 1, 'single-letter');
      if (/\bconsole\.log\(/.test(l) && !isComment) add(n, l.indexOf('console.log') + 1, 'console-log');
      if (!isComment && /\?[^:?]*\?[^:]*:[^:]*:/.test(l.replace(/\?\.|\?\?|'[^']*'|"[^"]*"|`[^`]*`/g, ''))) add(n, l.indexOf('?') + 1, 'nested-ternary');
    }
    if (code) { const m = /\b(42|69|420)\b/.exec(l); if (m && !isComment) add(n, m.index + 1, 'magic-number'); }
    if (/[ \t]+$/.test(l)) add(n, l.replace(/\s+$/, '').length + 1, 'trailing-space');
    if (isCss && /!important/.test(l)) add(n, l.indexOf('!important') + 1, 'important');
    if ((isMd || (code && (isComment || /\/\/|\/\*/.test(l)))) && /\bjust\b/i.test(l)) add(n, l.search(/\bjust\b/i) + 1, 'just-do-it');
    if (/^readme/i.test(base) && /!/.test(l) && !/^\s*(```|!\[)/.test(l) && !/!\[/.test(l)) add(n, l.indexOf('!') + 1, 'shouty-readme');
    if (/^(\/\/|#)\s*(const|let|var|if|for|while|return|import|def|function|console\.)\b.*[;{}()]\s*$/.test(trimmed) && (isJs || isPy || isCss)) add(n, l.indexOf(trimmed) + 1, 'dead-code');
  });
  if (longs > 3) out.push({ line: lines.length, col: 1, rule: 'long-line', sev: SEV[2],
    msg: opt.mood === 'kind' ? `...and ${longs - 3} more generous lines! I counted every one. Lovingly.` : MOODS[opt.mood](`...and ${longs - 3} more long lines. I stopped counting. (I did not stop counting. It was ${longs - 3}.)`) });
  if (text.length && !text.endsWith('\n')) add(lines.length, (lines.at(-1) || '').length + 1, 'no-final-newline');
  if (isJs) { // brace-count functions
    for (let i = 0; i < lines.length; i++) {
      if (!/(\bfunction\b.*\{\s*$|=>\s*\{\s*$)/.test(lines[i])) continue;
      let depth = 0, j = i;
      for (; j < lines.length; j++) {
        const s = lines[j].replace(/'[^']*'|"[^"]*"|`[^`]*`|\/\/.*$/g, '');
        depth += (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;
        if (depth <= 0) break;
      }
      if (j - i + 1 > 40) add(i + 1, 1, 'long-function');
    }
  }
  return out.sort((a, b) => a.line - b.line || a.col - b.col);
}

function expand(p) {
  const st = statSync(p);
  if (!st.isDirectory()) return [p];
  return readdirSync(p).filter(f => f !== 'node_modules' && f !== '.git').flatMap(f => expand(join(p, f)));
}
let files;
if (opt.paths.length) files = opt.paths.flatMap(expand);
else {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean).map(f => join(root, f));
}
let total = 0, shown = 0, scanned = 0;
const perRule = {};
for (const f of files) {
  let st; try { st = statSync(f); } catch { continue; }
  if (SKIP.has(extname(f).toLowerCase()) || st.size > 200 * 1024 || !st.isFile()) continue;
  const buf = readFileSync(f);
  if (buf.includes(0)) continue; // binary
  scanned++;
  const res = lint(f, buf.toString('utf8'));
  total += res.length;
  res.forEach(r => perRule[r.rule] = (perRule[r.rule] || 0) + 1);
  const room = opt.max - shown; if (room <= 0 || !res.length) continue;
  const part = res.slice(0, room); shown += part.length;
  console.log(`\n${relative(process.cwd(), f)}`);
  for (const r of part) console.log(`  ${r.line}:${r.col}  ${r.sev.padEnd(11)}  ${r.msg}  sigh/${r.rule}`);
}
if (shown < total) console.log(`\n...and ${total - shown} more sighs. I got tired of listing them (--max-sighs ${opt.max}).`);
const tail = { tired: 'I\'m not mad. I\'m just disappointed.', dramatic: 'I am not angry. I am DEVASTATED.', british: 'Not to worry. It\'s absolutely fine. Lovely.', kind: 'I\'m so proud of you. (I\'m trying.)' }[opt.mood];
const noun = opt.mood === 'kind' ? 'compliments' : 'sighs';
console.log(`\n${total} ${noun} across ${scanned} files.`);
console.log(`0 errors, 0 warnings, ${total} ${noun}. ${tail}`);
console.log('(Exit code 0. I would never block your merge. I\'ll just remember.)');
process.exitCode = 0;
