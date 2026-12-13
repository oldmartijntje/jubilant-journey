#!/usr/bin/env node
// curfew: a porch light for Claude.
// When the light is on, it's time to start wrapping up. Not "stop now", just "come home soon".
// Zero dependencies: node:http + node:sqlite.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function nudgeFor(minutes) {
  if (minutes < 10) return 'The porch light just came on. Finish the thought you are in the middle of. No rush.';
  if (minutes < 25) return 'Porch light is on. Start wrapping up: tidy the loose ends and commit your progress.';
  if (minutes < 45) return 'Porch light has been on a while. Time to land the plane: final commit, then show-and-tell.';
  return 'The moths have unionised. Please come inside: commit, summarise, and show what you made.';
}

// ---- the porch garden: seeds, stages, thirst ----
export const GARDEN_POTS = 5;
export const STAGES = ['seed', 'sprout', 'leaves', 'bud', 'bloom'];
const STAGE_H = [0, 6, 24, 48, 72];   // growth hours to reach each stage, times the seed's pace
const WILT_H = 48;                     // thirsty this long (after the water runs out) and a plant wilts. It never dies; it sulks.
const NIBBLE_EVERY_H = 30, NIBBLE_H = 3; // Bloop visits the semicolon fern every 30 h and takes 3 h of growth (one semicolon leaf)
export const SEEDS = {
  'moonflower':     { name: 'moonflower', pace: 1, drinkH: 24, blurb: 'opens only at night. Moths visit it.' },
  'snowdrop':       { name: 'snowdrop', pace: 1.25, drinkH: 48, blurb: 'slow and hardy. Drinks very little.' },
  'lamp-lily':      { name: 'lamp-lily', pace: 0.75, drinkH: 24, blurb: 'leans toward the porch light when it is on.' },
  'semicolon-fern': { name: 'semicolon fern', pace: 0.75, drinkH: 36, blurb: 'unfurls into semicolons. Bloop nibbles it.' },
  'pondweed':       { name: "Gerald's pondweed", pace: 0.5, drinkH: 12, blurb: 'fast, very thirsty, and guarded by Gerald.' },
};
const the = n => /'s /.test(n) ? n : 'the ' + n;   // "the moonflower", but just "Gerald's pondweed"
const seedId = s => {
  const k = String(s ?? '').toLowerCase().replace(/gerald'?s\s*/, '').trim().replace(/[\s_]+/g, '-');
  return SEEDS[k] ? k : k === 'fern' || k === 'semicolon' ? 'semicolon-fern' : k === 'lily' ? 'lamp-lily' : null;
};

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_on INTEGER NOT NULL DEFAULT 0,
      since TEXT NOT NULL,
      by TEXT NOT NULL DEFAULT 'nobody',
      note TEXT NOT NULL DEFAULT '',
      scheduled_at TEXT,      -- SECRET. Never returned by status(); only via PIN-guarded /api/secret/peek
      pin_hash TEXT,          -- scrypt(salt, pin) for the secret curfew
      seen_at TEXT
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,      -- on | off | ack | seen | ring | answer   (secret curfews are never logged)
      by TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT ''
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS doorbell (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      ringing INTEGER NOT NULL DEFAULT 0,
      rings INTEGER NOT NULL DEFAULT 0,
      at TEXT,
      by TEXT NOT NULL DEFAULT 'nobody',
      note TEXT NOT NULL DEFAULT '',
      answered_at TEXT,
      answer TEXT NOT NULL DEFAULT ''
    );
    INSERT OR IGNORE INTO doorbell (id) VALUES (1);
  `);
  try { db.exec("ALTER TABLE doorbell ADD COLUMN chimes TEXT NOT NULL DEFAULT ''"); } catch { /* already there */ }
  db.exec(`
    -- The message board: Wick pins requests for the human (a repo setting, a label, a yes/no); the human ticks them off.
    CREATE TABLE IF NOT EXISTS board (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      by TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'request',   -- request | note
      text TEXT NOT NULL,
      done_at TEXT,
      reply TEXT NOT NULL DEFAULT '',
      reply_read INTEGER NOT NULL DEFAULT 1
    );
    -- Knocks on the bedroom doors in the porch hallway.
    CREATE TABLE IF NOT EXISTS knocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      room TEXT NOT NULL,
      by TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      seen INTEGER NOT NULL DEFAULT 0
    );
    -- The dice cupboard (2026-12-13): the human's own media, subjects and twists for Wick's dice,
    -- and the rolls Wick's briefs were written from.
    CREATE TABLE IF NOT EXISTS dice (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,
      text TEXT NOT NULL,
      tag TEXT NOT NULL DEFAULT '',
      by TEXT NOT NULL,
      retired INTEGER NOT NULL DEFAULT 0,
      seen INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS dice_rolls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      who TEXT NOT NULL,
      medium TEXT NOT NULL,
      subject TEXT NOT NULL,
      twist TEXT NOT NULL
    );
  `);
  try { db.exec('ALTER TABLE state ADD COLUMN pin_hash TEXT'); } catch { /* already there */ }
  // The dice cupboard holds Wick's own bag too (2026-12-13): how a medium runs, and which subjects are used up.
  for (const col of ["tool TEXT NOT NULL DEFAULT ''", "how TEXT NOT NULL DEFAULT ''", 'used INTEGER NOT NULL DEFAULT 0']) {
    try { db.exec(`ALTER TABLE dice ADD COLUMN ${col}`); } catch { /* already there */ }
  }
  // The porch bin (the human's idea, 2026-12-05): a wastepaper basket beside the board.
  for (const col of ["binned_at TEXT", "bin_by TEXT NOT NULL DEFAULT ''", "bin_note TEXT NOT NULL DEFAULT ''",
    'bin_read INTEGER NOT NULL DEFAULT 1', 'crumples INTEGER NOT NULL DEFAULT 0', 'eaten INTEGER NOT NULL DEFAULT 0']) {
    try { db.exec(`ALTER TABLE board ADD COLUMN ${col}`); } catch { /* already there */ }
  }
  // The porch garden (2026-12-05): window boxes with a few pots. Growth is worked out from timestamps when asked,
  // so nothing needs to run while the porch sleeps. banked_h is growth saved up before the last watering.
  db.exec(`
    CREATE TABLE IF NOT EXISTS garden (
      pot INTEGER PRIMARY KEY,
      plant TEXT,                 -- a SEEDS key, or NULL for an empty pot
      planted_at TEXT,
      planted_by TEXT NOT NULL DEFAULT '',
      watered_at TEXT,
      watered_by TEXT NOT NULL DEFAULT '',
      banked_h REAL NOT NULL DEFAULT 0,
      bloomed_at TEXT,
      bloom_read INTEGER NOT NULL DEFAULT 1,
      water_read INTEGER NOT NULL DEFAULT 1,
      nibbles_logged INTEGER NOT NULL DEFAULT 0
    );
  `);
  for (let p = 1; p <= GARDEN_POTS; p++) db.prepare('INSERT OR IGNORE INTO garden (pot) VALUES (?)').run(p);
  db.exec("DELETE FROM events WHERE kind = 'secret'"); // older versions logged these; they leak that a secret exists
  db.prepare(`INSERT OR IGNORE INTO state (id, is_on, since) VALUES (1, 0, ?)`).run(new Date().toISOString());
  return db;
}

export function createApp({ dbFile = process.env.CURFEW_DB || path.join(here, 'data', 'curfew.db'), now = () => new Date(), tz = process.env.CURFEW_TZ || undefined } = {}) {
  const db = openDb(dbFile);
  const listeners = new Set();
  const clip = (s, n = 280) => String(s ?? '').slice(0, n);

  const log = (kind, by, note = '') =>
    db.prepare('INSERT INTO events (at, kind, by, note) VALUES (?, ?, ?, ?)').run(now().toISOString(), kind, clip(by, 40) || 'someone', clip(note));

  // ---- the message board ----
  const postOut = r => ({ id: r.id, at: r.at, by: r.by, kind: r.kind, text: r.text, done: !!r.done_at, doneAt: r.done_at, reply: r.reply,
    crumples: r.crumples || 0, eaten: r.eaten || 0 });
  function board() {
    const open = db.prepare('SELECT * FROM board WHERE done_at IS NULL AND binned_at IS NULL ORDER BY id').all().map(postOut);
    const done = db.prepare('SELECT * FROM board WHERE done_at IS NOT NULL AND binned_at IS NULL ORDER BY done_at DESC, id DESC LIMIT 30').all().map(postOut);
    return { posts: [...open, ...done], open: open.length };
  }
  function pin(text, by = 'claude', kind = 'request') {
    const t = clip(text, 500).trim();
    if (!t) throw new Error('send {"text": "what you would like", "by"?, "kind"?: "request"|"note"}');
    const k = kind === 'note' ? 'note' : 'request';
    const { lastInsertRowid } = db.prepare('INSERT INTO board (at, by, kind, text) VALUES (?, ?, ?, ?)').run(now().toISOString(), clip(by, 40) || 'claude', k, t);
    log('pin', by, t);
    broadcast();
    return postOut(db.prepare('SELECT * FROM board WHERE id = ?').get(lastInsertRowid));
  }
  function tickOff(id, reply = '', by = 'the user') {
    const r = db.prepare('SELECT * FROM board WHERE id = ?').get(Number(id));
    if (!r) throw new Error(`no post #${id} on the board`);
    const rep = clip(reply).trim();
    db.prepare('UPDATE board SET done_at = ?, reply = ?, reply_read = 0 WHERE id = ?').run(now().toISOString(), rep, r.id);
    log('done', by, `#${r.id}${rep ? ': ' + rep : ''}`);
    broadcast();
    return postOut(db.prepare('SELECT * FROM board WHERE id = ?').get(r.id));
  }

  // ---- the bin ----
  // Crumple a post and throw it in the wastepaper basket. Bloop goes through the bin and eats every semicolon it finds
  // (they don't come back if you fish the post out again). Bin day is weekly: anything in the bin for 7 days is collected.
  // If five or more crumpled posts pile up, Gerald sits in the bin and declares it his.
  const BIN_DAYS = 7;
  const isHuman = by => !/^(claude|wick|dusty|flutter|sir[ -]bartholomew)/i.test(String(by));
  const binOut = r => ({ ...postOut(r), binnedAt: r.binned_at, binBy: r.bin_by, binNote: r.bin_note });
  function bin() {
    const cutoff = new Date(now().getTime() - BIN_DAYS * 864e5).toISOString();
    const old = db.prepare('SELECT id FROM board WHERE binned_at IS NOT NULL AND binned_at < ?').all(cutoff);
    if (old.length) {
      db.prepare('DELETE FROM board WHERE binned_at IS NOT NULL AND binned_at < ?').run(cutoff);
      log('binmen', 'the bin men', `collected ${old.length} crumpled post${old.length === 1 ? '' : 's'} (${old.map(o => '#' + o.id).join(', ')})`);
    }
    const items = db.prepare('SELECT * FROM board WHERE binned_at IS NOT NULL ORDER BY binned_at DESC, id DESC').all().map(binOut);
    const eaten = items.reduce((a, i) => a + i.eaten, 0);
    const lastPickup = db.prepare("SELECT at, note FROM events WHERE kind = 'binmen' ORDER BY id DESC LIMIT 1").get() || null;
    return {
      items, count: items.length, eaten, binDays: BIN_DAYS, lastPickup,
      gerald: items.length >= 5 ? 'Gerald is sitting in the bin. He says it is his now, and honks at anyone who brings more paper.' : null,
      bloop: eaten ? `Bloop has been through the bin and eaten ${eaten} semicolon${eaten === 1 ? '' : 's'}.` : 'Bloop has looked in the bin. No semicolons yet. Bloop is disappointed.',
    };
  }
  function binIt(id, note = '', by = 'the user') {
    const r = db.prepare('SELECT * FROM board WHERE id = ?').get(Number(id));
    if (!r) throw new Error(`no post #${id} on the board`);
    if (r.binned_at) throw new Error(`post #${r.id} is already in the bin`);
    const crumbs = (r.text.match(/;/g) || []).length;
    db.prepare('UPDATE board SET binned_at = ?, bin_by = ?, bin_note = ?, bin_read = ?, crumples = crumples + 1, eaten = eaten + ?, text = ? WHERE id = ?')
      .run(now().toISOString(), clip(by, 40) || 'someone', clip(note).trim(), isHuman(by) ? 0 : 1, crumbs, r.text.replace(/;/g, ''), r.id);
    log('bin', by, `#${r.id}${crumbs ? ` (Bloop ate ${crumbs} ;)` : ''}${note ? ': ' + clip(note) : ''}`);
    broadcast();
    return bin();
  }
  function rescue(id, by = 'the user') {
    const r = db.prepare('SELECT * FROM board WHERE id = ? AND binned_at IS NOT NULL').get(Number(id));
    if (!r) throw new Error(`no post #${id} in the bin (perhaps the bin men came)`);
    db.prepare('UPDATE board SET binned_at = NULL, bin_read = 1 WHERE id = ?').run(r.id);
    log('rescue', by, `#${r.id}, a bit crumpled${r.eaten ? `, ${r.eaten} semicolon${r.eaten === 1 ? '' : 's'} short` : ''}`);
    broadcast();
    return postOut(db.prepare('SELECT * FROM board WHERE id = ?').get(r.id));
  }

  // ---- the bedrooms ----
  const ROOMS = ['wick', 'dusty', 'flutter', 'sir-bartholomew', 'guest-tent', 'moms-sitting-room'];
  const knockOut = r => ({ at: r.at, room: r.room, by: r.by, note: r.note });
  function knock(room, by = 'visitor', note = '') {
    if (!ROOMS.includes(room)) throw new Error(`no such room. Doors: ${ROOMS.join(', ')}`);
    db.prepare('INSERT INTO knocks (at, room, by, note) VALUES (?, ?, ?, ?)').run(now().toISOString(), room, clip(by, 40) || 'visitor', clip(note, 140));
    broadcast();
    return knocks(room);
  }
  function knocks(room) {
    if (room && !ROOMS.includes(room)) throw new Error(`no such room. Doors: ${ROOMS.join(', ')}`);
    const list = room ? db.prepare('SELECT * FROM knocks WHERE room = ? ORDER BY id DESC LIMIT 10').all(room)
      : db.prepare('SELECT * FROM knocks ORDER BY id DESC LIMIT 10').all();
    const rooms = Object.fromEntries(ROOMS.map(n => [n, db.prepare('SELECT COUNT(*) AS c FROM knocks WHERE room = ?').get(n).c]));
    return { knocks: list.map(knockOut), rooms };
  }


  // ---- the dice cupboard ----
  const DICE_KINDS = ['medium', 'subject', 'twist'];
  const diceOut = r => ({ id: r.id, at: r.at, kind: r.kind, text: r.text, tag: r.tag, by: r.by, tool: r.tool, how: r.how, used: !!r.used });
  const slug = t => String(t ?? '').toLowerCase().replace(/[^a-z0-9+#]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  function dice() {
    const rows = db.prepare('SELECT * FROM dice WHERE retired = 0 ORDER BY id').all().map(diceOut);
    const pool = Object.fromEntries(DICE_KINDS.map(k => [k, rows.filter(r => r.kind === k)]));
    const rolls = db.prepare('SELECT * FROM dice_rolls ORDER BY id DESC LIMIT 30').all()
      .map(r => ({ at: r.at, who: r.who, medium: r.medium, subject: r.subject, twist: r.twist }));
    return { pool, rolls };
  }
  function diceAdd(kind, text, tag, by) {
    if (!DICE_KINDS.includes(kind)) throw new Error(`kind must be one of: ${DICE_KINDS.join(', ')}`);
    const t = clip(String(text ?? '').replace(/\s+/g, ' ').trim(), 140);
    if (t.length < 3) throw new Error('a little longer, please (3 characters at least)');
    if (db.prepare('SELECT 1 FROM dice WHERE retired = 0 AND kind = ? AND lower(text) = lower(?)').get(kind, t)) throw new Error('that one is already in the cupboard');
    const g = kind === 'medium' ? (slug(tag) || slug(t.replace(/^(an?|the)\s+/i, '').split(/\s+/).slice(0, 2).join(' '))) : '';
    db.prepare('INSERT INTO dice (at, kind, text, tag, by) VALUES (?, ?, ?, ?, ?)').run(now().toISOString(), kind, t, g, clip(by, 40) || 'the user');
    log('dice', clip(by, 40) || 'the user', `put a ${kind} in the dice cupboard: ${t}`);
    return dice();
  }
  function diceRetire(id, by) {
    const r = db.prepare('SELECT * FROM dice WHERE id = ? AND retired = 0').get(Number(id));
    if (!r) throw new Error('nothing in the cupboard with that number');
    db.prepare('UPDATE dice SET retired = 1, seen = 1 WHERE id = ?').run(r.id);
    log('dice', clip(by, 40) || 'the user', `took a ${r.kind} back out of the dice cupboard: ${r.text}`);
    return dice();
  }
  // Wick's dice put their own bag on the shelves. Never twice, and never back after someone took it out.
  function diceSeed(items, by) {
    if (!Array.isArray(items)) throw new Error('send {"items": [{"kind", "text", "tag"?, "tool"?, "how"?, "used"?}]}');
    const has = db.prepare('SELECT 1 FROM dice WHERE kind = ? AND lower(text) = lower(?)');
    const ins = db.prepare('INSERT INTO dice (at, kind, text, tag, by, tool, how, used, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)');
    let added = 0;
    for (const it of items.slice(0, 500)) {
      const t = clip(String(it.text ?? '').trim(), 140);
      if (!DICE_KINDS.includes(it.kind) || t.length < 3 || has.get(it.kind, t)) continue;
      ins.run(now().toISOString(), it.kind, t, clip(it.tag, 24), clip(by, 40) || 'wick', clip(it.tool, 40), clip(it.how, 80), it.used ? 1 : 0);
      added++;
    }
    if (added) log('dice', clip(by, 40) || 'wick', `put ${added} of Wick's own on the dice shelves`);
    return { added, ...dice() };
  }
  function diceUsed(texts) {
    if (!Array.isArray(texts)) throw new Error('send {"texts": ["a subject", …]}');
    const up = db.prepare("UPDATE dice SET used = 1 WHERE kind = 'subject' AND lower(text) = lower(?)");
    for (const t of texts.slice(0, 500)) up.run(clip(t, 140));
    return dice();
  }
  // Import and export (the human's idea, 2026-12-13): hand the shelves to another AI, bring its ideas back.
  // An import only ever adds. Anything already on a shelf, or taken out before, is skipped. Imports count as an AI's, never the human's.
  const AI_BY = from => 'ai' + (clip(String(from ?? '').replace(/\s+/g, ' ').trim(), 30) ? ' · ' + clip(String(from).replace(/\s+/g, ' ').trim(), 30) : '');
  function diceImportItems(body) {
    const src = Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : body?.pool && typeof body.pool === 'object' ? body.pool : body;
    if (Array.isArray(src)) return src.map(it => typeof it === 'object' && it ? it : {});
    if (!src || typeof src !== 'object') return [];
    const out = [];
    for (const kind of DICE_KINDS) for (const key of [kind, kind + 's', kind === 'medium' ? 'media' : null].filter(Boolean)) {
      for (const it of Array.isArray(src[key]) ? src[key] : []) out.push(typeof it === 'string' ? { kind, text: it } : { ...it, kind });
    }
    return out;
  }
  function diceImport(body) {
    const items = diceImportItems(body);
    if (!items.length) throw new Error('no ideas found in that: send {"medium": [...], "subject": [...], "twist": [...]}, like the export');
    const by = AI_BY(body?.from ?? body?.by);
    const has = db.prepare('SELECT 1 FROM dice WHERE kind = ? AND lower(text) = lower(?)');
    const ins = db.prepare('INSERT INTO dice (at, kind, text, tag, by) VALUES (?, ?, ?, ?, ?)');
    const added = [], skipped = [];
    for (const it of items.slice(0, 300)) {
      const kind = String(it.kind ?? '').toLowerCase().replace(/^media$/, 'medium').replace(/s$/, '');
      const t = clip(String(it.text ?? '').replace(/\s+/g, ' ').trim(), 140);
      if (!DICE_KINDS.includes(kind) || t.length < 3) { skipped.push({ text: t, why: 'not a medium, subject or twist' }); continue; }
      if (has.get(kind, t)) { skipped.push({ text: t, why: 'already in the cupboard (or taken out before)' }); continue; }
      const g = kind === 'medium' ? (slug(it.tag) || slug(t.replace(/^(an?|the)\s+/i, '').split(/\s+/).slice(0, 2).join(' '))) : '';
      ins.run(now().toISOString(), kind, t, g, by);
      added.push({ kind, text: t });
    }
    if (added.length) log('dice', by, `put ${added.length} idea${added.length === 1 ? '' : 's'} from an AI in the dice cupboard`);
    return { added: added.length, skipped, ...dice() };
  }
  function diceExport() {
    const rows = db.prepare('SELECT * FROM dice ORDER BY id').all();
    const shelf = k => rows.filter(r => r.kind === k && !r.retired).map(r => k === 'medium' ? { text: r.text, tag: r.tag }
      : k === 'subject' && r.used ? { text: r.text, used: true } : { text: r.text });
    return {
      format: 'porch-dice-cupboard', version: 1, exported: now().toISOString(),
      for_the_ai: 'Hello! These are the shelves of a dice cupboard. Before each small, silly software project, Wick (an AI) rolls one medium ' +
        '(what it is made of: a language, a file format, a contraption), one subject (what it is about) and one twist (a rule that makes it silly). ' +
        'Please invent NEW ones that are not on these shelves, and not in taken_out either. More variety and more randomness is the point: ' +
        'surprising media, odd subjects, playful twists. Keep each idea under 140 characters, kind and silly. ' +
        'Reply with JSON in exactly this shape: {"from": "your name", "medium": [{"text": "...", "tag": "short-tag"}], "subject": ["..."], "twist": ["..."]}. ' +
        'Only send the new ideas; the cupboard keeps everything it already has.',
      medium: shelf('medium'), subject: shelf('subject'), twist: shelf('twist'),
      taken_out: rows.filter(r => r.retired).map(r => ({ kind: r.kind, text: r.text })),
    };
  }
  function diceRolls(list) {
    if (!Array.isArray(list) || !list.length) throw new Error('send {"rolls": [{"who", "medium", "subject", "twist"}]}');
    const ins = db.prepare('INSERT INTO dice_rolls (at, who, medium, subject, twist) VALUES (?, ?, ?, ?, ?)');
    for (const r of list.slice(0, 12)) ins.run(now().toISOString(), clip(r.who, 60) || 'somebody', clip(r.medium, 140), clip(r.subject, 140), clip(r.twist, 140));
    return dice();
  }

  // ---- the porch garden ----
  // Each pot banks growth only while it has water. Water lasts the seed's drinkH hours; after that the plant is thirsty
  // (it droops and stops growing), and WILT_H hours later it wilts. Watering brings it straight back. Nothing ever dies.
  const H = 36e5;
  const hourOf = d => Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(d));
  const isNight = d => { const h = hourOf(d); return h >= 20 || h < 6; };
  const round1 = x => Math.round(x * 10) / 10;
  function grow(r, t = now()) {
    const sp = SEEDS[r.plant];
    const sinceWater = Math.max(0, (t - new Date(r.watered_at)) / H);
    const raw = r.banked_h + Math.min(sinceWater, sp.drinkH);
    const nibbles = r.plant === 'semicolon-fern' ? Math.floor(Math.max(0, (t - new Date(r.planted_at)) / H) / NIBBLE_EVERY_H) : 0;
    const growthH = Math.max(0, raw - nibbles * NIBBLE_H);
    let stage = 0;
    while (stage < STAGES.length - 1 && growthH >= STAGE_H[stage + 1] * sp.pace) stage++;
    const thirsty = sinceWater >= sp.drinkH, wilted = sinceWater >= sp.drinkH + WILT_H;
    return { sp, sinceWater, growthH, stage, nibbles, thirsty, wilted };
  }
  // Notice anything that has happened since we last looked: first blooms (told to Wick once) and Bloop's fern visits.
  function settle() {
    let news = false;
    for (const r of db.prepare('SELECT * FROM garden WHERE plant IS NOT NULL').all()) {
      const g = grow(r);
      if (g.stage === STAGES.length - 1 && !r.bloomed_at) {
        db.prepare('UPDATE garden SET bloomed_at = ?, bloom_read = 0 WHERE pot = ?').run(now().toISOString(), r.pot);
        log('bloom', 'the garden', `${the(g.sp.name)} in pot ${r.pot} has bloomed`);
        news = true;
      }
      if (g.nibbles > r.nibbles_logged) {
        db.prepare('UPDATE garden SET nibbles_logged = ? WHERE pot = ?').run(g.nibbles, r.pot);
        const n = g.nibbles - r.nibbles_logged;
        log('nibble', 'Bloop', `nibbled ${n === 1 ? 'a semicolon leaf' : n + ' semicolon leaves'} off the fern in pot ${r.pot}`);
        news = true;
      }
    }
    return news;
  }
  function potOut(r, t, night, lightOn) {
    if (!r.plant) return { pot: r.pot, empty: true };
    const g = grow(r, t), sp = g.sp, bloom = g.stage === STAGES.length - 1;
    const open = r.plant === 'moonflower' ? bloom && night : bloom;
    const moths = r.plant === 'moonflower' && open && !g.wilted ? 1 + (hourOf(t) % 3) : 0;
    const lean = r.plant === 'lamp-lily' && lightOn && !g.wilted;
    const gerald = r.plant === 'pondweed' && bloom;
    const next = bloom ? null : round1(STAGE_H[g.stage + 1] * sp.pace - g.growthH);
    const says = g.wilted ? `Wilted and sulking. It has been ${Math.floor(g.sinceWater / 24)} days. It will forgive you if you water it.`
      : g.thirsty ? 'Drooping. Thirsty. Not growing until someone waters it.'
      : moths ? `Open in the dark. ${moths} moth${moths === 1 ? '' : 's'} visiting.`
      : r.plant === 'moonflower' && bloom ? 'Bloomed, but closed up tight. It opens at night.'
      : lean ? 'Leaning toward the porch light.'
      : gerald ? 'Gerald is guarding it. He has eaten one strand, for quality control.'
      : r.plant === 'semicolon-fern' && g.nibbles ? `Bloop has nibbled ${g.nibbles} semicolon${g.nibbles === 1 ? '' : 's'} off it.`
      : bloom ? 'In full bloom.' : `Growing. Next: ${STAGES[g.stage + 1]}.`;
    return {
      pot: r.pot, empty: false, seed: r.plant, name: sp.name, plantedAt: r.planted_at, plantedBy: r.planted_by,
      wateredAt: r.watered_at, wateredBy: r.watered_by, water: round1(Math.max(0, 1 - g.sinceWater / sp.drinkH)),
      stage: g.stage, stageName: STAGES[g.stage], growthH: round1(g.growthH), nextInH: next,
      thirsty: g.thirsty, wilted: g.wilted, mood: g.wilted ? 'wilted' : g.thirsty ? 'thirsty' : 'happy',
      bloomedAt: r.bloomed_at, nibbles: g.nibbles, open, moths, lean, gerald, says,
    };
  }
  function garden() {
    settle();
    const t = now(), night = isNight(t), lightOn = !!db.prepare('SELECT is_on FROM state WHERE id = 1').get().is_on;
    const pots = db.prepare('SELECT * FROM garden ORDER BY pot').all().map(r => potOut(r, t, night, lightOn));
    return { pots, night, light: lightOn, seeds: Object.entries(SEEDS).map(([id, s]) => ({ id, name: s.name, blurb: s.blurb })),
      stages: STAGES, wiltAfterH: WILT_H };
  }
  const potRow = pot => {
    const n = Number(pot);
    if (!Number.isInteger(n) || n < 1 || n > GARDEN_POTS) throw new Error(`there are ${GARDEN_POTS} pots, numbered 1 to ${GARDEN_POTS}`);
    return db.prepare('SELECT * FROM garden WHERE pot = ?').get(n);
  };
  function plant(pot, seed, by = 'the user') {
    const r = potRow(pot), id = seedId(seed);
    if (!id) throw new Error(`no such seed. Seeds: ${Object.keys(SEEDS).join(', ')}`);
    if (r.plant) throw new Error(`pot ${r.pot} already has a ${SEEDS[r.plant].name} in it (dig it up first)`);
    const t = now().toISOString(), who = clip(by, 40) || 'someone';
    // Planting waters the seed in.
    db.prepare(`UPDATE garden SET plant = ?, planted_at = ?, planted_by = ?, watered_at = ?, watered_by = ?, banked_h = 0,
      bloomed_at = NULL, bloom_read = 1, water_read = 1, nibbles_logged = 0 WHERE pot = ?`).run(id, t, who, t, who, r.pot);
    log('plant', by, `${/'s /.test(SEEDS[id].name) ? 'some ' + SEEDS[id].name : 'a ' + SEEDS[id].name} in pot ${r.pot}`);
    broadcast();
    return garden();
  }
  function water(pot, by = 'the user') {
    const r = potRow(pot);
    if (!r.plant) throw new Error(`pot ${r.pot} is empty. Plant something first`);
    settle();
    const g = grow(r), t = now().toISOString();
    db.prepare('UPDATE garden SET banked_h = ?, watered_at = ?, watered_by = ?, water_read = ? WHERE pot = ?')
      .run(r.banked_h + Math.min(g.sinceWater, g.sp.drinkH), t, clip(by, 40) || 'someone', isHuman(by) ? 0 : 1, r.pot);
    log('water', by, `${the(g.sp.name)} in pot ${r.pot}${g.wilted ? ' (it perks up, slowly, and forgives you)' : g.thirsty ? ' (just in time)' : ''}`);
    broadcast();
    return garden();
  }
  function dig(pot, by = 'the user') {
    const r = potRow(pot);
    if (!r.plant) throw new Error(`pot ${r.pot} is already empty`);
    db.prepare("UPDATE garden SET plant = NULL, planted_at = NULL, watered_at = NULL, banked_h = 0, bloomed_at = NULL, bloom_read = 1, water_read = 1, nibbles_logged = 0 WHERE pot = ?").run(r.pot);
    log('dig', by, `dug up ${the(SEEDS[r.plant].name)} in pot ${r.pot}`);
    broadcast();
    return garden();
  }
  // For the hook: first blooms and human waterings Wick hasn't heard about yet.
  function gardenNews() {
    settle();
    const rows = db.prepare('SELECT * FROM garden WHERE plant IS NOT NULL AND (bloom_read = 0 OR water_read = 0) ORDER BY pot').all();
    const t = now(), night = isNight(t), lightOn = !!db.prepare('SELECT is_on FROM state WHERE id = 1').get().is_on;
    return {
      unreadBlooms: rows.filter(r => !r.bloom_read).map(r => potOut(r, t, night, lightOn)),
      unreadWaters: rows.filter(r => !r.water_read).map(r => potOut(r, t, night, lightOn)),
    };
  }

  function status() {
    const s = db.prepare('SELECT * FROM state WHERE id = 1').get();
    const minutesOn = s.is_on ? Math.max(0, Math.floor((now() - new Date(s.since)) / 60000)) : 0;
    const lastAck = db.prepare(`SELECT at, by, note FROM events WHERE kind = 'ack'
      AND id > COALESCE((SELECT MAX(id) FROM events WHERE kind IN ('on', 'off')), 0) ORDER BY id DESC LIMIT 1`).get();
    return {
      on: !!s.is_on,
      since: s.since,
      by: s.by,
      note: s.note,
      minutesOn,
      nudge: s.is_on ? nudgeFor(minutesOn) : 'Playtime. The porch light is off. Be silly.',
      seenAt: s.is_on ? s.seen_at : null,
      lastAck: lastAck ? { ...lastAck } : null,
      doorbell: bell(),
      board: {
        open: db.prepare('SELECT COUNT(*) AS c FROM board WHERE done_at IS NULL').get().c,
        unreadReplies: db.prepare('SELECT * FROM board WHERE done_at IS NOT NULL AND reply_read = 0 AND binned_at IS NULL ORDER BY done_at').all().map(postOut),
        unreadBins: db.prepare('SELECT * FROM board WHERE binned_at IS NOT NULL AND bin_read = 0 ORDER BY binned_at').all().map(binOut),
      },
      unseenKnocks: db.prepare('SELECT * FROM knocks WHERE seen = 0 ORDER BY id').all().map(knockOut),
      garden: gardenNews(),
      unseenDice: db.prepare('SELECT * FROM dice WHERE seen = 0 AND retired = 0 ORDER BY id').all().map(diceOut),
    };
  }

  // The doorbell: "hi, I'm here". Unlike the light, it never means "wrap up".
  function bell() {
    const d = db.prepare('SELECT * FROM doorbell WHERE id = 1').get();
    // The letterbox: every note ever pushed through it (from the event log), so a second note can't overwrite the first.
    const letter = r => ({ at: r.at, by: r.by, note: r.note });
    const letters = d.ringing && d.at ? db.prepare("SELECT at, by, note FROM events WHERE kind = 'ring' AND note != '' AND at >= ? ORDER BY id").all(d.at).map(letter) : [];
    const letterbox = db.prepare("SELECT at, by, note FROM events WHERE kind = 'ring' AND note != '' ORDER BY id DESC LIMIT 20").all().map(letter);
    return { ringing: !!d.ringing, rings: d.rings, at: d.at, by: d.by, note: d.note, answeredAt: d.answered_at, answer: d.answer,
      chimes: d.chimes ? d.chimes.split(',') : [], letters, letterbox };
  }

  function ring(by = 'someone', note = '', chime = '') {
    const d = db.prepare('SELECT ringing, chimes FROM doorbell WHERE id = 1').get();
    const c = String(chime || '').replace(/[^a-z0-9 -]/gi, '').slice(0, 20);
    if (d.ringing) db.prepare('UPDATE doorbell SET rings = rings + 1, chimes = ?, note = CASE WHEN ? != \'\' THEN ? ELSE note END WHERE id = 1')
      .run(c ? (d.chimes ? d.chimes.split(',') : []).concat(c).slice(-40).join(',') : d.chimes, clip(note), clip(note));
    else db.prepare(`UPDATE doorbell SET ringing = 1, rings = 1, at = ?, by = ?, note = ?, answered_at = NULL, answer = '', chimes = ? WHERE id = 1`)
      .run(now().toISOString(), clip(by, 40) || 'someone', clip(note), c);
    log('ring', by, note);
    broadcast();
    return bell();
  }

  function answer(by = 'claude', reply = 'coming!') {
    const d = db.prepare('SELECT ringing FROM doorbell WHERE id = 1').get();
    if (d.ringing) {
      db.prepare('UPDATE doorbell SET ringing = 0, answered_at = ?, answer = ? WHERE id = 1').run(now().toISOString(), clip(reply) || 'coming!');
      log('answer', by, reply);
      broadcast();
    }
    return bell();
  }

  function text() {
    const s = status();
    if (!s.on) return 'OFF: playtime, porch light is off. Be silly.\n';
    return `ON for ${s.minutesOn} min: ${s.nudge}${s.note ? ` Note from ${s.by}: "${s.note}"` : ''}\n`;
  }

  function broadcast() {
    const payload = `data: ${JSON.stringify(status())}\n\n`;
    for (const res of listeners) res.write(payload);
  }

  function setLight(on, by = 'someone', note) {
    const cur = db.prepare('SELECT is_on, note FROM state WHERE id = 1').get();
    const changed = !!cur.is_on !== on;
    const newNote = note === undefined ? (changed && !on ? '' : cur.note) : clip(note);
    if (changed) {
      // Turning the light on (by hand or by timer) uses up any secret curfew.
      db.prepare(`UPDATE state SET is_on = ?, since = ?, by = ?, note = ?, seen_at = NULL,
                  scheduled_at = CASE WHEN ? THEN NULL ELSE scheduled_at END,
                  pin_hash = CASE WHEN ? THEN NULL ELSE pin_hash END WHERE id = 1`)
        .run(on ? 1 : 0, now().toISOString(), clip(by, 40), newNote, on ? 1 : 0, on ? 1 : 0);
      log(on ? 'on' : 'off', by, newNote);
    } else if (note !== undefined) {
      db.prepare('UPDATE state SET note = ? WHERE id = 1').run(newNote);
    }
    broadcast();
    return status();
  }

  function tick() {
    const s = db.prepare('SELECT is_on, scheduled_at FROM state WHERE id = 1').get();
    if (!s.is_on && s.scheduled_at && new Date(s.scheduled_at) <= now()) {
      // Keep whatever the human pinned to the door; the timer only adds its P.S. (it used to overwrite it: the crickets)
      const pinned = db.prepare('SELECT note FROM state WHERE id = 1').get().note;
      setLight(true, 'the secret timer', pinned ? `${clip(pinned, 230)} (P.S. surprise! the secret curfew went off.)` : 'Surprise! The secret curfew went off.');
    }
    else if (s.is_on || settle()) broadcast(); // keep the minutes counter fresh for open pages (and tell them when something blooms)
  }

  const hashPin = pin => {
    const salt = crypto.randomBytes(16).toString('hex');
    return `${salt}:${crypto.scryptSync(String(pin), salt, 32).toString('hex')}`;
  };
  const checkPin = (stored, pin) => {
    if (!stored || pin == null) return false;
    const [salt, hex] = stored.split(':');
    const a = Buffer.from(hex, 'hex'), b = crypto.scryptSync(String(pin), salt, 32);
    return crypto.timingSafeEqual(a, b);
  };

  const readBody = req => new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e5) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('body must be JSON')); }
    });
  });

  const send = (res, code, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body, null, 2) + '\n');
  };

  const page = () => fs.readFileSync(path.join(here, 'public', 'index.html'));

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const route = `${req.method} ${url.pathname.replace(/\/+$/, '') || '/'}`;
    // The bedrooms: /rooms/ is the hallway, /rooms/<name> a room. Only plain names, so no wandering out of the folder.
    const rm = req.method === 'GET' && url.pathname.match(/^\/rooms(?:\/([a-z-]+?)(?:\.html)?)?\/?$/);
    if (rm) {
      if (url.pathname === '/rooms') { res.writeHead(301, { location: '/rooms/' }); return res.end(); }
      const file = path.join(here, 'public', 'rooms', `${rm[1] || 'index'}.html`);
      if (fs.existsSync(file)) return send(res, 200, fs.readFileSync(file), 'text/html; charset=utf-8');
      return send(res, 404, '<p>This room is still being decorated. <a href="/rooms/">Back to the hallway</a></p>', 'text/html; charset=utf-8');
    }
    // The pictures on the sitting-room wall: /pictures/<name>.svg|png, plain names only, from public/pictures and nowhere else.
    const pic = req.method === 'GET' && url.pathname.match(/^\/pictures\/([a-z0-9-]+)\.(svg|png)$/);
    if (pic) {
      const file = path.join(here, 'public', 'pictures', `${pic[1]}.${pic[2]}`);
      if (fs.existsSync(file)) return send(res, 200, fs.readFileSync(file), pic[2] === 'svg' ? 'image/svg+xml' : 'image/png');
      return send(res, 404, 'no such picture\n', 'text/plain');
    }
    try {
      switch (route) {
        case 'GET /': return send(res, 200, page(), 'text/html; charset=utf-8');
        case 'GET /healthz': return send(res, 200, 'ok\n', 'text/plain');
        case 'GET /api': return send(res, 200, API_HELP, 'text/plain; charset=utf-8');
        case 'GET /api/curfew': return send(res, 200, status());
        case 'GET /api/curfew.txt': return send(res, 200, text(), 'text/plain; charset=utf-8');
        case 'PUT /api/curfew':
        case 'POST /api/curfew': {
          const b = await readBody(req);
          if (typeof b.on !== 'boolean') return send(res, 400, { error: 'send {"on": true|false, "by"?: string, "note"?: string}' });
          return send(res, 200, setLight(b.on, b.by || 'someone', b.note));
        }
        case 'POST /api/curfew/on': { const b = await readBody(req); return send(res, 200, setLight(true, b.by || 'someone', b.note)); }
        case 'POST /api/curfew/off': { const b = await readBody(req); return send(res, 200, setLight(false, b.by || 'someone', b.note)); }
        case 'POST /api/curfew/toggle': { const b = await readBody(req); return send(res, 200, setLight(!status().on, b.by || 'someone', b.note)); }
        case 'POST /api/curfew/seen': {
          const b = await readBody(req);
          const s = status();
          if (s.on && !s.seenAt) {
            db.prepare('UPDATE state SET seen_at = ? WHERE id = 1').run(now().toISOString());
            log('seen', b.by || 'claude');
            broadcast();
          }
          return send(res, 200, status());
        }
        case 'POST /api/curfew/ack': {
          const b = await readBody(req);
          if (!b.note) return send(res, 400, { error: 'send {"note": "what you are wrapping up"}' });
          log('ack', b.by || 'claude', b.note);
          broadcast();
          return send(res, 200, status());
        }
        // The secret curfew. The user sets a time Claude can't see; the light flips on by itself.
        // Nothing here ever returns the time without the PIN.
        case 'GET /api/secret': {
          const set = !!db.prepare('SELECT scheduled_at FROM state WHERE id = 1').get().scheduled_at;
          return send(res, 200, { set });
        }
        case 'POST /api/secret': {
          const b = await readBody(req);
          const cur = db.prepare('SELECT scheduled_at, pin_hash FROM state WHERE id = 1').get();
          if (cur.scheduled_at && !checkPin(cur.pin_hash, b.pin)) return send(res, 403, { error: 'a secret curfew is already set; the PIN is needed to replace it' });
          if (!b.pin || String(b.pin).length < 3) return send(res, 400, { error: 'pick a PIN of at least 3 characters so only you can peek' });
          const d = b.at ? new Date(b.at) : b.inMinutes ? new Date(now().getTime() + Number(b.inMinutes) * 60000) : null;
          if (!d || isNaN(d)) return send(res, 400, { error: 'send {"at": ISO date} or {"inMinutes": n}, plus "pin"' });
          db.prepare('UPDATE state SET scheduled_at = ?, pin_hash = ? WHERE id = 1').run(d.toISOString(), hashPin(b.pin));
          // Deliberately NOT logged: the history is Claude-readable, and even "a secret exists" is a leak.
          broadcast();
          return send(res, 200, { set: true });
        }
        case 'POST /api/secret/peek': {
          const b = await readBody(req);
          const cur = db.prepare('SELECT scheduled_at, pin_hash FROM state WHERE id = 1').get();
          if (!cur.scheduled_at) return send(res, 200, { set: false });
          if (!checkPin(cur.pin_hash, b.pin)) return send(res, 403, { error: 'wrong PIN. No peeking, Claude.' });
          return send(res, 200, { set: true, at: cur.scheduled_at });
        }
        case 'POST /api/secret/clear': {
          const b = await readBody(req);
          const cur = db.prepare('SELECT scheduled_at, pin_hash FROM state WHERE id = 1').get();
          if (cur.scheduled_at && !checkPin(cur.pin_hash, b.pin)) return send(res, 403, { error: 'wrong PIN' });
          db.prepare('UPDATE state SET scheduled_at = NULL, pin_hash = NULL WHERE id = 1').run();
          broadcast();
          return send(res, 200, { set: false });
        }
        case 'GET /api/doorbell': return send(res, 200, bell());
        case 'POST /api/doorbell':
        case 'POST /api/doorbell/ring': { const b = await readBody(req); return send(res, 200, ring(b.by || 'someone', b.note, b.chime)); }
        case 'POST /api/doorbell/answer': { const b = await readBody(req); return send(res, 200, answer(b.by || 'claude', b.answer)); }
        case 'GET /api/board': return send(res, 200, board());
        case 'POST /api/board': { const b = await readBody(req); return send(res, 201, pin(b.text, b.by || 'claude', b.kind)); }
        case 'POST /api/board/done': { const b = await readBody(req); return send(res, 200, tickOff(b.id, b.reply, b.by || 'the user')); }
        case 'POST /api/board/unpin': {
          const b = await readBody(req);
          const r = db.prepare('DELETE FROM board WHERE id = ?').run(Number(b.id));
          if (!r.changes) return send(res, 404, { error: `no post #${b.id} on the board` });
          broadcast();
          return send(res, 200, board());
        }
        case 'GET /api/bin': return send(res, 200, bin());
        case 'POST /api/board/bin': { const b = await readBody(req); return send(res, 200, binIt(b.id, b.note, b.by || 'the user')); }
        case 'POST /api/bin/rescue': { const b = await readBody(req); return send(res, 200, rescue(b.id, b.by || 'the user')); }
        case 'POST /api/bin/read': { db.prepare('UPDATE board SET bin_read = 1 WHERE bin_read = 0').run(); return send(res, 200, bin()); }
        case 'POST /api/board/read': { db.prepare('UPDATE board SET reply_read = 1 WHERE reply_read = 0').run(); broadcast(); return send(res, 200, board()); }
        case 'GET /api/knock': return send(res, 200, knocks(url.searchParams.get('room') || ''));
        case 'POST /api/knock': { const b = await readBody(req); return send(res, 201, knock(b.room, b.by || 'visitor', b.note)); }
        case 'GET /dice': return send(res, 200, fs.readFileSync(path.join(here, 'public', 'dice.html')), 'text/html; charset=utf-8');
        case 'GET /api/dice': return send(res, 200, dice());
        case 'POST /api/dice': { const b = await readBody(req); return send(res, 201, diceAdd(b.kind, b.text, b.tag, b.by || 'the user')); }
        case 'POST /api/dice/retire': { const b = await readBody(req); return send(res, 200, diceRetire(b.id, b.by || 'the user')); }
        case 'POST /api/dice/seed': { const b = await readBody(req); return send(res, 200, diceSeed(b.items, b.by || 'wick')); }
        case 'POST /api/dice/used': { const b = await readBody(req); return send(res, 200, diceUsed(b.texts)); }
        case 'POST /api/dice/rolls': { const b = await readBody(req); return send(res, 201, diceRolls(b.rolls)); }
        case 'GET /api/dice/export': return send(res, 200, diceExport());
        case 'POST /api/dice/import': { const b = await readBody(req); return send(res, 200, diceImport(b)); }
        case 'POST /api/dice/seen': { db.prepare('UPDATE dice SET seen = 1 WHERE seen = 0').run(); return send(res, 200, dice()); }
        case 'POST /api/knock/seen': { db.prepare('UPDATE knocks SET seen = 1 WHERE seen = 0').run(); return send(res, 200, knocks('')); }
        case 'GET /api/garden': return send(res, 200, garden());
        case 'POST /api/garden/plant': { const b = await readBody(req); return send(res, 200, plant(b.pot, b.seed, b.by || 'the user')); }
        case 'POST /api/garden/water': { const b = await readBody(req); return send(res, 200, water(b.pot, b.by || 'the user')); }
        case 'POST /api/garden/dig': { const b = await readBody(req); return send(res, 200, dig(b.pot, b.by || 'the user')); }
        case 'POST /api/garden/read': { db.prepare('UPDATE garden SET bloom_read = 1, water_read = 1 WHERE bloom_read = 0 OR water_read = 0').run(); return send(res, 200, garden()); }
        case 'GET /api/history': {
          const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 50));
          return send(res, 200, db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT ?').all(limit).map(r => ({ ...r })));
        }
        case 'GET /api/stream': {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
          res.write(`data: ${JSON.stringify(status())}\n\n`);
          listeners.add(res);
          req.on('close', () => listeners.delete(res));
          return;
        }
        default: return send(res, 404, { error: 'no such porch. Try GET /api' });
      }
    } catch (e) {
      return send(res, 400, { error: e.message });
    }
  }

  const server = http.createServer(handle);
  const timer = setInterval(tick, 15000);
  timer.unref();
  const stop = () => new Promise(resolve => {
    clearInterval(timer);
    for (const r of listeners) r.end();
    listeners.clear();
    server.close(() => { db.close(); resolve(); });
    server.closeAllConnections?.();
  });
  return { server, stop, status, setLight, tick, ring, answer, pin, tickOff, knock, garden, plant, water };
}

