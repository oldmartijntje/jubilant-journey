#!/usr/bin/env node
// node catalogue.mjs           →  The Catalogue. Works out every exhibit's tags from what is actually in
//                                  projects/<name>/, writes them into index.html as data-tags="…", prints a table.
// node catalogue.mjs --check   →  exits 1 if index.html is out of date (for the night guard).
// node catalogue.mjs --list    →  also lists every exhibit with its tags.
// Compiled by Sir Bartholomew Wigglesworth III, who has never once tagged anything by hand, and never shall.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// The order of the groups (and of the tags inside them) is the order they appear in data-tags.
export const GROUPS = {
  formats: ['html', 'js', 'typescript', 'python', 'go', 'rust', 'c', 'lua', 'awk', 'sed', 'jq', 'vim', 'shell', 'java', 'scheme', 'perl', 'php', 'sql', 'roff', 'make', 'm4', 'asm', 'fsharp', 'csharp', 'cobol', 'fortran', 'prolog', 'ruby', 'xslt', 'brainfuck', 'bloopthon', 'wasm', 'glsl', 'wgsl', 'css', 'svg', 'pdf', 'image', 'font', 'ansi', 'epub', 'lilypond', 'tcl', 'nim', 'graphviz', 'julia', 'kotlin', 'haskell', 'bqn', 'lisp', 'ocaml', 'elixir', 'zig', 'latex', 'r', 'vscode', 'audio', 'midi', 'video', 'lan', 'http', 'websocket', 'mqtt', 'fuse', 'api', 'lore', 'npm', 'minecraft', 'esphome', 'home-assistant', 'unity', 'deno', 'bun', 'userscript', 'regex', 'twine', 'mongodb', 'zmachine', 'puredata', 'json-schema', 'robots.txt', 'sitemap', 'wiki', 'textual'],
  plumbing: ['docker', 'ci/cd', 'github', 'tests'],
  kinds: ['game', 'canvas', 'web-audio', 'terminal'],
  residents: ['gerald', 'bloop', 'mittens', 'soup', 'trifle', ';'],
  makers: ['by:wick', 'by:dusty', 'by:flutter', 'by:sir-bartholomew', 'by:atlas', 'by:luna'],
};
const ORDER = Object.values(GROUPS).flat();

const EXT = { html: 'html', htm: 'html', php: 'php', mjs: 'js', js: 'js', cjs: 'js', ts: 'typescript', mts: 'typescript', py: 'python', go: 'go', rs: 'rust', c: 'c', h: 'c',
  lua: 'lua', awk: 'awk', sed: 'sed', jq: 'jq', vim: 'vim', sh: 'shell', java: 'java', scm: 'scheme', ss: 'scheme', pl: 'perl', pm: 'perl', sql: 'sql', m4: 'm4', fs: 'fsharp', fsproj: 'fsharp', cs: 'csharp', csproj: 'csharp', cbl: 'cobol', cob: 'cobol', f90: 'fortran', rb: 'ruby', f95: 'fortran', f03: 'fortran', f08: 'fortran', xsl: 'xslt', xslt: 'xslt', bf: 'brainfuck', b: 'brainfuck', bl: 'bloopthon', s: 'asm', S: 'asm', asm: 'asm', css: 'css', svg: 'svg', pdf: 'pdf', psf: 'font', bdf: 'font', ttf: 'font', otf: 'font', ly: 'lilypond', tcl: 'tcl', nim: 'nim', nimble: 'nim', jl: 'julia', kt: 'kotlin', kts: 'kotlin', hs: 'haskell', bqn: 'bqn', lisp: 'lisp', lsp: 'lisp', cl: 'lisp', ml: 'ocaml', mli: 'ocaml', ex: 'elixir', exs: 'elixir', zig: 'zig', tex: 'latex', r: 'r', R: 'r', dot: 'graphviz', gv: 'graphviz', ans: 'ansi', epub: 'epub', vsix: 'vscode', ogg: 'audio', wav: 'audio', mp3: 'audio', mid: 'midi', midi: 'midi', webm: 'video', mp4: 'video', wasm: 'wasm', frag: 'glsl', vert: 'glsl', glsl: 'glsl', wgsl: 'wgsl' };
