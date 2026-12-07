// The Staff Kitchen (One Kettle). Every tab is a member of staff; the Web Locks API decides who boils.
//
// Locks used (all scoped to this origin, shared by every tab):
//   kettle            exclusive. Queue politely, peek with ifAvailable, grab rudely with steal.
//   biscuit-tin       exclusive. Guards the one good biscuit (kept in localStorage).
//   rota              shared for reading, exclusive for writing.
//   badge|<id>|<name> one per tab, held for the tab's whole life. query() reports a clientId for every lock,
//                     so the badges let every tab turn "some clientId is waiting" into "Gerald is waiting".

const STAFF = ['Dusty', 'Flutter', 'Sir Bartholomew Wigglesworth III', 'Gerald', 'Bloop', 'Mayor Mittens',
  'Wick', 'Moth #7', 'The Night Guard', 'Agnes from Accounts'];
const PREFIX = 'staff-kitchen:';
const params = new URLSearchParams(location.search);
const BOIL_MS = Math.max(50, Number(params.get('boil')) || 4000);
const $ = id => document.getElementById(id);

const api = window.__kitchen = { ready: false, fallback: false, audio: false, whistles: 0, notes: [] };

const me = { tabId: Math.random().toString(36).slice(2, 10), name: '', clientId: null };
let snap = { held: [], pending: [] };
const names = new Map(); // clientId -> name

// ---------------------------------------------------------------- a tiny helper around navigator.locks.request

// Ask for a lock and keep it until release() is called. granted resolves when we get it; done settles when the
// request is over (resolves after release, rejects with AbortError if we left the queue or it was stolen).
function take(lockName, opts = {}) {
  let release, granted;
  const held = new Promise(r => { release = r; });
  const gotIt = new Promise(r => { granted = r; });
  const ctrl = opts.steal || opts.ifAvailable ? null : new AbortController();
  const ticket = { granted: gotIt, release: () => release(), cancel: () => ctrl?.abort(), isGranted: false };
  ticket.done = navigator.locks.request(lockName, ctrl ? { ...opts, signal: ctrl.signal } : opts, lock => {
    ticket.isGranted = !!lock;
    granted(lock);
    return lock ? held : undefined;
  });
  ticket.done.finally(() => release()).catch(() => {});
  return ticket;
}

// ---------------------------------------------------------------- sharing news between tabs

const bc = 'BroadcastChannel' in window ? new BroadcastChannel('staff-kitchen') : null;
function nudge(news) { bc?.postMessage({ from: me.name, news }); refresh(); }
if (bc) bc.onmessage = e => { if (e.data?.news) say(e.data.news, true); refresh(); };
addEventListener('storage', e => { if (e.key?.startsWith(PREFIX)) render(); });

function say(text, overheard = false) {
  api.notes.push(text);
  const el = $('kettle-note');
  el.textContent = text;
  el.classList.toggle('overheard', overheard);
}

// ---------------------------------------------------------------- reading the locks

async function refresh() {
  if (api.fallback) return;
  const s = await navigator.locks.query();
  for (const l of s.held) {
    if (!l.name.startsWith('badge|')) continue;
    const [, id, name] = l.name.split('|');
    names.set(l.clientId, name);
    if (id === me.tabId) me.clientId = l.clientId;
  }
  snap = s;
  render();
  return s;
}
const who = clientId => clientId === me.clientId ? 'You' : names.get(clientId) || 'Someone';
const heldOf = n => snap.held.filter(l => l.name === n);
const pendingOf = n => snap.pending.filter(l => l.name === n);
const ord = (() => {
  const pr = new Intl.PluralRules('en', { type: 'ordinal' });
  const suf = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
  return n => n + suf[pr.select(n)];
})();

// ---------------------------------------------------------------- the kettle

const kettle = { state: 'idle', ticket: null, boilStart: 0, timer: 0 };

function queueKettle() {
  if (kettle.ticket) return;
  const t = kettle.ticket = take('kettle');
  kettle.state = 'queued';
  t.granted.then(lock => { if (lock && kettle.ticket === t) startBoil(); });
  t.done.then(() => { if (kettle.ticket === t) endKettle('idle'); }, () => {
    if (kettle.ticket !== t) return;
    if (t.isGranted) {
      endKettle('stolen');
      say(`Someone snatched the kettle right out of your hands! (Your lock was stolen.)`);
    } else endKettle('idle');
  });
  nudge(`${me.name} joined the kettle queue.`);
}

