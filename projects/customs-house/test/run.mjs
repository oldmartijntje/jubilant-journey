#!/usr/bin/env node
// The Customs Inspection: drives headless chromium (ALWAYS --mute-audio) over the DevTools protocol.
// No real hardware is touched: fake navigator.usb / navigator.bluetooth / navigator.geolocation are
// injected before the page loads, and a second run confiscates them all. No dependencies.
//   node projects/customs-house/test/run.mjs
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
  console.log(`${ok ? '  STAMPED' : '  SMUDGED'} ${name}${detail ? `  (${detail})` : ''}`);
};

/* ------------------------------------------------------------- browser plumbing */
// The profile lives in a gitignored folder (test/.profile-*) and is removed afterwards.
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
const requests = [];
listeners.push(msg => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
  if (msg.method === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', {accept: true});
});
await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable'); await S('Network.enable');

async function evaluate(expr) {
  const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function goto(url, readyExpr = `document.documentElement.dataset.ready === 'yes'`) {
  await S('Page.navigate', {url});
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    try { if (await evaluate(readyExpr)) return true; } catch { /* still loading */ }
  }
  return false;
}
async function inject(source) {
  const {identifier} = await S('Page.addScriptToEvaluateOnNewDocument', {source});
  return () => S('Page.removeScriptToEvaluateOnNewDocument', {identifier});
}

/* ------------------------------------------------------------- the fake gadgets */
// Every fake device also carries open/claimInterface/transfer methods that record a "violation"
// if anyone calls them: the Officer must only read papers.
const FAKES = `(() => {
  const log = window.__customs = {violations: [], forgotten: 0, usbQueue: [], btQueue: [], geoCalls: 0, geoCoords: null};
  const forbid = name => () => { log.violations.push(name); return Promise.reject(new Error('customs violation')); };
  const ep = (n, direction, type) => ({endpointNumber: n, direction, type, packetSize: 64});
  const usbDevice = o => Object.assign({
    vendorId: 0x1234, productId: 0x5678, manufacturerName: 'Acme Gadgetry', productName: 'Widget', serialNumber: 'SN-TOPSECRET-42',
    deviceClass: 0, deviceSubclass: 0, deviceProtocol: 0, usbVersionMajor: 2, usbVersionMinor: 0, deviceVersionMajor: 1, deviceVersionMinor: 0,
    configurations: [{configurationValue: 1, configurationName: 'Default', interfaces: [{interfaceNumber: 0, alternates: [
      {alternateSetting: 0, interfaceClass: 0xff, interfaceSubclass: 0, interfaceProtocol: 0, interfaceName: 'Gizmo', endpoints: [ep(1, 'in', 'bulk'), ep(2, 'out', 'bulk')]}]}]}],
    open: forbid('open'), close: forbid('close'), selectConfiguration: forbid('selectConfiguration'), claimInterface: forbid('claimInterface'),
    controlTransferIn: forbid('controlTransferIn'), controlTransferOut: forbid('controlTransferOut'),
    transferIn: forbid('transferIn'), transferOut: forbid('transferOut'), reset: forbid('reset'),
    forget: () => { log.forgotten++; return Promise.resolve(); },
  }, o);
  log.usbDevice = usbDevice; log.ep = ep;
  const usb = {requestDevice: opts => { log.usbOpts = JSON.stringify(opts); const d = log.usbQueue.shift();
    return d ? Promise.resolve(d) : Promise.reject(new DOMException('No device selected.', 'NotFoundError')); },
    getDevices: forbid('getDevices')};
  const bluetooth = {requestDevice: opts => { log.btOpts = JSON.stringify(opts); const d = log.btQueue.shift();
    return d ? Promise.resolve(Object.assign({id: 'OPAQUE-BT-ID', gatt: {connect: forbid('gatt.connect')},
      forget: () => { log.forgotten++; return Promise.resolve(); }}, d))
             : Promise.reject(new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError')); },
    getDevices: forbid('bluetooth.getDevices')};
  const geolocation = {getCurrentPosition: (ok, err) => { log.geoCalls++;
      setTimeout(() => log.geoCoords ? ok({coords: {latitude: log.geoCoords[0], longitude: log.geoCoords[1], accuracy: 30}, timestamp: Date.now()})
                                     : err({code: 1, message: 'denied'}), 20); },
    watchPosition: forbid('watchPosition')};
  for (const [k, v] of Object.entries({usb, bluetooth, geolocation}))
    Object.defineProperty(Navigator.prototype, k, {get: () => v, configurable: true});
})();`;

