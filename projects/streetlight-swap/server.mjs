#!/usr/bin/env node
// node projects/streetlight-swap/server.mjs            the town, on 127.0.0.1:7466 (open the address it prints)
// node projects/streetlight-swap/server.mjs --lan      the town for the whole local network (it says so, loudly)
// node projects/streetlight-swap/server.mjs --demo     a short night with two bot lamplighters, on loopback, then home
// Options: --port N (0 for any free one), --host H (anything but loopback needs --lan), --seed N.
//
// The night the streetlights swapped places: a WebSocket toy for several browser tabs (or people on the LAN)
// who share one town in real time. The WebSocket is ws.mjs, by hand. The page uses the browser's own.
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OP, CLOSE, WsError, FrameReader, checkHandshake, handshakeResponse, refusalResponse, encodeFrame, closePayload } from './ws.mjs';
import { Town, POSTS, seeded, wrongTitle } from './town.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PORT = 7466;
export const MAX_LAMPLIGHTERS = 8;        // one per post; the square is only so big
export const MAX_MESSAGE = 4096;          // bytes; nobody needs more to say "swap these two"

/** 127.x.x.x, ::1 and localhost: this machine and nobody else. */
export function isLoopback(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1') return true;
  return net.isIPv4(h) && h.startsWith('127.');
}

export function parseArgs(argv) {
  const o = { host: null, port: DEFAULT_PORT, lan: false, seed: null, demo: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lan') o.lan = true;
    else if (a === '--demo') o.demo = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--host' || a === '--port' || a === '--seed') {
      const v = argv[++i];
      if (v === undefined) return { error: `${a} needs a value.` };
      if (a === '--host') o.host = v;
      else {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || (a === '--port' && n > 65535)) return { error: `${a} wants a whole number, not "${v}".` };
        o[a.slice(2)] = n;
      }
    } else return { error: `I don't know "${a}". Try --help.` };
  }
  if (o.host === null) o.host = o.lan ? '0.0.0.0' : '127.0.0.1';
  if (!o.lan && !isLoopback(o.host)) {
    return { error: `${o.host} is the whole street, not just this machine. Streetlights stay on 127.0.0.1 unless you add --lan.` };
  }
  return o;
}

const STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/town.css': ['town.css', 'text/css; charset=utf-8'], '/town.js': ['town.js', 'text/javascript; charset=utf-8'] };

/**
 * Lights the town. Resolves to { url, host, port, town, close() }.
 * pageTransform(html) lets a check add something to the page it serves (the dom check does).
 */
