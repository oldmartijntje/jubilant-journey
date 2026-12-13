// node projects/slide-queue/test_dom.mjs
// The Long Queue for the Short Slide in headless chromium (muted, always: never a sound).
// A tiny server in this process serves the folder over http (fetch() will not load a .wasm from
// file://) and slips a probe into the page, which waits in the queue the way a visitor would:
// Let time pass (and stop it), Wait a lot till it is your turn, Wait for the Whee, Wait for the
// Yes, then Queue once more. It reads what the browser built, and node checks it: every word one
// beat, the ride moves only when motion is welcome, focus goes home, and the Inspector reads the
// page as it really was. Skips (exit 0) when there is no chromium. The profile lives in work/ (git-ignored)
// and is removed after.
import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectHtml } from '../a11y-inspectorate/inspect.mjs';
import { longWords, wordsOf, pageText } from './beats.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const browser = ['chromium', 'chromium-browser', 'google-chrome'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch { return false; }
});
if (!browser) { console.log('SKIPPED: no chromium here'); process.exit(0); }

const probe = `
(function () {
  var out = { log: [] };
  var $ = function (id) { return document.getElementById(id); };
  function done() {
    out.text = document.body.innerText;
    out.html = '<!doctype html>\\n' + document.documentElement.outerHTML;
    var pre = document.createElement('pre'); pre.id = 'sq-result'; pre.hidden = true; pre.textContent = JSON.stringify(out);
    document.body.appendChild(pre);
  }
  var tries = 0;
  function go() {
    var ex = window.slideQueue;
    if (!ex) { if (++tries < 100) return setTimeout(go, 50); out.error = 'the wasm never came'; return done(); }
    try {
      out.first = $('now').textContent;
      out.ahead0 = $('ahead').textContent;
      out.riderAtStart = getComputedStyle($('rider')).display;
      out.buttons = Array.prototype.map.call(document.querySelectorAll('button:not([hidden])'), function (b) { return [b.textContent, b.tabIndex, b.disabled]; });
      $('pass').click();
      out.passPressed = $('pass').getAttribute('aria-pressed');
      out.passLabel = $('pass').textContent;
      var before = ex.steps();
      setTimeout(function () {
        out.passed = ex.steps() - before;
        $('pass').click();
        out.passStopped = $('pass').getAttribute('aria-pressed');
        for (var i = 0; i < 200 && ex.phase() === 0; i++) $('lots').click();
        out.turn = $('now').textContent;
        out.top = $('next').textContent;
        $('wait').click();
        var rider = $('rider');
        out.ride = { line: $('now').textContent, hidden: rider.hasAttribute('hidden'), shown: getComputedStyle(rider).display !== 'none', cls: rider.getAttribute('class'), anim: getComputedStyle(rider).animationName };
        $('wait').click();
        out.end = $('now').textContent;
        out.againShown = !$('again').hidden;
        out.waitDisabled = $('wait').disabled;
        out.items = $('log').children.length;
        out.htmlDone = document.documentElement.outerHTML;
        $('again').focus();
        $('again').click();
        out.focusAfter = document.activeElement && document.activeElement.id;
        out.restart = $('now').textContent;
        out.againHidden = $('again').hidden;
        done();
      }, 3000);
    } catch (e) { out.error = String(e && e.stack || e); done(); }
  }
  go();
})();`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[a-z.]+$/.test(name) || !fs.existsSync(path.join(here, name))) { res.writeHead(404); return res.end('no'); }
  let body = fs.readFileSync(path.join(here, name));
  if (name === 'index.html') body = String(body).replace('</body>', () => `<script>${probe}</script>\n</body>`);
  res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream' });
  res.end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
fs.mkdirSync(path.join(here, 'work'), { recursive: true });
const prof = fs.mkdtempSync(path.join(here, 'work', 'chromium-'));

function visit(query, flags = []) {
  return new Promise((resolve) => {
    execFile(browser, ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--user-data-dir=' + prof, '--virtual-time-budget=15000', ...flags, '--dump-dom', base + query],
      { encoding: 'utf8', timeout: 90000, maxBuffer: 64 << 20 }, (err, dom) => {
        const m = (dom || '').match(/<pre id="sq-result" hidden="">([\s\S]*?)<\/pre>/);
        if (!m) return resolve({ error: 'the probe never reported back' + (err ? ': ' + err.message : '') });
        resolve(JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
      });
  });
}

let fails = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails++; };

try {
  for (const [label, flags] of [['as it is', []], ['with less motion asked for', ['--force-prefers-reduced-motion']]]) {
    console.log(`The queue, ${label}:`);
    const r = await visit('?seed=' + (label === 'as it is' ? 2026 : 77), flags);
    if (r.error) { check(false, r.error); continue; }
    check(/^You join the back of the queue\. There are .+ in front of you\.$/.test(r.first), 'you join the back: ' + r.first);
    check(r.ahead0 !== 'none' && !/\d/.test(r.ahead0), 'the count is in words: ' + r.ahead0);
    check(r.buttons.length === 3 && r.buttons.every(b => b[1] === 0 && !b[2]), 'three buttons, all in the Tab path');
    check(r.passPressed === 'true' && r.passLabel === 'Stop time' && r.passStopped === 'false', 'Let time pass toggles, and says so');
    check(r.passed >= 3, `time passed on its own (${r.passed} goes)`);
    check(/It is your turn/.test(r.turn), 'Wait a lot stops at your turn');
    check(r.top === 'you', 'at the top of the steps: ' + r.top);
    check(r.riderAtStart === 'none', 'no one on the slide yet');
    check(r.ride.line === 'Whee.' && !r.ride.hidden && r.ride.shown, 'Whee: you are on the slide');
    if (flags.length) check(r.ride.anim === 'none' && !/go/.test(r.ride.cls), 'no slide down the slide: it keeps still');
    else check(r.ride.anim === 'whee', 'the ride moves (two ticks)');
    check(/Was it worth it\? Yes\.$/.test(r.end) && r.againShown && r.waitDisabled, 'the end: Yes, and Queue once more');
    check(r.items > 20, `a long log (${r.items} lines)`);
    check(r.focusAfter === 'wait' && r.againHidden && /^You join the back/.test(r.restart), 'once more: back in the queue, focus on Wait');
    const words = [...wordsOf(r.text), ...wordsOf(pageText(r.htmlDone))];
    const bad = longWords(words);
    if (bad === null) console.log('  (no python3: the beats go uncounted)');
    else check(bad.length === 0, `every word on the page, as built, has one beat (${new Set(words).size} words)` + (bad.length ? ': ' + bad.join(', ') : ''));
    const report = inspectHtml(r.htmlDone.startsWith('<!') ? r.htmlDone : '<!doctype html>\n' + r.htmlDone);
    check(report.findings.length === 0, 'the Inspector reads the page as built: Exemplary' + (report.findings.length ? ' ' + JSON.stringify(report.findings) : ''));
  }
} finally {
  server.close();
  fs.rmSync(path.join(here, 'work'), { recursive: true, force: true });
}
console.log(fails ? `${fails} FAILED` : 'All well. The queue was long, and the slide was short.');
process.exit(fails ? 1 : 0);