const CODE = new Set(['js', 'php', 'typescript', 'python', 'go', 'rust', 'c', 'nim', 'lua', 'awk', 'sed', 'jq', 'vim', 'shell', 'java', 'kotlin', 'haskell', 'bqn', 'lisp', 'ocaml', 'elixir', 'zig', 'latex', 'r', 'scheme', 'perl', 'sql', 'm4', 'asm', 'fsharp', 'csharp', 'cobol', 'fortran', 'prolog', 'ruby', 'xslt', 'brainfuck', 'bloopthon', 'glsl', 'wgsl']);
const TEXT = /\.(php|html?|m?js|cjs|m?ts|py|go|rs|[ch]|lua|awk|sed|jq|vim|sh|java|kts?|hs|bqn|lisp|lsp|cl|mli?|exs?|zig|tex|[rR]|scm|ss|pl|pm|t|sql|m4|s|asm|fs|cs|cbl|cob|xsl|xslt|bf|bl|frag|vert|glsl|wgsl|css|json|ya?ml|toml|md|mod)$|(^|\/)(Dockerfile|Makefile)$/;
const SKIP_DIRS = new Set(['node_modules', 'target', '__pycache__', '.git', 'data', 'work', 'build', 'bin', 'obj']);
// A resident earns its tag when it turns up this often; Bloop is in nearly everything, so the bar is not low.
const RESIDENT_MIN = 10;
// The semicolon is mentioned in passing all over the museum. Only exhibits that are properly *about* it get ";".
const SEMICOLON_MIN = 10;

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(f));
    else if (e.isFile() && !/\.pyc$/.test(e.name)) out.push(f);
  }
  return out;
}

const count = (s, re) => (s.match(re) || []).length;

/** Is this buffer a Minecraft NBT file? (gzip 1F 8B, zlib 78 .., or raw; then 0A, a u16 name length, ..., 00) */
export function isNbt(buf) {
  try {
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
    else if (buf[0] === 0x78) buf = zlib.inflateSync(buf);
  } catch { return false; }
  return buf.length >= 4 && buf[0] === 0x0a && 3 + buf.readUInt16BE(1) < buf.length && buf[buf.length - 1] === 0x00;
}

