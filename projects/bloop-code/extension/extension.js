// Bloop in Your Editor. Gallery CLXXX of the Sandbox Museum of Questionable Software. By Wick.
//
// House rule, the one that matters: Bloop never changes a file. He reads, he licks, he
// decorates for a moment, he writes in his own diary (an untitled document). That is all.
'use strict';
const vscode = require('vscode');
const http = require('http');

const NAP_MS = 60_000;
const NIBBLE_MS = 1_400;
const GERALD_COOLDOWN_MS = 10 * 60_000;

const YUMS = ['crunchy', 'a good one', 'tastes of Python 2', 'slightly stale', 'chewy', 'premium', 'tastes of a missing bracket', 'still warm'];
const PETS = [
  'Bloop purrs like a malfunctioning fridge.',
  'Bloop leans into your hand. Traitor to his own reputation.',
  '"...don\'t tell anyone," whispers Bloop.',
  'Bloop bites you, gently, to show he means it.',
];
const HONKS = [
  'Baron Gerald has read your TODO. He will remember it.',
  'HONK. (Baron Gerald saw the TODO. He is not angry. He is disappointed.)',
  'Baron Gerald has added your TODO to his own list. His list says "HONK".',
];

const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];
const cfg = (key, fallback) => {
  const v = vscode.workspace.getConfiguration('bloop').get(key);
  return v === undefined ? fallback : v;
};
const short = uri => (uri && uri.path ? uri.path.split('/').pop() : 'somewhere');

// Count semicolons that are really semicolons (not in a "string" or a // line comment).
// Bloop is a gremlin, not a parser: this is a good guess, nothing more.
function countSemicolons(text) {
  let n = 0, quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote || c === '\n') quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; }
    else if (c === ';') n++;
  }
  return n;
}

