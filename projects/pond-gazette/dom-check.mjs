// node projects/pond-gazette/dom-check.mjs
// Delivers the Pond Gazette to copies of real museum pages in headless chromium (muted, always) and reads
// what happened: the paper lands folded on the front page, opens and closes from the keyboard, prints no Q,
// and leaves the page's own content untouched; in the Reading Room the lost Q is on the floor, gets picked
// up and handed in, and the paper notices; with reduced motion asked for, nothing wobbles; on a stray local
// page that is not the museum's, nothing is delivered at all. Then the Inspector reads the paper as it
// really was in the browser (its shadow root, serialised).
// Skips (exit 0) when there is no chromium. The copies live in work/ (git-ignored) and are removed after.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectHtml } from '../a11y-inspectorate/inspect.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const browser = ['chromium', 'chromium-browser', 'google-chrome'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch { return false; }
});
if (!browser) { console.log('SKIPPED: no chromium here'); process.exit(0); }

const script = fs.readFileSync(path.join(here, 'pond-gazette.user.js'), 'utf8');
const dir = path.join(here, 'work');

// The probe runs at the end of <body>: it sets the paper's memory, delivers the userscript, then plays.
const probe = (seed, play) => `
(function () {
  var out = {};
  try {
    localStorage.setItem('pond-gazette', ${JSON.stringify(JSON.stringify(seed))});
    var main = document.querySelector('main');
    var before = main ? main.innerHTML : document.body.innerHTML;
    var tag = document.createElement('script');
    tag.textContent = ${JSON.stringify(script)};
    document.body.appendChild(tag);
    tag.remove();
    var host = document.getElementById('pond-gazette-host');
    out.host = !!host;
    var h = window.pondGazette;
    var R = host && host.shadowRoot;
    (${play})(out, h, R, host);
    out.sameAsBefore = (main ? main.innerHTML : document.body.innerHTML.replace(/<div id="pond-gazette-host"><\\/div>/, '')) === before;
  } catch (e) { out.error = String(e && e.stack || e); }
  var pre = document.createElement('pre'); pre.id = 'pg-result'; pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();`;

function visit(name, html, seed, play, flags = []) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const p = probe(seed, play).replace(/<\/script/gi, '<\\/script');
  fs.writeFileSync(file, html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `<script>${p}</script>\n</body>`));
  const dom = execFileSync(browser, ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + path.join(dir, 'profile'), '--virtual-time-budget=4000', ...flags, '--dump-dom', 'file://' + file],
    { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
  const m = dom.match(/<pre id="pg-result">([\s\S]*?)<\/pre>/);
  if (!m) return { error: 'the probe never reported back' };
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
}

const blank = { v: 1, pocket: null, returned: [], stopped: false };
const front = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const reading = fs.readFileSync(path.join(root, 'projects/reading-room/index.html'), 'utf8');
const faults = [];
const fault = (ok, msg) => { if (!ok) faults.push(msg); };
let r;

