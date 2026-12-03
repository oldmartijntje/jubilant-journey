#!/usr/bin/env node
// Claude Code hook: glance at the porch light.
// Wired to UserPromptSubmit and PostToolUse in the repo's .claude/settings.json.
// Says nothing while the light is off, or when the porch can't be reached (it never blocks anything).
// While the light is on, it tells Claude once when the light comes on, then again every REMIND_MIN minutes.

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
  // Remember per session, so a subagent's tool call can't "use up" the main session's nudge.
  const sid = input.session_id || 'default';
  let all = {};
  try { all = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
  if (all.since !== undefined || all.toldAt !== undefined) all = {}; // old single-session format
  const mem = all[sid] || {};

  if (!s.on) {
    if (Object.keys(all).length) fs.writeFileSync(stateFile, '{}');
    process.exit(0);
  }

  const fresh = mem.since !== s.since;
  const due = Date.now() - (mem.toldAt || 0) > REMIND_MIN * 60000;
  if (event !== 'UserPromptSubmit' && !fresh && !due) process.exit(0);

  const lines = [
    `🏮 curfew: the porch light is ON (${s.minutesOn} min, turned on by ${s.by}). ${s.nudge}`,
    s.note ? `Note on the door: "${s.note}"` : '',
    'This is a gentle nudge, not an emergency stop. Finish what you are doing, commit, and wrap up with a show-and-tell.',
    'Tell the porch what you are wrapping up: node projects/curfew/curfew.mjs ack "..."',
  ].filter(Boolean).join('\n');

  all[sid] = { since: s.since, toldAt: Date.now() };
  for (const k of Object.keys(all)) if (all[k].since !== s.since && k !== sid) delete all[k];
  fs.writeFileSync(stateFile, JSON.stringify(all));
  await get('/api/curfew/seen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"by":"claude (hook)"}' }).catch(() => {});
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: lines } }));
} catch {
  // porch unreachable: stay quiet, keep playing
}
process.exit(0);