try {
  console.log('\nThe Customs Inspection of His Mothship\'s Customs House');

  /* ---------------------------------------------- I. a well-equipped browser */
  console.log('\nI. A well-equipped browser (fake gadgets at every desk)');
  const native = {};
  {
    const undo = await inject(FAKES);
    problems.length = 0; requests.length = 0;
    check('the Customs House opened', await goto(`${BASE}/index.html`));
    Object.assign(native, await evaluate(`({geoEl: typeof HTMLGeolocationElement === 'function', wt: typeof WebTransport === 'function'})`));
    const audit = await evaluate(`[...document.querySelectorAll('#audit tr')].map(r => [r.cells[0].textContent, r.dataset.ok])`);
    check('the Herald\'s Audit lists six customs', audit.length === 6);
    check('WebUSB, Web Bluetooth and Geolocation are present', ['WebUSB', 'Web Bluetooth', 'Geolocation API'].every(f => audit.find(a => a[0] === f)?.[1] === 'true'));
    check('the ground is a secure context', audit.find(a => a[0] === 'Secure context')?.[1] === 'true');
    console.log('     audit: ' + audit.map(a => `${a[0]}=${a[1]}`).join('; '));
    console.log(`     native <geolocation> element in this chromium: ${native.geoEl ? 'present' : 'regrettably absent'}; WebTransport: ${native.wt ? 'present' : 'absent'}`);
    check('the Courier explains he never arrives', /never arrives/.test(await evaluate(`document.querySelector('#courier-out').textContent`)) === native.wt);

    // The USB desk: a vendor-specific widget.
    const w = await evaluate(`(async () => {
      __customs.usbQueue.push(__customs.usbDevice({}));
      document.querySelector('#usb-button').click();
      await new Promise(r => setTimeout(r, 200));
      const out = document.querySelector('#usb-out');
      return {opts: __customs.usbOpts, text: out.textContent, verdict: out.dataset.verdict,
              stamp: out.querySelector('.stamp strong')?.textContent, rows: [...out.querySelectorAll('tr')].map(r => r.cells[0].textContent),
              forgot: document.querySelector('#usb-forgot').textContent, forgotten: __customs.forgotten,
              anywhere: document.documentElement.outerHTML.includes('TOPSECRET')};
    })()`);
    check('requestDevice was asked with filters: []', w.opts === '{"filters":[]}', w.opts);
    check('vendor and product ids appear in hex', w.text.includes('0x1234') && w.text.includes('0x5678'));
    check('maker, product, class and interfaces are declared', /Acme Gadgetry/.test(w.text) && /Vendor Specific/.test(w.text) && /Interface 0/.test(w.text) && /in bulk, out bulk/.test(w.text));
    check("the serial number is \"redacted for the visitor's privacy\"", /Redacted for the visitor's privacy/.test(w.text));
    check('and appears nowhere in the whole document', !w.anywhere);
    check('stamped Admitted (under observation)', w.verdict === 'admitted' && w.stamp === 'Admitted' && /observation/.test(w.text));
    check('the page asked the browser to forget the gadget afterwards', w.forgotten === 1 && /forget/.test(w.forgot));

    const kb = await evaluate(`(async () => {
      __customs.usbQueue.push(__customs.usbDevice({productName: 'Royal Typewriter', serialNumber: '',
        configurations: [{configurationValue: 1, configurationName: '', interfaces: [{interfaceNumber: 0, alternates: [
          {alternateSetting: 0, interfaceClass: 3, interfaceSubclass: 1, interfaceProtocol: 1, interfaceName: '', endpoints: [__customs.ep(1, 'in', 'interrupt')]}]}]}]}));
      document.querySelector('#usb-button').click();
      await new Promise(r => setTimeout(r, 200));
      const out = document.querySelector('#usb-out');
      return {verdict: out.dataset.verdict, text: out.textContent};
    })()`);
    check("a keyboard is Refused: His Mothship's keyboards are off limits", kb.verdict === 'refused' && /keyboards are off limits/.test(kb.text));
    check('a device without a serial says so plainly', /\(none carried\)/.test(kb.text));

    const tiny = await evaluate(`(async () => {
      __customs.usbQueue.push(__customs.usbDevice({productName: 'Flea', configurations: [{configurationValue: 1, configurationName: '',
        interfaces: [{interfaceNumber: 0, alternates: [{alternateSetting: 0, interfaceClass: 0xff, interfaceSubclass: 0, interfaceProtocol: 0, interfaceName: '', endpoints: []}]}]}]}));
      document.querySelector('#usb-button').click();
      await new Promise(r => setTimeout(r, 200));
      return document.querySelector('#usb-out').textContent;
    })()`);
    check('an endpointless flea is Quarantined: suspiciously small', /Quarantined/.test(tiny) && /Suspiciously small/.test(tiny));

    const evil = await evaluate(`(async () => {
      __customs.usbQueue.push(__customs.usbDevice({productName: '<img src=x onerror="window.__pwned=1">', manufacturerName: '<b>Bold Ltd</b>'}));
      document.querySelector('#usb-button').click();
      await new Promise(r => setTimeout(r, 300));
      const out = document.querySelector('#usb-out');
      return {imgs: out.querySelectorAll('img, b').length, text: out.textContent, pwned: window.__pwned ?? null};
    })()`);
    check('hostile device names are printed as text, never parsed as HTML', evil.imgs === 0 && evil.text.includes('<img src=x') && evil.pwned === null);

    const cancel = await evaluate(`(async () => {
      document.querySelector('#usb-button').click();
      await new Promise(r => setTimeout(r, 200));
      return document.querySelector('#usb-out').textContent;
    })()`);
    check('cancelling the chooser leaves the Officer to his crossword', /crossword/.test(cancel));

    // The Bluetooth desk.
    const bt = async name => evaluate(`(async () => {
      __customs.btQueue.push(${JSON.stringify(name === undefined ? {} : {name})});
      document.querySelector('#bt-button').click();
      await new Promise(r => setTimeout(r, 200));
      const out = document.querySelector('#bt-out');
      return {opts: __customs.btOpts, verdict: out.dataset.verdict, text: out.textContent, id: document.documentElement.outerHTML.includes('OPAQUE-BT-ID')};
    })()`);
    const gerald = await bt('Gerald the Goose');
    check('requestDevice was asked with acceptAllDevices: true', gerald.opts === '{"acceptAllDevices":true}', gerald.opts);
    check('Gerald is refused and sent to the Goose Ministry', gerald.verdict === 'refused' && /separate Ministry/.test(gerald.text));
    check('the opaque Bluetooth id is never shown', !gerald.id);
    const lamp = await bt('Porch Lamp 3000');
    check('a lamp is admitted with full honours', lamp.verdict === 'admitted' && /God save the lamp/.test(lamp.text));
    const shy = await bt(undefined);
    check('a nameless gadget is quarantined', shy.verdict === 'quarantined' && /declined to say/.test(shy.text));

    // The Cartographer.
    const geo = await evaluate(`(async () => {
      const before = __customs.geoCalls;
      __customs.geoCoords = [40.712776, -74.005974];
      const g = document.querySelector('#geo-element'), b = document.querySelector('#geo-button');
      if (g) {
        // The native element only fires on a real, trusted click; play the browser's part.
        Object.defineProperty(g, 'position', {value: {coords: {latitude: 40.712776, longitude: -74.005974}}, configurable: true});
        g.dispatchEvent(new Event('location'));
      } else b.click();
      await new Promise(r => setTimeout(r, 200));
      return {before, after: __customs.geoCalls, via: g ? 'element' : 'button', text: document.querySelector('#geo-out').textContent,
              how: document.querySelector('#geo-how').textContent, precise: /40\\.7|74\\.0/.test(document.documentElement.outerHTML)};
    })()`);
    check('location was not requested before any click', geo.before === 0);
    check(`the Cartographer is served by the ${geo.via}`, geo.via === (native.geoEl ? 'element' : 'button') && geo.how.length > 0);
    if (geo.via === 'element') check('and the element made no navigator.geolocation call of its own', geo.after === 0);
    if (geo.via === 'button') check('the button called navigator.geolocation exactly once', geo.after === 1);
    check('New York is 1,004 leagues from the Porch Light, flying NE', /1,004 leagues from the Porch Light/.test(geo.text) && /fly NE/.test(geo.text), geo.text);
    check('coordinates shown only to whole degrees', /about 41°N, 74°W/.test(geo.text) && !geo.precise);

    const denied = await evaluate(`(async () => {
      __customs.geoCoords = null;
      const g = document.querySelector('#geo-element');
      if (g) { Object.defineProperty(g, 'position', {value: null, configurable: true});
               Object.defineProperty(g, 'error', {value: {code: 1}, configurable: true}); g.dispatchEvent(new Event('location')); }
      else document.querySelector('#geo-button').click();
      await new Promise(r => setTimeout(r, 200));
      return document.querySelector('#geo-out').textContent;
    })()`);
    check('declining is respected (a sea monster is drawn instead)', /sea monster/.test(denied));

    // The Customs Promise, verified.
    const kept = await evaluate(`(async () => ({
      ls: localStorage.length, ss: sessionStorage.length, cookie: document.cookie,
      idb: (await indexedDB.databases()).length, caches: (await caches.keys()).length,
      violations: __customs.violations}))()`);
    check('no USB device was opened, claimed or transferred to; no GATT connection', kept.violations.length === 0, kept.violations.join(','));
    check('nothing in localStorage, sessionStorage, cookies, IndexedDB or caches',
      kept.ls === 0 && kept.ss === 0 && kept.cookie === '' && kept.idb === 0 && kept.caches === 0, JSON.stringify(kept));
    const foreign = requests.filter(u => !/\/(index\.html|customs\.js|main\.js)$/.test(new URL(u).pathname) || !u.startsWith(BASE));
    check('the only requests were for the page itself', foreign.length === 0 && requests.length >= 3, foreign.join(' ') || `${requests.length} own files`);
    check('no console errors or exceptions', problems.length === 0, problems.join(' | '));

    // And the CSP really does forbid connections. (Last, because Chromium rightly logs the refusal.)
    const csp = await evaluate(`(async () => {
      let violated = null; document.addEventListener('securitypolicyviolation', e => violated = e.violatedDirective, {once: true});
      let fetched; try { await fetch('${BASE}/index.html'); fetched = true; } catch { fetched = false; }
      await new Promise(r => setTimeout(r, 50));
      return {fetched, violated};
    })()`);
    check("the page's CSP refuses even a fetch to itself (connect-src 'none')", csp.fetched === false && /connect-src/.test(csp.violated ?? ''), JSON.stringify(csp));
    await undo();
  }

  /* ------------------------------------- II. the other half of the Cartographer */
  if (native.geoEl) {
    console.log('\nII. Without the <geolocation> element (confiscated, so the ordinary button must step in)');
    const undo = await inject(FAKES + `delete window.HTMLGeolocationElement;`);
    problems.length = 0;
    await goto(`${BASE}/index.html`);
    const b = await evaluate(`(async () => {
      const before = __customs.geoCalls;
      const el = document.querySelector('#geo-element'), btn = document.querySelector('#geo-button');
      __customs.geoCoords = [-33.8688, 151.2093];
      btn?.click();
      await new Promise(r => setTimeout(r, 200));
      return {el: !!el, btn: !!btn, before, after: __customs.geoCalls, text: document.querySelector('#geo-out').textContent,
              how: document.querySelector('#geo-how').textContent,
              audit: document.querySelector('#audit tr:nth-child(4)').dataset.ok};
    })()`);
    check('an ordinary button replaces the element, and the audit says so', !b.el && b.btn && b.audit === 'false' && /ordinary button/.test(b.how));
    check('navigator.geolocation is called only on the click, exactly once', b.before === 0 && b.after === 1);
    check('Sydney is a very long way from the Porch Light', /about 34°S, 151°E/.test(b.text) && /leagues from the Porch Light/.test(b.text), b.text);
    check('no console errors', problems.length === 0, problems.join(' | '));
    await undo();
  } else {
    console.log('\nII. A pretend <geolocation> element (this chromium has none, so one is lent for the occasion)');
    const undo = await inject(FAKES + `window.HTMLGeolocationElement = class HTMLGeolocationElement extends HTMLElement {};`);
    problems.length = 0;
    await goto(`${BASE}/index.html`);
    const g = await evaluate(`(async () => {
      const g = document.querySelector('#geo-element');
      if (!g) return {found: false};
      Object.defineProperty(g, 'position', {value: {coords: {latitude: 51.48, longitude: 0}}, configurable: true});
      g.dispatchEvent(new Event('location'));
      await new Promise(r => setTimeout(r, 100));
      return {found: true, button: !!document.querySelector('#geo-button'), calls: __customs.geoCalls, text: document.querySelector('#geo-out').textContent};
    })()`);
    check('the <geolocation> element is used when HTMLGeolocationElement exists', g.found && !g.button);
    check('its location event reaches the Cartographer, without navigator.geolocation', g.calls === 0 && /Porch Light/.test(g.text ?? ''), g.text);
    check('no console errors', problems.length === 0, problems.join(' | '));
    await undo();
  }

  /* ------------------------------------------------------ III. by file:// */
  console.log('\nIII. Opened by file:// (as the museum floor plan might)');
  problems.length = 0;
  check('the Customs House opens from disk too', await goto(pathToFileURL(path.join(ROOT, 'index.html')).href));
  check('and nothing complains', problems.length === 0, problems.join(' | '));

  /* ---------------------------------------------- IV. a browser with no customs */
  console.log('\nIV. A browser with no customs at all (everything confiscated before load, as in Firefox or Safari)');
  {
    const undo = await inject(`
      for (const k of ['usb', 'bluetooth', 'geolocation']) { delete Navigator.prototype[k]; delete navigator[k]; }
      delete window.HTMLGeolocationElement; delete window.WebTransport;`);
    problems.length = 0;
    check('the Customs House still opens', await goto(`${BASE}/index.html`));
    const none = await evaluate(`({
      absent: [...document.querySelectorAll('#audit tr[data-ok=false] td:first-child')].map(t => t.textContent),
      usbDisabled: document.querySelector('#usb-button').disabled, btDisabled: document.querySelector('#bt-button').disabled,
      usb: document.querySelector('#usb-out').textContent, bt: document.querySelector('#bt-out').textContent,
      geo: document.querySelector('#geo-slot').textContent, geoButtons: document.querySelectorAll('#geo-slot button, #geo-slot geolocation').length,
      courier: document.querySelector('#courier-out').textContent, promise: document.querySelector('#promise').textContent})`);
    check('the audit regrets all five absences', ['WebUSB', 'Web Bluetooth', '<geolocation> element', 'Geolocation API', 'WebTransport'].every(f => none.absent.includes(f)), none.absent.join(', '));
    check('the USB and Bluetooth desks are closed, with apologies', none.usbDisabled && none.btDisabled && /Regrettably absent/.test(none.usb) && /Regrettably absent/.test(none.bt));
    check('the Cartographer has gone for tea, and offers no button', /gone for tea/.test(none.geo) && none.geoButtons === 0);
    check('the Courier was never born', /never born|no Courier/.test(none.courier));
    check('the Customs Promise is still made plainly', /Nothing leaves this page/.test(none.promise));
    check('no console errors in the customs-free browser', problems.length === 0, problems.join(' | '));
    await undo();
  }
} catch (e) {
  check('the inspection itself', false, e.stack);
} finally {
  ws.close();
  await cleanup();
}

console.log(`\n${pass} stamped, ${fail} smudged. ${fail ? 'The Officer requires a lie-down.' : 'All papers in order. God save the lamp.'}`);
process.exit(fail ? 1 : 0);
