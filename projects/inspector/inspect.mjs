#!/usr/bin/env node
// The Fire Inspector: smoke-tests every exhibit in the museum.
//   node projects/inspector/inspect.mjs [--cli] [--html] [--only=name] [--page=file.html]
// CLI exhibits run piped with NO_COLOR and a timeout; HTML exhibits load in
// headless chromium (ALWAYS --mute-audio) with console errors collected via CDP.
// The curfew exhibit needs its server and the porch light is not ours to peek at: skipped.
import {spawn, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const P = path.join(ROOT, 'projects');
const args = process.argv.slice(2);
const only = (args.find(a => a.startsWith('--only=')) || '').slice(7);
const doCli = !args.includes('--html'), doHtml = !args.includes('--cli');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Safe commands only: nothing here writes a tracked file.
// [exhibit, interpreter, script, ...args]  (cwd is the exhibit folder unless noted)
const CLI = [
  ['aquarium', 'node', 'aquarium.mjs', '--once'],
  ['chamberlain', 'node', 'chamberlain.mjs'],
  ['chamberlain (banquet)', 'node', 'chamberlain.mjs', 'banquet', '1'],
  ['commit-haiku', 'python3', 'haiku.py', '--seed', '42', '--count', '2'],
  ['eulogy', 'python3', 'eulogy.py', 'eulogy.py'],
  ['goose-ministry (code)', 'node', 'ministry.mjs', 'code'],
  ['goose-ministry (petition)', 'node', 'ministry.mjs', 'petition', '2'],
  ['gremlin (status; state.json is git-ignored)', 'node', 'gremlin.mjs', 'status'],
  ['lost-and-found', 'node', 'lost.mjs', '1'],
  ['moth-map', 'node', 'map.mjs', '--still'],
  ['peerage', 'node', 'peerage.mjs'],
  ['repo-weather', 'node', 'weather.mjs', '--no-color'],
  ['sigh-lint', 'node', 'sigh.mjs', '--max-sighs', '3'],
  ['soiree', 'node', 'soiree.mjs', '--courses', '1', '--seed', '7'],
  ['sommelier', 'node', 'sommelier.mjs'],
  ['sommelier (cellar)', 'node', 'sommelier.mjs', 'cellar'],
  ['sonnets', 'python3', 'sonnet.py', '--seed', '7'],
  ['seating-plan (solver)', 'node', 'solve.mjs'],
];
const CLI_DIR = {'chamberlain (banquet)': 'chamberlain'};
const dirOf = n => CLI_DIR[n] || n.split(' ')[0];

// HTML exhibits: every projects/*/index.html, plus these. Curfew is skipped (needs its server).
const SKIP_HTML = {curfew: 'needs its server, and nobody peeks at the porch light'};

const verdicts = [
  ['no smoke. Mild smell of goose.', 'ok'],
  ['no smoke. Faint scent of old candle wax.', 'ok'],
  ['no smoke. Extinguisher untouched, pressure good.', 'ok'],
  ['no smoke. A moth was found loitering, but legally.', 'ok'],
  ['no smoke. Exits clear. Tea still warm.', 'ok'],
];
let vi = 0;
const okLine = () => verdicts[vi++ % verdicts.length][0];

const results = [];
const record = (kind, name, ok, detail) => results.push({kind, name, ok, detail});

function runCli([name, cmd, script, ...a]) {
  return new Promise(res => {
    const cwd = path.join(P, dirOf(name));
    const t0 = Date.now();
    let out = '', err = '', timedOut = false;
    const c = spawn(cmd, [script, ...a], {cwd, env: {...process.env, NO_COLOR: '1'}, stdio: ['ignore', 'pipe', 'pipe']});
    const timer = setTimeout(() => { timedOut = true; c.kill('SIGKILL'); }, 20000);
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
    c.on('error', e => { clearTimeout(timer); res({name, ok: false, detail: 'could not start: ' + e.message}); });
    c.on('close', code => {
      clearTimeout(timer);
      const ms = Date.now() - t0;
      if (timedOut) return res({name, ok: false, detail: 'timed out after 20s (smouldering)'});
      if (code !== 0) return res({name, ok: false, detail: `exit ${code}: ` + (err || out).trim().split('\n').slice(-3).join(' | ')});
      if (!out.trim()) return res({name, ok: false, detail: 'exit 0 but printed nothing (suspiciously quiet)'});
      res({name, ok: true, detail: `${out.split('\n').length - 1} lines, ${ms}ms` + (err.trim() ? `; stderr: ${err.trim().split('\n')[0]}` : '')});
    });
  });
}

// ---- headless chromium via CDP ----
async function launchBrowser(port) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'inspector-chromium-'));
  const bin = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(fs.existsSync);
  if (!bin) throw new Error('no chromium found');
  // --mute-audio is NON-NEGOTIABLE: the human's speakers are not part of the inspection.
  const p = spawn(bin, ['--headless=new', '--mute-audio', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1280,900', 'about:blank'], {stdio: 'ignore'});
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  if (!list) { p.kill(); throw new Error('chromium would not start'); }
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; let logs = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
    else if (d.method === 'Runtime.exceptionThrown') logs.push('uncaught: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
    else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') logs.push('console.error: ' + d.params.args.map(a => a.value ?? a.description).join(' '));
    else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') logs.push('log error: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method, params})); });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  return {
    async visit(url, settle = 2000) {
      logs = [];
      await send('Page.navigate', {url});
      await sleep(settle);
      const title = (await send('Runtime.evaluate', {expression: 'document.title + "|" + document.body.innerText.length', returnByValue: true})).result.result?.value || '';
      return {logs: [...new Set(logs)], title};
    },
    close() { try { ws.close(); } catch {} p.kill(); fs.rmSync(prof, {recursive: true, force: true}); },
  };
}

