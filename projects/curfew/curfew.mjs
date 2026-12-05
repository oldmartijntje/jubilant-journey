#!/usr/bin/env node
// Tiny CLI for the porch light.  node projects/curfew/curfew.mjs [status|on|off|toggle|ack "msg"|ring ["msg"]|door|log|json|post "msg"|board|bin [id ["note"]]|rescue id|knocks|garden|plant pot seed|water pot]
// Deliberately has no way to read the secret curfew.
const BASE = process.env.CURFEW_URL || 'http://localhost:7433';
const [cmd = 'status', ...rest] = process.argv.slice(2);
const who = process.env.CURFEW_BY || 'claude';
const post = (p, body) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

try {
  let r;
  switch (cmd) {
    case 'status': r = await fetch(BASE + '/api/curfew.txt'); break;
    case 'json': r = await fetch(BASE + '/api/curfew'); break;
    case 'on': case 'off': case 'toggle': r = await post(`/api/curfew/${cmd}`, { by: who, ...(rest.length ? { note: rest.join(' ') } : {}) }); break;
    case 'ack': r = await post('/api/curfew/ack', { by: who, note: rest.join(' ') || 'heading home!' }); break;
    case 'ring': r = await post('/api/doorbell', { by: process.env.CURFEW_BY || 'the user', note: rest.join(' ') }); break;
    case 'door': r = await fetch(BASE + '/api/doorbell'); break;
    case 'post': case 'pin': {
      const note = rest[0] === '--note' ? (rest.shift(), 'note') : 'request';
      if (!rest.length) { console.error('usage: curfew.mjs post [--note] "what you would like the human to do"'); process.exit(1); }
      r = await post('/api/board', { by: who, kind: note, text: rest.join(' ') });
      if (r.ok) { const p = await r.json(); console.log(`📌 pinned #${p.id} to the porch board: "${p.text}"`); process.exit(0); }
      break;
    }
    case 'board': {
      const b = await (await fetch(BASE + '/api/board')).json();
      if (!b.posts.length) console.log('📌 the board is empty. A single drawing pin, waiting.');
      for (const p of b.posts) console.log(`${p.done ? '✅' : p.kind === 'note' ? '📝' : '📌'} #${p.id} ${p.text}${p.reply ? `\n      ↳ "${p.reply}"` : ''}`);
      process.exit(0);
    }
    case 'bin': {
      if (rest[0]) {
        r = await post('/api/board/bin', { id: Number(rest[0]), by: who, note: rest.slice(1).join(' ') });
        if (r.ok) { console.log(`🗑️ crumpled #${rest[0]} into the bin. Bloop is already rummaging.`); process.exit(0); }
        break;
      }
      const b = await (await fetch(BASE + '/api/bin')).json();
      console.log(b.count ? `🗑️ the bin (${b.count} crumpled; collected after ${b.binDays} days)` : '🗑️ the bin is empty. It echoes.');
      for (const i of b.items) console.log(`  #${i.id} "${i.text}"  (binned by ${i.binBy}${i.binNote ? `: "${i.binNote}"` : ''}${i.crumples > 1 ? `, crumpled ${i.crumples}×` : ''})`);
      console.log('  ' + b.bloop + (b.gerald ? '\n  ' + b.gerald : ''));
      process.exit(0);
    }
    case 'rescue': {
      r = await post('/api/bin/rescue', { id: Number(rest[0]), by: who });
      if (r.ok) { console.log(`🧻 fished #${rest[0]} out of the bin. It's a bit crumpled.`); process.exit(0); }
      break;
    }
    case 'knocks': {
      const k = await (await fetch(BASE + '/api/knock' + (rest[0] ? '?room=' + encodeURIComponent(rest[0]) : ''))).json();
      if (k.error) { console.error(k.error); process.exit(1); }
      console.log(Object.entries(k.rooms).map(([n, c]) => `${n}: ${c}`).join('  ·  '));
      for (const x of k.knocks) console.log(`  ${x.at.slice(0, 16).replace('T', ' ')}  ${x.by} → ${x.room}${x.note ? `: "${x.note}"` : ''}`);
      process.exit(0);
    }
    case 'garden': {
      const g = await (await fetch(BASE + '/api/garden')).json();
      const bar = w => '▮'.repeat(Math.round(w * 5)) + '▯'.repeat(5 - Math.round(w * 5));
      const face = { happy: '🌱', thirsty: '🥀', wilted: '😿' };
      console.log(`🪴 the porch window boxes (${g.night ? 'night 🌙' : 'day ☀️'}, light ${g.light ? 'on' : 'off'})`);
      for (const p of g.pots) console.log(p.empty ? `  pot ${p.pot}: empty soil` :
        `  pot ${p.pot}: ${p.stage === 4 ? '🌸' : face[p.mood]} ${p.name}, ${p.stageName}  water ${bar(p.water)}  ${p.says}`);
      console.log(`  seeds: ${g.seeds.map(s => s.id).join(', ')}`);
      process.exit(0);
    }
    case 'plant': case 'water': {
      const [potN, ...seed] = rest;
      if (!potN || (cmd === 'plant' && !seed.length)) { console.error(`usage: curfew.mjs ${cmd === 'plant' ? 'plant <pot> <seed>' : 'water <pot>'}`); process.exit(1); }
      r = await post(`/api/garden/${cmd}`, { pot: Number(potN), seed: seed.join(' '), by: who });
      if (r.ok) { const p = (await r.json()).pots[Number(potN) - 1]; console.log(cmd === 'plant' ? `🌱 planted ${p.name.includes("'s ") ? '' : 'a '}${p.name} in pot ${p.pot}, and watered it in.` : `💧 watered ${p.name.includes("'s ") ? '' : 'the '}${p.name} in pot ${p.pot}. ${p.says}`); process.exit(0); }
      break;
    }
    case 'log': {
      const log = await (await fetch(BASE + '/api/history?limit=' + (rest[0] || 15))).json();
      for (const e of log.reverse()) console.log(`${e.at.slice(0, 16).replace('T', ' ')}  ${e.kind.padEnd(6)} ${e.by}${e.note ? ': ' + e.note : ''}`);
      process.exit(0);
    }
    default:
      console.log('usage: curfew.mjs [status|json|on|off|toggle|ack "msg"|ring ["msg"]|door|log [n]|post [--note] "msg"|board|knocks [room]|garden|plant <pot> <seed>|water <pot>]');
      process.exit(cmd === 'help' ? 0 : 1);
  }
  const body = await r.text();
  if (!r.ok) { console.error(body.trim()); process.exit(1); }
  if (cmd === 'status') process.stdout.write(body);
  else if (cmd === 'json') process.stdout.write(body);
  else if (cmd === 'ring' || cmd === 'door') {
    const d = JSON.parse(body);
    console.log(d.ringing ? `🔔 ding dong${d.rings > 1 ? ` ×${d.rings}` : ''}: ${d.by} is at the door${d.note ? ` ("${d.note}")` : ''}. Waiting for Wick…`
      : d.answeredAt ? `🚪 the door is open. Wick said: "${d.answer}"` : '🚪 nobody at the door.');
  }
  else { const s = JSON.parse(body); console.log(s.on ? `💡 light is ON: ${s.nudge}` : '🌑 light is OFF: playtime.'); }
} catch (e) {
  console.error(`🏚️  can't reach the porch at ${BASE} (${e.cause?.code || e.message}). Is the curfew container running?`);
  process.exit(2);
}
