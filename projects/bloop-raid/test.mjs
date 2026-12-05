// Tests for Bloop's Raid. `node projects/bloop-raid/test.mjs` (add --browser to also boot the page in headless Chromium, muted).
import assert from 'node:assert/strict';
import { taste, nibble, report, mood, ext, TEXTY, SKIP } from './raid.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };

t('counts semicolons, crunchy vs chewy', () => {
  const r = taste('int a = 1;\nfor (;;) {\n}\nb();');
  assert.equal(r.total, 4);
  assert.equal(r.crunchy, 2);
  assert.equal(r.chewy, 2);
});
t('finds the buffet line', () => {
  const r = taste('a;\nb;c;d;e;f;\ng;');
  assert.deepEqual(r.best, { line: 2, count: 5 });
  assert.match(nibble('x.c', r), /line 2 has 5 semicolons\. A BUFFET/);
});
t('kale is detected and refused', () => {
  const r = taste('const lunch = "kale";');
  assert.equal(r.kale, 1);
  assert.match(nibble('menu.js', r), /backs away/);
});
t('kale inside other words is fine (kaleidoscope)', () => assert.equal(taste('kaleidoscope;').kale, 0));
t('Python gets the cruel line', () => assert.match(nibble('snake.py', taste('print("hi")')), /Famously semicolon-free/));
t('empty non-python file', () => assert.match(nibble('a.txt', taste('hello')), /not one crumb/));
t('extension helper', () => { assert.equal(ext('a/b.MJS'), 'mjs'); assert.equal(ext('Makefile'), '(none)'); });
t('text filter and skip list', () => {
  assert.ok(TEXTY.test('main.c') && TEXTY.test('x.bl') && !TEXTY.test('photo.png'));
  assert.ok(SKIP.has('node_modules') && SKIP.has('.git'));
});
t('report: totals, top file ignores kale, flavours sorted', () => {
  const files = [
    { name: 'a.js', t: taste('a;b;c;') },
    { name: 'kale.css', t: taste('kale;;;;;;;;;') },
    { name: 'b.c', t: taste('x;') },
    { name: 'c.py', t: taste('pass') },
  ];
  const r = report(files);
  assert.equal(r.total, 13);
  assert.equal(r.top.name, 'a.js');
  assert.equal(r.kaleFiles, 1);
  assert.equal(r.empty, 1);
  assert.deepEqual(r.kinds.map(k => k[0]), ['css', 'js', 'c']);
});
t('moods climb with the feast', () => {
  assert.match(mood(0, 0, 0)[1], /empty folder/);
  assert.match(mood(0, 3, 0)[1], /Python house/);
  assert.match(mood(10, 3, 0)[1], /light snack/);
  assert.match(mood(500, 3, 0)[1], /proper meal/);
  assert.match(mood(5000, 3, 0)[1], /FEAST/);
  assert.match(mood(20000, 3, 0)[1], /higher plane/);
  assert.match(mood(50, 2, 1)[1], /kale/);
});

if (process.argv.includes('--browser')) {
  // Serve the folder, boot the page in headless Chromium (muted), and check it rendered and threw nothing.
  const http = await import('node:http');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { execFile } = await import('node:child_process');
  const here = path.dirname(new URL(import.meta.url).pathname);
  const srv = http.createServer((req, res) => {
    const f = path.join(here, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
    if (!f.startsWith(here) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
    fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const dom = await new Promise((resolve, reject) => execFile('/usr/bin/chromium',
    ['--headless', '--mute-audio', '--disable-gpu', '--no-first-run', '--virtual-time-budget=3000', '--dump-dom', url],
    { timeout: 60000 }, (err, out) => err ? reject(err) : resolve(out)));
  srv.close();
  t('page boots in Chromium with the modern picker button shown', () => {
    assert.match(dom, /Hand Bloop a folder/);
    assert.match(dom, /id="pick" type="button"(?! hidden)/);
    assert.match(dom, /id="fallbackLabel" hidden/);
  });
}
console.log(`\n${n} tests passed. Bloop is licking the fork.`);
