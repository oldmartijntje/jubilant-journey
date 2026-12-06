#!/usr/bin/env node
// The Steward inspects the Royal Banquet. No dependencies.
//   node projects/royal-banquet/test/banquet.test.mjs
//   SHOTS=1 node projects/royal-banquet/test/banquet.test.mjs     (also saves screenshots in test/.shots/)
// Part I reads the files: how much JavaScript is there (none, please), and is every feature on the table?
// Part II drives headless Chromium (ALWAYS --mute-audio) over the DevTools protocol, from file://.
// The page itself runs no JavaScript; only the Steward pokes it from outside.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const SHOTS = process.env.SHOTS ? path.join(HERE, '.shots') : null;
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  SERVED ' : '  SPILT  '} ${name}${detail ? `  (${detail})` : ''}`);
};

console.log('\nThe Steward inspects the Royal Banquet');

/* ================================================================ I. the static inspection */
console.log('\nI. Before the doors open: the files');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'banquet.css'), 'utf8');
{
  const servedFiles = fs.readdirSync(ROOT, {recursive: true}).filter(f => !f.startsWith('test'));
  const jsFiles = servedFiles.filter(f => /\.(m?js|cjs|ts|wasm)$/i.test(f));
  const jsBytes = jsFiles.reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);
  const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const tags = [...noComments.matchAll(/<[a-zA-Z][^>]*>/g)].map(m => m[0]);
  const handlers = tags.filter(t => /\son[a-z]+\s*=/i.test(t));
  const inlineScript = (noComments.match(/<script\b[\s\S]*?<\/script>/gi) || []).join('').length;
  console.log(`    JavaScript served with the banquet: ${jsFiles.length} files, ${jsBytes} bytes; ${inlineScript} bytes inline; ${handlers.length} on…= handlers`);
  check('no JavaScript files are served (outside test/)', jsFiles.length === 0 && jsBytes === 0, jsFiles.join(', '));
  check('no <script> element', !/<script\b/i.test(noComments));
  check('no on…= event handler attributes', handlers.length === 0, handlers.join(' '));
  check('no javascript: URLs, no CSS expression()', !/javascript:/i.test(html + css) && !/expression\(/i.test(css));
  check('no PaymentRequest anywhere', !/PaymentRequest/.test(html + css));
  check('no external requests (the hall is self-contained)', !/(src|href)="(https?:)?\/\//.test(html) && !/@import|url\(\s*["']?https?:/.test(css));

  const features = {
    'anchor-name': /anchor-name:\s*--chair/, 'position-anchor': /position-anchor:/, 'anchor()': /\banchor\((left|right|top|bottom|center)\)/,
    'position-area': /position-area:/, 'position-try-fallbacks': /position-try-fallbacks:\s*flip-inline/, 'anchor-scope': /anchor-scope:\s*--chair/,
    '@scope': /@scope \(\.seat--gerald\) to \(\.bubble\)/, '@container style()': /@container style\(--row: 3\)/,
    'CSS nesting': /&:focus-visible|&::after/, ':has()': /:has\(\.seat--bloop/, 'subgrid': /grid-template-columns:\s*subgrid/,
    'text-wrap: balance': /text-wrap:\s*balance/, 'text-wrap: pretty': /text-wrap:\s*pretty/, 'field-sizing: content': /field-sizing:\s*content/,
    '@property': /@property --flicker/, 'light-dark()': /light-dark\(/, 'color-scheme': /color-scheme:\s*light dark/,
    '@starting-style': /@starting-style/, 'allow-discrete': /allow-discrete/,
    '@supports fallbacks': /@supports not \(anchor-name[\s\S]*@supports not selector\(:has[\s\S]*@supports not \(field-sizing/,
  };
  const missing = Object.entries(features).filter(([, re]) => !re.test(css)).map(([k]) => k);
  check(`the stylesheet uses all ${Object.keys(features).length} features on the menu`, missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : '');
  const courses = html.match(/<details name="course"/g) || [];
  check('three exclusive courses: <details name="course">', courses.length === 3 && /Soup <em>\(banned\)/.test(html) && /Semicolons <em>\(Bloop only\)/.test(html) && /Trifle<\/summary>/.test(html));
  const fn = html.slice(html.indexOf('<footer class="footnote"'));
  const fnMissing = ['anchor-name', '@scope', ':has()', 'subgrid', 'text-wrap: balance', 'field-sizing: content', '@property', 'light-dark()', 'color-scheme', '@starting-style', 'details name="course"', 'nesting']
    .filter(f => !fn.includes(f.replace(/"/g, '"').replace('details name="course"', '&lt;details name="course"&gt;')));
  check('the footnote lists each feature, and what an older browser shows instead', fnMissing.length === 0 && /If your browser lacks it/.test(fn), fnMissing.join(', '));
}

/* ================================================================ II. headless chromium */
// The profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
async function launch() {
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('chromium did not open a DevTools port')), 15000);
    chrome.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); res(m[1]); }
    });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.addEventListener('open', r, {once: true}));
  let seq = 0;
  const pending = new Map(), listeners = [];
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const {res, rej} = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) listeners.forEach(l => l(msg));
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, {res, rej});
    ws.send(JSON.stringify({id, method, params, sessionId}));
  });
  const problems = [];

  async function newPage(width = 1200, height = 1000) {
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
    const S = (m, p) => send(m, p, sessionId);
    listeners.push(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`${msg.params.entry.source}: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
    });
    await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable');
    const size = (w, h) => S('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false});
    await size(width, height);
    const evaluate = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const goto = async url => {
      await S('Page.navigate', {url});
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { if (await evaluate(`document.readyState === 'complete'`)) { await sleep(150); return true; } } catch { /* loading */ }
      }
      return false;
    };
    const click = async sel => {
      const [x, y] = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'});
        const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      await sleep(60);
    };
    const hover = async sel => {
      const [x, y] = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      await S('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
      await sleep(60);
    };
    const media = (features, mediaType = '') => S('Emulation.setEmulatedMedia', {media: mediaType, features});
    const shot = async name => {
      if (!SHOTS) return;
      await sleep(400);
      fs.mkdirSync(SHOTS, {recursive: true});
      const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
    };
    return {S, evaluate, goto, click, hover, media, size, shot};
  }
  const close = async () => {
    ws.close(); chrome.kill('SIGKILL'); await sleep(300);
    fs.rmSync(profile, {recursive: true, force: true});
  };
  return {send, newPage, close, problems};
}

async function visit(title, body) {
  console.log(`\n${title}`);
  let B = null;
  try {
    B = await launch();
    await body(B);
    check('no console errors', B.problems.length === 0, B.problems.join(' | '));
  } catch (e) {
    check('the visit itself', false, e.stack);
  } finally {
    await B?.close();
  }
}

const GUESTS = ['bartholomew', 'gerald', 'dusty', 'bloop', 'quireworth', 'mittens', 'flutter', 'archivist', 'wick', 'violets'];

// In-page helpers, injected as text (the page has no script of its own).
const HELPERS = `
  window.__r = el => { const r = el.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height}; };
  window.__q = s => document.querySelector(s);
  window.__seat = g => ({
    chair: __r(__q('.seat--' + g + ' .chair')), bubble: __r(__q('.seat--' + g + ' .bubble')), setting: __r(__q('.seat--' + g + ' .setting')),
    hall: __r(__q('.hall')), shown: getComputedStyle(__q('.seat--' + g + ' .bubble')).display !== 'none',
    opacity: +getComputedStyle(__q('.seat--' + g + ' .bubble')).opacity });
  true`;

// Where is a box relative to the chair? Allows for the bubble's 0.4rem margin (6.4px) and rounding.
function side(box, chair, tol = 9) {
  const out = [];
  if (box.b <= chair.t + 1 && chair.t - box.b <= tol) out.push('above');
  if (box.t >= chair.b - 1 && box.t - chair.b <= tol) out.push('below');
  if (box.r <= chair.l + 1 && chair.l - box.r <= tol) out.push('left');
  if (box.l >= chair.r - 1 && box.l - chair.r <= tol) out.push('right');
  return out;
}
const overlapsX = (a, b) => a.l < b.r + 1 && b.l < a.r + 1;
const overlapsY = (a, b) => a.t < b.b + 1 && b.t < a.b + 1;
const inside = (box, hall) => box.l >= hall.l - 0.5 && box.r <= hall.r + 0.5 && box.t >= hall.t - 0.5 && box.b <= hall.b + 0.5;
const fmt = o => Object.entries(o).map(([k, v]) => `${k}=${Math.round(v)}`).join(' ');

async function gossipOf(P, g) {
  await P.evaluate(`document.activeElement?.blur(); __q('.seat--${g} .chair').focus({preventScroll: true}); true`);
  await sleep(320);
  return P.evaluate(`__seat('${g}')`);
}

/* ---------------------------------------------------------------- A. the banquet at 1200 px */
await visit('II. The banquet, from the minstrels\' gallery (1200 px wide)', async B => {
  const P = await B.newPage(1200, 1000);
  check('the hall opens from file://', await P.goto(PAGE));
  await P.evaluate(HELPERS);
  check('ten guests, ten chairs, ten place settings, ten bubbles of gossip',
    await P.evaluate(`['.seat', '.seat .chair', '.seat .setting', '.seat .bubble'].every(s => document.querySelectorAll(s).length === 10)`));
  check('no script ran in the page (there is none to run)', await P.evaluate(`document.scripts.length === 0`));
  const anchors = await P.evaluate(`[...document.querySelectorAll('.seat')].map(s => [getComputedStyle(s.querySelector('.chair')).anchorName, getComputedStyle(s).anchorScope, getComputedStyle(s.querySelector('.bubble')).positionAnchor].join(' '))`);
  check('every chair is "--chair", kept apart by anchor-scope on its seat', anchors.every(a => a === '--chair --chair --chair'), anchors[0]);

  check('the gossip is hidden until someone pays attention', (await P.evaluate(`[...document.querySelectorAll('.bubble')].filter(b => getComputedStyle(b).display !== 'none').length`)) === 0);

  // @starting-style: the moment a bubble appears it is still transparent; shortly after, opaque.
  const first = await P.evaluate(`__q('.seat--dusty .chair').focus(); +getComputedStyle(__q('.seat--dusty .bubble')).opacity`);
  await sleep(400);
  const later = await P.evaluate(`+getComputedStyle(__q('.seat--dusty .bubble')).opacity`);
  check('@starting-style: gossip fades in (opacity starts below 1, then reaches 1)', first < 0.5 && later === 1, `${first} then ${later}`);

  // Every seat: the bubble shows, sits flush beside its own chair, and stays inside the hall. Same for the place setting.
  const report = [];
  for (const g of GUESTS) {
    const s = await gossipOf(P, g);
    const where = side(s.bubble, s.chair), at = side(s.setting, s.chair);
    report.push(`${g}:${where.join('+') || '?'}`);
    check(`${g}: gossip appears beside their own chair (${where.join(' and ') || 'nowhere near'}), inside the hall`,
      s.shown && where.length > 0 && inside(s.bubble, s.hall), `bubble ${fmt(s.bubble)} | chair ${fmt(s.chair)}`);
    check(`${g}: place setting touches the chair on the table side`, at.length === 1 && (at[0] === 'above' || at[0] === 'below' ? overlapsX(s.setting, s.chair) : overlapsY(s.setting, s.chair)),
      `${at.join('+')} ${fmt(s.setting)}`);
    if (g === 'gerald') await P.shot('1-gerald');
    if (g === 'violets') await P.shot('2-violets-flipped');
  }

  // The particular seats.
  let s = await gossipOf(P, 'gerald');
  check('Gerald (gallery side): gossip floats above his chair, to the right', side(s.bubble, s.chair).includes('above') && s.bubble.l >= s.chair.l - 1);
  s = await gossipOf(P, 'flutter');
  check('Flutter (window side): gossip hangs below her chair', side(s.bubble, s.chair).includes('below'));
  s = await gossipOf(P, 'bartholomew');
  check('The host (west head): gossip flows east, to the right of his chair', side(s.bubble, s.chair).includes('right'), fmt(s.bubble));
  s = await gossipOf(P, 'violets');
  check('Her Serene Patience (east head): no room to the east, so her gossip flips to the left', side(s.bubble, s.chair).includes('left') && s.bubble.r <= s.chair.l + 1,
    `bubble ${fmt(s.bubble)} | chair ${fmt(s.chair)} | hall right ${Math.round(s.hall.r)}`);
  check('...because there really is no room on the right', s.hall.r - s.chair.r < s.bubble.w);

  // Squeeze the room above Gerald's chair: his gossip must flip below.
  const room = await P.evaluate(`(() => { const s = __seat('gerald'); return s.chair.t - s.hall.t; })()`);
  await P.evaluate(`document.head.insertAdjacentHTML('beforeend', '<style id="tall">.seat--gerald .bubble { block-size: ${Math.ceil(room + 20)}px; }</style>'); true`);
  s = await gossipOf(P, 'gerald');
  check(`a bubble too tall for the ${Math.round(room)} px above Gerald flips below his chair (position-try-fallbacks: flip-block)`, side(s.bubble, s.chair).includes('below') && inside(s.bubble, s.hall), fmt(s.bubble));
  await P.evaluate(`__q('#tall').remove(); true`);

  // Hover works as well as focus.
  await P.evaluate(`document.activeElement?.blur(); true`);
  await P.hover('.seat--archivist .chair');
  await sleep(320);
  check('hovering over a guest shows their gossip too', await P.evaluate(`__seat('archivist').shown && !__seat('dusty').shown`));
  await P.S('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 5, y: 5});
  await sleep(320);

  /* @scope */
  const sc = await P.evaluate(`(() => {
    const cs = s => getComputedStyle(__q(s));
    return {
      geraldChair: cs('.seat--gerald .chair').backgroundImage, dustyChair: cs('.seat--dusty .chair').backgroundImage,
      geraldHonk: getComputedStyle(__q('.seat--gerald .chair'), '::after').content, dustyHonk: getComputedStyle(__q('.seat--dusty .chair'), '::after').content,
      spareHonk: getComputedStyle(__q('.chair--spare'), '::after').content, spareChair: cs('.chair--spare').backgroundImage,
      geraldCard: cs('.seat--gerald .card').color, dustyCard: cs('.seat--dusty .card').color,
      geraldBubbleB: cs('.seat--gerald .bubble b').color, dustyBubbleB: cs('.seat--dusty .bubble b').color,
      bloopCrumbs: cs('.seat--bloop .crumbs').display, bloopCard: cs('.seat--bloop .card').clipPath,
      othersCards: [...document.querySelectorAll('.seat:not(.seat--bloop) .card')].map(c => getComputedStyle(c).clipPath),
      mittensDish: cs('.seat--mittens .dish').textDecorationLine,
      otherDishes: [...document.querySelectorAll('.dish')].filter(d => !d.closest('.seat--mittens')).map(d => getComputedStyle(d).textDecorationLine),
      menuSoup: cs('.dish--menu').textDecorationLine,
      wick: cs('.seat--wick .chair').boxShadow, archivist: cs('.seat--archivist .chair').boxShadow,
    }; })()`);
  check('@scope: Gerald\'s chair honks in his own colours; Dusty\'s does not', sc.geraldChair.includes('repeating-linear-gradient') && !sc.dustyChair.includes('repeating-linear-gradient'));
  check('@scope: only Gerald\'s chair carries a HONK', sc.geraldHonk === '"HONK"' && sc.dustyHonk === 'none' && sc.spareHonk === 'none', `${sc.geraldHonk} / ${sc.dustyHonk}`);
  check('@scope: Gerald\'s place card is goose-orange, Dusty\'s is not', sc.geraldCard !== sc.dustyCard, `${sc.geraldCard} vs ${sc.dustyCard}`);
  check('@scope lower boundary: the honking stops at Gerald\'s gossip (his name there matches everyone else\'s)', sc.geraldBubbleB === sc.dustyBubbleB, `${sc.geraldBubbleB} vs ${sc.dustyBubbleB}`);
  check('@scope: Bloop\'s seat has crumbs and a nibbled card; nobody else\'s card is nibbled', sc.bloopCrumbs === 'block' && sc.bloopCard.startsWith('polygon') && sc.othersCards.every(c => c === 'none'));
  check('@scope: Mayor Mittens\' soup is struck through...', sc.mittensDish === 'line-through');
  check('...and no other dish is, not even the soup bowl on the menu', sc.otherDishes.every(d => d === 'none') && sc.menuSoup === 'none', sc.otherDishes.join(','));
  check('@scope: the spare chair from the store room, outside every seat, is plain', !sc.spareChair.includes('repeating') && sc.spareChair === sc.dustyChair);
  check('@scope: Wick glows; the Archivist merely sits', sc.wick !== sc.archivist && /rgba?\(255/.test(sc.wick));

  /* :has(): the table gasps */
  const calm = await P.evaluate(`({cloth: getComputedStyle(__q('.tablecloth')).rotate, gasp: +getComputedStyle(__q('.gasp')).opacity, chair: getComputedStyle(__q('.seat--dusty .chair')).rotate, prop: getComputedStyle(__q('.seating')).getPropertyValue('--gasp')})`);
  await P.evaluate(`__q('.seat--gerald .chair').focus(); true`);
  await sleep(450);
  const gerald = await P.evaluate(`({cloth: getComputedStyle(__q('.tablecloth')).rotate, gasp: +getComputedStyle(__q('.gasp')).opacity})`);
  await P.evaluate(`__q('.seat--bloop .chair').focus(); true`);
  await sleep(450);
  const gasp = await P.evaluate(`({cloth: getComputedStyle(__q('.tablecloth')).rotate, gasp: +getComputedStyle(__q('.gasp')).opacity, chair: getComputedStyle(__q('.seat--dusty .chair')).rotate,
    bloop: getComputedStyle(__q('.seat--bloop .chair')).rotate, violets: getComputedStyle(__q('.seat--violets .chair')).rotate, prop: getComputedStyle(__q('.seating')).getPropertyValue('--gasp'),
    caption: __r(__q('.gasp span')), cloth: __r(__q('.tablecloth')) })`);
  check('the table is calm at first', calm.cloth === 'none' && calm.gasp === 0 && calm.chair === 'none' && calm.prop.trim() === '0', JSON.stringify(calm));
  check('focusing Gerald causes no gasp', gerald.cloth === 'none' && gerald.gasp === 0);
  check(':has(): focusing Bloop\'s seat makes the whole table gasp (the cloth jolts, the caption appears)', gasp.cloth !== 'none' && gasp.gasp === 1, `cloth ${gasp.cloth}, caption ${gasp.gasp}`);
  check('...every other guest recoils, except Bloop and Her Serene Patience', gasp.chair !== 'none' && gasp.bloop === 'none' && gasp.violets === 'none', `${gasp.chair} / ${gasp.bloop} / ${gasp.violets}`);
  check('...and the registered --gasp property has risen to 1', gasp.prop.trim() === '1', gasp.prop);
  check('anchor(): the gasp caption sits on the tablecloth, centred', gasp.caption.t >= gasp.cloth.t - 2 && gasp.caption.b <= gasp.cloth.b &&
    Math.abs((gasp.caption.l + gasp.caption.r) / 2 - (gasp.cloth.l + gasp.cloth.r) / 2) < 12, `${fmt(gasp.caption)} on ${fmt(gasp.cloth)}`);
  await P.shot('3-gasp');
  await P.evaluate(`document.activeElement.blur(); true`);
  await sleep(450);
  check('blurring Bloop calms the table again', await P.evaluate(`getComputedStyle(__q('.tablecloth')).rotate === 'none'`));

  /* subgrid */
  const sg = await P.evaluate(`(() => {
    const hall = getComputedStyle(__q('.hall')).gridTemplateColumns, seating = getComputedStyle(__q('.seating')).gridTemplateColumns, numerals = getComputedStyle(__q('.numerals')).gridTemplateColumns;
    const nums = [...document.querySelectorAll('.numerals li')].map(li => { const r = li.getBoundingClientRect(); return (r.left + r.right) / 2; });
    const cols = ['bartholomew', 'gerald', 'dusty', 'bloop', 'quireworth', 'violets'].map(g => { const r = __q('.seat--' + g + ' .chair').getBoundingClientRect(); return (r.left + r.right) / 2; });
    const ledger = [...document.querySelectorAll('.ledger li')].map(li => li.children[1].getBoundingClientRect().left);
    return {hall, seating, numerals, nums, cols, ledger}; })()`);
  const strip = s => s.replace(/\[[^\]]*\]\s*/g, '').trim();
  check('subgrid: the seating and the floor numerals are subgrids of the hall\'s six columns', sg.seating.startsWith('subgrid') && sg.numerals.startsWith('subgrid') && strip(sg.hall).split(' ').length === 6, `${sg.hall} | ${sg.seating}`);
  check('subgrid: each floor numeral sits right above its chair', sg.nums.every((x, i) => Math.abs(x - sg.cols[i]) < 1.5), sg.nums.map((x, i) => Math.round(x - sg.cols[i])).join(','));
  check('subgrid: every row of the Steward\'s ledger starts its second column at the same place', sg.ledger.length === 11 && sg.ledger.every(x => Math.abs(x - sg.ledger[0]) < 0.5));

  /* the seating plans (grid + :has()) */
  const at = g => P.evaluate(`(() => { const r = __q('.seat--${g} .chair').getBoundingClientRect(); const h = __q('.hall').getBoundingClientRect(); return {x: (r.left + r.right) / 2 - h.left, y: (r.top + r.bottom) / 2 - h.top}; })()`);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const before = {gerald: await at('gerald'), mittens: await at('mittens'), bloop: await at('bloop'), host: await at('bartholomew')};
  await P.click('#plan-feud');
  await sleep(150);
  const feud = {gerald: await at('gerald'), mittens: await at('mittens')};
  check('"Keep Gerald and the Mayor apart" moves Gerald down the table', dist(feud.gerald, feud.mittens) > dist(before.gerald, before.mittens) * 1.8,
    `${Math.round(dist(before.gerald, before.mittens))} px apart, then ${Math.round(dist(feud.gerald, feud.mittens))} px`);
  let s2 = await gossipOf(P, 'gerald');
  check('...and his gossip and place setting follow him to the new chair', side(s2.bubble, s2.chair).length > 0 && side(s2.setting, s2.chair).includes('below'));
  await P.shot('4-feud');
  await P.click('#plan-bloop');
  await sleep(150);
  const bl = {bloop: await at('bloop'), host: await at('bartholomew'), cloth: await P.evaluate(`(() => { const c = __q('.tablecloth').getBoundingClientRect(), h = __q('.hall').getBoundingClientRect(); return {l: c.left - h.left, t: c.top - h.top, b: c.bottom - h.top}; })()`)};
  check('"Bloop at the head": Bloop sits west of the tablecloth, the host on the gallery side', bl.bloop.x < bl.cloth.l && Math.abs(bl.bloop.y - (bl.cloth.t + bl.cloth.b) / 2) < 5 && bl.host.y < bl.cloth.t);
  s2 = await gossipOf(P, 'bloop');
  check('...Bloop\'s place setting turns to face the table (container style query), on the right of the chair', side(s2.setting, s2.chair).includes('right'), fmt(s2.setting));
  s2 = await gossipOf(P, 'bartholomew');
  check('...and the host\'s plate now sits below his chair, on the table', side(s2.setting, s2.chair).includes('below'), fmt(s2.setting));
  await P.shot('5-bloop-at-the-head');
  await P.click('#plan-protocol');
  await sleep(150);
  check('royal protocol restores everyone', JSON.stringify(await at('gerald')) === JSON.stringify(before.gerald) && JSON.stringify(await at('bloop')) === JSON.stringify(before.bloop));

  /* @property: the candles flicker */
  const samples = [];
  for (let i = 0; i < 6; i++) { samples.push(await P.evaluate(`getComputedStyle(__q('.candle')).getPropertyValue('--flicker').trim()`)); await sleep(120); }
  check('@property: --flicker is a typed number...', samples.every(v => /^-?\d+(\.\d+)?$/.test(v)), samples.join(' '));
  check('...that animates (the candle flickers)', new Set(samples).size >= 3, samples.join(' '));
  const flame = await P.evaluate(`getComputedStyle(__q('.candle'), '::after').scale`);
  check('the flame inherits it: its scale follows --flicker', /^\d/.test(flame) && flame !== '1', flame);

  /* details name="course" */
  const openNow = () => P.evaluate(`[...document.querySelectorAll('details.course')].filter(d => d.open).map(d => d.className.split('--')[1])`);
  check('the bill of fare starts closed', (await openNow()).length === 0);
  await P.click('.course--soup summary');
  check('opening Soup', JSON.stringify(await openNow()) === '["soup"]');
  // (Read the trifle's courses only once they arrive: a style read while they are hidden would count as having been seen already.)
  await P.evaluate(`__q('.course--trifle summary').scrollIntoView({block: 'center'}); true`);
  const arriving = await P.evaluate(`__q('.course--trifle summary').click(); +getComputedStyle(__q('.course--trifle li')).opacity`);
  check('opening Trifle closes Soup (exclusive <details name>)', JSON.stringify(await openNow()) === '["trifle"]');
  await sleep(50);
  const third = await P.evaluate(`+getComputedStyle(__q('.course--trifle li:nth-child(3)')).opacity`);
  await sleep(900);
  const arrived = await P.evaluate(`[...document.querySelectorAll('.course--trifle li')].map(li => +getComputedStyle(li).opacity)`);
  check('@starting-style: the courses arrive one by one (still arriving, then all served)', arriving < 1 && third < 1 && arrived.every(o => o === 1), `${arriving}, ${third}, then ${arrived}`);
  await P.click('.course--semicolons summary');
  check('Semicolons (Bloop only) opens alone', JSON.stringify(await openNow()) === '["semicolons"]');
  await P.shot('6-menu');

  /* text-wrap */
  const tw = await P.evaluate(`({h3: getComputedStyle(__q('.toast h3')).textWrapStyle, p: getComputedStyle(__q('.toast p')).textWrapStyle, bubble: getComputedStyle(__q('.bubble')).textWrapStyle})`);
  check('text-wrap: toast headings are balanced, toast bodies (and gossip) are pretty', tw.h3 === 'balance' && tw.p === 'pretty' && tw.bubble === 'pretty', JSON.stringify(tw));

  /* field-sizing: content */
  const box = () => P.evaluate(`__r(__q('#toast-words'))`);
  const empty = await box();
  const glass0 = await P.evaluate(`getComputedStyle(__q('.glass')).getPropertyValue('--fill').trim()`);
  await P.click('#toast-words');
  await P.S('Input.insertText', {text: 'To Sir Bartholomew Wigglesworth III, the trifle, the goose, and the Lady of Violets, who has seen everything and is surprised by none of it.'});
  await sleep(50);
  const oneLine = await box();
  await P.S('Input.insertText', {text: '\nMay the soup stay banned.\nMay the semicolons stay with Bloop.\nMay the candles never go out.'});
  await sleep(1400);
  const long = await box();
  const glass1 = await P.evaluate(`getComputedStyle(__q('.glass')).getPropertyValue('--fill').trim()`);
  check('field-sizing: content: the toast box grows wider as you write...', oneLine.w > empty.w + 50, `${Math.round(empty.w)} -> ${Math.round(oneLine.w)} px wide`);
  check('...and taller with each new line', long.h > oneLine.h + 40, `${Math.round(oneLine.h)} -> ${Math.round(long.h)} px tall`);
  check('...but never wider than its table', long.r <= (await P.evaluate(`__r(__q('.your-toast'))`)).r + 0.5);
  check('the glass fills while you write (an animated @property --fill)', glass0 === '0' && glass1 === '0.85', `${glass0} -> ${glass1}`);
  await P.shot('7-toast');
});

/* ---------------------------------------------------------------- B. day and night */
await visit('III. Luncheon and candlelight: light-dark() and color-scheme', async B => {
  const P = await B.newPage(1200, 900);
  await P.media([{name: 'prefers-color-scheme', value: 'light'}]);
  check('the hall opens', await P.goto(PAGE));
  await P.evaluate(HELPERS);
  const look = () => P.evaluate(`({scheme: getComputedStyle(document.documentElement).colorScheme, body: getComputedStyle(document.body).backgroundColor,
    cloth: getComputedStyle(__q('.tablecloth')).backgroundColor, ink: getComputedStyle(document.body).color, glow: getComputedStyle(__q('.candle'), '::after').boxShadow})`);
  await sleep(700);
  const day = await look();
  await P.media([{name: 'prefers-color-scheme', value: 'dark'}]);
  await sleep(900);
  const night = await look();
  check('the palace clock says day: a pale luncheon', day.body === 'rgb(247, 241, 227)' && day.cloth === 'rgb(255, 250, 240)', JSON.stringify(day));
  check('the palace clock says night: the hall goes dark', night.body === 'rgb(22, 17, 29)' && night.cloth === 'rgb(42, 33, 53)' && night.ink !== day.ink, JSON.stringify(night));
  check('the candles glow brighter by night', /0\.6\)/.test(night.glow) && /0\.18\)/.test(day.glow), `${day.glow} | ${night.glow}`);
  await P.shot('8-night');
  await P.click('#hour-day');
  await sleep(900);
  const forcedDay = await look();
  check('"Luncheon" overrules a dark system (color-scheme: light, via :has())', forcedDay.scheme === 'light' && forcedDay.body === day.body, JSON.stringify(forcedDay));
  await P.media([{name: 'prefers-color-scheme', value: 'light'}]);
  await P.click('#hour-night');
  await sleep(900);
  const forcedNight = await look();
  check('"Candlelight" overrules a light system', forcedNight.scheme === 'dark' && forcedNight.body === night.body, JSON.stringify(forcedNight));
  await P.click('#hour-clock');
  await sleep(900);
  check('"As the palace clock says" hands back to the system', (await look()).body === day.body);

  // Quiet motion.
  await P.media([{name: 'prefers-reduced-motion', value: 'reduce'}]);
  await sleep(100);
  const still = [];
  for (let i = 0; i < 3; i++) { still.push(await P.evaluate(`getComputedStyle(__q('.candle')).getPropertyValue('--flicker').trim()`)); await sleep(120); }
  check('prefers-reduced-motion: the candles hold still', still.every(v => v === '1'), still.join(' '));
});

/* ---------------------------------------------------------------- C. a narrow hall */
await visit('IV. A narrow hall (a phone, 390 px wide)', async B => {
  const P = await B.newPage(390, 844);
  check('the hall opens', await P.goto(PAGE));
  await P.evaluate(HELPERS);
  check('no sideways scrolling', await P.evaluate(`document.documentElement.scrollWidth <= innerWidth`), await P.evaluate(`document.documentElement.scrollWidth + ' > ' + innerWidth`));
  const flips = [];
  for (const g of GUESTS) {
    const s = await gossipOf(P, g);
    const where = side(s.bubble, s.chair);
    flips.push(`${g} ${where.join('+')}`);
    check(`${g}: gossip still beside the chair and inside the hall`, where.length > 0 && inside(s.bubble, s.hall), `${where} ${fmt(s.bubble)}`);
  }
  const s = await gossipOf(P, 'wick');
  check('Wick, near the east wall, has his gossip flipped to the left of his chair', s.bubble.r <= s.chair.r + 1, flips.join('; '));
  await P.shot('9-phone');
});

console.log(`\n${pass} served, ${fail} spilt. ${fail ? 'The Steward sends for a cloth.' : 'Every dish is on the table. Sir Bartholomew Wigglesworth III is pleased.'}`);
process.exit(fail ? 1 : 0);
