#!/usr/bin/env node
// The paint inspector visits the Wing-Paint Shop. No dependencies.
//   node projects/paint-shop/test/paint-shop.test.mjs
//   SHOTS=1 node projects/paint-shop/test/paint-shop.test.mjs   (also saves screenshots in test/.shots/)
//   NO_BROWSER=1 ...                                             (only part I)
// Part I loads colours.js in node (vm) and checks the colour book, the tub maths and the postcard.
// Part II drives headless Chromium (ALWAYS --mute-audio) over the DevTools protocol, from file://.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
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
  console.log(`${ok ? '  FRESH PAINT ' : '  DRIP        '} ${name}${detail ? `  (${detail})` : ''}`);
};

console.log('\nThe paint inspector visits the Wing-Paint Shop');

/* ================================================================ I. the colour book, in node */
console.log('\nI. On the workbench (node)');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'colours.js'), 'utf8'), sandbox);
const P = sandbox.PaintShop;
{
  check('the colour book has at least 12 house colours', P.HOUSE.length >= 12, `${P.HOUSE.length}`);
  for (const must of ['Porch Amber', 'Gerald Goose-Grey', 'Bloop Gremlin Green', 'Lantern Wick'])
    check(`the book stocks ${must}`, !!P.byName(must));
  check('every house colour is a valid #rrggbb', P.HOUSE.every(c => /^#[0-9a-f]{6}$/.test(c.hex)));
  check('house colour names are unique', new Set(P.HOUSE.map(c => c.name)).size === P.HOUSE.length);
  check('names are found case-insensitively', P.byName('  porch AMBER ')?.hex === '#f2a93b');
  check('parseHex reads #abc and #aabbcc', JSON.stringify(P.parseHex('#abc')) === JSON.stringify(P.parseHex('#aabbcc')));
  check('parseHex refuses nonsense', P.parseHex('gremlin') === null);
  check('a house colour keeps its own name', P.nameColour('#5fbf3a') === 'Bloop Gremlin Green');
  check('a near miss is "Almost ..."', P.nameColour('#e89a40').startsWith('Almost '), P.nameColour('#e89a40'));
  const far = P.nameColour('#00ff00');
  check('a far-off colour still gets a silly name with a house colour in it', P.HOUSE.some(c => far.endsWith(c.name)) && far.includes(' '), far);
  check('naming is deterministic', P.nameColour('#123456') === P.nameColour('#123456'));
  check('one dollop mixes to itself', P.mix(['#f2a93b']) === '#f2a93b');
  check('mixing a colour with itself changes nothing (much)', P.distance(P.mix(['#7a2148', '#7a2148']), '#7a2148') < 2);
  const bw = P.mix(['#000000', '#ffffff']);
  check('black + white makes a grey', P.parseHex(bw).every(v => v > 20 && v < 235) && new Set(P.parseHex(bw)).size === 1, bw);
  const ry = P.mix(['#ff0000', '#ffff00']);
  check('red + yellow leans orange', (([r, g, b]) => r > g && g > b)(P.parseHex(ry)), ry);
  check('mix order does not matter', P.mix(['#f2a93b', '#2f8f8a', '#7a2148']) === P.mix(['#7a2148', '#f2a93b', '#2f8f8a']));
  check('the shopkeeper has something to say about every colour', P.HOUSE.every(c => P.remark(c.hex).length > 10) && P.remark('#000000').length > 10);

  const moth = {fore: '#5fbf3a', hind: '#f2a93b', spots: '#ffd77a', fuzz: '#8e9196'};
  const m = P.mothMarkup(moth);
  check('the moth has 4 wings, 4 eye-spots and fuzz', (m.match(/class="wing /g) || []).length === 4 &&
    (m.match(/data-part="spots"/g) || []).length === 4 && (m.match(/data-part="fuzz"/g) || []).length === 3);
  check('the moth is painted in the right colours', m.includes('fill="#5fbf3a"') && m.includes('fill="#f2a93b"') && m.includes('fill="#8e9196"'));
  check('a bad colour falls back instead of breaking the moth', !P.mothMarkup({fore: 'javascript:alert(1)'}).includes('javascript'));
  const sneaky = '<script>alert("honk")</script> & Gerald';
  const svg = P.postcardSVG(moth, sneaky);
  check('the postcard is an SVG document', svg.startsWith('<?xml') && svg.includes('<svg xmlns="http://www.w3.org/2000/svg"') && svg.trim().endsWith('</svg>'));
  check('the postcard escapes the customer name', !svg.includes('<script>') && svg.includes('&lt;script&gt;') && svg.includes('&amp; Gerald'));
  check('the postcard names the colours', svg.includes('Bloop Gremlin Green') && svg.includes('Porch Amber') && svg.includes('Lantern Wick'));
  const text = P.postcardText(moth, 'Dusty');
  check('the postcard words mention the customer and every part', /Dusty/.test(text) && ['forewings', 'hindwings', 'eye-spots', 'fuzz'].every(k => text.includes(k)));
}

/* ================================================================ I½. the files */
{
  const all = ['index.html', 'shop.js', 'shop.css', 'colours.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('no PaymentRequest anywhere (the shop runs on crumbs)', !/PaymentRequest/.test(all));
  check('no CDNs or remote scripts', !/<script[^>]+src=["']https?:/i.test(all) && !/<link[^>]+href=["']https?:/i.test(all));
  check('the page uses showPicker, a <datalist> and navigator.share', /showPicker\(\)/.test(all) && /<datalist/.test(all) && /navigator\.share\(/.test(all));
}

/* ================================================================ II. headless chromium */
async function launch() {
  const profile = fs.mkdtempSync(path.join(HERE, '.profile-'));
  const downloads = fs.mkdtempSync(path.join(HERE, '.downloads-'));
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
  await send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: downloads, eventsEnabled: true});

  async function newPage(width = 1280, height = 1000) {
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
    await S('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
    const evaluate = async expr => {
      const r = await S('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true, userGesture: true});
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const goto = async (url, before = '') => {
      if (before) await S('Page.addScriptToEvaluateOnNewDocument', {source: before});
      await S('Page.navigate', {url});
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { if (await evaluate(`document.readyState === 'complete' && !!window.WingPaintShop`)) { await sleep(200); return true; } } catch { /* loading */ }
      }
      return false;
    };
    const click = async sel => {
      const [x, y] = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'});
        const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      await sleep(80);
    };
    const shot = async name => {
      if (!SHOTS) return;
      await sleep(400);
      fs.mkdirSync(SHOTS, {recursive: true});
      const {data} = await S('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true});
      fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
    };
    return {S, evaluate, goto, click, shot};
  }
  const close = async () => {
    ws.close(); chrome.kill('SIGKILL'); await sleep(300);
    fs.rmSync(profile, {recursive: true, force: true});
    fs.rmSync(downloads, {recursive: true, force: true});
  };
  return {newPage, close, problems, downloads};
}

const fillOf = (sel) => `document.querySelector(${JSON.stringify(sel)}).getAttribute('fill')`;

if (!process.env.NO_BROWSER) {
  if (!fs.existsSync(CHROMIUM)) {
    console.log(`\nII. (skipped: no chromium at ${CHROMIUM}; set CHROMIUM=...)`);
  } else {
    const B = await launch();
    try {
      /* ---------------------------------------------------------------- the shop floor */
      console.log('\nII. On the shop floor (headless chromium, muted)');
      // Record showPicker calls instead of opening a real picker; remove navigator.share for the fallback visit.
      const page = await B.newPage();
      const ok = await page.goto(PAGE, `
        window.__picker = 0;
        HTMLInputElement.prototype.showPicker = function () { window.__picker++; window.__pickerType = this.type; };
        Object.defineProperty(Navigator.prototype, 'share', {value: undefined, configurable: true});
        Object.defineProperty(Navigator.prototype, 'canShare', {value: undefined, configurable: true});
        window.__copied = null;
        Object.defineProperty(Navigator.prototype, 'clipboard', {configurable: true, get: () => ({writeText: async t => { window.__copied = t; }})});
      `);
      check('the shop opens from file://', ok);
      const E = page.evaluate;
      check('the moth is drawn with four wings', await E(`document.querySelectorAll('#moth .wing').length`) === 4);
      check('the swatch datalist holds every house colour', await E(`document.querySelectorAll('#house-swatches option').length`) === P.HOUSE.length);
      check('the name datalist holds every house colour', await E(`[...document.querySelectorAll('#house-names option')].map(o => o.value).includes('Gerald Goose-Grey')`));
      check('the colour input is wired to the swatch book', await E(`document.getElementById('colour').list?.id`) === 'house-swatches');
      check('the postcard preview is drawn', (await sleep(150), await E(`!!document.querySelector('#postcard-preview svg')`)));
      await page.shot('1-arrival');

      await page.click('#fetch-book');
      check('"Fetch the colour book" calls showPicker() on the colour input', await E(`window.__picker === 1 && window.__pickerType === 'color'`));

      await E(`(() => { const c = document.getElementById('colour'); c.value = '#5fbf3a'; c.dispatchEvent(new Event('input', {bubbles: true})); c.dispatchEvent(new Event('change', {bubbles: true})); })()`);
      check('picking a colour repaints the forewings live', await E(fillOf('#moth .half.right .wing.fore')) === '#5fbf3a');
      check('both forewings match (the left is a mirror)', await E(fillOf('#moth .half.left .wing.fore')) === '#5fbf3a');
      check('the shopkeeper remarks on it', /Bloop Gremlin Green/.test(await E(`document.getElementById('remark').textContent`)));

      await page.click('#moth .half.right .wing.hind');
      check('clicking a hindwing chooses the hindwings', await E(`document.querySelector('input[name=part]:checked').value`) === 'hind');
      await E(`(() => { const n = document.getElementById('colour-name'); n.value = 'gerald goose-grey'; n.dispatchEvent(new Event('input', {bubbles: true})); })()`);
      check('asking for "Gerald Goose-Grey" by name paints the hindwings', await E(fillOf('#moth .half.left .wing.hind')) === '#8e9196');
      check('...and leaves the forewings alone', await E(fillOf('#moth .half.left .wing.fore')) === '#5fbf3a');

      await page.click('input[name=part][value=spots]');
      await page.click('.swatch[data-hex="#ffd77a"]');
      check('a swatch on the shelf paints the eye-spots Lantern Wick', await E(`[...document.querySelectorAll('#moth [data-part=spots]')].every(n => n.getAttribute('fill') === '#ffd77a')`));

      /* the tub */
      check('Stir is disabled with an empty tub', await E(`document.getElementById('stir').disabled`));
      await page.click('input[name=part][value=fuzz]');
      await E(`(() => { const c = document.getElementById('colour'); c.value = '#ff0000'; c.dispatchEvent(new Event('input', {bubbles: true})); })()`);
      await page.click('#add-dollop');
      await E(`(() => { const c = document.getElementById('colour'); c.value = '#ffff00'; c.dispatchEvent(new Event('input', {bubbles: true})); })()`);
      await page.click('#add-dollop');
      check('two dollops in the tub', await E(`document.querySelectorAll('#dollops .dollop').length`) === 2);
      await page.click('#stir');
      const mixed = await E(`WingPaintShop.mixed`);
      check('stirring mixes them the same way the workbench does', mixed === P.mix(['#ff0000', '#ffff00']), mixed);
      await page.click('#use-mix');
      check('loading the brush paints the fuzz with the mix', await E(fillOf('#moth .head')) === mixed);
      await page.shot('2-painted');
      let tries = 0;
      for (let i = 0; i < 7; i++) { if (!(await E(`document.getElementById('add-dollop').disabled`))) { await page.click('#add-dollop'); tries++; } }
      check('the tub holds at most five dollops', await E(`WingPaintShop.tub.length`) === 5 && await E(`document.getElementById('add-dollop').disabled`), `${tries} more clicks`);
      await page.click('#rinse');
      check('rinsing empties the tub', await E(`WingPaintShop.tub.length === 0 && WingPaintShop.mixed === null`));

      /* the postcard, without Web Share: the fallback */
      await E(`(() => { const n = document.getElementById('customer'); n.value = 'Sir <b>Moth</b>'; n.dispatchEvent(new Event('input', {bubbles: true})); })()`);
      await sleep(150);
      check('the preview postcard escapes the name', await E(`!document.querySelector('#postcard-preview b') && document.querySelector('#postcard-preview').textContent.includes('Sir <b>Moth</b>')`));
      await page.click('#share');
      const how = await E(`window.__lastPost`);
      check('with no navigator.share, the postcard falls back', how === 'fallback-downloaded-and-copied', how);
      check('...the words were copied', /Greetings from the Wing-Paint Shop/.test(await E(`window.__copied`) ?? ''));
      check('...and the status says so', /downloaded/.test(await E(`document.getElementById('post-status').textContent`)));
      let svgFile = null;
      for (let i = 0; i < 30 && !svgFile; i++) { await sleep(100); svgFile = fs.readdirSync(B.downloads).find(f => f.endsWith('.svg')); }
      check('...and a postcard SVG was downloaded', !!svgFile, svgFile ?? 'nothing arrived');
      if (svgFile) {
        const body = fs.readFileSync(path.join(B.downloads, svgFile), 'utf8');
        check('the downloaded postcard is the painted moth', body.includes('fill="#5fbf3a"') && body.includes('Bloop Gremlin Green') && body.includes('Sir &lt;b&gt;Moth&lt;/b&gt;'));
      }
      await page.click('#download-png');
      let pngFile = null;
      for (let i = 0; i < 40 && !pngFile; i++) { await sleep(100); pngFile = fs.readdirSync(B.downloads).find(f => f.endsWith('.png')); }
      check('the PNG press works', !!pngFile && fs.readFileSync(path.join(B.downloads, pngFile)).subarray(1, 4).toString() === 'PNG', pngFile ?? 'nothing arrived');
      await page.shot('3-postcard');

      /* the postcard, with a pretend Web Share */
      const page2 = await B.newPage(420, 900);
      await page2.goto(PAGE, `
        window.__shared = null;
        Object.defineProperty(Navigator.prototype, 'canShare', {configurable: true, value: d => !!(d.files && d.files.every(f => f.type === 'image/png'))});
        Object.defineProperty(Navigator.prototype, 'share', {configurable: true, value: async d => { window.__shared = {title: d.title, text: d.text, files: (d.files || []).map(f => [f.name, f.type, f.size])}; }});
      `);
      await page2.click('#share');
      const how2 = await page2.evaluate(`window.__lastPost`);
      const shared = await page2.evaluate(`window.__shared`);
      check('with navigator.share, the postcard is shared with a picture', how2 === 'shared-with-picture', how2);
      check('...the share has a title and the words', shared?.title?.includes('Wing-Paint Shop') && /A moth has been repainted/.test(shared?.text ?? ''));
      check('...and one PNG file', shared?.files?.length === 1 && shared.files[0][1] === 'image/png' && shared.files[0][2] > 1000, JSON.stringify(shared?.files));
      await page2.evaluate(`Object.defineProperty(navigator, 'share', {configurable: true, value: async () => { throw new DOMException('nope', 'AbortError'); }})`);
      await page2.click('#share');
      check('cancelling the share sheet is handled kindly', await page2.evaluate(`window.__lastPost`) === 'aborted');
      check('the narrow shop has no sideways scroll', await page2.evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`));
      await page2.shot('4-narrow');

      const real = B.problems.filter(p => !/favicon/.test(p));
      check('no errors in the console', real.length === 0, real.join(' | '));
    } finally {
      await B.close();
    }
  }
}

console.log(`\n${pass} fresh, ${fail} drips\n`);
process.exit(fail ? 1 : 0);