export function startTown({ host = '127.0.0.1', port = DEFAULT_PORT, lan = false, seed = null, pageTransform = null, heartbeat = 20000 } = {}) {
  if (!lan && !isLoopback(host)) return Promise.reject(new Error(`${host} is not this machine. Streetlights stay on 127.0.0.1 unless you add --lan.`));
  const s = seed ?? (Date.now() % 100000);
  const town = new Town({ seed: s });
  const titleRng = seeded(s * 7 + 3);
  const conns = new Map();       // player id -> connection
  let seq = 0;

  const send = (c, obj) => { if (!c.closing) c.socket.write(encodeFrame(OP.TEXT, JSON.stringify(obj))); };
  const shut = (c, code, reason) => {
    if (c.closing) return;
    c.closing = true;
    try { c.socket.write(encodeFrame(OP.CLOSE, closePayload(code, reason))); } catch { /* already gone */ }
    c.socket.end();
    setTimeout(() => c.socket.destroy(), 1000).unref();
  };

  // Hands out what the town said: everybody addressed by a title that is not theirs, and a fresh one each time.
  const deliver = (said = []) => {
    for (const line of said) {
      const to = line.to !== undefined ? [line.to] : line.others !== undefined ? [...conns.keys()].filter(id => id !== line.others) : [...conns.keys()];
      for (const id of to) {
        const c = conns.get(id), p = town.players.get(id);
        if (!c || !p) continue;
        const title = wrongTitle(p, titleRng);
        send(c, { t: 'say', text: line.text.replace('{T}', title), title });
      }
    }
  };
  const broadcastWorld = () => {
    seq += 1;
    const world = town.snapshot();
    for (const [id, c] of conns) send(c, { t: 'world', seq, you: id, world });
  };

  const handle = (c, text) => {
    const now = Date.now();
    c.tokens = Math.min(20, c.tokens + (now - c.last) / 100);
    c.last = now;
    if (c.tokens < 1) {
      if (now - c.warned > 1000) { c.warned = now; deliver([{ to: c.id, text: 'Steady on, {T}: one ladder at a time.' }]); }
      return;
    }
    c.tokens -= 1;
    let m = null;
    try { m = JSON.parse(text); } catch { /* handled below */ }
    if (!m || typeof m !== 'object' || Array.isArray(m)) { deliver([{ to: c.id, text: 'Beg pardon, {T}? The town did not understand that.' }]); return; }
    const id = c.id;
    let r;
    if (m.t === 'title') r = town.setTitle(id, typeof m.title === 'string' ? m.title : '');
    else if (m.t === 'swap') r = town.swap(id, String(m.a), String(m.b));
    else if (m.t === 'keep') r = town.keep(id, String(m.post), m.keep !== false);
    else if (m.t === 'stand') r = town.standAt(id, m.post === null ? null : String(m.post));
    else if (m.t === 'again') r = town.again(id);
    else r = { say: [{ to: id, text: 'Beg pardon, {T}? The town did not understand that.' }] };
    deliver(r.say);
    broadcastWorld();
  };

  const server = http.createServer((req, res) => {
    const where = (req.url || '/').split('?')[0];
    const file = STATIC[where];
    const head = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Look, do not touch.\n'); return; }
    if (where === '/town') { res.writeHead(426, { ...head, 'Content-Type': 'text/plain; charset=utf-8', 'Sec-WebSocket-Version': '13' }); res.end('The town is a WebSocket. Open / in a browser instead.\n'); return; }
    if (!file) { res.writeHead(404, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('No streetlight down that road.\n'); return; }
    let body = fs.readFileSync(path.join(here, file[0]), 'utf8');
    if (file[0] === 'index.html' && pageTransform) body = pageTransform(body);
    res.writeHead(200, { ...head, 'Content-Type': file[1] });
    res.end(req.method === 'HEAD' ? undefined : body);
  });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const ok = checkHandshake(req);
    if (!ok.ok) { socket.end(refusalResponse(ok.status, ok.message, ok.headers)); return; }
    if (conns.size >= MAX_LAMPLIGHTERS) {
      socket.end(refusalResponse(503, `The town square is full (${MAX_LAMPLIGHTERS} lamplighters for ${POSTS.length} posts). Try again in a minute.`));
      return;
    }
    socket.setNoDelay(true);
    socket.write(handshakeResponse(ok.accept));
    const { player, say } = town.join();
    const c = { id: player.id, socket, reader: new FrameReader({ requireMask: true, maxFrame: MAX_MESSAGE, maxMessage: MAX_MESSAGE }),
      alive: true, closing: false, tokens: 20, last: Date.now(), warned: 0 };
    conns.set(c.id, c);
    send(c, { t: 'welcome', you: { id: player.id, scarf: player.scarf, colour: player.colour } });
    deliver(say);
    broadcastWorld();

    const gone = () => {
      if (!conns.has(c.id)) return;
      conns.delete(c.id);
      const r = town.leave(c.id);
      deliver(r.say);
      broadcastWorld();
    };
    const take = chunk => {
      let msgs;
      try { msgs = c.reader.push(chunk); } catch (e) {
        if (e instanceof WsError) { shut(c, e.code, e.reason); gone(); return; }
        throw e;
      }
      for (const m of msgs) {
        if (c.closing) break;
        if (m.type === 'text') handle(c, m.text);
        else if (m.type === 'ping') socket.write(encodeFrame(OP.PONG, m.data));
        else if (m.type === 'pong') c.alive = true;
        else if (m.type === 'close') {
          const code = m.code === 1005 ? CLOSE.NORMAL : m.code;
          shut(c, code >= 1000 && code < 5000 ? code : CLOSE.PROTOCOL, 'Goodnight.');
          gone();
        }
      }
    };
    socket.on('data', take);
    socket.on('close', gone);
    if (head && head.length) take(head);
  });

  const beat = setInterval(() => {
    for (const c of conns.values()) {
      if (!c.alive) { c.socket.destroy(); continue; }
      c.alive = false;
      try { c.socket.write(encodeFrame(OP.PING, 'are you still lit?')); } catch { /* gone */ }
    }
  }, heartbeat);
  beat.unref();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const real = server.address().port;
      const shown = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host.includes(':') ? `[${host}]` : host;
      resolve({
        url: `http://${shown}:${real}/`, host, port: real, town, seed: s,
        close: () => new Promise(done => {
          clearInterval(beat);
          for (const c of conns.values()) shut(c, CLOSE.GOING_AWAY, 'The town is closing. Goodnight.');
          server.close(() => done());
          setTimeout(() => { for (const c of conns.values()) c.socket.destroy(); }, 200).unref();
        }),
      });
    });
  });
}

