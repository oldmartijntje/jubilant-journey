#!/usr/bin/env node
// The Royal Inspection: drives headless chromium (ALWAYS --mute-audio) over the DevTools
// protocol and checks every member of palace staff. No dependencies; Node's own WebSocket.
//   node projects/royal-registry/test/run.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {serve} from '../serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  SEALED ' : '  BROKEN '} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing */
const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-gpu', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  {stdio: ['ignore', 'ignore', 'pipe']});
const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;

async function cleanup() {
  chrome.kill('SIGKILL');
  server.close();
  await sleep(300);
  fs.rmSync(profile, {recursive: true, force: true});
}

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
const pending = new Map();
const listeners = [];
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

const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
const S = (m, p) => send(m, p, sessionId);
const problems = [];
const dialogs = [];
listeners.push(msg => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  if (msg.method === 'Page.javascriptDialogOpening') { dialogs.push(msg.params.message); S('Page.handleJavaScriptDialog', {accept: true}); }
});
await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable');

async function evaluate(expr) {
  const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function goto(url, readyExpr) {
  await S('Page.navigate', {url});
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    try { if (await evaluate(readyExpr)) return true; } catch { /* still loading */ }
  }
  return false;
}

try {
  /* ------------------------------------------------------ 1. no JavaScript at all */
  console.log('\nThe Royal Inspection of the Registry of Components\n\nI. With scripts forbidden (Declarative Shadow DOM alone)');
  await S('Emulation.setScriptExecutionDisabled', {value: true});
  await goto(`${BASE}/index.html`, `document.readyState === 'complete'`);
  const noJs = await evaluate(`(() => {
    const seals = [...document.querySelectorAll('royal-seal')];
    return {shadows: seals.map(s => !!s.shadowRoot), crest: seals[0].shadowRoot?.querySelector('.crest')?.textContent,
            defined: !!customElements.get('royal-seal'), width: seals[0].getBoundingClientRect().width};
  })()`);
  check('the header seal has a shadow root with no JS', noJs.shadows[0] === true, `crest ${noJs.crest}`);
  check('the declared seal has a shadow root with no JS', noJs.shadows[1] === true);
  check('the imperative seal has none without JS (as expected)', noJs.shadows[2] === false);
  check('no element was defined (proof that JS truly slept)', noJs.defined === false);
  check('the declarative seal is actually painted, styled round', noJs.width > 50, `${Math.round(noJs.width)}px wide`);
  await S('Emulation.setScriptExecutionDisabled', {value: false});

  /* ------------------------------------------------------------ 2. the full palace */
  console.log('\nII. The full palace, over http');
  problems.length = 0;
  const ready = await goto(`${BASE}/index.html`, `document.documentElement.dataset.ready === 'yes'`);
  check('the palace finished opening', ready);

  const up = await evaluate(`({
    defined: ['royal-seal','court-herald','bloop-gremlin','signet-ring'].map(n => !!customElements.get(n)),
    paints: [...document.querySelectorAll('royal-seal')].map(s => s.dataset.paint),
    herald: document.querySelector('#censor-herald').shadowRoot?.querySelector('.fanfare')?.textContent,
    bloop: document.querySelector('bloop-gremlin').shadowRoot?.textContent,
    audit: [...document.querySelectorAll('#audit tr')].map(r => r.cells[0].textContent + '=' + r.dataset.ok),
  })`);
  check('all four staff are defined', up.defined.every(Boolean), up.defined.join(','));
  check('declared seals kept their declarative shadow roots', up.paints[0] === 'declarative' && up.paints[1] === 'declarative');
  check('the plain seal built its own shadow root', up.paints[2] === 'imperative');
  check('the herald upgraded and has a fanfare', up.herald === 'Hear ye, hear ye!');
  check('Bloop upgraded and is watching', /watching/.test(up.bloop ?? ''));
  check('the audit lists nine features', up.audit.length === 9);
  console.log('     audit: ' + up.audit.join('; '));

  /* ------------------------------------------------------------ 3. the signet ring */
  console.log('\nIII. The Decree Office (ElementInternals)');
  const ring = await evaluate(`(() => {
    const form = document.querySelector('#decree'), ring = form.querySelector('signet-ring');
    const before = {valid: form.checkValidity(), msg: ring.validationMessage, empty: ring.matches(':state(empty)'),
                    inForm: ring.form === form, formHas: new FormData(form).has('seal'), elements: [...form.elements].includes(ring)};
    ring.shadowRoot.querySelector('button[data-crest=moth]').click();
    const after = {valid: form.checkValidity(), seal: new FormData(form).get('seal'), pressed: ring.matches(':state(pressed)'),
                   aria: ring.shadowRoot.querySelector('[data-crest=moth]').getAttribute('aria-pressed')};
    form.requestSubmit();
    const result = document.querySelector('#decree-result').textContent;
    form.reset();
    const reset = {value: ring.value, valid: ring.checkValidity()};
    return {before, after, result, reset};
  })()`);
  check('the ring belongs to the form (form.elements, ring.form)', ring.before.inForm && ring.before.elements);
  check('an unpressed ring makes the form invalid', ring.before.valid === false);
  check('with the message "A seal must be pressed."', ring.before.msg === 'A seal must be pressed.', ring.before.msg);
  check(':state(empty) matches before pressing', ring.before.empty);
  check('nothing is submitted for an unpressed ring', ring.before.formHas === false);
  check('pressing the moth crest makes the form valid', ring.after.valid === true);
  check('FormData carries seal=moth', ring.after.seal === 'moth', String(ring.after.seal));
  check(':state(pressed) matches after pressing', ring.after.pressed);
  check('the submit handler saw the signet', /seal=moth/.test(ring.result), ring.result);
  check('form.reset() lifts the seal again', ring.reset.value === '' && ring.reset.valid === false);

  /* -------------------------------------------------------------- 4. the Censor */
  console.log('\nIV. The Court Censor (Sanitizer API)');
  const petition = `<b>Bold plea</b><script>window.__treason = 1<\/script><p onclick="window.__treason = 2">Click me</p>` +
                   `<img src=x onerror="window.__treason = 3"><em>fin</em>`;
  const cen = await evaluate(`(async () => {
    document.querySelector('#petition').value = ${JSON.stringify(petition)};
    document.querySelector('#petition-form').requestSubmit();
    await new Promise(r => setTimeout(r, 300));
    const h = document.querySelector('#censor-herald');
    h.querySelectorAll('*').forEach(el => el.click?.());
    return {method: document.querySelector('#censor-verdict').dataset.method,
            verdict: document.querySelector('#censor-verdict').textContent,
            scripts: h.querySelectorAll('script').length, imgs: h.querySelectorAll('img').length,
            handlers: [...h.querySelectorAll('*')].flatMap(e => [...e.attributes]).filter(a => a.name.startsWith('on')).length,
            bold: h.querySelector('b')?.textContent, em: h.querySelector('em')?.textContent,
            text: h.textContent, treason: window.__treason ?? null};
  })()`);
  check('the petition went through setHTML()', cen.method === 'sanitizer' || cen.method === 'sanitizer-default', cen.method);
  check('no <script> survived', cen.scripts === 0);
  check('no on* handlers survived', cen.handlers === 0);
  check('the <img onerror> was struck out', cen.imgs === 0);
  check('respectable <b> and <em> kept', cen.bold === 'Bold plea' && cen.em === 'fin');
  check('no treason was executed (and no dialogs)', cen.treason === null && dialogs.length === 0);
  check('the verdict lists the offences', /script/.test(cen.verdict) && /handler/.test(cen.verdict), cen.verdict);

  const fallback = await evaluate(`(async () => {
    const {censor} = await import('/censor.mjs');
    const saved = Element.prototype.setHTML;
    delete Element.prototype.setHTML;
    try {
      const d = document.createElement('div');
      const out = censor(d, ${JSON.stringify(petition)});
      return {method: out.method, children: d.children.length, text: d.textContent};
    } finally { if (saved) Element.prototype.setHTML = saved; }
  })()`);
  check('without the Sanitizer, the fallback is textContent', fallback.method === 'textContent');
  check('and it renders no elements at all, just the words', fallback.children === 0 && fallback.text.includes('<script>'));

  /* ------------------------------------------------------------------- 5. Bloop */
  console.log('\nV. Bloop');
  const bloop = await evaluate(`(() => {
    const t = document.querySelector('#petition'), b = document.querySelector('bloop-gremlin');
    t.value = 'let a = 1; let b = 2; for (;;)'; t.dispatchEvent(new Event('input'));
    const ate = {value: t.value, eaten: b.eaten};
    t.value = 'kale; with extra kale;'; t.dispatchEvent(new Event('input'));
    return {ate, kale: t.value, offended: b.hasAttribute('offended'), total: b.eaten};
  })()`);
  check('Bloop eats every semicolon near him', bloop.ate.value === 'let a = 1 let b = 2 for ()' && bloop.ate.eaten === 4, JSON.stringify(bloop.ate));
  check('Bloop refuses anything with kale in it', bloop.kale.includes(';') && bloop.offended && bloop.total === 4);

  /* ---------------------------------------------------------- 6. the queue */
  console.log('\nVI. The Order of Precedence (template + before())');
  const q = await evaluate(`(() => {
    const names = () => [...document.querySelectorAll('#queue li')].map(l => l.dataset.name);
    const start = names();
    for (let i = 0; i < 5; i++) document.querySelector('#admit').click();
    const end = names();
    const circ = document.querySelector('#circular').textContent;
    const disabled = document.querySelector('#admit').disabled;
    document.querySelector('#reseat').click();
    return {start, end, circ, disabled, again: names()};
  })()`);
  const expected = ['Bloop', 'Sir Bartholomew Wigglesworth III', 'The Duke of Dustshire', 'The Marquess of Wickham',
    'The Earl of Flutterby', 'Viscount Mothball', 'Baron von Lampshade', 'A Commoner named Gerald', 'A Second Commoner, also named Gerald'];
  check('four guests seated from the template', q.start.length === 4);
  check('after five arrivals the order is scandalous but correct', JSON.stringify(q.end) === JSON.stringify(expected), q.end.join(' > '));
  check('the Court Circular reports the gasps', /Gasps/.test(q.circ) && /Smelling salts/.test(q.circ));
  check('the doors close after the last guest', q.disabled);
  check('reseating restores the original four', JSON.stringify(q.again) === JSON.stringify(q.start));

  /* ------------------------------------------------------------ 7. the courts */
  console.log('\nVII. The Rival Courts (Scoped Custom Element Registries)');
  const courts = await evaluate(`(() => {
    const h = id => document.querySelector(id).shadowRoot?.querySelector('court-herald');
    const n = h('#court-north'), s = h('#court-south');
    const fan = el => el?.shadowRoot?.querySelector('.fanfare')?.textContent;
    return {scoped: document.querySelector('#courts-note').dataset.scoped, note: document.querySelector('#courts-note').textContent,
            north: fan(n), south: fan(s), sameCtor: n?.constructor === s?.constructor,
            globalCtor: n?.constructor === customElements.get('court-herald'),
            supported: typeof CustomElementRegistry === 'function' && (() => { try { new CustomElementRegistry(); return true; } catch { return false; } })()};
  })()`);
  check('both courts have an upgraded herald', !!courts.north && !!courts.south);
  if (courts.scoped === 'true') {
    check('each court has its own herald class under the same tag', !courts.sameCtor && !courts.globalCtor);
    check('and they say different things', courts.north !== courts.south, `${courts.north} / ${courts.south}`);
  } else {
    check('fallback: both courts share the global herald, and say so', courts.sameCtor && courts.globalCtor && /Regrettably/.test(courts.note));
  }
  console.log(`     scoped registries in this chromium: ${courts.supported ? 'granted' : 'regrettably absent'}; courts scoped: ${courts.scoped}`);

  /* -------------------------------------------------------------- 8. the rooms */
  console.log('\nVIII. The Palace Rooms (Navigation API + URLPattern)');
  const room = async hash => evaluate(`(async () => {
    location.hash = ${JSON.stringify(hash)};
    await new Promise(r => setTimeout(r, 200));
    return {title: document.querySelector('#room-title').textContent, body: document.querySelector('#room-body').textContent,
            via: document.querySelector('#room-via').textContent};
  })()`);
  const throne = await room('#/throne-room');
  check('#/throne-room opens the Throne Room', throne.title === 'The Throne Room');
  const soup = await room('#/kitchens/lamp-soup');
  check('#/kitchens/:dish captures dish=lamp-soup', soup.title === 'The Royal Kitchens' && /Lamp Soup/.test(soup.body));
  const mystery = await room('#/kitchens/boiled%20boot');
  check('unknown dishes are decoded and boiled regardless', /"boiled boot"/.test(mystery.body), mystery.body);
  const hall = await room('#/nowhere');
  check('unknown rooms lead back to the Entrance Hall', hall.title === 'The Entrance Hall');
  console.log(`     ${soup.via}`);
  const spec = await evaluate(`HTMLScriptElement.supports?.('speculationrules') ?? false`);
  console.log(`     speculation rules: ${spec ? 'granted' : 'regrettably absent'}`);

  const ante = await goto(`${BASE}/antechamber.html`, `!/checking/.test(document.querySelector('#verdict')?.textContent ?? 'checking')`);
  check('the Antechamber reports on its own preparation', ante);

  check('no console errors or exceptions in the palace', problems.length === 0, problems.join(' | '));

  /* -------------------------------------------------------------- 9. file:// */
  console.log('\nIX. Opened by file:// (as the museum floor plan might)');
  problems.length = 0;
  await goto(pathToFileURL(path.join(ROOT, 'index.html')).href, `document.readyState === 'complete'`);
  await sleep(300);
  const file = await evaluate(`({note: !document.querySelector('#file-note').hidden, seal: !!document.querySelector('royal-seal').shadowRoot})`);
  check('a dignified note explains the modules stayed home', file.note);
  check('the declarative seal still paints', file.seal);
  check('and nothing complains in the console', problems.length === 0, problems.join(' | '));

  /* ------------------------------------------------------ 10. an elderly browser */
  console.log('\nX. An elderly browser (newer features confiscated before the page loads)');
  problems.length = 0;
  const {identifier} = await S('Page.addScriptToEvaluateOnNewDocument', {source: `
    delete window.CustomElementRegistry; delete window.URLPattern; delete window.Sanitizer;
    delete Element.prototype.setHTML;
    Object.defineProperty(window, 'navigation', {value: undefined, configurable: true});`});
  const oldOk = await goto(`${BASE}/index.html#/kitchens/lamp-soup`, `document.documentElement.dataset.ready === 'yes'`);
  check('the palace still opens', oldOk);
  const old = await evaluate(`(async () => {
    document.querySelector('#petition').value = '<b>hi</b><script>window.__treason=1<\/script>';
    document.querySelector('#petition-form').requestSubmit();
    location.hash = '#/kitchens/semicolon-souffle';
    await new Promise(r => setTimeout(r, 300));
    const h = id => document.querySelector(id).shadowRoot?.querySelector('court-herald');
    return {absent: [...document.querySelectorAll('#audit tr[data-ok=false] td:first-child')].map(t => t.textContent),
            method: document.querySelector('#censor-verdict').dataset.method,
            heraldChildren: document.querySelector('#censor-herald').querySelectorAll('b, script').length,
            heraldText: document.querySelector('#censor-herald').textContent,
            courtsNote: document.querySelector('#courts-note').textContent, scoped: document.querySelector('#courts-note').dataset.scoped,
            sameHerald: h('#court-north')?.constructor === customElements.get('court-herald') && h('#court-south')?.constructor === customElements.get('court-herald'),
            room: document.querySelector('#room-body').textContent, via: document.querySelector('#room-via').textContent,
            treason: window.__treason ?? null};
  })()`);
  await S('Page.removeScriptToEvaluateOnNewDocument', {identifier});
  check('the audit notes the shortfalls with regret', ['Scoped Custom Element Registries', 'Sanitizer API, setHTML()', 'Navigation API', 'URLPattern'].every(n => old.absent.includes(n)), old.absent.join(', '));
  check('the Censor falls back to textContent', old.method === 'textContent' && old.heraldChildren === 0 && old.heraldText.includes('<script>'));
  check('nothing was executed', old.treason === null);
  check('the courts share the Palace herald and explain why', old.scoped === 'false' && old.sameHerald && /Regrettably/.test(old.courtsNote));
  check('rooms still route via the regex understudy and hashchange', /colon souffle/.test(old.room) && /understudy/.test(old.via) && /hashchange/.test(old.via), old.via);
  check('no console errors in the elderly browser', problems.length === 0, problems.join(' | '));
} catch (e) {
  check('the inspection itself', false, e.stack);
} finally {
  ws.close();
  await cleanup();
}

console.log(`\n${pass} sealed, ${fail} broken. ${fail ? 'The Registrar requires a lie-down.' : 'The Registry is in order. God save the lamp.'}`);
process.exit(fail ? 1 : 0);
