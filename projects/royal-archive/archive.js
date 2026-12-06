// The Royal Archive of Sealed Scrolls: the Archivist's rulebook. Compression, base64url, gzip anatomy, checksums, caps.
//
// Everything lives inside one self-contained function, ArchiveLib, so the same source serves two masters:
//   - the page (a classic <script>, so it opens from file:// too): window.Archive = ArchiveLib()
//   - Node, for the tests: test/archive.mjs evaluates this file and calls ArchiveLib()
// It needs only what both have: CompressionStream, DecompressionStream, Blob, Response, TextEncoder, TextDecoder, btoa, atob.
// eslint-disable-next-line no-unused-vars
function ArchiveLib() {
  'use strict';

  /* ------------------------------------------------------------- the Archive's measurements */
  const PALACE = 64 * 1024;          // the longest scroll the Archivist will unroll, in bytes (the palace is 64 KiB long)
  const SHELF_LIMIT = 24000;         // the longest link-fragment the Archivist will lift from the shelf, in characters
  const DECREE_LIMIT = 4000;         // characters a petitioner may write
  const NAME_LIMIT = 60;             // characters in a petitioner's name
  const PREFIX = 'scroll=';          // a sealed scroll's link reads  #scroll=g.<base64url>  (g: gzip, d: deflate-raw)
  const FORMATS = {g: 'gzip', d: 'deflate-raw'};
  const LETTERS = {gzip: 'g', 'deflate-raw': 'd'};

  class ScrollError extends Error {
    constructor(kind, message, detail = '', info = {}) {
      super(message);
      this.name = 'ScrollError';
      this.kind = kind;       // 'palace' | 'heavy' | 'crc' | 'length' | 'torn' | 'garbled' | 'not-a-scroll'
      this.detail = detail;   // the Archivist's longer explanation
      this.info = info;       // what was learned before things went wrong (header, bytes, format)
    }
  }
  const PALACE_MESSAGE = 'The Archivist refuses to unroll a scroll longer than the palace.';

  /* ------------------------------------------------------------- bytes, text and base64url */
  const enc = new TextEncoder();
  const utf8 = bytes => new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  const hex = (n, w = 2) => n.toString(16).padStart(w, '0');
  const hexBytes = bytes => Array.from(bytes, b => hex(b)).join(' ');

  function toBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64Url(text) {
    if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) {
      throw new ScrollError('not-a-scroll', 'This is not a scroll of the Royal Archive.',
        'The writing on the outside is not base64url. Only the letters A to Z and a to z, the digits, "-" and "_" are permitted on the Archive\'s labels.');
    }
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - text.length % 4) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* ------------------------------------------------------------- CRC-32, as gzip computes it (polynomial 0xEDB88320) */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /* ------------------------------------------------------------- rolling and unrolling */
  async function compress(bytes, format) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream(format));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Unroll at most `cap` bytes. A scroll that keeps going past the palace wall is cancelled mid-unroll, so a
  // "zip bomb" never gets the chance to fill the Archive (we stop reading, and the rest is never inflated).
  async function decompress(bytes, format, cap = PALACE) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
    const parts = [];
    let total = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.length;
      if (total > cap) {
        reader.cancel().catch(() => {});
        throw new ScrollError('palace', PALACE_MESSAGE,
          `The scroll was still unrolling at ${total.toLocaleString('en')} bytes, past the palace wall at ${cap.toLocaleString('en')}. The Archivist rolled it back up and put it somewhere high.`);
      }
      parts.push(value);
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  /* ------------------------------------------------------------- the anatomy of a gzip scroll (RFC 1952) */
  const OS_NAMES = {
    0: ['FAT (MS-DOS, Windows)', 'rolled on a FAT filesystem, in the old style'],
    1: ['Amiga', 'rolled on an Amiga; the Archivist is moved'],
    2: ['VMS', 'rolled on VMS, by a very senior clerk'],
    3: ['Unix', 'rolled on Unix, the Archive\'s usual scriptorium'],
    4: ['VM/CMS', 'rolled on a mainframe, wearing a tie'],
    5: ['Atari TOS', 'rolled on an Atari'],
    6: ['HPFS (OS/2)', 'rolled on OS/2, which the Archivist remembers fondly'],
    7: ['Macintosh', 'rolled on a classic Macintosh'],
    8: ['Z-System', 'rolled on Z-System'],
    9: ['CP/M', 'rolled on CP/M, by candlelight'],
    10: ['TOPS-20', 'rolled on TOPS-20'],
    11: ['NTFS (Windows NT)', 'rolled on NTFS'],
    12: ['QDOS', 'rolled on QDOS'],
    13: ['Acorn RISC OS', 'rolled on RISC OS'],
    255: ['unknown', 'the roller declined to say where it was rolled'],
  };
  const XFL_NAMES = {0: 'no particular effort noted', 2: 'the slowest, tightest roll (maximum compression)', 4: 'the quickest roll (fastest compression)'};
  const FLAG_NAMES = [['FTEXT', 'probably text'], ['FHCRC', 'a header checksum follows'], ['FEXTRA', 'extra fields follow'],
    ['FNAME', 'an original file name follows'], ['FCOMMENT', 'a comment follows']];

  // Returns the header, field by field, with notes for the Archivist, plus the trailer (CRC-32 and ISIZE).
  // Throws ScrollError('not-a-scroll') when the bytes are not a gzip member at all.
  function parseGzip(bytes) {
    const notGzip = why => new ScrollError('not-a-scroll', 'This is not a scroll of the Royal Archive.', why);
    if (bytes.length < 18) throw notGzip(`A gzip scroll is at least 18 bytes (10 of header, 8 of trailer). This one is ${bytes.length}.`);
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw notGzip(`A gzip scroll begins 1f 8b. This one begins ${hexBytes(bytes.subarray(0, 2))}.`);
    if (bytes[2] !== 8) throw notGzip(`The only compression method gzip has ever used is 8 (deflate). This one says ${bytes[2]}.`);
    const flg = bytes[3];
    if (flg & 0xE0) throw notGzip(`Flag bits 5 to 7 are reserved and must be zero. These are ${hex(flg)}.`);
    const mtime = (bytes[4] | bytes[5] << 8 | bytes[6] << 16 | bytes[7] << 24) >>> 0;
    const xfl = bytes[8], os = bytes[9];
    const setFlags = FLAG_NAMES.filter((_, i) => flg & (1 << i));
    const fields = [
      {offset: 0, length: 2, name: 'Magic (ID1, ID2)', value: '1f 8b', note: 'Every gzip scroll begins with these two bytes, so the Archivist knows one at a glance.'},
      {offset: 2, length: 1, name: 'Method (CM)', value: '8 = deflate', note: 'The only method gzip has ever used. Values 0 to 7 are reserved and have stayed that way since 1996.'},
      {offset: 3, length: 1, name: 'Flags (FLG)', value: flg ? setFlags.map(f => f[0]).join(', ') : 'none',
        note: flg ? setFlags.map(f => `${f[0]}: ${f[1]}`).join('; ') + '.' : 'No file name, no comment, no extras, no header checksum. A plain scroll, as the browser rolls them.'},
      {offset: 4, length: 4, name: 'Modified time (MTIME)', value: mtime ? new Date(mtime * 1000).toISOString().replace('.000Z', 'Z') : '0 = not recorded',
        note: mtime ? 'Seconds since 1970, little-endian: when the original was last changed.' : 'Four zero bytes. The roller did not record when, so the same decree always rolls into exactly the same scroll.'},
      {offset: 8, length: 1, name: 'Extra flags (XFL)', value: String(xfl), note: XFL_NAMES[xfl] ?? 'a value the Archivist has not seen before'},
      {offset: 9, length: 1, name: 'Operating system (OS)', value: `${os} = ${(OS_NAMES[os] ?? ['unlisted'])[0]}`, note: (OS_NAMES[os] ?? [, 'an operating system unknown to the Archive'])[1] + '.'},
    ];
    let at = 10;
    const need = n => { if (at + n > bytes.length - 8) throw notGzip('The header runs on into the trailer. The scroll is malformed.'); };
    if (flg & 4) { need(2); const xlen = bytes[at] | bytes[at + 1] << 8; need(2 + xlen); fields.push({offset: at, length: 2 + xlen, name: 'Extra field (FEXTRA)', value: `${xlen} bytes`, note: 'Extra fields, which the Archivist files without reading.'}); at += 2 + xlen; }
    for (const [bit, name] of [[8, 'Original file name (FNAME)'], [16, 'Comment (FCOMMENT)']]) {
      if (!(flg & bit)) continue;
      const start = at;
      while (at < bytes.length - 8 && bytes[at] !== 0) at++;
      need(1);
      fields.push({offset: start, length: at - start + 1, name, value: `${at - start} bytes, zero-terminated`, note: 'Latin-1 text, which the Archivist does not display.'});
      at++;
    }
    if (flg & 2) { need(2); fields.push({offset: at, length: 2, name: 'Header checksum (FHCRC)', value: hexBytes(bytes.subarray(at, at + 2)), note: 'The low 16 bits of the CRC-32 of the header.'}); at += 2; }
    const end = bytes.length;
    const crc = (bytes[end - 8] | bytes[end - 7] << 8 | bytes[end - 6] << 16 | bytes[end - 5] << 24) >>> 0;
    const isize = (bytes[end - 4] | bytes[end - 3] << 8 | bytes[end - 2] << 16 | bytes[end - 1] << 24) >>> 0;
    return {
      fields, flags: flg, mtime, xfl, os, osName: (OS_NAMES[os] ?? ['unlisted'])[0], headerLength: at,
      body: bytes.subarray(at, end - 8),
      trailer: {crc, isize, crcHex: hex(crc, 8), offset: end - 8},
      headerBytes: bytes.subarray(0, at),
    };
  }

  /* ------------------------------------------------------------- what a decree is */
  function initials(name) {
    const words = String(name).match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? [];
    const picked = words.filter(w => !/^(of|the|and|de|du|von|van|la|le)$/i.test(w)).slice(0, 3);
    return (picked.length ? picked : words.slice(0, 3)).map(w => w[0].toLocaleUpperCase('en')).join('') || '?';
  }
  const COLOUR = /^#[0-9a-f]{6}$/;

  // Untrusted input arrives here from links. Everything is checked; nothing extra is kept.
  function validate(obj) {
    const no = why => new ScrollError('not-a-scroll', 'This is not a scroll of the Royal Archive.', why);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw no('The scroll unrolled, but there is no decree inside.');
    if (obj.v !== 1) throw no('The scroll is written in a version of the Archive\'s hand the Archivist does not read.');
    if (typeof obj.d !== 'string' || !obj.d.trim()) throw no('The scroll has no decree written on it.');
    if (obj.d.length > DECREE_LIMIT) throw no(`The decree runs to ${obj.d.length} characters; the Archive accepts ${DECREE_LIMIT}.`);
    if (typeof obj.p !== 'string' || obj.p.length > NAME_LIMIT) throw no('The petitioner\'s name is missing or too long.');
    const c = typeof obj.c === 'string' ? obj.c.toLowerCase() : '';
    if (!COLOUR.test(c)) throw no('The wax is not a colour the Archive recognises (it must be written #rrggbb).');
    if (obj.t !== undefined && (typeof obj.t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(obj.t))) throw no('The date on the scroll is not a date.');
    return {v: 1, d: obj.d, p: obj.p.trim(), c, t: obj.t};
  }

  /* ------------------------------------------------------------- sealing */
  function ceremony(raw, packed) {
    const pct = Math.round((1 - packed / raw) * 100);
    if (pct > 0) {
      const mood = pct >= 60 ? 'The Archivist is delighted.' : pct >= 30 ? 'The Archivist is pleased.' : 'The Archivist nods, gravely.';
      return {pct, line: `The decree is reduced by ${pct}%. ${mood}`};
    }
    if (pct === 0) return {pct, line: 'The decree is neither reduced nor enlarged. The Archivist finds this suspicious.'};
    return {pct, line: `The decree has grown by ${-pct}%. The Archivist is embarrassed. Short decrees are like that: the scroll's case alone weighs 18 bytes.`};
  }

  async function seal({decree, petitioner, colour, date}, format = 'gzip') {
    if (!LETTERS[format]) throw new Error(`unknown roll: ${format}`);
    const payload = validate({v: 1, d: String(decree), p: String(petitioner ?? ''), c: colour, t: date});
    const raw = enc.encode(JSON.stringify(payload));
    const bytes = await compress(raw, format);
    const fragment = `${PREFIX}${LETTERS[format]}.${toBase64Url(bytes)}`;
    return {payload, raw, bytes, format, fragment, header: format === 'gzip' ? parseGzip(bytes) : null, ...ceremony(raw.length, bytes.length)};
  }

  /* ------------------------------------------------------------- unrolling a link (untrusted) */
  function readFragment(fragment) {
    const f = String(fragment ?? '').replace(/^#/, '');
    if (f.length > SHELF_LIMIT) {
      throw new ScrollError('heavy', 'This scroll is too heavy to lift from the shelf.',
        `Its label alone runs to ${f.length.toLocaleString('en')} characters. The Archive's shelves bear ${SHELF_LIMIT.toLocaleString('en')}.`);
    }
    const m = /^scroll=([gd])\.(.*)$/s.exec(f);
    if (!m) throw new ScrollError('not-a-scroll', 'This is not a scroll of the Royal Archive.', 'A sealed scroll\'s link ends #scroll=g.… or #scroll=d.…');
    return {format: FORMATS[m[1]], bytes: fromBase64Url(m[2])};
  }

  // Why did a gzip scroll fail? Unroll its body ourselves as deflate-raw (which keeps no checksum), then sum it.
  async function diagnose(header, cap) {
    let inner;
    try {
      inner = await decompress(header.body, 'deflate-raw', cap);
    } catch (e) {
      if (e.kind === 'palace') return e;
      return new ScrollError('torn', 'The scroll is torn and cannot be unrolled.',
        'The deflate stream inside is broken: the Archivist reached a word that is not a word. (Someone has been at it.)');
    }
    const sum = crc32(inner);
    if (sum !== header.trailer.crc) {
      return new ScrollError('crc', 'The seal is broken. This scroll has been nibbled.',
        `The checksum written when it was sealed is CRC-32 ${hex(header.trailer.crc, 8)}, but the words within now sum to ${hex(sum, 8)}. ` +
        'The Archivist will not say who did this, but there are tooth marks.', {computedCrc: sum});
    }
    if ((inner.length >>> 0) !== header.trailer.isize) {
      return new ScrollError('length', 'The scroll is the wrong length. Someone has trimmed it.',
        `The seal records ${header.trailer.isize} bytes; the scroll holds ${inner.length}.`);
    }
    return null;
  }

  async function unroll(fragment, {cap = PALACE} = {}) {
    const {format, bytes} = readFragment(fragment);
    const info = {format, bytes};
    try {
      if (format === 'gzip') info.header = parseGzip(bytes);
      let raw;
      try {
        raw = await decompress(bytes, format, cap);
      } catch (e) {
        if (e.kind) throw e;
        info.browserSays = `${e.name}: ${e.message}`;
        if (format === 'gzip') {
          const why = await diagnose(info.header, cap);
          if (why) throw why;
          throw new ScrollError('torn', 'The scroll is torn and cannot be unrolled.', 'The scroll would not unroll, though its words and checksum agree. Perhaps something trails after it.');
        }
        throw new ScrollError('torn', 'The scroll is torn and cannot be unrolled.',
          'This is an economy roll (deflate-raw), which carries no checksum, so the Archivist can only say that it is torn, not how.');
      }
      info.raw = raw;
      let text;
      try { text = utf8(raw); } catch {
        throw new ScrollError('garbled', 'The ink has run. The scroll unrolled, but it is not writing.',
          format === 'deflate-raw' ? 'Economy rolls have no checksum, so damage shows up only as nonsense.' : 'The bytes are not UTF-8.');
      }
      let obj;
      try { obj = JSON.parse(text); } catch {
        throw new ScrollError('not-a-scroll', 'This is not a scroll of the Royal Archive.', 'It unrolled into writing, but not into a decree.');
      }
      return {payload: validate(obj), ...info};
    } catch (e) {
      if (e.kind) { e.info = {...info, ...e.info}; throw e; }
      throw e;
    }
  }

  /* ------------------------------------------------------------- Bloop */
  // Bloop nibbles one byte. A discerning nibbler, Bloop prefers a byte whose loss leaves the scroll unrollable but wrong,
  // so that only the checksum can tell. If no such byte exists, Bloop nibbles the checksum itself.
  async function nibble(bytes, format = 'gzip') {
    const out = bytes.slice();
    const bite = (i, how) => { const before = out[i]; out[i] ^= 0x01; return {bytes: out, index: i, before, after: out[i], how}; };
    if (format === 'gzip') {
      const h = parseGzip(bytes);
      const start = h.headerLength, end = h.trailer.offset;
      const order = [];
      for (let k = 0; k < end - start; k++) order.push(start + ((Math.floor((end - start) / 2) + k) % (end - start)));
      for (const i of order) {
        const trial = bytes.slice();
        trial[i] ^= 0x01;
        try {
          const inner = await decompress(trial.subarray(start, end), 'deflate-raw', PALACE);
          if (crc32(inner) !== h.trailer.crc) return bite(i, 'a byte of the decree itself');
        } catch { /* that byte would tear the scroll; Bloop moves along */ }
      }
      return bite(h.trailer.offset, 'the checksum');
    }
    return bite(Math.floor(bytes.length / 2), 'a byte of the decree itself');
  }

  function refragment(bytes, format) { return `${PREFIX}${LETTERS[format]}.${toBase64Url(bytes)}`; }

  /* ------------------------------------------------------------- the historic decrees, sealed long ago */
  // Sealed by tools/seal-historic.mjs (under Node's zlib), which writes them between the markers below. Each
  // entry says what the Archivist should find on unrolling it: a decree (ok), a nibble (crc), or a bomb (palace).
  // HISTORIC:start
  const HISTORIC = [
    {"title":"The Soup Ban","note":"sealed after the Incident in the Great Hall","expect":"ok","fragment":"scroll=g.H4sIAAAAAAAAA0WQTWrDMBCFrzKoWyXUaSCQXVJK4k1bSEo32SjWyBHox4zGMab0QD1HL9aJoWQ5b96870lf6qrWlVZWrdVx_wKHt4932G5eT-mUtiNkskiQHfAF4Tn3xBpK7jvwBc4mJbTgKMdpvSM0DHsTggZ0Dhv2VwQfI1pvGMMIJlnwCTqkDrn3PGpwOYQ8-NROEXVqvMXE8wlPmS830A04F3oqOcbfn7u0gdI75xsvJxI_IENhHO6GHZIJVku2SBFNKjDmfko__j8ICFtCLpAEJ0X0VPPWhk2HhcljAUMo0T4EsDSKaa606uTLDp5ga4gvOeQo5E_ftgHLkEWCuq7F1ojtYWUqtzjLxDJVq8Vy9vg0q5bq-w8kE-9xgAEAAA"},
    {"title":"The Semicolon Tax","note":"levied by the Exchequer, still disputed","expect":"ok","fragment":"scroll=g.H4sIAAAAAAAAA0WQQWvCQBCF_8pje1VppGBrTlIELbYW9NCDl8lmbBY2u3F3Eg2l_72bFNrjN2943zBfqlPLbKJKtVTHzRqH9ev2eb_bv-G4-ji5k1tB6AZ_hncMHdq6gImw3Bku0TbegTsOPSLXRnub-BqMCDsYB6kYgcnWORrqqbCMS0tBONg-HxbGwjgbRAcdTCNxmL5QR7-Imno0lqnEqhVfkxiNw59q6yIHMd7lo2p90xVfWg64GmuhvYumTMSkq7ElR7T-avtR-N5L5Z2JQhEUGHzjupEJyJXpiNiezxzGk6nwrcDITE1UM_wpqXY-lNiYz-pfmlKd0rt58UALSiSJssXj0zTLpvdz9f0DWNgkg2wBAAA"},
    {"title":"The Lamp Accord","note":"signed by all three moths of the Court","expect":"ok","fragment":"scroll=g.H4sIAAAAAAAAA02QTUsDMRRF_8olbqeDU1S0u9oPFKyKFt10k0nDJDSTF5I3HYr4381MFVxect65l3yJo5hVhdiLmdg-rPA037xivli8vC13fucfS2yITUIy0jkoG5XTYKPhZBtgPbiLPhVQjtSht0kX8ISW4kBJj6SP2kMyJNi2uszK7HweEDa_1pr8YXTWnatBHqGLgdIZzvSnyYrhPVBUBs42hqGo1SnDBSzDptEOJiSWkdFHGYL1DboA6fdoCIbO9R8ltn_7a-3IN2m4yzvjiXzeP_BDWy9jixSI_2PLLvGpFIUI-cPGUGDtOmYdx8N3G3GfFxhyua_PoMrghbqT0yuZE-dU3V5Xk8ubybQS3z_cdasvgAEAAA"},
    {"title":"The Treaty of Cheese","note":"nibbled in storage; the seal is broken","expect":"crc","fragment":"scroll=g.H4sIAAAAAAAAAy2OQQ-CMAyF_0ozr2iEE3AzZIabRncx4TKgsAW26TY0xvjfHUjSQ9_72td-yJPkcURakhNWUmAXemA3OB2hKCm90kpXmgmERiA6BCf4OEK9NBZbwccUjDdwZXQPM1OoarQOTAc-7BVmsj4CrlvQZoVriucDLjNWBvqSXpjJA3eD1P2OROQ-vzRH_E-fuR0lV6h9YE1gG0zrLOmC8kHF2T7Z7tNQ5PsDyBVPztUAAAA"},
    {"title":"The Endless Decree of Bloop","note":"1,000,040 bytes rolled into 1,535","expect":"palace","fragment":"scroll=g.H4sIAAAAAAAAA-3HMQ5AQBRAwavI126BRKN0ARJxAKGU2Eoj7m7vYZrJe0_cMbQpcgwxnteVI8Veuu63ren2cke5ZVrnCgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAvifcDwqdlK2hCDwA"},
  ];
  // HISTORIC:end

  return {PALACE, SHELF_LIMIT, DECREE_LIMIT, NAME_LIMIT, FORMATS, ScrollError, PALACE_MESSAGE,
    toBase64Url, fromBase64Url, crc32, compress, decompress, parseGzip, initials, validate, ceremony,
    seal, unroll, readFragment, nibble, refragment, hexBytes, hex, HISTORIC};
}

if (typeof window !== 'undefined') window.Archive = ArchiveLib();