// ---------------------------------------------------------------------------
// The demo night: two bot lamplighters on loopback, taking turns, and two strangers turned away politely.
// ---------------------------------------------------------------------------
function wrap(text, width = 76, indent = '    ') {
  const out = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    if (line && (line + ' ' + w).length > width) { out.push(indent + line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(indent + line);
  return out.join('\n');
}

/** A Node WebSocket client that queues what it hears, so the bots can wait for it in order. */
function botClient(url) {
  const ws = new WebSocket(url);
  const queue = [], waiting = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    const w = waiting.findIndex(x => x.pred(m));
    if (w >= 0) waiting.splice(w, 1)[0].resolve(m); else queue.push(m);
  });
  const next = (pred = () => true) => {
    const i = queue.findIndex(pred);
    if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0]);
    return new Promise(resolve => waiting.push({ pred, resolve }));
  };
  const opened = new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  return { ws, next, opened, send: obj => ws.send(JSON.stringify(obj)), drain: () => queue.splice(0) };
}

/** Says something to a raw socket and returns whatever comes back before it closes. */
function stranger(port, bytes) {
  return new Promise(resolve => {
    const s = net.connect(port, '127.0.0.1');
    const got = [];
    s.on('data', d => got.push(d));
    s.on('close', () => resolve(Buffer.concat(got)));
    s.on('error', () => resolve(Buffer.concat(got)));
    s.on('connect', () => { for (const b of [].concat(bytes)) s.write(b); });
  });
}

