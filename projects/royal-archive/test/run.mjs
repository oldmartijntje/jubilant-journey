#!/usr/bin/env node
// The Keeper of the Rolls' inspection: drives headless chromium (ALWAYS --mute-audio) over the DevTools protocol. No dependencies.
// Four visits: the full Archive, the Archive with a (stubbed) EyeDropper, the Archive in a browser without one, and from file://.
//   node projects/royal-archive/test/run.mjs
//   SHOTS=some/dir node projects/royal-archive/test/run.mjs     (also saves screenshots there)
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {serve} from '../serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CHROMIUM = process.env.CHROMIUM || '/usr/bin/chromium';
const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  SEALED ' : '  TORN   '} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing (borrowed from the Tapestry Works) */
// The profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
async function launch() {
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  const chrome = spawn(CHROMIUM, ['--headless', '--mute-audio', '--no-first-run', '--no-default-browser-check',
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

  // A fresh tab. `preload` runs before any of the page's own scripts.
  async function newPage(preload) {
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
    const S = (m, p) => send(m, p, sessionId);
    listeners.push(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
    });
    await S('Runtime.enable'); await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', {width: 1100, height: 1000, deviceScaleFactor: 1, mobile: false});
    if (preload) await S('Page.addScriptToEvaluateOnNewDocument', {source: preload});
    const evaluate = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const goto = async url => {
      await S('Page.navigate', {url});
      for (let i = 0; i < 150; i++) {
        await sleep(100);
        try { if (await evaluate(`document.readyState === 'complete' && document.documentElement.dataset.ready === 'yes'`)) return true; } catch { /* still loading */ }
      }
      return false;
    };
    // A real click, through the input pipeline (so it counts as a user gesture), on the middle of an element.
    const click = async sel => {
      const [x, y] = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'});
        const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      await sleep(30);
    };
    // Do something, then wait until the reading room has unrolled (or refused) one more scroll.
    const unrolled = async (action, ms = 10000) => {
      const before = await evaluate(`archive.state.unrolls`);
      await action();
      const t = Date.now();
      while (Date.now() - t < ms) {
        if (await evaluate(`archive.state.unrolls`) > before) { await evaluate(`archive.settled()`); return true; }
        await sleep(40);
      }
      return false;
    };
    const room = () => evaluate(`({
      shown: archive.state.shown, reading: !document.querySelector('#reading').hidden, refused: !document.querySelector('#refusal').hidden,
      decree: document.querySelector('#scroll-decree').textContent, petitioner: document.querySelector('#scroll-petitioner').textContent,
      sealColour: document.querySelector('#scroll-seal').dataset.colour, sealFill: document.querySelector('#scroll-seal .wax')?.getAttribute('fill'),
      sealText: [...document.querySelectorAll('#scroll-seal text')].map(t => t.textContent),
      title: document.querySelector('#refusal-title').textContent, detail: document.querySelector('#refusal-detail').textContent,
      browser: document.querySelector('#refusal-browser').textContent, hash: location.hash })`);
    const shot = async name => {
      if (!SHOTS) return;
      await sleep(700);   // let the scroll finish unrolling
      fs.mkdirSync(SHOTS, {recursive: true});
      const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
    };
    const closeTab = () => send('Target.closeTarget', {targetId});
    return {S, evaluate, goto, click, unrolled, room, shot, closeTab};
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

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const PAGE = `${BASE}/index.html`;
const typeInto = (sel, text) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(text)}; e.dispatchEvent(new Event('input', {bubbles: true})); })()`;
const EVIL = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script><b>Bold claims</b> & "quotes"';

console.log('\nThe Keeper of the Rolls inspects the Royal Archive of Sealed Scrolls');

/* ------------------------------------------------------------- I. the full Archive */
await visit('I. The Archive: seal, copy, open elsewhere, nibble, refuse', async B => {
  const P = await B.newPage();
  const {evaluate, goto, click, unrolled, room, shot} = P;
  check('the Archive opened', await goto(PAGE));
  check('the reading room starts empty, the shelves are stocked', await evaluate(`!document.querySelector('#empty-room').hidden && document.querySelectorAll('#shelf-historic li').length === 5`));
  check('the seal preview shows the petitioner\'s initials', await evaluate(`[...document.querySelectorAll('#seal-preview text')].every(t => t.textContent === 'SBW')`));

  // Seal the default decree.
  check('sealing unrolls the scroll in the reading room', await unrolled(() => click('#seal')));
  const ceremony = await evaluate(`document.querySelector('#ceremony').textContent`);
  check('the Archivist reports the shrinkage with ceremony', /^The decree is reduced by \d+%\. The Archivist is (delighted|pleased|nods)/.test(ceremony), ceremony);
  const link = await evaluate(`document.querySelector('#link').value`);
  check('the link carries the scroll in its fragment', link.startsWith(PAGE + '#scroll=g.') && /^[A-Za-z0-9_-]+$/.test(link.split('#scroll=g.')[1]), `${link.length} characters`);
  const decree = await evaluate(`document.querySelector('#decree').value`);
  let r = await room();
  check('the unrolled scroll matches the decree', r.reading && r.decree === decree && r.petitioner === 'Sir Bartholomew Wigglesworth III' && r.sealColour === '#7a1f2b');
  check('the Archivist\'s notes show the gzip header: 1f 8b 08 …', await evaluate(`[...document.querySelectorAll('#hexdump span')].slice(0, 10).map(s => s.textContent).join(' ')`) === '1f 8b 08 00 00 00 00 00 00 03' ||
    /^1f 8b 08 00 00 00 00 00 0[0-4] [0-9a-f]{2}$/.test(await evaluate(`[...document.querySelectorAll('#hexdump span')].slice(0, 10).map(s => s.textContent).join(' ')`)),
    await evaluate(`[...document.querySelectorAll('#hexdump span')].slice(0, 10).map(s => s.textContent).join(' ')`));
  const fields = await evaluate(`[...document.querySelectorAll('#fields tbody tr')].map(tr => tr.children[1].textContent + ' = ' + tr.children[2].textContent)`);
  check('…and explains them, field by field, with the trailer', fields.length === 8 && /Magic/.test(fields[0]) && /8 = deflate/.test(fields[1]) && /not recorded/.test(fields[3]) && /Operating system/.test(fields[5]) && /CRC-32/.test(fields[6]), fields.join('; '));
  check('the scroll joins this visit\'s shelf', await evaluate(`document.querySelectorAll('#shelf-visit li a').length === 1`));
  await shot('1-sealed');

  // Copy.
  await B.send('Browser.grantPermissions', {origin: BASE, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite']});
  await click('#copy');
  await sleep(150);
  const status = await evaluate(`document.querySelector('#copy-status').textContent`);
  const clip = await evaluate(`navigator.clipboard.readText().catch(e => 'unreadable: ' + e.name)`);
  check('"Copy" puts the link on the clipboard', /^Copied/.test(status) && clip === link, `${status} | clipboard ${clip === link ? 'holds the link' : clip.slice(0, 60)}`);

  // Open it in a new page.
  const Q = await B.newPage();
  check('the copied link opens in a fresh tab', await Q.goto(clip === link ? clip : link));
  r = await Q.room();
  check('and unrolls: the same decree, petitioner and seal', r.reading && r.decree === decree && r.petitioner === 'Sir Bartholomew Wigglesworth III' && r.sealColour === '#7a1f2b' && r.sealText.every(t => t === 'SBW'));
  check('with the Archivist\'s notes', await Q.evaluate(`!document.querySelector('#notes').hidden && document.querySelectorAll('#fields tbody tr').length === 8`));
  await Q.shot('2-opened');
  await Q.closeTab();

  // Bloop nibbles.
  check('Bloop nibbles, and the Archivist tries to unroll it', await unrolled(() => click('#nibble')));
  r = await room();
  check('the nibbled scroll is refused: the seal is broken', r.refused && !r.reading && r.title === 'The seal is broken. This scroll has been nibbled.' && r.shown.kind === 'crc', r.title);
  check('the refusal gives both checksums, and mentions tooth marks', /CRC-32 [0-9a-f]{8}, but the words within now sum to [0-9a-f]{8}/.test(r.detail) && /tooth marks/.test(r.detail), r.detail);
  check('it quotes the browser\'s own DecompressionStream', /DecompressionStream said: \w*Error/.test(r.browser), r.browser);
  check('the nibbled byte is marked in the hex', await evaluate(`document.querySelectorAll('#hexdump .b-nibbled').length === 1`));
  check('the nibble report names the byte', /Bloop nibbled byte \d+ \([0-9a-f]{2} became [0-9a-f]{2}\)/.test(await evaluate(`document.querySelector('#nibble-report').textContent`)));
  await shot('3-nibbled');
  const nibbledLink = await evaluate(`location.href`);
  const N = await B.newPage();
  await N.goto(nibbledLink);
  check('a nibbled link opened afresh is refused just the same', (await N.room()).shown.kind === 'crc');
  await N.closeTab();

  // An HTML-injection decree.
  await evaluate(typeInto('#decree', EVIL));
  await evaluate(typeInto('#petitioner', '<i>Bloop</i>'));
  check('sealing a decree full of HTML', await unrolled(() => click('#seal')));
  r = await room();
  check('it is shown as text, exactly', r.decree === EVIL && r.petitioner === '<i>Bloop</i>');
  check('no element was made from it, and nothing ran', await evaluate(`!document.querySelector('#scroll-decree *, #scroll-petitioner *, main img') && window.__pwned === undefined`));
  const evilLink = await evaluate(`document.querySelector('#link').value`);
  const E = await B.newPage();
  await E.goto(evilLink);
  await sleep(300);
  r = await E.room();
  check('opened from its link (untrusted input), still only text', r.decree === EVIL && await E.evaluate(`!document.querySelector('#scroll-decree *, #scroll-petitioner *, main img') && window.__pwned === undefined`));
  check('the shelf shows its title as text too', await evaluate(`document.querySelector('#shelf-visit li a').textContent.startsWith('<img') && !document.querySelector('#shelf-visit img')`));
  await E.closeTab();

  // The historic shelf.
  for (const [i, want] of [[0, 'THE SOUP BAN'], [1, 'THE SEMICOLON TAX'], [2, 'THE LAMP ACCORD']]) {
    await unrolled(() => click(`#shelf-historic li:nth-child(${i + 1}) a`));
    r = await room();
    check(`historic: ${want.toLowerCase()} unrolls`, r.reading && r.decree.startsWith(want), `${r.petitioner}; ${r.sealColour}`);
  }
  await shot('4-historic');
  await unrolled(() => click('#shelf-historic li:nth-child(4) a'));
  r = await room();
  check('historic: the Treaty of Cheese is refused, nibbled in storage', r.refused && r.shown.kind === 'crc');
  await unrolled(() => click('#shelf-historic li:nth-child(5) a'));
  r = await room();
  check('historic: the Endless Decree of Bloop (a zip bomb) is refused', r.refused && r.title === 'The Archivist refuses to unroll a scroll longer than the palace.', r.detail);
  await shot('5-palace');

  // Hand-written mischief in the address bar.
  for (const [frag, kind] of [['#scroll=g.%3Cscript%3E', 'not-a-scroll'], ['#scroll=g.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'not-a-scroll'], ['#scroll=d.____', 'torn'], ['#scroll=g.' + 'A'.repeat(30000), 'heavy']]) {
    await unrolled(() => evaluate(`location.hash = ${JSON.stringify(frag)}`));
    r = await room();
    check(`a forged link (${frag.slice(0, 26)}${frag.length > 26 ? '…' : ''}) is refused: ${kind}`, r.refused && r.shown.kind === kind, r.title);
  }

  // The economy roll.
  await evaluate(typeInto('#decree', 'Economy is a virtue. '.repeat(10)));
  await evaluate(typeInto('#petitioner', 'The Lord High Exchequer'));
  await evaluate(`document.querySelector('input[value="deflate-raw"]').click()`);
  check('an economy roll seals and unrolls', await unrolled(() => click('#seal')) && (await room()).decree === 'Economy is a virtue. '.repeat(10));
  check('its link says d., and its notes have no header to annotate', await evaluate(`document.querySelector('#link').value.includes('#scroll=d.') && document.querySelector('#fields').hidden && /no checksum/.test(document.querySelector('#notes-summary').textContent)`));
  await unrolled(() => click('#nibble'));
  r = await room();
  const report = await evaluate(`document.querySelector('#nibble-report').textContent`);
  check('a nibbled economy roll is either refused as damaged or slips through unnoticed (and the report says so)',
    (r.refused && ['torn', 'garbled', 'not-a-scroll'].includes(r.shown.kind)) || (r.reading && /noticed nothing amiss/.test(report)), r.refused ? r.title : report);

  check('this visit\'s shelf holds all three scrolls', await evaluate(`document.querySelectorAll('#shelf-visit li a').length === 3`));
  await goto(PAGE);
  check('and remembers them on reload (sessionStorage)', await evaluate(`document.querySelectorAll('#shelf-visit li a').length === 3`));
});

