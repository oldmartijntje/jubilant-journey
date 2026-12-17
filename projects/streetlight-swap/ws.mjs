// ws.mjs: a very small WebSocket (RFC 6455), written out by hand with Node's standard library.
// The opening handshake (Sec-WebSocket-Accept is SHA-1 of the key and the RFC's GUID, in base64),
// frames in both directions (masking, 7-, 16- and 64-bit lengths, fragmentation), text only,
// ping/pong and the closing handshake. Oversized frames and bad handshakes are refused, politely.
// No packages. Flutter wrote it, and only bonked into the lamp twice.
import crypto from 'node:crypto';

// The magic string from RFC 6455 section 1.3. Every WebSocket server in the world knows it by heart.
export const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export const OP = { CONTINUATION: 0x0, TEXT: 0x1, BINARY: 0x2, CLOSE: 0x8, PING: 0x9, PONG: 0xA };

// Close codes we use (section 7.4.1).
export const CLOSE = { NORMAL: 1000, GOING_AWAY: 1001, PROTOCOL: 1002, UNSUPPORTED: 1003, BAD_DATA: 1007, TOO_BIG: 1009 };

export class WsError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}

/** Sec-WebSocket-Accept for a Sec-WebSocket-Key. */
export function acceptKey(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

const hasToken = (header, token) => String(header || '').toLowerCase().split(',').map(s => s.trim()).includes(token);

/**
 * Looks at an upgrade request and says yes (with the accept key) or no (with a status and a kind word).
 * req: { method, url, headers } (a Node IncomingMessage will do).
 */
export function checkHandshake(req, { path = '/town' } = {}) {
  const h = req.headers || {};
  const no = (status, message, headers = {}) => ({ ok: false, status, message, headers });
  if (req.method !== 'GET') return no(405, 'Streetlights are only lit with GET, I am afraid.');
  const where = String(req.url || '').split('?')[0];
  if (where !== path) return no(404, `There is no town at ${where.slice(0, 60)}. The town is at ${path}.`);
  if (!hasToken(h.upgrade, 'websocket')) return no(400, 'This door only opens for WebSockets (Upgrade: websocket).');
  if (!String(h.connection || '').toLowerCase().split(',').map(s => s.trim()).includes('upgrade')) {
    return no(400, 'Please knock with Connection: Upgrade.');
  }
  if (String(h['sec-websocket-version'] || '') !== '13') {
    return no(426, 'We only speak WebSocket version 13 here.', { 'Sec-WebSocket-Version': '13' });
  }
  const key = String(h['sec-websocket-key'] || '');
  if (!/^[A-Za-z0-9+/]{22}==$/.test(key) || Buffer.from(key, 'base64').length !== 16) {
    return no(400, 'That Sec-WebSocket-Key is not sixteen bytes of base64. Have another go.');
  }
  // A page from somewhere else may not drive our lamplighters about. (No Origin at all is a program, which is fine.)
  if (h.origin !== undefined) {
    let host = null;
    try { host = new URL(h.origin).host; } catch { /* not a URL */ }
    if (!host || host !== h.host) return no(403, 'That page is from another town. Please open the town from its own address.');
  }
  return { ok: true, accept: acceptKey(key) };
}

/** The 101 reply, as bytes for the socket. */
export function handshakeResponse(accept) {
  return 'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
    + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`;
}

/** A polite refusal, as bytes for the socket (the connection is closed after it). */
export function refusalResponse(status, message, headers = {}) {
  const reason = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 426: 'Upgrade Required', 503: 'Service Unavailable' }[status] || 'No';
  const body = Buffer.from(message + '\n', 'utf8');
  const extra = Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('');
  return `HTTP/1.1 ${status} ${reason}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${body.length}\r\n`
    + `Connection: close\r\n${extra}\r\n` + body.toString('utf8');
}

/**
 * One frame, as bytes. Servers send unmasked frames; clients must mask (pass a 4-byte mask, or mask: true for a random one).
 */
export function encodeFrame(opcode, payload = Buffer.alloc(0), { fin = true, mask = null } = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const key = mask === true ? crypto.randomBytes(4) : mask;
  const len = data.length;
  const headLen = 2 + (len > 65535 ? 8 : len > 125 ? 2 : 0) + (key ? 4 : 0);
  const out = Buffer.alloc(headLen + len);
  out[0] = (fin ? 0x80 : 0) | (opcode & 0x0f);
  let at = 2;
  if (len > 65535) {
    out[1] = 127;
    out.writeUInt32BE(Math.floor(len / 2 ** 32), 2);
    out.writeUInt32BE(len >>> 0, 6);
    at = 10;
  } else if (len > 125) {
    out[1] = 126;
    out.writeUInt16BE(len, 2);
    at = 4;
  } else {
    out[1] = len;
  }
  if (key) {
    out[1] |= 0x80;
    Buffer.from(key).copy(out, at);
    at += 4;
    for (let i = 0; i < len; i++) out[at + i] = data[i] ^ key[i & 3];
  } else {
    data.copy(out, at);
  }
  return out;
}

/** The body of a close frame: a two-byte code and a short reason (at most 123 bytes of it). */
export function closePayload(code, reason = '') {
  let r = Buffer.from(reason, 'utf8');
  if (r.length > 123) r = r.subarray(0, 123);
  const out = Buffer.alloc(2 + r.length);
  out.writeUInt16BE(code, 0);
  r.copy(out, 2);
  return out;
}

const decoder = new TextDecoder('utf-8', { fatal: true });

/**
 * Reads frames out of a byte stream. push(chunk) returns the complete messages it now has:
 * { type: 'text', text } | { type: 'ping'|'pong', data } | { type: 'close', code, reason }.
 * Anything wrong throws a WsError with the close code to send.
 */
export class FrameReader {
  constructor({ requireMask = true, maxFrame = 4096, maxMessage = 4096 } = {}) {
    this.requireMask = requireMask;
    this.maxFrame = maxFrame;
    this.maxMessage = maxMessage;
    this.buf = Buffer.alloc(0);
    this.parts = null;      // fragments of a message in progress
    this.partsLen = 0;
    this.partsOp = 0;
  }

  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : Buffer.from(chunk);
    const out = [];
    for (;;) {
      const frame = this.#frame();
      if (!frame) break;
      const msg = this.#take(frame);
      if (msg) out.push(msg);
    }
    return out;
  }

  #frame() {
    const b = this.buf;
    if (b.length < 2) return null;
    const fin = (b[0] & 0x80) !== 0;
    if (b[0] & 0x70) throw new WsError(CLOSE.PROTOCOL, 'No extensions were agreed, so the RSV bits must be 0.');
    const opcode = b[0] & 0x0f;
    if (![0, 1, 2, 8, 9, 10].includes(opcode)) throw new WsError(CLOSE.PROTOCOL, `Opcode ${opcode} is not one we know.`);
    const masked = (b[1] & 0x80) !== 0;
    if (this.requireMask && !masked) throw new WsError(CLOSE.PROTOCOL, 'Frames from a client must be masked.');
    if (!this.requireMask && masked) throw new WsError(CLOSE.PROTOCOL, 'Frames from a server must not be masked.');
    let len = b[1] & 0x7f;
    let at = 2;
    if (len === 126) {
      if (b.length < 4) return null;
      len = b.readUInt16BE(2);
      at = 4;
    } else if (len === 127) {
      if (b.length < 10) return null;
      const hi = b.readUInt32BE(2), lo = b.readUInt32BE(6);
      if (hi & 0x80000000) throw new WsError(CLOSE.PROTOCOL, 'A 64-bit length must not have its top bit set.');
      len = hi * 2 ** 32 + lo;
      at = 10;
    }
    const control = opcode >= 8;
    if (control && (!fin || len > 125)) throw new WsError(CLOSE.PROTOCOL, 'Control frames must be whole and at most 125 bytes.');
    // Refused before a single byte of it is waited for: a lamp-post is not a warehouse.
    if (len > this.maxFrame) throw new WsError(CLOSE.TOO_BIG, `That frame is ${len} bytes; ${this.maxFrame} is the most we carry.`);
    const keyLen = masked ? 4 : 0;
    if (b.length < at + keyLen + len) return null;
    const key = masked ? b.subarray(at, at + 4) : null;
    at += keyLen;
    const data = Buffer.from(b.subarray(at, at + len));
    if (key) for (let i = 0; i < len; i++) data[i] ^= key[i & 3];
    this.buf = b.subarray(at + len);
    return { fin, opcode, data };
  }

  #take({ fin, opcode, data }) {
    if (opcode === OP.PING) return { type: 'ping', data };
    if (opcode === OP.PONG) return { type: 'pong', data };
    if (opcode === OP.CLOSE) {
      if (data.length === 1) throw new WsError(CLOSE.PROTOCOL, 'A close frame with one byte is not a close frame.');
      const code = data.length >= 2 ? data.readUInt16BE(0) : 1005;
      let reason = '';
      try { reason = decoder.decode(data.subarray(2)); } catch { throw new WsError(CLOSE.BAD_DATA, 'The close reason was not UTF-8.'); }
      return { type: 'close', code, reason };
    }
    if (opcode === OP.CONTINUATION) {
      if (!this.parts) throw new WsError(CLOSE.PROTOCOL, 'A continuation frame with nothing to continue.');
    } else {
      if (this.parts) throw new WsError(CLOSE.PROTOCOL, 'A new message started before the last one finished.');
      this.parts = [];
      this.partsLen = 0;
      this.partsOp = opcode;
    }
    this.partsLen += data.length;
    if (this.partsLen > this.maxMessage) throw new WsError(CLOSE.TOO_BIG, `That message is over ${this.maxMessage} bytes; please send something smaller.`);
    this.parts.push(data);
    if (!fin) return null;
    const whole = Buffer.concat(this.parts);
    const op = this.partsOp;
    this.parts = null;
    if (op === OP.BINARY) throw new WsError(CLOSE.UNSUPPORTED, 'Text only, please: the lamps cannot read binary.');
    let text;
    try { text = decoder.decode(whole); } catch { throw new WsError(CLOSE.BAD_DATA, 'That text was not UTF-8.'); }
    return { type: 'text', text };
  }
}