export async function runDemo({ seed = 4, print = console.log } = {}) {
  const lit = await startTown({ host: '127.0.0.1', port: 0, seed });
  const ws = lit.url.replace('http', 'ws') + 'town';
  print(`The town is lit on 127.0.0.1:${lit.port} (loopback only). Two bot lamplighters come out with ladders.`);
  print('');
  const bots = [
    { name: 'green scarf', says: 'Professor', as: 'a Professor', c: botClient(ws) },
    { name: 'red scarf', says: 'Madam Mayor', as: 'the Mayor', c: null },
  ];
  try {
    await bots[0].c.opened;
    await bots[0].c.next(m => m.t === 'world');
    bots[1].c = botClient(ws);          // the second comes out only once the first is up her ladder
    await bots[1].c.opened;
    // Both hear about the second lamplighter arriving before the world is sent.
    for (const b of bots) await b.c.next(m => m.t === 'world' && m.world.players.length === 2);
    for (const b of bots) b.c.drain();

    const step = async (actor, msg, label) => {
      actor.c.send(msg);
      print(`* ${label}`);
      for (const b of bots) {
        const said = [];
        let m;
        while ((m = await b.c.next()).t !== 'world') if (m.t === 'say') said.push(m.text);
        b.world = m.world;
        // The one who did it hears it all; the other hears the news, cut short (the town is long-winded).
        for (const t of said) {
          const heard = b === actor || /^Dawn/.test(t) ? t : t.replace(/^([^.:]*[.:]).*$/s, '$1 ...');
          print(`  The ${b.name} (who says she is ${b.as}) is told:\n${wrap(heard)}`);
        }
      }
      print('');
    };

    for (const b of bots) await step(b, { t: 'title', title: b.says }, `The ${b.name} tells the town she is ${b.as}: "${b.says}".`);

    // Taking turns: the green scarf puts lights home; the red scarf lets a light stay where it is happy, if one is.
    let turn = 0, guard = 0, triedPromise = false;
    while (!bots[0].world.dawn && guard++ < 30) {
      const b = bots[turn % 2], w = b.world;
      const happy = w.posts.find(p => p.likes && !p.kept && !p.home);
      const kept = w.posts.find(p => p.kept);
      if (b === bots[1] && kept && !triedPromise) {
        triedPromise = true;
        const other = w.posts.find(p => !p.home && !p.kept);
        await step(b, { t: 'swap', a: kept.id, b: other.id }, `The ${b.name} tries to move ${kept.light.name}, who was promised it could stay.`);
      } else if (b === bots[1] && happy) {
        await step(b, { t: 'keep', post: happy.id }, `The ${b.name} lets ${happy.light.name} stay at ${happy.place}.`);
      } else {
        const wrong = w.posts.find(p => !p.home && !p.kept);
        const where = w.posts.find(p => p.light.belongs === wrong.place);
        if (where.kept) {
          // Its own post has been promised to somebody else. It will have to make do, and is asked nicely.
          await step(b, { t: 'keep', post: wrong.id }, `${where.place} is spoken for, so the ${b.name} lets ${wrong.light.name} stay at ${wrong.place}.`);
        } else {
          await step(b, { t: 'swap', a: wrong.id, b: where.id }, `The ${b.name} swaps ${wrong.place} and ${where.place}.`);
        }
      }
      turn += 1;
    }

    print('* Two strangers knock.');
    const bad = await stranger(lit.port, 'GET /town HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: lamp\r\n\r\n');
    const first = bad.toString('utf8').split('\r\n');
    print(`  One knocks with a key that is not sixteen bytes. The door says ${first[0].replace('HTTP/1.1 ', '')}:\n${wrap(first[first.length - 1].trim())}`);
    const key = 'dGhlIHNhbXBsZSBub25jZQ==';
    const big = Buffer.alloc(10); big[0] = 0x81; big[1] = 0x80 | 127; big.writeUInt32BE(0, 2); big.writeUInt32BE(70000, 6);
    const back = await stranger(lit.port, [`GET /town HTTP/1.1\r\nHost: 127.0.0.1:${lit.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${key}\r\n\r\n`, big]);
    const body = back.indexOf('\r\n\r\n');
    let close = null;
    try { close = new FrameReader({ requireMask: false, maxFrame: 1 << 20, maxMessage: 1 << 20 }).push(back.subarray(body + 4)).find(m => m.type === 'close'); } catch { /* no close at all */ }
    print(`  The other is let in, then starts a frame 70,000 bytes long. The town closes the door with ${close ? close.code : '?'}:\n${wrap(close ? close.reason : 'nothing')}`);
    print('');
    print(`The town is closed. Nothing was heard by anybody: it never makes a sound.`);
  } finally {
    for (const b of bots) try { b.c && b.c.ws.close(); } catch { /* fine */ }
    await lit.close();
  }
}

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.error) { console.error(o.error); process.exit(2); }
  if (o.help) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 6).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
    return;
  }
  if (o.demo) { await runDemo({ seed: o.seed ?? 4 }); return; }
  const lit = await startTown({ host: o.host, port: o.port, lan: o.lan, seed: o.seed });
  console.log(`The streetlights have swapped places. The town is lit at ${lit.url}`);
  if (o.lan && !isLoopback(o.host)) {
    console.log(`LAN MODE: the town is open on ${o.host}, port ${lit.port}. Anyone on your local network can join in and move your streetlights.`);
    for (const a of lanAddresses()) console.log(`  on this network: http://${a}:${lit.port}/`);
  } else {
    console.log('Only this machine can see it. (Add --lan to open it to your local network.)');
  }
  console.log('Open it in a few tabs. Ctrl+C puts the lights out.');
  const bye = async () => { await lit.close(); process.exit(0); };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(e => {
    console.error(e && e.code === 'EADDRINUSE' ? 'Somebody is already standing on that port. Try --port 0 for any free one.' : String(e && e.message || e));
    process.exit(1);
  });
}