/* ------------------------------------------------------------- II. EyeDropper, stubbed */
await visit('II. A browser with an EyeDropper (stubbed: the headless one cannot see a screen)', async B => {
  const stub = `window.EyeDropper = class { open() { window.__dropped = (window.__dropped || 0) + 1; return Promise.resolve({sRGBHex: '#1e90ff'}); } };`;
  const P = await B.newPage(stub);
  const {evaluate, goto, click, unrolled, room, shot} = P;
  check('the Archive opened', await goto(PAGE));
  check('the eye-dropper button is offered', await evaluate(`!document.querySelector('#eyedropper').hidden && /click any colour/.test(document.querySelector('#eyedropper-note').textContent)`));
  await click('#eyedropper');
  await sleep(100);
  const s = await evaluate(`({dropped: window.__dropped, wax: archive.state.wax, input: document.querySelector('#wax').value, preview: document.querySelector('#seal-preview .wax').getAttribute('fill'), hex: document.querySelector('#wax-hex').textContent})`);
  check('a click opens the EyeDropper, and the wax takes its colour', s.dropped === 1 && s.wax === '#1e90ff' && s.input === '#1e90ff' && s.preview === '#1e90ff', JSON.stringify(s));
  check('and the label says where it came from', /taken from your screen/.test(s.hex));
  await shot('6-eyedropper');
  await unrolled(() => click('#seal'));
  const r = await room();
  check('the sealed scroll wears the dropped colour', r.sealColour === '#1e90ff' && r.sealFill === '#1e90ff');
  const Q = await B.newPage();
  await Q.goto(await evaluate(`document.querySelector('#link').value`));
  check('so does the scroll opened from its link', (await Q.room()).sealFill === '#1e90ff');
  await Q.closeTab();
  // A petitioner who presses Escape.
  await evaluate(`window.EyeDropper = class { open() { return Promise.reject(new DOMException('The user canceled the selection.', 'AbortError')); } }`);
  await click('#eyedropper');
  await sleep(100);
  check('pressing Escape leaves the wax alone, with dignity', await evaluate(`archive.state.wax === '#1e90ff' && /changed their mind/.test(document.querySelector('#eyedropper-note').textContent)`));
  // An eye-dropper that answers in rgb().
  await evaluate(`window.EyeDropper = class { open() { return Promise.resolve({sRGBHex: 'rgb(12, 200, 34)'}); } }`);
  await click('#eyedropper');
  await sleep(100);
  check('an answer in rgb() is understood', await evaluate(`archive.state.wax`) === '#0cc822');
});