function startBoil() {
  kettle.state = 'boiling';
  kettle.boilStart = performance.now();
  clearTimeout(kettle.timer);
  kettle.timer = setTimeout(() => {
    if (kettle.state !== 'boiling') return;
    kettle.state = 'boiled';
    whistle();
    render();
  }, BOIL_MS);
  nudge(`${me.name} has the kettle.`);
}

function endKettle(state) {
  clearTimeout(kettle.timer);
  kettle.ticket = null;
  kettle.state = state;
  refresh();
}

function pour() {
  if (!kettle.ticket?.isGranted) return;
  const lukewarm = kettle.state === 'boiling';
  const t = kettle.ticket;
  endKettle('idle');
  t.release();
  nudge(lukewarm ? `${me.name} poured lukewarm tea and put the kettle back.` : `${me.name} made a lovely cup of tea and put the kettle back.`);
}

function leaveQueue() {
  if (kettle.state !== 'queued') return;
  kettle.ticket.cancel();
  nudge(`${me.name} gave up and had squash instead.`);
}

async function peek() {
  // ifAvailable: if nobody holds it (and nobody is queued), we get it for a moment; otherwise lock is null.
  const free = await navigator.locks.request('kettle', { ifAvailable: true }, lock => !!lock);
  await refresh();
  const holder = heldOf('kettle')[0];
  const text = free ? 'You peek: the kettle is free. You put it back without boiling it.'
    : holder?.clientId === me.clientId ? 'You peek at the kettle in your own paws. Yes, you have it.'
    : holder ? `You peek: ${who(holder.clientId)} has the kettle${pendingOf('kettle').length ? ` and ${pendingOf('kettle').length} waiting` : ''}.`
    : 'You peek: nobody has it, but the queue is about to.';
  say(text);
  return free;
}

function grab() {
  if (kettle.ticket?.isGranted) { say('You already have the kettle. You grab it harder.'); return; }
  if (kettle.ticket) { const old = kettle.ticket; kettle.ticket = null; old.cancel(); }
  const victim = heldOf('kettle')[0];
  const t = kettle.ticket = take('kettle', { steal: true });
  kettle.state = 'queued';
  t.granted.then(lock => { if (lock && kettle.ticket === t) startBoil(); });
  t.done.then(() => { if (kettle.ticket === t) endKettle('idle'); }, () => {
    if (kettle.ticket === t) { endKettle('stolen'); say('Someone grabbed it straight back. Kitchens are lawless.'); }
  });
  nudge(victim && victim.clientId !== me.clientId
    ? `${me.name} GRABBED the kettle from ${names.get(victim.clientId) || 'someone'}! Bloop approves.`
    : `${me.name} grabbed the kettle (nobody had it, so that was mostly theatre).`);
}

// ---------------------------------------------------------------- the biscuit tin

const tin = { ticket: null, state: 'closed' }; // closed | waiting | open
const biscuit = () => localStorage.getItem(PREFIX + 'biscuit') ?? 'present';

function openTin() {
  if (tin.ticket) return;
  const t = tin.ticket = take('biscuit-tin');
  tin.state = 'waiting';
  t.granted.then(lock => { if (lock && tin.ticket === t) { tin.state = 'open'; refresh(); } });
  t.done.catch(() => {}).finally(() => { if (tin.ticket === t) { tin.ticket = null; tin.state = 'closed'; refresh(); } });
  nudge();
}
function eatBiscuit() {
  if (tin.state !== 'open' || biscuit() !== 'present') return false;
  localStorage.setItem(PREFIX + 'biscuit', 'eaten by ' + me.name);
  render();
  return true;
}
function refillTin() {
  if (tin.state !== 'open') return;
  localStorage.setItem(PREFIX + 'biscuit', 'present');
  render();
}
function closeTin() { if (tin.ticket) { const t = tin.ticket; tin.ticket = null; tin.state = 'closed'; t.release(); nudge(); } }

// ---------------------------------------------------------------- the rota

const ROTA_DEFAULT = 'Mon  Gerald (honks at the sponge)\nTue  Flutter\nWed  Mayor Mittens (delegates)\nThu  Dusty\nFri  Sir Bartholomew Wigglesworth III\nSat  Bloop (eats the sponge)\nSun  nobody, the kitchen rests';
const rota = { ticket: null, state: 'none' }; // none | waiting-read | waiting-write | reading | writing
const rotaText = () => localStorage.getItem(PREFIX + 'rota') ?? ROTA_DEFAULT;

