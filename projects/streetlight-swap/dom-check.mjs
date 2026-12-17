// node projects/streetlight-swap/dom-check.mjs
// Lights the town on 127.0.0.1 (an ephemeral port), opens the page in headless chromium (muted, always), and
// plays a little: the street is walked with arrow keys, a title is told to the town (and got wrong), a light
// is picked up, put down with Escape, picked up again and swapped home. Meanwhile a second lamplighter, a Node
// WebSocket client, swaps two lights of her own, and the page sees it happen. Then once more with reduced
// motion asked for, to see that nothing flickers, and the Inspector reads the page as the browser built it.
// The browser is driven in real time over the DevTools protocol (a virtual clock would race the real WebSocket).
// Skips (exit 0) when there is no chromium.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTown } from './server.mjs';
import { inspectHtml, markFor } from '../a11y-inspectorate/inspect.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const browser = ['chromium', 'chromium-browser', 'google-chrome'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch { return false; }
});
if (!browser) { console.log('SKIPPED: no chromium here'); process.exit(0); }
const work = path.join(here, 'work');

// The probe plays the page from inside, step by step, waiting for the town to answer each time.
const probe = `
new Promise(function (resolve) {
  var out = { steps: [] }, S;
  var $ = function (s) { return document.querySelector(s); };
  function until(test, then, ms) {
    var t0 = Date.now();
    (function poll() {
      var ok = false; try { ok = test(); } catch (e) {}
      if (ok) then(); else if (Date.now() - t0 > (ms || 8000)) finish('timed out waiting at step ' + out.steps.length); else setTimeout(poll, 25);
    })();
  }
  function finish(err) {
    if (err) out.error = err;
    out.titles = Array.prototype.map.call(document.querySelectorAll('#news .title'), function (b) { return b.textContent; });
    out.news = Array.prototype.map.call(document.querySelectorAll('#news li'), function (li) { return li.textContent; });
    out.animation = getComputedStyle($('.lamp .head')).animationName;
    out.dom = '<!doctype html>' + document.documentElement.outerHTML;
    resolve(JSON.stringify(out));
  }
  function key(el, k) { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }
  until(function () { S = window.streetlightSwap; return S && S.state().world && S.state().me && document.querySelectorAll('.hang').length === 8; }, function () {
    out.steps.push('lit');
    if (__SHORT__) { finish(); return; }
    out.posts = document.querySelectorAll('#posts .hang').length;
    var hangs = document.querySelectorAll('.hang');
    hangs[0].focus(); key(hangs[0], 'ArrowRight');
    out.arrowRight = document.activeElement === hangs[1];
    key(hangs[1], 'End'); out.end = document.activeElement === hangs[7];
    key(hangs[7], 'ArrowRight'); out.wraps = document.activeElement === hangs[0];
    $('#title-input').value = 'Admiral';
    $('#title-form').requestSubmit();
    until(function () { return /Noted/.test($('#news').textContent); }, function () {
      out.steps.push('titled');
      var w = S.state().world, a = w.posts.filter(function (p) { return !p.home; })[0];
      var b = w.posts.filter(function (p) { return p.place === a.light.belongs; })[0];
      var A = document.querySelector('[data-post="' + a.id + '"] .hang'), B = document.querySelector('[data-post="' + b.id + '"] .hang');
      A.click();
      out.pressed = A.getAttribute('aria-pressed') === 'true';
      out.statusUp = $('#status').textContent;
      key(document.body, 'Escape');
      out.escaped = A.getAttribute('aria-pressed') === 'false' && document.activeElement === A;
      A.click(); B.click();
      out.light = a.light.name;
      until(function () { var w2 = S.state().world; return w2.swaps >= 1 && w2.posts.filter(function (p) { return p.id === b.id; })[0].home; }, function () {
        out.steps.push('swapped');
        out.homeState = document.getElementById('state-' + b.id).textContent;
        document.title = 'ready-for-the-other';
        until(function () { return S.state().world.swaps >= 2 && /scarf swaps the lights/.test($('#news').textContent); }, function () {
          out.steps.push('saw the other');
          out.otherStanding = Array.prototype.some.call(document.querySelectorAll('.here'), function (h) { return /scarf/.test(h.textContent); });
          finish();
        });
      });
    });
  });
})`;

/**
 * Opens the page in headless chromium and plays the probe in it, in real time, over the DevTools protocol
 * (spoken with Node's own WebSocket client: the museum has a soft spot for them today).
 */