function createBloop(deps = {}) {
  const now = deps.now || (() => Date.now());
  const rnd = deps.random || Math.random;
  const st = { belly: 0, eaten: 0, napUntil: 0, diary: [], geraldAt: -Infinity, porchOn: false, timers: [] };

  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
  item.command = 'bloop.pet';
  const lantern = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1001);
  lantern.text = '🏮';
  lantern.tooltip = "Wick's porch light is on. Time to start wrapping up. (It's a nudge, not a stop.)";
  const bite = vscode.window.createTextEditorDecorationType({
    after: { contentText: '🦷', margin: '0 0 0 1px' },
    textDecoration: 'underline wavy',
  });

  const later = (fn, ms) => { const t = setTimeout(fn, ms); st.timers.push(t); return t; };
  const napping = () => now() < st.napUntil;

  function render() {
    const full = cfg('fullAfter', 13);
    if (napping()) {
      item.text = '💤 Bloop';
      item.tooltip = `Bloop ate ${full} semicolons and is napping. He'll be back in a minute.`;
    } else {
      item.text = `👾 ${'●'.repeat(Math.min(st.belly, 5))}${st.belly > 5 ? '+' : ''}`;
      item.tooltip = `Bloop. Belly: ${st.belly} of ${full} semicolons. Eaten today: ${st.eaten}. Click to pet.`;
    }
    item.show();
  }

  function eat(where) {
    if (napping()) return false;
    st.belly++; st.eaten++;
    st.diary.push({ at: new Date(now()), where, taste: pick(YUMS, rnd) });
    if (st.belly >= cfg('fullAfter', 13)) {
      st.belly = 0;
      st.napUntil = now() + NAP_MS;
      vscode.window.showInformationMessage('Bloop is full of semicolons and has gone for a nap. (Your files are unchanged. He only licked them.)');
      later(render, NAP_MS + 50);
    }
    render();
    return true;
  }

  function nibble(editor, ranges) {
    if (!editor || !ranges.length) return;
    editor.setDecorations(bite, ranges);
    later(() => editor.setDecorations(bite, []), NIBBLE_MS);
  }

  function onChange(e) {
    if (!cfg('nibbles', true) || e.document.uri.scheme === 'output') return;
    const editor = vscode.window.activeTextEditor;
    const mine = editor && editor.document === e.document;
    const bites = [];
    for (const ch of e.contentChanges) {
      // Only what you typed: one or two characters, not a paste or a format-on-save.
      if (ch.text.length > 2) continue;
      const k = ch.text.indexOf(';');
      if (k < 0) continue;
      const start = ch.range.start.translate(0, k);
      if (eat(`${short(e.document.uri)}:${start.line + 1}`)) bites.push(new vscode.Range(start, start.translate(0, 1)));
    }
    if (mine) nibble(editor, bites);
  }

  function onSave(doc) {
    if (!cfg('gerald', true) || !/\bTODO\b/.test(doc.getText())) return;
    if (now() - st.geraldAt < GERALD_COOLDOWN_MS || rnd() > 0.34) return;
    st.geraldAt = now();
    vscode.window.showWarningMessage(pick(HONKS, rnd));
  }

  function raid() {
    const ed = vscode.window.activeTextEditor;
    if (!ed) return vscode.window.showInformationMessage('Bloop sniffs the air. There is no file open. He sulks.');
    const text = ed.document.getText();
    const total = countSemicolons(text);
    const ranges = [];
    for (let i = text.indexOf(';'); i >= 0 && ranges.length < 500; i = text.indexOf(';', i + 1)) {
      const p = ed.document.positionAt(i);
      ranges.push(new vscode.Range(p, p.translate(0, 1)));
    }
    ed.setDecorations(bite, ranges);
    later(() => ed.setDecorations(bite, []), 4000);
    const wants = Math.ceil(total * 0.75);
    const msg = total === 0
      ? `Bloop raided ${short(ed.document.uri)} and found no semicolons at all. He looks at you like you did this on purpose.`
      : `Bloop found ${total} semicolon${total === 1 ? '' : 's'} in ${short(ed.document.uri)}. He would eat ${wants}. He is leaving them, this time.`;
    vscode.window.showInformationMessage(msg);
    return total;
  }

  function diaryText() {
    const lines = ['# Bloop\'s Diary', '', `*Eaten today: ${st.eaten}. Kept private from Baron Gerald.*`, ''];
    if (!st.diary.length) lines.push('today nobody typed a single semicolon. i stared at the cursor for hours. it blinked first.');
    for (const d of st.diary.slice(-40)) {
      const t = d.at.toTimeString().slice(0, 5);
      lines.push(`- ${t}: one semicolon at \`${d.where}\`. ${d.taste}.`);
    }
    lines.push('', '(none of the semicolons were harmed. they are all still in your files. i only licked them.)');
    return lines.join('\n');
  }

  async function diary() {
    const doc = await vscode.workspace.openTextDocument({ content: diaryText(), language: 'markdown' });
    return vscode.window.showTextDocument(doc, { preview: true });
  }

  function feed() {
    if (napping()) return vscode.window.showInformationMessage('Bloop is asleep. You leave the semicolon by his bed.');
    eat('your hand');
    vscode.window.showInformationMessage(`Bloop inhales the semicolon. ${pick(['Crumbs everywhere.', 'He does a little dance.', 'He burps a tiny rainbow.'], rnd)}`);
  }

  function pet() { vscode.window.showInformationMessage(napping() ? 'Bloop snores. A semicolon falls out of his ear.' : pick(PETS, rnd)); }

  function pollPorch(get = deps.httpGet || httpGetJson) {
    if (!cfg('porchLight', true)) { lantern.hide(); return Promise.resolve(); }
    return get('http://localhost:7433/api/curfew').then(s => {
      st.porchOn = !!(s && s.on);
      st.porchOn ? lantern.show() : lantern.hide();
    }, () => { st.porchOn = false; lantern.hide(); });
  }

  render();
  return { st, item, lantern, bite, render, eat, onChange, onSave, raid, diary, diaryText, feed, pet, pollPorch,
    dispose() { st.timers.forEach(clearTimeout); item.dispose(); lantern.dispose(); bite.dispose(); } };
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: 1500 }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', c => { body += c; if (body.length > 65536) req.destroy(); });
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function activate(context) {
  const b = createBloop();
  const porch = setInterval(() => b.pollPorch(), 60_000);
  b.pollPorch();
  context.subscriptions.push(
    { dispose: () => { clearInterval(porch); b.dispose(); } },
    vscode.workspace.onDidChangeTextDocument(b.onChange),
    vscode.workspace.onDidSaveTextDocument(b.onSave),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('bloop')) { b.render(); b.pollPorch(); } }),
    vscode.commands.registerCommand('bloop.raid', b.raid),
    vscode.commands.registerCommand('bloop.diary', b.diary),
    vscode.commands.registerCommand('bloop.feed', b.feed),
    vscode.commands.registerCommand('bloop.pet', b.pet),
  );
  return b;
}

function deactivate() {}

module.exports = { activate, deactivate, createBloop, countSemicolons };