function takeRota(mode) {
  if (rota.ticket) return;
  const t = rota.ticket = take('rota', { mode });
  rota.state = mode === 'shared' ? 'waiting-read' : 'waiting-write';
  t.granted.then(lock => {
    if (!lock || rota.ticket !== t) return;
    rota.state = mode === 'shared' ? 'reading' : 'writing';
    $('rota-text').value = rotaText();
    refresh();
    if (rota.state === 'writing') $('rota-text').focus();
  });
  t.done.catch(() => {}).finally(() => { if (rota.ticket === t) { rota.ticket = null; rota.state = 'none'; refresh(); } });
  nudge();
}
function putRotaDown(save = false) {
  if (!rota.ticket) return;
  if (save && rota.state === 'writing') localStorage.setItem(PREFIX + 'rota', $('rota-text').value);
  const t = rota.ticket; rota.ticket = null; rota.state = 'none';
  if (t.isGranted) t.release(); else t.cancel();
  nudge();
}

// ---------------------------------------------------------------- the whistle (WebAudio, only after a click)

let ctx = null;
addEventListener('pointerdown', unlockAudio, true);
addEventListener('keydown', unlockAudio, true);
function unlockAudio() {
  if (ctx || !(window.AudioContext || window.webkitAudioContext)) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  api.audio = true;
}
function whistle() {
  if (!ctx || !$('whistle').checked) return;
  api.whistles++;
  ctx.resume?.();
  const now = ctx.currentTime, dur = 1.6;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.exponentialRampToValueAtTime(0.12, now + 0.3);
  out.gain.setValueAtTime(0.12, now + dur - 0.3);
  out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  out.connect(ctx.destination);
  for (const [f, detune] of [[1800, 0], [2400, 9]]) {
    const o = ctx.createOscillator(), wob = ctx.createOscillator(), wobGain = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.7, now);
    o.frequency.exponentialRampToValueAtTime(f, now + 0.5);
    o.detune.value = detune;
    wob.frequency.value = 7; wobGain.gain.value = 30;
    wob.connect(wobGain).connect(o.frequency);
    o.connect(out);
    o.start(now); wob.start(now); o.stop(now + dur); wob.stop(now + dur);
  }
}

// ---------------------------------------------------------------- drawing it all

