// The procession, driven in headless chromium (always --mute-audio) over the DevTools protocol. No dependencies.
// Run: node projects/order-of-precedence/test/hall.test.mjs     (CHROMIUM=/path/to/chromium to override, SHOTS=1 for screenshots)
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const P = createRequire(import.meta.url)(path.join(ROOT, 'precedence-core.js'));
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const SHOTS = process.env.SHOTS ? path.join(HERE, '.shots') : null;
const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  ADMITTED ' : '  REFUSED  '} ${name}${detail ? `  (${detail})` : ''}`);
};

console.log('\nThe Herald rehearses the Order of Precedence (headless chromium, muted)');

const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-background-networking', '--disable-sync',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
const wipe = () => { for (let i = 0; i < 5; i++) { try { fs.rmSync(profile, {recursive: true, force: true}); if (!fs.existsSync(profile)) return; } catch { /* still busy */ } } };
const cleanup = async () => {
  if (chrome.exitCode === null) { const gone = new Promise(r => chrome.once('exit', r)); chrome.kill('SIGKILL'); await Promise.race([gone, sleep(3000)]); }
  wipe();
};
process.on('exit', wipe);

try {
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

  async function newPage({width = 1200, height = 1000, before = null} = {}) {
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
    const S = (m, p) => send(m, p, sessionId);
    listeners.push(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`${msg.params.entry.source}: ${msg.params.entry.text}`);
    });
    await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable');
    if (before) await S('Page.addScriptToEvaluateOnNewDocument', {source: before});
    await S('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
    const evaluate = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const goto = async url => {
      await S('Page.navigate', {url});
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { if (await evaluate(`document.readyState === 'complete' && !!document.querySelector('#queue .guest')`)) { await sleep(100); return true; } } catch { /* loading */ }
      }
      return false;
    };
    const click = async sel => {
      const [x, y] = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'});
        const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      await sleep(60);
    };
    const KEYS = {Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36, ArrowUp: 38, ArrowDown: 40};
    const key = async (k, {alt = false, shift = false} = {}) => {
      const base = {key: k, code: k, windowsVirtualKeyCode: KEYS[k], nativeVirtualKeyCode: KEYS[k], modifiers: (alt ? 1 : 0) | (shift ? 8 : 0)};
      await S('Input.dispatchKeyEvent', {type: 'rawKeyDown', ...base});
      if (k === 'Enter') await S('Input.dispatchKeyEvent', {type: 'char', ...base, text: '\r'});
      await S('Input.dispatchKeyEvent', {type: 'keyUp', ...base});
      await sleep(40);
    };
    const shot = async name => {
      if (!SHOTS) return;
      await sleep(300);
      fs.mkdirSync(SHOTS, {recursive: true});
      const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    };
    return {evaluate, goto, click, key, shot, close: () => send('Target.closeTarget', {targetId})};
  }

  const ORDER = `[...document.querySelectorAll('#queue > .guest')].map(l => l.dataset.id)`;
  const LAST_LINE = `document.querySelector('#herald p:last-child')?.textContent`;

  /* ------------------------------------------------------------ I. the procession assembles */
  console.log('\nI. The procession assembles');
  const pg = await newPage();
  check('the page loads from file://', await pg.goto(PAGE));
  const opening = P.openingQueue(1131);
  check('nine guests are stamped from the <template>, in the seeded opening order', same(await pg.evaluate(ORDER), opening), (await pg.evaluate(ORDER)).join(' '));
  check('each stamped guest carries the template’s parts (shield, name, rank, dossier popover)', await pg.evaluate(`[...document.querySelectorAll('#queue .guest')].every(l =>
    l.querySelector('.shield .mono').textContent && l.querySelector('.name').textContent && l.querySelector('.dossier[popover]').id === 'dossier-' + l.dataset.id
    && l.querySelector('.dossier-button').getAttribute('commandfor') === 'dossier-' + l.dataset.id)`));
  check('the template itself stays inert (no guests inside the live DOM count it)', await pg.evaluate(`document.getElementById('guest-tpl').content.querySelectorAll('.guest').length === 1 && document.querySelectorAll('template .guest').length === 0`));
  check('this chromium has native invoker commands and the Popover API', await pg.evaluate(`document.documentElement.dataset.invokers === 'native' && !document.documentElement.classList.contains('no-popover')`));
  check('the herald’s log is a polite live region', await pg.evaluate(`(() => { const h = document.getElementById('herald'); return h.getAttribute('role') === 'log' && h.getAttribute('aria-live') === 'polite'; })()`));
  check('the herald opens proceedings', /Hear ye!/.test(await pg.evaluate(LAST_LINE)));
  check('the disorder is counted', await pg.evaluate(`document.getElementById('disorder').dataset.inversions`) === String(P.inversions(opening)));
  check('Objection! starts disabled (nothing to object to)', await pg.evaluate(`document.getElementById('btn-object').disabled`));
  await pg.shot('1-assembled');

  /* ------------------------------------------------------------ II. chaos, by mouse, through custom invoker commands */
  console.log('\nII. Chaos ensues (custom commands: --chaos)');
  {
    const r = P.rng(1131);
    let q = opening.slice();
    const expected = [];
    for (let i = 0; i < 14; i++) { const m = P.planMove(q, r); expected.push({m, line: P.proclaim(m, i), before: q}); q = P.applyMove(q, m); }
    let allMatch = true, linesMatch = true, firstOffence = -1, bannerOpen = false;
    for (let i = 0; i < expected.length; i++) {
      await pg.click('#btn-chaos');
      if (!same(await pg.evaluate(ORDER), P.applyMove(expected[i].before, expected[i].m))) allMatch = false;
      if (await pg.evaluate(LAST_LINE) !== expected[i].line) linesMatch = false;
      if (i === 0) bannerOpen = await pg.evaluate(`document.getElementById('proclamation').matches(':popover-open') && document.getElementById('proclamation').textContent === ${JSON.stringify(expected[0].line)}`);
      if (firstOffence < 0 && P.offended(expected[i].before, expected[i].m).length) firstOffence = i;
    }
    const types = new Set(expected.map(e => e.m.type));
    check('14 clicks: the DOM queue matches the seeded rules after every single move', allMatch);
    check('the herald proclaims each move, word for word', linesMatch);
    check('those 14 moves include before() cuts, after() deferrals and replaceWith() swaps', types.has('cut') && types.has('defer') && types.has('swap'), [...types].join(', '));
    check('the herald’s banner is a manual popover showing the latest line', bannerOpen);
    check('the log keeps only the last six proclamations', await pg.evaluate(`document.querySelectorAll('#herald p').length`) === 6);
    check('Bloop’s moves arrive without semicolons', expected.filter(e => e.m.actor === 'bloop' || e.m.target === 'bloop').every(e => !e.line.includes(';')));
    check('somebody cut in rudely, so Objection! is enabled', firstOffence >= 0 && !(await pg.evaluate(`document.getElementById('btn-object').disabled`)));
    check('a jostled guest is marked for the eye', await pg.evaluate(`!!document.querySelector('#queue .guest.jostled')`));
    check('guests standing after a junior are marked "out of place"', await pg.evaluate(`document.querySelectorAll('#queue .out-of-place').length > 0`));
  }
  await pg.shot('2-chaos');

  /* ------------------------------------------------------------ III. Objection! sustained */
  console.log('\nIII. Objection! (command="show-modal", command="close" value="sustained")');
  {
    const offender = await pg.evaluate(`window.__precedence.offence.move.actor`);
    await pg.click('#btn-object');
    check('the Objection! dialog opens modally', await pg.evaluate(`document.getElementById('objection').matches(':modal')`));
    const charge = await pg.evaluate(`document.getElementById('objection-charge').textContent`);
    check('the charge names the offender and who they passed', charge.includes(P.ALL[offender].name) && /has passed .+ How does the court rule\?/.test(charge), charge);
    await pg.click('#btn-sustain');
    check('the ruling closes the dialog with returnValue "sustained"', await pg.evaluate(`!document.getElementById('objection').open && document.getElementById('objection').returnValue === 'sustained'`));
    check('the offender is sent to the back with after()', (await pg.evaluate(ORDER)).at(-1) === offender, offender);
    check('the herald announces the escort', /escorted to the back of the queue/.test(await pg.evaluate(LAST_LINE)));
    check('Objection! is disabled again', await pg.evaluate(`document.getElementById('btn-object').disabled`));
  }

  /* ------------------------------------------------------------ IV. the keyboard walks the queue */
  console.log('\nIV. The keyboard walks the queue (roving tabindex)');
  {
    await pg.click('#btn-reset');
    check('the procession resets to the opening order', same(await pg.evaluate(ORDER), opening));
    check('exactly one guest is tabbable (tabindex="0"), the first', await pg.evaluate(`(() => { const z = [...document.querySelectorAll('#queue .guest')].filter(l => l.tabIndex === 0); return z.length === 1 && z[0] === document.querySelector('#queue .guest'); })()`));
    await pg.evaluate(`document.getElementById('btn-reset').focus()`);
    await pg.key('Tab');
    const focused = `document.activeElement?.dataset?.id`;
    check('Tab from the desk lands on the head of the queue', await pg.evaluate(focused) === opening[0]);
    await pg.key('ArrowDown');
    check('ArrowDown walks to the next guest', await pg.evaluate(focused) === opening[1]);
    check('the roving tabindex follows', await pg.evaluate(`document.activeElement.tabIndex === 0 && document.querySelectorAll('#queue .guest[tabindex="0"]').length === 1`));
    await pg.key('End');
    check('End walks to the back of the queue', await pg.evaluate(focused) === opening.at(-1));
    await pg.key('Home');
    check('Home walks to the front', await pg.evaluate(focused) === opening[0]);
    await pg.key('ArrowUp');
    check('ArrowUp at the front stays put', await pg.evaluate(focused) === opening[0]);
    await pg.key('Tab');
    check('Tab leaves the queue (it is one stop, not nine)', await pg.evaluate(`!document.activeElement.closest('#queue')`));
    await pg.key('Tab', {shift: true});
    check('Shift+Tab returns to the guest last focused', await pg.evaluate(focused) === opening[0]);

    // Gerald cuts in by keyboard
    await pg.evaluate(`document.querySelector('#queue [data-id="gerald"]').focus()`);
    const before = await pg.evaluate(ORDER);
    const gi = before.indexOf('gerald');
    await pg.key('ArrowUp', {alt: true});
    const after = await pg.evaluate(ORDER);
    check('Alt+ArrowUp: Gerald cuts ahead of the guest in front (before())', same(after, P.applyMove(before, {type: 'cut', actor: 'gerald', target: before[gi - 1]})), after.join(' '));
    check('Gerald keeps the focus after cutting', await pg.evaluate(focused) === 'gerald');
    check('the herald saw it', /^Gerald /.test(await pg.evaluate(LAST_LINE)));
    check('and Objection! is enabled', !(await pg.evaluate(`document.getElementById('btn-object').disabled`)));
    await pg.key('ArrowDown', {alt: true});
    check('Alt+ArrowDown: Gerald steps back behind the next guest (after())', same(await pg.evaluate(ORDER), before));
    check('a polite step back keeps the earlier offence on record', !(await pg.evaluate(`document.getElementById('btn-object').disabled`)));

    // Overruled
    await pg.key('ArrowUp', {alt: true});
    const preRuling = await pg.evaluate(ORDER);
    await pg.click('#btn-object');
    await pg.click('#btn-overrule');
    check('Objection overruled: nobody moves', same(await pg.evaluate(ORDER), preRuling));
    check('and Gerald honks in triumph', /Gerald honks in triumph/.test(await pg.evaluate(LAST_LINE)));

    // Dossier by keyboard
    await pg.evaluate(`document.querySelector('#queue [data-id="bartholomew"]').focus()`);
    await pg.key('Enter');
    check('Enter opens the focused guest’s dossier popover', await pg.evaluate(`document.getElementById('dossier-bartholomew').matches(':popover-open')`));
    check('Sir Bartholomew’s dossier is suitably dignified', /cut <em>for<\/em>/.test(await pg.evaluate(`document.querySelector('#dossier-bartholomew .dossier-motto').innerHTML`)));
    await pg.key('Escape');
    check('Escape light-dismisses it', !(await pg.evaluate(`document.getElementById('dossier-bartholomew').matches(':popover-open')`)));
    await pg.click('#queue [data-id="mittens"] .dossier-button');
    check('the Dossier button opens it too (command="toggle-popover")', await pg.evaluate(`document.getElementById('dossier-mittens').matches(':popover-open')`));
    await pg.shot('3-dossier');
    await pg.click('#queue [data-id="mittens"] .dossier-button');
    check('and closes it again', !(await pg.evaluate(`document.getElementById('dossier-mittens').matches(':popover-open')`)));
  }

  /* ------------------------------------------------------------ V. the rules, latecomers, the Chamberlain, the hall */
  console.log('\nV. Latecomers, the Lord Chamberlain and the Great Hall');
  {
    await pg.click('.masthead .link-button');
    check('the Rules of Precedence open once (command and popovertarget do not double-toggle)', await pg.evaluate(`document.getElementById('rules').matches(':popover-open')`));
    await pg.click('#rules button');
    check('"Understood" closes them (command="hide-popover")', !(await pg.evaluate(`document.getElementById('rules').matches(':popover-open')`)));

    await pg.click('#btn-arrive');
    check('a latecomer is stamped from the template and placed at the back with after()', (await pg.evaluate(ORDER)).at(-1) === 'knocker');
    check('the herald: "BOO! hihi", and Sir Bartholomew is not startled', /BOO! hihi.+not startled/.test(await pg.evaluate(LAST_LINE)), await pg.evaluate(LAST_LINE));
    for (let i = 0; i < 3; i++) await pg.click('#btn-arrive');
    const withLate = await pg.evaluate(ORDER);
    check('all four latecomers arrive, then the doors shut', withLate.length === 13 && await pg.evaluate(`document.getElementById('btn-arrive').disabled`));
    check('the Soup has joined the queue anyway', withLate.includes('soup'));

    await pg.click('#btn-restore');
    const restored = await pg.evaluate(ORDER);
    check('the Lord Chamberlain restores perfect precedence', same(restored, P.sortedIds(withLate)), restored.join(' '));
    check('the disorder counter agrees', await pg.evaluate(`document.getElementById('disorder').textContent`) === 'In perfect order.');
    check('the herald counts the Chamberlain’s moves', new RegExp(`in ${P.restorePlan(withLate).length} moves?`).test(await pg.evaluate(LAST_LINE)));
    check('no guest is marked out of place', await pg.evaluate(`document.querySelectorAll('#queue .out-of-place').length === 0`));
    await pg.shot('4-restored');

    for (let i = 0; i < 13; i++) await pg.click('#btn-admit');
    check('all thirteen are admitted to the Great Hall, in order', same(await pg.evaluate(`[...document.querySelectorAll('#hall > .guest')].map(l => l.dataset.id)`), restored));
    check('every admission observed precedence', /13 seated: 13 with propriety, 0 scandals/.test(await pg.evaluate(`document.getElementById('tally').textContent`)));
    check('the queue is empty and the admit button rests', await pg.evaluate(`document.querySelectorAll('#queue .guest').length === 0 && document.getElementById('btn-admit').disabled`));
    check('seated guests are not tabbable', await pg.evaluate(`[...document.querySelectorAll('#hall .guest')].every(l => l.tabIndex === -1)`));
    await pg.shot('5-seated');

    await pg.click('#btn-reset');
    await pg.click('#btn-admit');
    const head = opening[0];
    const scandal = head !== 'patron';
    check('admitting a junior ahead of the Patron is a scandal', scandal ? /Scandal! The Patron still waits outside/.test(await pg.evaluate(LAST_LINE)) : /Precedence observed/.test(await pg.evaluate(LAST_LINE)), await pg.evaluate(LAST_LINE));
  }

  /* ------------------------------------------------------------ VI. a different seed */
  console.log('\nVI. Another seed, another scandal');
  {
    await pg.goto(PAGE + '?seed=7');
    check('?seed=7 gives the seeded opening queue for 7', same(await pg.evaluate(ORDER), P.openingQueue(7)));
    check('and shows the seed', await pg.evaluate(`document.getElementById('seed').textContent`) === '7');
    await pg.close();
  }

  /* ------------------------------------------------------------ VII. without invoker commands */
  console.log('\nVII. A browser without invoker commands (scripted fallback)');
  {
    const fb = await newPage({before: `delete HTMLButtonElement.prototype.command; delete HTMLButtonElement.prototype.commandForElement;`});
    await fb.goto(PAGE);
    check('the hall notices and wires the buttons itself', await fb.evaluate(`document.documentElement.dataset.invokers`) === 'scripted');
    await fb.click('#btn-chaos');
    const r = P.rng(1131), m = P.planMove(opening, r);
    check('one click is exactly one move (native behaviour is suppressed, not doubled)', same(await fb.evaluate(ORDER), P.applyMove(opening, m)));
    await fb.evaluate(`document.querySelector('#queue [data-id="gerald"]').focus()`);
    const before = await fb.evaluate(ORDER);
    await fb.key('ArrowUp', {alt: true});
    const bolted = before.indexOf('gerald') > 0 && P.offended(before, {type: 'cut', actor: 'gerald', target: before[before.indexOf('gerald') - 1]}).length > 0;
    check('Gerald cuts in (and is caught)', bolted && !(await fb.evaluate(`document.getElementById('btn-object').disabled`)));
    await fb.click('#btn-object');
    check('Objection! still opens the modal dialog', await fb.evaluate(`document.getElementById('objection').matches(':modal')`));
    check('with the charge written', /Gerald has passed/.test(await fb.evaluate(`document.getElementById('objection-charge').textContent`)));
    await fb.click('#btn-sustain');
    check('Sustained still sends Gerald to the back', !(await fb.evaluate(`document.getElementById('objection').open`)) && (await fb.evaluate(ORDER)).at(-1) === 'gerald');
    await fb.click('.masthead .link-button');
    check('the rules popover toggles exactly once', await fb.evaluate(`document.getElementById('rules').matches(':popover-open')`));
    await fb.click('#rules button');
    check('and closes', !(await fb.evaluate(`document.getElementById('rules').matches(':popover-open')`)));
    await fb.close();
  }

  /* ------------------------------------------------------------ VIII. a narrow screen */
  console.log('\nVIII. A narrow screen (390 px)');
  {
    const sm = await newPage({width: 390, height: 844});
    await sm.goto(PAGE);
    for (let i = 0; i < 4; i++) await sm.click('#btn-arrive');
    check('no sideways scrolling at 390 px, even with the longest names', await sm.evaluate(`document.documentElement.scrollWidth <= 390`), String(await sm.evaluate(`document.documentElement.scrollWidth`)));
    check('Sir Bartholomew’s full name fits inside his card', await sm.evaluate(`(() => { const n = document.querySelector('[data-id="bartholomew"] .name'), c = n.closest('.guest').getBoundingClientRect(), r = n.getBoundingClientRect(); return r.right <= c.right && r.left >= c.left; })()`));
    await sm.shot('6-narrow');
    await sm.close();
  }

  check('no console errors or exceptions anywhere', problems.length === 0, problems.join(' | '));
  ws.close();
} catch (err) {
  fail++;
  console.log(`  REFUSED   the rehearsal itself: ${err.stack || err}`);
}

console.log(`\n${pass} admitted, ${fail} refused\n`);
await cleanup();
process.exit(fail ? 1 : 0);
