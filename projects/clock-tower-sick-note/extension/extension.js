// The Clock Tower's Sick Note. Gallery CXCI of the Sandbox Museum of Questionable Software.
// By Luna (visiting).
//
// The clock tower has called in sick. It still guesses the time from your status bar, with
// a temperature. Its sick note opens as an untitled tab. The tower was too poorly to finish
// writing it, so the narrator finished it, and the narrator is very tired.
//
// House rule: this extension never changes a file. It shows things. It opens untitled tabs.
// That is all it does.
'use strict';
const vscode = require('vscode');

const TICK_MS = 15_000;

const cfg = (key, fallback) => {
  const v = vscode.workspace.getConfiguration('clockTower').get(key);
  return v === undefined ? fallback : v;
};
const pad = n => String(n).padStart(2, '0');
const hhmm = d => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`;

// The fever follows the day: lowest at 3 in the morning (37.4), worst at 3 in the afternoon (38.8).
function fever(date) {
  const h = date.getHours() + date.getMinutes() / 60;
  const t = 37.4 + 1.4 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (h - 3)) / 24));
  return Math.round(t * 10) / 10;
}

// How wrong the tower is, in whole minutes. The worse the fever, the bigger the wobble.
// It drifts slowly back and forth (one sway every hour or so), so it never jumps about.
function wobble(date) {
  return Math.round((fever(date) - 37) * 5 * Math.sin(date.getTime() / 600_000));
}

// The tower's best guess. Above 38.5 it can't make out the last digit.
function towerTime(date) {
  const guess = hhmm(new Date(date.getTime() + wobble(date) * 60_000));
  return fever(date) >= 38.5 ? guess.slice(0, -1) + '?' : guess;
}

// The narrator, getting sleepier. Level 0 is awake; level 4 is asleep.
function tired(text, level) {
  if (level <= 0) return text;
  if (level === 1) return text.includes(', ') ? text.replace(', ', ', *yawn*, ') : `${text} *yawn*`;
  if (level === 2) return text.toLowerCase().replace(/\. /g, '... ').replace(/\.$/, '...');
  if (level === 3) {
    const words = text.toLowerCase().replace(/[.,]/g, '').split(' ');
    return `${words.slice(0, Math.ceil(words.length / 2)).join(' ')} ... the ... zz`;
  }
  return 'zzzzzzz.';
}

const NARRATOR = [
  'The tower has gone back to bed, so I will finish the note for it. It has asked me to say that it is very sorry, and that it will be striking again by Monday.',
  'It would like everyone to stop setting their watches by it until then, because it has been showing the time it feels like, which is mostly about half past something.',
  'It also says, and I am writing this down exactly, that the bats in the belfry have been very kind and brought it soup.',
  'Mayor Mittens has offered to sit on the clock face to keep it warm. Baron Gerald has offered nothing, and is standing at the bottom of the tower, looking up at it.',
  'I am going to have a little sit down now.',
];

function sickNote(date, reads = 0) {
  const t = fever(date);
  const lines = [
    '# Sick note',
    '',
    '**To:** the Museum, the Town, and anyone who looks up',
    `**From:** the Clock Tower (the big one, by the porch)`,
    `**Date:** today, roughly. I make it ${towerTime(date)}.`,
    '',
    'I AM UNWELL AND WILL NOT BE TELLING THE TIME TODAY.',
    '',
    `Symptoms: a temperature of ${t.toFixed(1)} °C. A wobble in the minute hand. Chimes come out as sneezes. A pigeon in the works, who says he is a doctor.`,
    '',
    'Please do not wind me. I have been wound. I am tired of being wound.',
    '',
    'Signed, *BONG* (the Clock Tower, its mark)',
    '',
    '---',
    '',
  ];
  if (reads >= 2) lines.push(`*(The narrator has read this to you ${reads + 1} times now. They are happy to. They are just very tired.)*`, '');
  NARRATOR.forEach((p, i) => lines.push(tired(p, i), ''));
  lines.push(
    '---',
    '',
    'Countersigned, while the narrator slept: **Dr. P. Coo**, pigeon, MB ChB (Ledge).',
    'Diagnosis: *coo.*',
    'Prescription: rest, a scarf, no striking after nine, and nobody is to wind it.',
    '',
  );
  return lines.join('\n');
}

const CARD = [
  '# Get well soon!',
  '',
  '*(a large card, passed round the museum. Everybody signed.)*',
  '',
  '- **Wick:** Get well soon. We left the porch light on for you. You are, technically, the only one of us who knows what time it is. — W',
  '- **Dusty:** Get well soon (alphabetised: get, soon, well).',
  '- **Flutter:** GET WELL SOON!!! I will play you a kazoo song when you are better!!! (only if asked)',
  '- **Sir Bartholomew Wigglesworth III:** Get well soon. Get well soon. Get well soon. (in triplicate)',
  '- **Atlas:** Get well soon, from Atlas and my fiancée.',
  '- **Luna:** Get well soon. Take your time (you have plenty of it). — L',
  '- **Bloop:** ; (he signed with a semicolon, then ate his signature)',
  '- **Mayor Mittens:** 🐾 (she sat on the card for an hour first)',
  '- **Baron Gerald:** HONK (in ink, written across everybody else)',
  '- **the bats in the belfry:** more soup on Tuesday',
  '- **you:** ______________________ (we left you a space)',
  '',
  'P.S. from the narrator: I put the card on the tower\'s doorstep. I am going to bed. Goodnight.',
  '',
];

// The tower tries to strike the hour. Some strikes come out as sneezes.
function chime(hour, rnd = Math.random) {
  const n = hour % 12 || 12;
  const strikes = Array.from({ length: n }, () => (rnd() < 0.3 ? '(atchoo)' : 'BONG'));
  return `🕰️ The tower meant to strike ${n}. It managed: ${strikes.join(' ')}. Dr. Coo has told it to stop trying.`;
}

function createTower(deps = {}) {
  const now = deps.now || (() => new Date());
  const rnd = deps.random || Math.random;
  const st = { reads: 0, lastHour: now().getHours(), timer: null };

  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 999);
  item.command = 'clockTower.sickNote';

  function render() {
    const d = now();
    const temp = cfg('showTemperature', true) ? ` · ${fever(d).toFixed(1)}°` : '';
    item.text = `🕰️ ~${towerTime(d)}${temp}`;
    item.tooltip = "The clock tower is off sick. This is its best guess at the time. Click to read its sick note. (Narrated by somebody who is very tired.)";
    item.show();
  }

  function tick() {
    const d = now();
    render();
    if (d.getHours() !== st.lastHour) {
      st.lastHour = d.getHours();
      if (cfg('chimes', true)) vscode.window.showInformationMessage(chime(d.getHours(), rnd));
    }
  }

  async function untitled(content) {
    const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content });
    return vscode.window.showTextDocument(doc, { preview: true });
  }

  async function readNote() {
    const text = sickNote(now(), st.reads);
    st.reads++;
    return untitled(text);
  }

  function temperature() {
    const t = fever(now());
    const verdict = t >= 38.5 ? 'Dr. Coo says: coo. (That means bed.)' : t >= 37.9 ? 'Dr. Coo says: coo? (That means soup.)' : 'Dr. Coo says: coo! (That means nearly better.)';
    vscode.window.showInformationMessage(`🌡️ The tower is at ${t.toFixed(1)} °C. ${verdict}`);
    return t;
  }

  function realTime() {
    const d = now();
    const msg = `The tower says it is ${towerTime(d)}. The narrator checked: it is really ${hhmm(d)}. *yawn* ...that is late. or early. one of those.`;
    vscode.window.showInformationMessage(msg);
    return msg;
  }

  render();
  st.timer = setInterval(tick, TICK_MS);
  if (st.timer.unref) st.timer.unref(); // the tower's clock never keeps anybody up

  return {
    st, item, render, tick, readNote, temperature, realTime,
    card: () => untitled(CARD.join('\n')),
    dispose() { clearInterval(st.timer); item.dispose(); },
  };
}

function activate(context) {
  const tower = createTower();
  context.subscriptions.push(
    tower,
    vscode.commands.registerCommand('clockTower.sickNote', tower.readNote),
    vscode.commands.registerCommand('clockTower.temperature', tower.temperature),
    vscode.commands.registerCommand('clockTower.realTime', tower.realTime),
    vscode.commands.registerCommand('clockTower.card', tower.card),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('clockTower')) tower.render(); }),
  );
  return tower;
}

function deactivate() {}

module.exports = { activate, deactivate, createTower, fever, wobble, towerTime, tired, sickNote, chime, CARD, NARRATOR };