/* ------------------------------------------------------------- III. no EyeDropper */
await visit('III. A browser with no EyeDropper: the pot of wax', async B => {
  const P = await B.newPage('delete window.EyeDropper;');
  const {evaluate, goto, click, unrolled, room, shot} = P;
  check('the Archive opened', await goto(PAGE));
  check('EyeDropper really is gone', await evaluate(`typeof EyeDropper`) === 'undefined');
  check('no eye-dropper button; the note points to the pot', await evaluate(`document.querySelector('#eyedropper').hidden && /choose your wax from the pot/.test(document.querySelector('#eyedropper-note').textContent)`));
  check('the colour input is there', await evaluate(`document.querySelector('#wax').type === 'color' && document.querySelector('#wax').offsetWidth > 0`));
  await evaluate(typeInto('#wax', '#336699'));
  check('choosing from the pot colours the seal', await evaluate(`archive.state.wax === '#336699' && document.querySelector('#seal-preview .wax').getAttribute('fill') === '#336699'`));
  await evaluate(typeInto('#petitioner', 'Mom'));
  await evaluate(typeInto('#decree', 'hi ^^'));
  await unrolled(() => click('#seal'));
  const r = await room();
  check('a tiny decree from Mom: sealed in her colour, with her initial', r.decree === 'hi ^^' && r.sealFill === '#336699' && r.sealText.every(t => t === 'M'));
  check('it grew, and the Archivist is embarrassed', /grown by \d+%\. The Archivist is embarrassed/.test(await evaluate(`document.querySelector('#ceremony').textContent`)));
  await shot('7-mom');
});

/* ------------------------------------------------------------- IV. from file:// */
await visit('IV. Opened from file://', async B => {
  const P = await B.newPage();
  const url = pathToFileURL(path.join(ROOT, 'index.html')).href;
  check('the Archive opens from disk', await P.goto(url));
  await P.unrolled(() => P.click('#seal'));
  const link = await P.evaluate(`document.querySelector('#link').value`);
  check('and seals a file:// link', link.startsWith(url + '#scroll=g.'));
  const Q = await B.newPage();
  await Q.goto(link);
  check('which unrolls in a new tab', (await Q.room()).reading);
});

server.close();
console.log(`\n${pass} sealed, ${fail} torn. ${fail ? 'The Keeper sends for fresh wax.' : 'Every scroll is in order. The Archivist is pleased.'}`);
process.exit(fail ? 1 : 0);