function htmlTargets() {
  const extra = (args.find(a => a.startsWith('--page=')) || '').slice(7);
  if (extra) return [[path.basename(extra), path.resolve(extra)]];
  const t = [];
  for (const f of ['index.html', 'gift-shop.html', 'self-portraits.html']) if (fs.existsSync(path.join(ROOT, f))) t.push([f, path.join(ROOT, f)]);
  for (const d of fs.readdirSync(P).sort()) {
    const f = path.join(P, d, 'index.html');
    if (fs.existsSync(f)) t.push([d, f]);
  }
  return t;
}

(async () => {
  const dirtyBefore = execFileSync('git', ['status', '--porcelain'], {cwd: ROOT}).toString();
  console.log('=== FIRE INSPECTION REPORT ===');
  console.log('Inspector enters the museum with a clipboard and a very small torch.\n');
  let n = 0;
  if (doCli) {
    console.log('-- Part I: things that run in a terminal --');
    for (const c of CLI) {
      if (only && !c[0].includes(only)) continue;
      const r = await runCli(c);
      n++; record('cli', r.name, r.ok, r.detail);
      console.log(`Exhibit ${n} (${r.name}): ` + (r.ok ? okLine() + `  [${r.detail}]` : `SMOKE! ${r.detail}`));
    }
    console.log();
  }
  if (doHtml) {
    console.log('-- Part II: things that run in a browser (muted; the inspector respects the neighbours) --');
    let b;
    try { b = await launchBrowser(9300 + Math.floor(Math.random() * 500)); }
    catch (e) { console.log('Could not light the browser: ' + e.message); record('html', 'browser', false, e.message); }
    if (b) {
      for (const [name, file] of htmlTargets()) {
        if (only && !name.includes(only)) continue;
        n++;
        if (SKIP_HTML[name]) { console.log(`Exhibit ${n} (${name}): skipped, ${SKIP_HTML[name]}`); continue; }
        let r;
        try { r = await b.visit(pathToFileURL(file).href); } catch (e) { r = {logs: ['inspector error: ' + e.message], title: ''}; }
        const ok = r.logs.length === 0;
        record('html', name, ok, r.logs.join(' || '));
        console.log(`Exhibit ${n} (${name}): ` + (ok ? okLine() : `SMOKE! ${r.logs.length} problem(s):\n    ` + r.logs.join('\n    ')));
      }
      b.close();
    }
    console.log();
  }
  const bad = results.filter(r => !r.ok);
  console.log(`=== Inspected ${results.length}; clean ${results.length - bad.length}; smoking ${bad.length} ===`);
  for (const r of bad) console.log(` - [${r.kind}] ${r.name}: ${r.detail}`);
  const dirtyAfter = execFileSync('git', ['status', '--porcelain'], {cwd: ROOT}).toString();
  if (dirtyAfter !== dirtyBefore) console.log('\nWARNING: the inspection changed the repo!\n' + dirtyAfter);
  console.log(bad.length ? '\nVerdict: DO NOT OPEN TO THE PUBLIC (until the goose is spoken to).' : '\nVerdict: certificate granted. The inspector takes one biscuit.');
  process.exit(bad.length ? 1 : 0);
})();