function render() {
  if (!api.ready || api.fallback) return;
  // kettle
  const holder = heldOf('kettle')[0];
  const queue = pendingOf('kettle');
  const mine = queue.findIndex(l => l.clientId === me.clientId);
  let status;
  if (kettle.state === 'boiling') status = 'You have the kettle. It is coming to the boil...';
  else if (kettle.state === 'boiled') status = 'The kettle has boiled! Pour your tea and put it back, others are waiting.';
  else if (kettle.state === 'stolen' && holder) status = `${who(holder.clientId)} snatched the kettle from you. You are empty-pawed.`;
  else if (holder) {
    status = `${who(holder.clientId)} ${holder.clientId === me.clientId ? 'are' : 'is'} boiling the kettle.`;
    if (mine >= 0) status += ` You are ${ord(mine + 1)} in the queue.`;
    else if (queue.length) status += ` ${queue.length} waiting.`;
  } else if (kettle.state === 'queued') status = 'The kettle is changing hands...';
  else status = 'The kettle is free. Nobody is waiting.';
  if (kettle.state === 'stolen' && !holder) kettle.state = 'idle'; // the thief is done; no hard feelings
  $('kettle-status').textContent = status;
  const svg = $('kettle-svg');
  svg.classList.toggle('boiling', kettle.state === 'boiling');
  svg.classList.toggle('boiled', kettle.state === 'boiled');
  svg.classList.toggle('elsewhere', !!holder && holder.clientId !== me.clientId);
  const fill = kettle.state === 'boiled' ? 1 : kettle.state === 'boiling' ? Math.min(1, (performance.now() - kettle.boilStart) / BOIL_MS) : 0;
  $('gauge-fill').style.width = (fill * 100).toFixed(1) + '%';
  $('btn-queue').hidden = !!kettle.ticket;
  $('btn-leave').hidden = kettle.state !== 'queued';
  $('btn-pour').hidden = !['boiling', 'boiled'].includes(kettle.state);
  $('btn-pour').textContent = kettle.state === 'boiling' ? 'Pour now (lukewarm) & put it back' : 'Pour & put it back';
  const q = $('kettle-queue');
  q.replaceChildren(...[
    ...(holder ? [[holder, true]] : []), ...queue.map(l => [l, false])
  ].map(([l, isHolder], i) => {
    const li = document.createElement('li');
    li.textContent = who(l.clientId) + (isHolder ? ' (has the kettle)' : '');
    li.className = (isHolder ? 'holder' : '') + (l.clientId === me.clientId ? ' mine' : '');
    return li;
  }));
  if (!q.children.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nobody. The kettle sits there, gleaming.'; q.append(li); }

  // biscuit tin
  const tinHolder = heldOf('biscuit-tin')[0];
  const tinQueue = pendingOf('biscuit-tin').length;
  const b = biscuit();
  $('tin').classList.toggle('open', tin.state === 'open');
  $('tin-inside').textContent = tin.state === 'open' ? (b === 'present' ? 'one good biscuit, and some rich teas' : 'rich teas, and crumbs where the good one was') : '';
  $('tin-inside').classList.toggle('has-good', b === 'present');
  $('tin-status').textContent =
    tin.state === 'open' ? (b === 'present' ? 'The good biscuit is in there. It is yours, if you want it.' : `No good biscuit. It was ${b}.`)
    : tin.state === 'waiting' ? `${who(tinHolder?.clientId)} has their paw in the tin. You wait${tinQueue > 1 ? ` (${tinQueue} waiting)` : ''}.`
    : tinHolder ? `${who(tinHolder.clientId)} has the tin open.` : 'The tin is closed. What is in it is anybody\'s guess.';
  $('btn-tin-open').hidden = tin.state !== 'closed';
  $('btn-tin-eat').hidden = !(tin.state === 'open' && b === 'present');
  $('btn-tin-refill').hidden = !(tin.state === 'open' && b !== 'present');
  $('btn-tin-close').hidden = tin.state === 'closed';
  $('btn-tin-close').textContent = tin.state === 'waiting' ? 'Never mind' : 'Close the tin';

  // rota
  const rHeld = heldOf('rota');
  const readers = rHeld.filter(l => l.mode === 'shared');
  const writer = rHeld.find(l => l.mode === 'exclusive');
  const rWait = pendingOf('rota');
  const others = readers.filter(l => l.clientId !== me.clientId).map(l => who(l.clientId));
  let rs;
  if (rota.state === 'reading') rs = 'You are reading the rota' + (others.length ? ` along with ${new Intl.ListFormat('en').format(others)}.` : '.');
  else if (rota.state === 'writing') rs = 'You have the pen. Everybody else waits.';
  else if (rota.state === 'waiting-write') rs = `You wait with the pen while ${readers.length ? new Intl.ListFormat('en').format(readers.map(l => who(l.clientId))) + ' finish' + (readers.length === 1 ? 'es' : '') + ' reading' : writer ? who(writer.clientId) + ' writes' : 'the rota is passed over'}.`;
  else if (rota.state === 'waiting-read') rs = writer ? `${who(writer.clientId)} is writing on the rota. You can read it when they pin it back.` : 'Someone is about to write on it; you wait your turn.';
  else if (writer) rs = `${who(writer.clientId)} is writing on the rota.`;
  else if (readers.length) rs = `${new Intl.ListFormat('en').format(readers.map(l => who(l.clientId)))} ${readers.length === 1 ? 'is' : 'are'} reading the rota.`;
  else rs = 'The rota is pinned to the fridge.';
  if (rota.state === 'none' && rWait.length) rs += ` ${rWait.length} waiting.`;
  $('rota-status').textContent = rs;
  const ta = $('rota-text');
  ta.readOnly = rota.state !== 'writing';
  ta.classList.toggle('hidden-text', !['reading', 'writing'].includes(rota.state));
  if (!['reading', 'writing'].includes(rota.state)) ta.value = '(pinned to the fridge, press Read to look)';
  else if (rota.state === 'reading') ta.value = rotaText();
  $('btn-rota-read').hidden = $('btn-rota-write').hidden = rota.state !== 'none';
  $('btn-rota-save').hidden = rota.state !== 'writing';
  $('btn-rota-down').hidden = rota.state === 'none';
  $('btn-rota-down').textContent = rota.state === 'writing' ? 'Put the pen down (no changes)' : rota.state.startsWith('waiting') ? 'Never mind' : 'Put it down';

  // staff + ledger
  const badges = snap.held.filter(l => l.name.startsWith('badge|'));
  $('staff').replaceChildren(...badges.map(l => {
    const li = document.createElement('li');
    const doing = [];
    if (heldOf('kettle').some(k => k.clientId === l.clientId)) doing.push('kettle');
    if (pendingOf('kettle').some(k => k.clientId === l.clientId)) doing.push('queueing');
    if (heldOf('biscuit-tin').some(k => k.clientId === l.clientId)) doing.push('biscuit tin');
    if (heldOf('rota').some(k => k.clientId === l.clientId)) doing.push('rota');
    li.textContent = names.get(l.clientId) + (l.clientId === me.clientId ? ' (you)' : '') + (doing.length ? ': ' + doing.join(', ') : '');
    if (l.clientId === me.clientId) li.className = 'mine';
    return li;
  }));
  const rows = [...snap.held.map(l => [l, 'held']), ...snap.pending.map(l => [l, 'pending'])]
    .filter(([l]) => !l.name.startsWith('badge|'));
  $('ledger').replaceChildren(...rows.map(([l, st]) => {
    const tr = document.createElement('tr');
    for (const v of [l.name, st, l.mode, who(l.clientId)]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
    return tr;
  }));
}

// ---------------------------------------------------------------- opening up

async function open() {
  if (!('locks' in navigator) || typeof navigator.locks?.request !== 'function') return closed();
  try {
    const s = await navigator.locks.query();
    const taken = new Set(s.held.filter(l => l.name.startsWith('badge|')).map(l => l.name.split('|')[2]));
    let name = params.get('as') || sessionStorage.getItem(PREFIX + 'name');
    if (!name || (taken.has(name) && !params.get('as'))) {
      const free = STAFF.filter(n => !taken.has(n));
      name = free.length ? free[Math.floor(Math.random() * free.length)] : 'Moth #' + (taken.size + 1);
    }
    me.name = name.replaceAll('|', '/').slice(0, 60);
    sessionStorage.setItem(PREFIX + 'name', me.name);
    await new Promise((ok, no) => {
      navigator.locks.request(`badge|${me.tabId}|${me.name}`, () => { ok(); return new Promise(() => {}); }).catch(no);
    });
  } catch (e) {
    return closed('The browser has Web Locks but would not let this page use them (' + (e.name || e) + '). Opened from a file? Try a local server.');
  }
  $('kitchen').hidden = false;
  $('me').innerHTML = '';
  $('me').append('Your name badge says ', Object.assign(document.createElement('strong'), { textContent: me.name }), '.');
  document.title = `${me.name} in the Staff Kitchen · Gallery CXXXIV`;
  api.ready = true;
  await refresh();
  nudge(`${me.name} walked into the kitchen.`);
  setInterval(refresh, 500);
  setInterval(() => { if (kettle.state === 'boiling') render(); }, 100);
}

function closed(why) {
  api.fallback = true; api.ready = true;
  $('fallback').hidden = false;
  $('me').textContent = 'No name badges today.';
  if (why) $('fallback-why').textContent = why;
}

const on = (id, fn) => $(id).addEventListener('click', fn);
on('btn-queue', queueKettle); on('btn-leave', leaveQueue); on('btn-pour', pour); on('btn-peek', peek); on('btn-grab', grab);
on('btn-tin-open', openTin); on('btn-tin-eat', eatBiscuit); on('btn-tin-refill', refillTin); on('btn-tin-close', closeTin);
on('btn-rota-read', () => takeRota('shared')); on('btn-rota-write', () => takeRota('exclusive'));
on('btn-rota-save', () => putRotaDown(true)); on('btn-rota-down', () => putRotaDown(false));

Object.defineProperties(api, Object.getOwnPropertyDescriptors({ // (not Object.assign: that would freeze the getters)
  me, refresh, peek, grab, queueKettle, leaveQueue, pour, openTin, eatBiscuit, refillTin, closeTin, takeRota, putRotaDown,
  get kettle() { return kettle.state; }, get tin() { return tin.state; }, get rota() { return rota.state; },
  biscuit, rotaText, text: id => $(id).textContent,
}));
open();