try {
  // 1. The front page: folded on the doormat, opened and closed by keyboard, no Q, page untouched, then folded away.
  r = visit('museum/index.html', front, blank, function (out, h, R) {
    var toggle = R.querySelector('[data-act="toggle"]'), paper = R.getElementById('pg-paper');
    out.foldedAtFirst = paper.hidden && toggle.getAttribute('aria-expanded') === 'false';
    out.itemOnFront = !!R.querySelector('[data-act="pick-up"]');
    toggle.click();
    out.opened = !paper.hidden && toggle.getAttribute('aria-expanded') === 'true';
    out.focusOnOpen = R.activeElement && R.activeElement.id;
    out.text = paper.textContent;
    out.link = (R.querySelector('.lost a') || {}).href || null;
    out.shadow = R.innerHTML;
    R.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    out.closedByEscape = paper.hidden;
    out.focusAfterEscape = R.activeElement && R.activeElement.getAttribute('data-act');
    R.querySelector('[data-act="not-today"]').click();
    out.goneAfterNotToday = !document.getElementById('pond-gazette-host');
  });
  if (r.error) faults.push('front page: ' + r.error);
  else {
    fault(r.host, 'no paper on the front page');
    fault(r.foldedAtFirst, 'the paper did not arrive folded');
    fault(!r.itemOnFront, 'something lost was lying on the front page');
    fault(r.opened, 'the paper did not open');
    fault(r.focusOnOpen === 'pg-title', 'focus did not go to the masthead on opening: ' + r.focusOnOpen);
    fault(r.closedByEscape && r.focusAfterEscape === 'toggle', 'Escape did not fold it and bring focus home');
    fault(!/q/i.test(r.text), 'a Q got printed while the Q is lost');
    fault(/uality of this paper/.test(r.text), 'the lead story is missing');
    fault(r.link && /\/projects\/reading-room\/index\.html$/.test(r.link), 'the Lost Property link: ' + r.link);
    fault(r.goneAfterNotToday, '"Not today" left something behind');
    fault(r.sameAsBefore, 'the museum\'s own page changed');
    const doc = `<!DOCTYPE html><html lang="en"><head><title>the paper as delivered</title></head><body><h1>The museum</h1>${r.shadow}</body></html>`;
    const { findings } = inspectHtml(doc);
    fault(findings.length === 0, 'the Inspector noted: ' + JSON.stringify(findings));
    console.log(`front page: paper delivered, opened, ${r.text.length} characters, no Q; Inspector: ${findings.length ? findings.length + ' notes' : 'Exemplary'}`);
  }

  // 2. The Reading Room: the Q is on the floor. Pick it up, hand it in, read the next edition.
  const play2 = function (out, h, R) {
    var item = R.querySelector('[data-act="pick-up"]');
    out.item = item && item.getAttribute('aria-label');
    out.wobble = item && getComputedStyle(item).animationName;
    if (!item) return;
    item.focus();
    out.itemFocusable = R.activeElement === item;
    item.click();
    out.pocket = h.state().pocket;
    out.itemGone = !R.querySelector('[data-act="pick-up"]');
    out.said = R.querySelector('[role="status"]').textContent;
    R.querySelector('[data-act="toggle"]').click();
    R.querySelector('[data-act="hand-in"]').click();
    out.returned = h.state().returned;
    out.headline = R.querySelector('.lead h3').textContent;
    out.saidAfter = R.querySelector('[role="status"]').textContent;
    out.nextClue = (R.querySelector('.lost a') || {}).href || null;
    out.text = R.getElementById('pg-paper').textContent;
    h.off();
    out.leftovers = !!document.getElementById('pond-gazette-host');
  };
  r = visit('museum/projects/reading-room/index.html', reading, blank, play2);
  if (r.error) faults.push('reading room: ' + r.error);
  else {
    fault(r.item && /letter Q/.test(r.item), 'no Q on the Reading Room floor');
    fault(r.wobble === 'pg-wobble', 'without reduced motion the Q should wobble now and then: ' + r.wobble);
    fault(r.itemFocusable, 'the Q cannot be reached from the keyboard');
    fault(r.pocket === 'q' && r.itemGone, 'picking up the Q did not work');
    fault(/Hand it in/.test(r.said || ''), 'picking it up was not announced');
    fault(JSON.stringify(r.returned) === '["q"]', 'handing it in did not work: ' + JSON.stringify(r.returned));
    fault(r.headline === 'Q RETURNED: PAPER QUITE QUACKERS WITH JOY', 'the paper did not notice: ' + r.headline);
    fault(/quiche and quacking/.test(r.text), 'the Q is back but not being used');
    fault(r.nextClue && /\/projects\/lighthouse\/index\.html$/.test(r.nextClue), 'the next clue: ' + r.nextClue);
    fault(!r.leftovers, 'off() left the paper behind');
    fault(r.sameAsBefore, 'the Reading Room changed');
    console.log(`reading room: found "${r.item}", handed in; next edition: ${r.headline}`);
  }

  // 3. The same, asking for reduced motion: nothing wobbles.
  r = visit('museum/projects/reading-room/index.html', reading, blank, play2, ['--force-prefers-reduced-motion']);
  fault(!r.error && r.wobble === 'none', 'with reduced motion asked for, the Q still moved: ' + (r.error || r.wobble));
  if (!r.error) console.log(`reduced motion: animation ${r.wobble}`);

  // 4. A stray local page that is not the museum's: no paper. And a stopped paper: no paper either.
  const stray = '<!DOCTYPE html><html lang="en"><head><title>somebody else\'s page</title></head><body><main><p>Not a museum.</p></main></body></html>';
  r = visit('elsewhere/recipe.html', stray, blank, function () {});
  fault(!r.error && r.host === false && r.sameAsBefore, 'the paper was delivered to a page that is not the museum\'s');
  r = visit('museum/index.html', front, { ...blank, stopped: true }, function () {});
  fault(!r.error && r.host === false, 'a stopped paper was still delivered');
  console.log('a stray page and a stopped paper: nothing delivered');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

for (const f of faults) console.log('  FAULT  ' + f);
console.log(faults.length ? 'FAIL' : 'PASS: the Pond Gazette was delivered, read, folded away, and something lost went home.');
process.exit(faults.length ? 1 : 0);
