#!/usr/bin/env node
// Claude Code hook: glance at the porch light.
// Wired to UserPromptSubmit and PostToolUse in the repo's .claude/settings.json.
// Says nothing while the light is off, or when the porch can't be reached (it never blocks anything).
// While the light is on, it tells Claude once when the light comes on, then again every REMIND_MIN minutes.
// The garden: first blooms (and the human's waterings) are told once, to the main session only.
// The doorbell: when someone rings, the next hook call in the main session answers the door
// and tells Claude to start its next reply with "coming!". Subagents never answer the door.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_BASE = process.env.CURFEW_URL || 'http://localhost:7433';
const REMIND_MIN = Number(process.env.CURFEW_REMIND_MIN) || 10;
const stateFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '.hook-state.json');

const readStdin = () => new Promise(resolve => {
  if (process.stdin.isTTY) return resolve({});
  let raw = '';
  process.stdin.on('data', c => raw += c);
  process.stdin.on('end', () => { try { resolve(JSON.parse(raw)); } catch { resolve({}); } });
  setTimeout(() => resolve({}), 500).unref();
});

const get = (p, opts = {}) => fetch(URL_BASE + p, { ...opts, signal: AbortSignal.timeout(1200) });

try {
  const input = await readStdin();
  const event = input.hook_event_name || 'UserPromptSubmit';
  const s = await (await get('/api/curfew')).json();
  // Remember per caller, so a subagent's tool call can't "use up" the main session's nudge.
  // Subagents share the main session's session_id, but their hook input carries an agent_id.
  const sid = (input.session_id || 'default') + (input.agent_id ? ':' + input.agent_id : '');
  let all = {};
  try { all = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
  if (all.since !== undefined || all.toldAt !== undefined) all = {}; // old single-session format
  const mem = all[sid] || {};

  const say = lines => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: lines } }));

  const post = (p, body) => get(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  // Ding dong. Only the main session opens the door (a subagent's tool call carries agent_id).
  let bellLines = '';
  if (s.doorbell?.ringing && !input.agent_id) {
    const d = s.doorbell;
    const r = await post('/api/doorbell/answer', { by: 'claude (hook)', answer: 'coming!' });
    const tally = Object.entries((d.chimes || []).reduce((t, c) => (t[c] = (t[c] || 0) + 1, t), {})).map(([c, n]) => n > 1 ? `${c} ×${n}` : c).join(', ');
    if (r.ok) bellLines = [
      `🔔 DING DONG. ${d.by} rang the porch doorbell${d.rings > 1 ? ` (${d.rings} times!)` : ''}.${tally ? ` Chimes: ${tally}.` : ''}${(d.letters || []).length > 1 ? ` Letters through the letterbox, oldest first: ${d.letters.map(l => `"${l.note}"`).join(' · ')}` : d.note ? ` They said: "${d.note}"` : ''}`,
      'It means "hi, I\'m here", not "wrap up". Start your very next message to the user with "coming!", then say hello and carry on.',
    ].join('\n');
  }

  // The message board and the bedroom doors: replies and knocks are told once, to the main session only.
  if (!input.agent_id) {
    const replies = s.board?.unreadReplies || [], bins = s.board?.unreadBins || [], knocks = s.unseenKnocks || [], porch = [];
    const blooms = s.garden?.unreadBlooms || [], waters = s.garden?.unreadWaters || [];
    if (replies.length) porch.push(`📌 The human ticked off ${replies.length === 1 ? 'a post' : replies.length + ' posts'} on your porch message board: ` +
      replies.map(r => `#${r.id} "${r.text.slice(0, 90)}"${r.reply ? ` (their reply: "${r.reply}")` : ''}`).join(' · '));
    if (bins.length) porch.push(`🗑️ The human crumpled ${bins.length === 1 ? 'a post' : bins.length + ' posts'} into the porch bin: ` +
      bins.map(r => `#${r.id} "${r.text.slice(0, 90)}"${r.binNote ? ` (their note: "${r.binNote}")` : ''}${r.eaten ? `. Bloop ate its ${r.eaten} semicolon${r.eaten === 1 ? '' : 's'}` : ''}`).join(' · ') +
      '. Consider it withdrawn (they can fish it back out).');
    const dice = s.unseenDice || [];
    const aiDice = dice.filter(d => /^ai\b/i.test(d.by || '')), humanDice = dice.filter(d => !/^ai\b/i.test(d.by || ''));
    if (humanDice.length) porch.push('🎲 The human put something in the dice cupboard: ' +
      humanDice.map(d => `a ${d.kind}, "${d.text}"`).join(' · ') + '. It is in the bag from the next roll.');
    if (aiDice.length) {
      const n = k => aiDice.filter(d => d.kind === k).length, src = [...new Set(aiDice.map(d => d.by.replace(/^ai( · )?/i, '') || 'an AI'))].join(', ');
      porch.push(`🤖 The human imported ideas from another AI (${src}) into the dice cupboard: ${n('medium')} media, ${n('subject')} subjects, ${n('twist')} twists, marked 🤖. ` +
        'They are the AI\'s ideas, not the human\'s. In the bag from the next roll; see them on the shelves at /dice.');
    }
    if (knocks.length) porch.push('🚪 Knock knock in the porch hallway: ' +
      knocks.map(k => k.room === 'moms-sitting-room' ? `${k.by} signed the visitors' book in Mom's sitting room${k.note ? ` ("${k.note}")` : ''}`
        : `${k.by} knocked on ${k.room === 'wick' ? 'your' : k.room + "'s"} door${k.note ? ` ("${k.note}")` : ''}`).join(' · ') +
      (knocks.some(k => k.room !== 'wick' && k.room !== 'moms-sitting-room') ? '. Pass it on to that moth next time you brief them.' : '.'));
    const the = n => /'s /.test(n) ? n : 'the ' + n;
    for (const b of blooms) porch.push(`🌸 ${the(b.name).replace(/^t/, 'T')} in pot ${b.pot} has bloomed on the porch.${b.seed === 'moonflower' ? (b.open ? ' It is open, and the moths have found it.' : ' It will open tonight.') : ''}`);
    if (waters.length) porch.push(`💧 The human watered ${waters.map(w => `${the(w.name)} in pot ${w.pot}`).join(' and ')} in the porch window boxes.`);
    if (porch.length) {
      if (replies.length) await post('/api/board/read', {}).catch(() => {});
      if (bins.length) await post('/api/bin/read', {}).catch(() => {});
      if (knocks.length) await post('/api/knock/seen', {}).catch(() => {});
      if (dice.length) await post('/api/dice/seen', {}).catch(() => {});
      if (blooms.length || waters.length) await post('/api/garden/read', {}).catch(() => {});
      bellLines = [bellLines, ...porch].filter(Boolean).join('\n');
    }
  }

  if (!s.on) {
    if (Object.keys(all).length) fs.writeFileSync(stateFile, '{}');
    if (bellLines) say(bellLines);
    process.exit(0);
  }

  const fresh = mem.since !== s.since;
  const due = Date.now() - (mem.toldAt || 0) > REMIND_MIN * 60000;
  if (event !== 'UserPromptSubmit' && !fresh && !due) { if (bellLines) say(bellLines); process.exit(0); }

  const lines = [
    bellLines,
    `🏮 curfew: the porch light is ON (${s.minutesOn} min, turned on by ${s.by}). ${s.nudge}`,
    s.note ? `Note on the door: "${s.note}"` : '',
    'This is a gentle nudge, not an emergency stop. Finish what you are doing, commit, and wrap up with a show-and-tell.',
    'Tell the porch what you are wrapping up: node projects/curfew/curfew.mjs ack "..."',
  ].filter(Boolean).join('\n');

  all[sid] = { since: s.since, toldAt: Date.now() };
  for (const k of Object.keys(all)) if (all[k].since !== s.since && k !== sid) delete all[k];
  fs.writeFileSync(stateFile, JSON.stringify(all));
  await get('/api/curfew/seen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"by":"claude (hook)"}' }).catch(() => {});
  say(lines);
} catch {
  // porch unreachable: stay quiet, keep playing
}
process.exit(0);