const docentOf = articleHtml => [...articleHtml.matchAll(/class="docent">([\s\S]*?)<\/p>/g)]
  .map(m => m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ')).join(' ');
const MAKER = '(Wick|Dusty|Flutter|Sir Bartholomew|Atlas|Luna)';
const byTag = name => 'by:' + name.toLowerCase().replace('sir bartholomew', 'sir-bartholomew');

/** Who made it, from the docent line(s) of an exhibit's plaque. Returns 'by:…' or null. */
export function makerFrom(articleHtml) {
  const docent = docentOf(articleHtml);
  // "By Flutter.", "Composed by Flutter", "Opponent: Sir Bartholomew…", "Commissioned from…", "The Returning Officer is…".
  // Not "choreography: …": a choreographer is a guest, not the maker.
  const m = docent.match(/\b(?:by|from|is|opponent:|auctioneer:|examiner:|setter:|herald:|postmaster general:)\s+(Wick|Dusty|Flutter|Sir Bartholomew|Atlas|Luna)\b/i);
  return m ? 'by:' + m[1].toLowerCase().replace('sir bartholomew', 'sir-bartholomew') : null;
}

/** Every maker: the first, plus a second named right after it ("By Flutter and Sir Bartholomew Wigglesworth III."). */
export function makersFrom(articleHtml) {
  const first = makerFrom(articleHtml);
  if (!first) return [];
  const m = docentOf(articleHtml).match(new RegExp(`\\b(?:by|from)\\s+${MAKER}(?: Wigglesworth III)?\\s+(?:and|&)\\s+${MAKER}\\b`, 'i'));
  return m && byTag(m[1]) === first ? [first, byTag(m[2])] : [first];
}

/** Works out the tags of one project folder (everything except the maker, which lives on the plaque). */
export function tagProject(projectDir, name, workflows = []) {
  const files = walk(projectDir).map(f => path.relative(projectDir, f).split(path.sep).join('/'));
  const tags = new Set();
  for (const f of files) {
    let t = EXT[(f.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase()];
    // .pl is Perl or Prolog. Prolog has directives (:- ...) or clauses ending in a full stop; Perl has neither habit.
    if (t === 'perl' && /\.pl$/i.test(f) && /^:-\s|^[a-z]\w*(\(.*\))?\s*(:-|-->)/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8'))) t = 'prolog';
    if (t) tags.add(t);
    if (/(^|\/)man[1-9]\/[^/]+\.[1-9]$/.test(f)) tags.add('roff');  // man pages: man1/gerald.1
    if (/(^|\/)(GNU)?[Mm]akefile$/.test(f) && /^[a-z][\w.-]*:/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8'))) tags.add('make');
  }
  const text = files.filter(f => TEXT.test(f)).map(f => fs.readFileSync(path.join(projectDir, f), 'utf8')).join('\n');
  const code = files.filter(f => TEXT.test(f) && !/\.md$/.test(f)).map(f => fs.readFileSync(path.join(projectDir, f), 'utf8')).join('\n');
  const lower = text.toLowerCase();
  // image: a picture drawn with ImageMagick (a raster image in the folder, and a magick command in the code that draws it).
  if (files.some(f => /\.(png|jpe?g|gif|webp)$/i.test(f)) && /\bmagick\b/.test(code)) tags.add('image');
  // lan: it talks over a network socket of its own (Python's socket module, Node's net or dgram), loopback or LAN.
  if (/\bsocket\.socket\(|\bsocketserver\b|\bsocket\.create_(connection|server)\(|['"]node:(net|dgram)['"]|require\(\s*['"](net|dgram)['"]\s*\)/.test(code)) tags.add('lan');
  // http: it serves or speaks HTTP itself (Python's http.server or http.client, Node's http/https, Go's net/http), not counting the tests' own little servers.
  const shipped = files.filter(f => TEXT.test(f) && !/\.md$/.test(f) && !/(^|\/)(tests?\/|test_[^/]*$|[^/]*[._]test\.[a-z]+$|test\.[a-z]+$)/.test(f)).map(f => fs.readFileSync(path.join(projectDir, f), 'utf8')).join('\n');
  if (/^\s*(from|import)\s+http\.(server|client)\b|['"]node:https?['"]|require\(\s*['"]https?['"]\s*\)|"net\/http"/m.test(shipped)) tags.add('http');
  // websocket: it speaks WebSocket itself: a server that does the RFC 6455 handshake by hand (the RFC's GUID, in the code
  // that ships), or a page (.html, or a .js beside it) that opens the browser's own. A README about WebSockets is not,
  // and nor is a Node script borrowing one to drive chromium over DevTools.
  const pageCode = files.filter(f => /\.(html?|js)$/.test(f) && !/(^|\/)(tests?\/|test_[^/]*$|[^/]*[._]test\.[a-z]+$|test\.[a-z]+$)/.test(f)).map(f => fs.readFileSync(path.join(projectDir, f), 'utf8')).join('\n');
  if (/258EAFA5-E914-47DA-95CA-C5AB0DC85B11/.test(shipped) || /\bnew WebSocket\(/.test(pageCode)) tags.add('websocket');
  // mqtt: it speaks MQTT (a CONNECT's protocol name written out by hand, or an MQTT library), not just mentions it.
  if (/\\x00\\x04MQTT|^\s*(?:import|from)\s+paho\.mqtt\b|require\(\s*['"]mqtt['"]\s*\)|^\s*import\s.*\sfrom\s+['"]mqtt['"]/m.test(code)) tags.add('mqtt');
  // fuse: it mounts a filesystem of its own through /dev/fuse: the FUSE kernel protocol spoken by hand (fusermount3
  // handed the /dev/fuse descriptor over _FUSE_COMMFD, in the code that ships), or a FUSE library. Prose is not.
  if (/_FUSE_COMMFD/.test(shipped) || /^\s*(?:import|from)\s+(?:fuse|pyfuse3|llfuse)\b|#include\s*[<"](?:fuse3?\/)?fuse(?:_lowlevel)?\.h[>"]/m.test(shipped)) tags.add('fuse');
  // npm: a package of its own: a package.json at the top of the folder that exports a module or a command (bin).
  if (files.includes('package.json')) {
    let pkg = null;
    try { pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8')); } catch { /* not a package */ }
    if (pkg && typeof pkg.name === 'string' && (pkg.exports || pkg.bin)) tags.add('npm');
  }

  // lore: a lore/ folder of markdown chapters, the museum's own history written down (a medium, not a README).
  if (files.some(f => /(^|\/)lore\/[^/]+\.md$/.test(f))) tags.add('lore');
  // wiki: a Markdown wiki, where choosing which link to follow is the point: ten or more .md pages (READMEs not
  // counted) that each link by a relative path to another page in the folder that is really there, and at least
  // three of them offering a choice of three or more such pages. Chapters with a previous and a next are a book.
  const mdPages = files.filter(f => /\.md$/i.test(f) && !/(^|\/)README\.md$/i.test(f));
  const mdLinks = f => new Set([...fs.readFileSync(path.join(projectDir, f), 'utf8').matchAll(/\]\(\s*<?([^)\s>#?:]+\.md)(?:[#?][^)\s>]*)?>?\s*\)/gi)]
    .map(m => path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])))
    .filter(t => t !== f && mdPages.includes(t)));
  const fanOut = mdPages.map(f => mdLinks(f).size);
  if (fanOut.filter(n => n >= 1).length >= 10 && fanOut.filter(n => n >= 3).length >= 3) tags.add('wiki');

  // minecraft: a datapack or resource pack (a pack.mcmeta anywhere in the folder), or a save in NBT:
  // a .dat (level.dat, playerdata/<uuid>.dat) that unpacks (gzip, zlib or raw) to a named root Compound ending in End.
  if (files.some(f => /(^|\/)pack\.mcmeta$/.test(f)) || files.some(f => /\.dat$/i.test(f) && isNbt(fs.readFileSync(path.join(projectDir, f))))) tags.add('minecraft');

  // esphome: a device config for ESPHome (a YAML file with a top-level esphome: and a chip key such as esp32:).
  // home-assistant: a Home Assistant config (a YAML file with a top-level homeassistant: block).
  const yamls = files.filter(f => /\.ya?ml$/i.test(f)).map(f => fs.readFileSync(path.join(projectDir, f), 'utf8'));
  if (yamls.some(y => /^esphome:/m.test(y) && /^(esp32|esp8266|rp2040|bk72xx|rtl87xx|ln882x|host):/m.test(y))) tags.add('esphome');
  if (yamls.some(y => /^homeassistant:/m.test(y))) tags.add('home-assistant');

  // unity: a Unity project (ProjectSettings/ProjectVersion.txt with an editor version, and a scene in Unity's YAML).
  const unityVersion = files.find(f => /(^|\/)ProjectSettings\/ProjectVersion\.txt$/.test(f));
  if (unityVersion && /^m_EditorVersion:/m.test(fs.readFileSync(path.join(projectDir, unityVersion), 'utf8'))
    && files.some(f => /\.unity$/.test(f) && /^%TAG !u! tag:unity3d\.com,2011:/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('unity');

  // deno / bun: written for that runtime (it calls Deno.* or Bun.*, imports bun:*, or has the runtime's own config).
  // A script that runs in both, and says so in its code, gets both.
  if (/\bDeno\.[a-z]\w*/.test(code) || files.some(f => /(^|\/)deno\.jsonc?$/.test(f))) tags.add('deno');
  if (/\bBun\.[a-z]\w*|["'`]bun:[a-z]+["'`]/.test(code) || files.some(f => /(^|\/)(bunfig\.toml|bun\.lockb?)$/.test(f))) tags.add('bun');

  // userscript: a browser userscript (Tampermonkey and friends): a .user.js that opens with a // ==UserScript== header.
  if (files.some(f => /\.user\.js$/.test(f) && /^\s*\/\/ ==UserScript==\s*$/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('userscript');

  // regex: a program whose logic is a file of regular-expression rewrite rules (a .regex file of PATTERN ⟶ REPLACEMENT lines).
  if (files.some(f => /\.regex$/.test(f) && /^.+ ⟶ .*$/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('regex');

  // twine: an interactive story for Twine 2: Twee 3 source (a .twee/.tw file with a :: StoryData passage),
  // or a published story (an .html file with a <tw-storydata> holding <tw-passagedata> passages).
  if (files.some(f => /\.(twee|tw)$/.test(f) && /^:: ?StoryData\b/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))
    || files.some(f => /\.html?$/.test(f) && /<tw-storydata\b[\s\S]*<tw-passagedata\b/.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('twine');

  // zmachine: an Infocom-style story file (.z1 to .z8, .dat or .zblorb aside): byte 0 is the version, 1 to 8,
  // and the header's file length (scaled by version) is the file's own size. A file merely named .z3 is not.
  const zScale = v => (v <= 3 ? 2 : v <= 5 ? 4 : 8);
  if (files.some(f => {
    if (!/\.z[1-8]$/i.test(f)) return false;
    const b = fs.readFileSync(path.join(projectDir, f));
    return b.length >= 64 && b[0] >= 1 && b[0] <= 8 && ((b[0x1A] << 8) | b[0x1B]) * zScale(b[0]) === b.length;
  })) tags.add('zmachine');

  // mongodb: it talks to MongoDB itself: a mongosh script (db.getSiblingDB(…), db.getCollection(…)) or a driver
  // (pymongo, the mongodb npm package). Saying the word in a README is not enough.
  if (/\bdb\.(getSiblingDB|getCollection)\(|^\s*(?:from\s+pymongo\b|import\s+pymongo\b)|require\(\s*['"]mongodb['"]\s*\)|from\s+['"]mongodb['"]/m.test(code)) tags.add('mongodb');

  // json-schema: a JSON Schema of its own: a .json file whose top-level "$schema" names a json-schema.org draft.
  // A link to json-schema.org in a README, or another kind of "$schema" (an editor's settings file), is not enough.
  if (files.some(f => /\.json$/.test(f) && /^\{\s*"\$schema"\s*:\s*"https?:\/\/json-schema\.org\/(draft|schema)/.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('json-schema');

  // puredata: a Pure Data patch: a .pd file that opens with '#N canvas' and puts boxes on it (#X obj / #X msg).
  // Mentioning Pd in a README, or some other .pd file (a notes.pd of prose), is not enough.
  if (files.some(f => /\.pd$/.test(f) && /^#N canvas -?\d+ -?\d+ \d+ \d+( \d+)?;/.test(fs.readFileSync(path.join(projectDir, f), 'utf8'))
      && /^#X (obj|msg) -?\d+ -?\d+ /m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('puredata');

  // textual: a Textual app (the Python TUI framework): a .py file that imports textual. Saying "Textual" in a
  // README, or a plain module about a textual matter, is not enough.
  if (files.some(f => /\.py$/.test(f) && /^\s*(?:from\s+textual(?:\.[\w.]+)?\s+import\b|import\s+textual\b)/m.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('textual');

  // robots.txt: a robots.txt of its own (the Robots Exclusion Protocol, RFC 9309): a file called robots.txt
  // with a User-agent line and, under it, an Allow or Disallow rule. A README that explains robots.txt is not one.
  if (files.some(f => /(^|\/)robots\.txt$/i.test(f) && /^user-agent:[^\n]*\n(?:[ \t]*(?:#[^\n]*|user-agent:[^\n]*)\n)*[ \t]*(?:allow|disallow):/im.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('robots.txt');

  // sitemap: a sitemap of its own: an .xml whose root is a sitemaps.org 0.9 <urlset> or <sitemapindex>, with a <loc>.
  // A link to sitemaps.org, or some other XML, is not one.
  if (files.some(f => /\.xml$/i.test(f) && /<(urlset|sitemapindex)\b[^>]*\bxmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"[^>]*>[\s\S]*?<loc>/.test(fs.readFileSync(path.join(projectDir, f), 'utf8')))) tags.add('sitemap');

  // api: it USES someone else's API (GitHub's REST API through the signed-in gh command), not just serves one.
  if (/(^|[^\w-])gh api\b|["'`]gh["'`]\s*,\s*["'`]api["'`]/.test(code)) tags.add('api');

  // plumbing
  if (files.some(f => /(^|\/)(Dockerfile|(docker-)?compose\.ya?ml)$/.test(f))) tags.add('docker');
  const inWorkflow = workflows.some(w => w.includes(`projects/${name}/`) || w.includes(`projects/${name}'`) || w.includes(`projects/${name}\n`));
  if (inWorkflow) tags.add('ci/cd');
  if (inWorkflow || /GITHUB_[A-Z_]+|api\.github\.com|ghcr\.io/.test(code)) tags.add('github');
  // tests: a tests/ folder, test_*.py, *.test.js, FooTest.java, Perl's t/*.t for prove, Rust's #[test], Zig's test "…" {}.
  if (files.some(f => /(^|\/)(tests?\/|test_[^/]*$|[^/]*[._]test\.[a-z]+$|test\.[a-z]+$|[^/]*Test\.java$|t\/[^/]+\.t$)/.test(f)) || /#\[test\]/.test(code) || /^test\s+"[^"\n]*"\s*\{/m.test(code)) tags.add('tests');

  // kinds
  const canvas = /getContext\(\s*['"](2d|webgl2?)['"]/.test(code);
  if (canvas) tags.add('canvas');
  if (/AudioContext/.test(code)) tags.add('web-audio');
  const hasHtml = tags.has('html');
  if ((!hasHtml && [...tags].some(t => CODE.has(t))) || /setRawMode|import curses|curses\.wrapper/.test(code)) tags.add('terminal');
  // game: two or more clues out of four. The README's opening says what it is; the code says whether it keeps score.
  const readme = files.find(f => /^readme\.md$/i.test(f));
  const intro = readme ? fs.readFileSync(path.join(projectDir, readme), 'utf8').slice(0, 700) : '';
  const clues = [
    /\b(game|puzzle|text adventure|arcade|pinball|race|bowling|crossword|jigsaw|draughts|claw machine)\b/i.test(intro) ? 2 : 0,
    /\bYou are (an?|the|one)\b/.test(intro) ? 1 : 0,
    count(code, /\b(score|lives|hi-?score|high-?score)\s*(\+\+|--|[+-]=|=\s*\w)/gi) >= 3 ? 1 : 0,
    canvas && /requestAnimationFrame/.test(code) && /Arrow(Left|Right|Up|Down)/.test(code) ? 1 : 0,
    /game over|high score|you win|you lose/i.test(code) ? 1 : 0,
  ];
  if (clues.reduce((a, b) => a + b, 0) >= 2) tags.add('game');

  // residents, and the semicolon
  for (const r of ['gerald', 'bloop', 'mittens', 'soup', 'trifle']) if (count(lower, new RegExp(`\\b${r}\\b`, 'g')) >= RESIDENT_MIN) tags.add(r);
  if (name.includes('semicolon') || count(lower, /semicolon/g) >= SEMICOLON_MIN) tags.add(';');
  return tags;
}

const sortTags = tags => [...tags].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Returns { html, exhibits: [{ name, tags }] } without touching the disk. */
export function catalogue(root) {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const wfDir = path.join(root, '.github/workflows');
  const workflows = fs.existsSync(wfDir) ? fs.readdirSync(wfDir).filter(f => /\.ya?ml$/.test(f)).map(f => fs.readFileSync(path.join(wfDir, f), 'utf8')) : [];
  const exhibits = [];
  let html = page.replace(/<article class="exhibit"[^>]*>([\s\S]*?)<\/article>/g, (whole, inner) => {
    const name = (inner.match(/<h2>([^<]+)<\/h2>/) || [])[1];
    const dir = name && path.join(root, 'projects', name);
    if (!name || !fs.existsSync(dir)) return whole;
    const tags = tagProject(dir, name, workflows);
    for (const maker of makersFrom(inner)) tags.add(maker);
    const list = sortTags(tags);
    exhibits.push({ name, tags: list });
    return `<article class="exhibit" data-tags="${attr(list.join(' '))}">${inner}</article>`;
  });
  const data = `<!-- catalogue:start -->\n<script type="application/json" id="catalogue-groups">${JSON.stringify(GROUPS)}</script>\n<!-- catalogue:end -->`;
  html = /<!-- catalogue:start -->[\s\S]*?<!-- catalogue:end -->/.test(html)
    ? html.replace(/<!-- catalogue:start -->[\s\S]*?<!-- catalogue:end -->/, () => data)
    : html.replace(/<main>/, () => data + '\n<main>');
  return { html, exhibits };
}

export function tally(exhibits) {
  const counts = new Map();
  for (const e of exhibits) for (const t of e.tags) counts.set(t, (counts.get(t) || 0) + 1);
  return counts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(root, 'index.html');
  const { html, exhibits } = catalogue(root);
  const stale = html !== fs.readFileSync(file, 'utf8');
  if (process.argv.includes('--check')) {
    console.log(stale ? '📚 The Catalogue is out of date. Run: node catalogue.mjs' : '📚 The Catalogue is in order.');
    process.exit(stale ? 1 : 0);
  }
  if (stale) fs.writeFileSync(file, html);
  const counts = tally(exhibits);
  console.log(`\n📚 THE CATALOGUE  (${exhibits.length} exhibits${stale ? ', index.html updated' : ', nothing to change'})\n`);
  for (const [group, tags] of Object.entries(GROUPS)) {
    const row = tags.filter(t => counts.has(t)).sort((a, b) => counts.get(b) - counts.get(a)).map(t => `${t} ${counts.get(t)}`);
    console.log(`  ${group.padEnd(10)} ${row.join(' · ')}`);
  }
  if (process.argv.includes('--list')) {
    console.log('');
    for (const e of exhibits) console.log(`  ${e.name.padEnd(20)} ${e.tags.join(' ')}`);
  }
  const bare = exhibits.filter(e => !e.tags.some(t => t.startsWith('by:'))).map(e => e.name);
  console.log(`\n  ${bare.length} exhibits have no known maker: ${bare.join(', ') || 'none'}. The provenance is "the museum".\n`);
}