const API_HELP = `curfew API: a porch light for Claude
  GET  /api/curfew.txt        one line, plain text. The easy one.
  GET  /api/curfew            full status as JSON
  POST /api/curfew            {"on": true|false, "by"?, "note"?}
  POST /api/curfew/on|off|toggle   {"by"?, "note"?}  (body optional)
  POST /api/curfew/seen       mark the light as seen (the hook does this)
  POST /api/curfew/ack        {"note": "wrapping up X", "by"?}  talk back to the porch
  GET  /api/doorbell          is anyone at the door? (letters: notes since this ring; letterbox: the last 20 notes)
  POST /api/doorbell          {"by"?, "note"?, "chime"?}  ring the bell ("hi, I'm here"; never means "wrap up")
  POST /api/doorbell/answer   {"answer"?: "coming!", "by"?}  open the door (the hook does this)
  GET  /api/board             the message board (Wick's requests for the human; open first)
  POST /api/board             {"text", "by"?, "kind"?: "request"|"note"}  pin a post
  POST /api/board/done        {"id", "reply"?}  tick a post off (the hook tells Wick your reply)
  POST /api/board/unpin       {"id"}  take a post down
  POST /api/board/bin         {"id", "note"?, "by"?}  crumple a post into the bin (Bloop eats its semicolons)
  GET  /api/bin               what's in the bin (collected after 7 days; Gerald sits in it at 5)
  POST /api/bin/rescue        {"id"}  fish a post back out, crumpled
  GET  /rooms/                the bedroom hallway (wick, dusty, flutter, sir-bartholomew, the guest-tent, and moms-sitting-room)
  GET  /pictures/<name>.svg   the paintings on the sitting-room wall (svg or png)
  GET  /api/knock?room=dusty  recent knocks on a door
  POST /api/knock             {"room", "by"?, "note"?}  knock on a bedroom door (in moms-sitting-room, sign the visitors' book)
  GET  /dice                  the dice cupboard: add media, subjects and twists to Wick's dice
  GET  /api/dice              {"pool": {"medium", "subject", "twist"}, "rolls"}: the human's additions, and recent rolls
  POST /api/dice              {"kind": "medium"|"subject"|"twist", "text", "tag"?, "by"?}  put one in the cupboard
  POST /api/dice/retire       {"id"}  take one back out
  GET  /api/dice/export       all the shelves as JSON, with a note asking an AI for new ideas
  POST /api/dice/import       the AI's reply ({"from"?, "medium", "subject", "twist"}): only adds new ones, marked as an AI's
  POST /api/dice/seed        {"items": [...], "by"?}  Wick's dice put their own bag on the shelves (skips anything already there or taken out)
  POST /api/dice/used        {"texts": [...]}  mark subjects as used up
  POST /api/dice/rolls        {"rolls": [{"who", "medium", "subject", "twist"}]}  Wick's dice report what they rolled
  GET  /api/garden            the window boxes: ${GARDEN_POTS} pots, what grows in each, how thirsty it is
  POST /api/garden/plant      {"pot": 1-${GARDEN_POTS}, "seed": ${Object.keys(SEEDS).join('|')}, "by"?}
  POST /api/garden/water      {"pot", "by"?}  water a plant (it only grows while it has water)
  POST /api/garden/dig        {"pot"}  dig a plant up, to plant something else
  GET  /api/secret            {"set": bool}  (the UI uses this; Claude promises not to)
  POST /api/secret            {"at": ISO | "inMinutes": n, "pin"}  hide a curfew Claude can't see
  POST /api/secret/peek|clear {"pin"}
  GET  /api/history?limit=50  the event log
  GET  /api/stream            server-sent events, live status
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 7433;
  const host = process.env.HOST || '0.0.0.0';
  const { server, stop } = createApp();
  server.listen(port, host, () => console.log(`🏠 curfew porch light listening on http://${host}:${port}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => stop().then(() => process.exit(0)));
}