async function chromium(url, { reduce = false } = {}) {
  const profile = path.join(work, 'profile-' + (reduce ? 'still' : 'lit'));
  fs.rmSync(profile, { recursive: true, force: true });
  const child = spawn(browser, ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!fs.existsSync(portFile) || !fs.readFileSync(portFile, 'utf8').includes('\n')) {
      if (Date.now() - t0 > 20000) return { error: 'chromium never opened its DevTools port' };
      await new Promise(r => setTimeout(r, 50));
    }
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = pages.find(p => p.type === 'page');
    const cdp = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { cdp.addEventListener('open', res); cdp.addEventListener('error', rej); });
    let id = 0;
    const pending = new Map();
    cdp.addEventListener('message', e => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
    const call = (method, params = {}) => new Promise(res => { pending.set(++id, res); cdp.send(JSON.stringify({ id, method, params })); });
    if (reduce) await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await call('Page.navigate', { url });
    const r = await call('Runtime.evaluate', { expression: probe.replace('__SHORT__', String(reduce)), awaitPromise: true, returnByValue: true, timeout: 30000 });
    cdp.close();
    if (!r.result || r.result.exceptionDetails || typeof r.result.result.value !== 'string') return { error: 'the probe never reported back: ' + JSON.stringify(r).slice(0, 300) };
    return JSON.parse(r.result.result.value);
  } finally {
    child.kill();
    await new Promise(r => child.once('exit', r).once('error', r));
  }
}

/** The other lamplighter: a Node WebSocket client who waits for the page's swap, then makes one of her own. */
function otherLamplighter(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let done = false;
    const timer = setTimeout(() => { if (!done) { ws.close(); reject(new Error('the other lamplighter never got her turn')); } }, 40000);
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.t !== 'world' || done) return;
      const w = m.world;
      if (w.swaps === 1 && w.players.length === 2) {
        const a = w.posts.find(p => !p.home && !p.kept);
        if (!a) return;
        const b = w.posts.find(p => p.place === a.light.belongs);
        ws.send(JSON.stringify({ t: 'swap', a: a.id, b: b.id }));
      }
      if (w.swaps >= 2) { done = true; clearTimeout(timer); setTimeout(() => { ws.close(); resolve(); }, 400); }
    });
    ws.addEventListener('error', () => reject(new Error('the other lamplighter could not connect')));
  });
}

const faults = [];
const fault = (ok, msg) => { if (!ok) faults.push(msg); };
fs.mkdirSync(work, { recursive: true });
const lit = await startTown({ host: '127.0.0.1', port: 0, seed: 11 });
try {
  // 1. Played normally, with a second lamplighter in the town.
  const other = otherLamplighter(lit.url.replace('http', 'ws') + 'town');
  const r = await chromium(lit.url);
  await other.catch(e => fault(false, e.message));
  fault(!r.error, `the probe: ${r.error}`);
  fault(r.posts === 8, 'eight posts on the street');
  fault(r.arrowRight && r.end && r.wraps, 'arrow keys, End, and walking off the end of the street');
  fault(r.pressed && /up the ladder/i.test(r.statusUp || ''), 'picking a light up says so');
  fault(r.escaped, 'Escape puts the ladder down and keeps your place');
  fault(r.homeState === 'Home', 'the swapped light is marked Home in words, not only in colour');
  fault(r.otherStanding, "the other lamplighter's scarf is shown at her post");
  fault(Array.isArray(r.titles) && r.titles.length >= 3, 'the town addressed the page several times');
  for (let i = 0; i < (r.titles || []).length; i++) {
    fault(!/^admiral$/i.test(r.titles[i]), `called "Admiral" after saying so: ${r.titles[i]}`);
    if (i) fault(r.titles[i] !== r.titles[i - 1], `the same wrong title twice in a row: ${r.titles[i]}`);
  }
  fault(r.animation && r.animation !== 'none', `the lamps flicker gently when motion is welcome (got ${r.animation})`);
  if (r.dom) {
    const { findings } = inspectHtml(r.dom, { pageAbs: path.join(here, 'index.html'), root: path.resolve(here, '../..') });
    const mark = markFor(findings);
    fault(mark === 'Exemplary', `the Inspector, reading the page as the browser built it: ${mark} (${findings.map(f => f.note || f.message || JSON.stringify(f)).join('; ')})`);
    console.log(`  the Inspector reads the built page: ${mark}`);
  }
  console.log(`  played: ${(r.steps || []).join(', ')}; the page was called ${(r.titles || []).join(', ')}`);

  // 2. Reduced motion, asked for: nothing flickers.
  const still = await chromium(lit.url, { reduce: true });
  fault(still.animation === 'none', `with reduced motion asked for, the lamps keep still (got ${still.animation})`);
} finally {
  await lit.close();
  fs.rmSync(work, { recursive: true, force: true });
}

if (faults.length) {
  console.log(`FAIL: ${faults.length} thing(s) wrong in the browser:`);
  for (const f of faults) console.log('  - ' + f);
  process.exit(1);
}
console.log('OK: the town works in a real browser, with the keyboard, beside another lamplighter, and keeps still when asked.');
