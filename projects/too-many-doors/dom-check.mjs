// node projects/too-many-doors/dom-check.mjs
// Injects the userscript into a copy of the museum's index.html, opens it in headless chromium
// (muted, always), rolls 400 times, then takes the doors off and checks the museum is exactly as it was.
// Skips (exit 0) when there is no chromium. The copy lives in work/ (git-ignored, and skipped by the catalogue,
// so a copy of the whole museum never gets mistaken for this exhibit) and is removed after.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const browser = ['chromium', 'chromium-browser', 'google-chrome'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch { return false; }
});
if (!browser) { console.log('SKIPPED: no chromium here'); process.exit(0); }

const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(here, 'too-many-doors.user.js'), 'utf8');
const probe = `
(function () {
  var main = document.querySelector('main');
  var before = main.innerHTML;
  var frames = document.querySelectorAll('article.exhibit a.frame').length;
  var out = {};
  var tag = document.createElement('script');
  tag.textContent = ${JSON.stringify(script)};
  document.body.appendChild(tag);
  var h = window.tooManyDoors;
  out.frames = frames;
  out.doors = document.querySelectorAll('.tmd-door').length;
  out.panel = !!document.getElementById('tmd-panel');
  out.firstTally = document.querySelector('.tmd-tally').textContent;
  var outcomes = {};
  for (var i = 0; i < 400; i++) { var t = h.roll(); outcomes[t.outcome] = (outcomes[t.outcome] || 0) + 1; }
  out.outcomes = outcomes;
  out.openInState = h.doors().filter(function (d) { return d.open; }).length;
  out.openOnPage = document.querySelectorAll('.tmd-door.tmd-open').length;
  out.tally = document.querySelector('.tmd-tally').textContent;
  h.shutAll();
  out.openAfterShut = document.querySelectorAll('.tmd-door.tmd-open').length;
  h.off();
  out.leftovers = document.querySelectorAll('[class*="tmd-"], [id^="tmd-"]').length;
  tag.remove();
  out.sameAsBefore = main.innerHTML === before;
  var pre = document.createElement('pre'); pre.id = 'tmd-result'; pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();`;
const dir = path.join(here, 'work');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'museum.html');
fs.writeFileSync(file, page.replace(/<\/body>/, () => `<script>${probe.replace(/<\/script/gi, '<\\/script')}</script>\n</body>`));
let dom;
try {
  dom = execFileSync(browser, ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + path.join(dir, 'profile'), '--virtual-time-budget=5000', '--dump-dom', 'file://' + file],
    { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
const m = dom.match(/<pre id="tmd-result">([\s\S]*?)<\/pre>/);
if (!m) { console.error('FAIL: the probe never reported back'); process.exit(1); }
const r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
const faults = [];
if (r.frames < 200) faults.push(`only ${r.frames} frames: not too many doors`);
if (r.doors !== r.frames) faults.push(`${r.doors} doors for ${r.frames} frames`);
if (!r.panel) faults.push('no d20 panel');
if (r.firstTally !== `${r.frames} doors still shut, of ${r.frames}. Too many doors.`) faults.push('first tally: ' + r.firstTally);
if (r.openInState !== r.openOnPage) faults.push(`${r.openInState} open in the rules but ${r.openOnPage} on the page`);
if (!(r.openOnPage > 0)) faults.push('400 rolls opened nothing');
if (r.openAfterShut !== 0) faults.push('shut them all left doors open');
if (r.leftovers !== 0) faults.push(`${r.leftovers} bits left behind after taking the doors off`);
if (!r.sameAsBefore) faults.push('the museum is not as it was');
console.log(`${r.frames} frames, ${r.doors} doors. 400 rolls: ${JSON.stringify(r.outcomes)}. ${r.tally}`);
for (const f of faults) console.log('  FAULT  ' + f);
console.log(faults.length ? 'FAIL' : 'PASS: too many doors, all of them taken off again.');
process.exit(faults.length ? 1 : 0);
