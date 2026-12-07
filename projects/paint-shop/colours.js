// The Wing-Paint Shop: the colour book, the mixing tub and the moth herself.
// A plain (non-module) script so it works from file://. It hangs everything on
// globalThis.PaintShop, which the page uses and which the node test loads with vm.
(function (root) {
  'use strict';

  // The house colours. The colour book (a <datalist>) is built from this list.
  const HOUSE = [
    {name: 'Porch Amber', hex: '#f2a93b', note: 'The colour of coming home late.'},
    {name: 'Lantern Wick', hex: '#ffd77a', note: 'Named after the boss. Glows a bit.'},
    {name: 'Gerald Goose-Grey', hex: '#8e9196', note: 'Honks faintly when wet.'},
    {name: 'Bloop Gremlin Green', hex: '#5fbf3a', note: 'Do not feed after midnight.'},
    {name: 'Moonlit Lampshade', hex: '#f4ecd0', note: 'Irresistible. Please be careful.'},
    {name: 'Midnight Wardrobe', hex: '#2b2440', note: 'Contains at least one jumper.'},
    {name: "Sir Bartholomew's Velvet", hex: '#7a2148', note: 'Full name required on the tin.'},
    {name: 'Flutter-By Blush', hex: '#f7a1b5', note: 'Goes with everything, says Flutter.'},
    {name: 'Dusty Cardigan', hex: '#b49a7d', note: 'Cosy. Slightly bobbly. Mine.'},
    {name: 'Biscuit Under The Sofa', hex: '#d8b47a', note: 'Found, not bought.'},
    {name: 'Kettle Steam', hex: '#dfe7ea', note: 'For moths who like a quiet life.'},
    {name: 'Forgotten Plum', hex: '#5b3a5e', note: 'Was at the back of the fruit bowl.'},
    {name: 'Pond Gossip Teal', hex: '#2f8f8a', note: 'Heard things. Will not say.'},
    {name: 'Electric Porch Bulb', hex: '#fff36b', note: 'Do not stare directly at your own wings.'},
    {name: 'Night Sky Ink', hex: '#1d2a4d', note: 'Good for sneaking.'},
    {name: 'Rhubarb Crumble', hex: '#c4475b', note: 'Comes with custard (not included).'},
  ];

  const PARTS = {
    fore: 'forewings',
    hind: 'hindwings',
    spots: 'eye-spots',
    fuzz: 'fuzz',
  };

  const DEFAULT_MOTH = {fore: '#b49a7d', hind: '#d8b47a', spots: '#f2a93b', fuzz: '#8e9196'};

  /* ---------------------------------------------------------------- colour maths */
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

  function parseHex(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return null;
    let h = m[1];
    if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }

  const toHex = rgb => '#' + rgb.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

  // sRGB <-> linear light, so mixing happens the way light (and paint, roughly) does.
  const toLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const toSrgb = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

  function lightness(hex) {
    const [r, g, b] = parseHex(hex).map(toLin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;   // relative luminance, 0..1
  }

  function saturation(hex) {
    const c = parseHex(hex).map(v => v / 255);
    const max = Math.max(...c), min = Math.min(...c);
    return max === 0 ? 0 : (max - min) / max;
  }

  // Paint-ish mixing: half the average of the light, half the geometric mean of the
  // reflectances (which is what makes blue + yellow go greenish-murky instead of grey).
  function mix(hexes) {
    const cols = hexes.map(parseHex).filter(Boolean);
    if (!cols.length) return null;
    if (cols.length === 1) return toHex(cols[0]);
    const out = [0, 1, 2].map(ch => {
      const lins = cols.map(c => toLin(c[ch]));
      const avg = lins.reduce((a, b) => a + b, 0) / lins.length;
      const geo = Math.exp(lins.reduce((a, b) => a + Math.log(Math.max(b, 0.003)), 0) / lins.length);
      return toSrgb(0.5 * avg + 0.5 * geo);
    });
    return toHex(out);
  }

  function distance(a, b) {
    const [r1, g1, b1] = parseHex(a), [r2, g2, b2] = parseHex(b);
    const rm = (r1 + r2) / 2;   // "redmean": a cheap, decent perceptual distance
    return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) / 3;
  }

  function nearest(hex) {
    let best = HOUSE[0], d = Infinity;
    for (const c of HOUSE) { const dd = distance(hex, c.hex); if (dd < d) { d = dd; best = c; } }
    return {colour: best, distance: d};
  }

  const byName = name => HOUSE.find(c => c.name.toLowerCase() === String(name).trim().toLowerCase()) || null;

  // Every colour gets a name. House colours keep theirs; the rest are described
  // relative to the nearest house colour, with a deterministic silly adjective.
  const ADJ = {
    dark: ['Brooding', 'Midnight-Snack', 'Faintly Haunted', 'Under-The-Stairs'],
    light: ['Hopeful', 'Freshly Laundered', 'Whispery', 'Sunday-Morning'],
    loud: ['Shouty', 'Extremely', 'Unapologetic', 'Loud'],
    dull: ['Murky', 'Suspicious', 'Puddle-Adjacent', 'Second-Hand'],
  };
  function nameColour(hex) {
    const h = toHex(parseHex(hex));
    const {colour, distance: d} = nearest(h);
    if (d < 6) return colour.name;
    if (d < 22) return 'Almost ' + colour.name;
    const L = lightness(h), S = saturation(h);
    const kind = L < 0.06 ? 'dark' : L > 0.6 ? 'light' : S > 0.6 ? 'loud' : 'dull';
    const seed = parseInt(h.slice(1), 16);
    const list = ADJ[kind];
    return `${list[seed % list.length]} ${colour.name}`;
  }

  // What the shopkeeper says about a colour on a wing.
  function remark(hex, part = 'fore') {
    const h = toHex(parseHex(hex));
    const L = lightness(h);
    const house = HOUSE.find(c => c.hex === h);
    const where = PARTS[part] || 'wings';
    if (h === '#fff36b') return 'Electric Porch Bulb! You will spend all night admiring your own ' + where + '.';
    if (house) return `${house.name} on the ${where}. ${house.note}`;
    if (L < 0.02) return 'Very dark. Very mysterious. You will be impossible to find at bedtime.';
    if (L > 0.85) return 'So pale! Like a moth who has seen a ghost (it was just Kettle Steam).';
    if (saturation(h) > 0.85) return 'Bold choice. The other moths will talk. Mostly about you.';
    return `${nameColour(h)} on the ${where}? Lovely. I'll put it on the tab.`;
  }

  /* ---------------------------------------------------------------- the moth */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  // One half of the moth (the right side); the left is the same, mirrored.
  function wingHalf(m) {
    return `
    <path class="wing hind" data-part="hind" fill="${m.hind}" d="M204 148 C 258 146 334 166 326 220 C 314 256 246 238 207 176 Z"/>
    <path class="vein" d="M207 160 C 250 170 290 190 312 214 M207 168 C 240 190 260 210 270 232"/>
    <circle class="spot" data-part="spots" fill="${m.spots}" cx="276" cy="202" r="11"/>
    <circle class="pupil" cx="278" cy="201" r="4"/>
    <path class="wing fore" data-part="fore" fill="${m.fore}" d="M205 122 C 248 62 330 38 372 68 C 386 100 334 140 208 152 Z"/>
    <path class="vein" d="M208 132 C 260 100 320 76 366 72 M208 142 C 264 126 320 108 360 96 M210 148 C 270 140 320 126 344 116"/>
    <circle class="spot" data-part="spots" fill="${m.spots}" cx="314" cy="88" r="15"/>
    <circle class="pupil" cx="317" cy="87" r="5.5"/>
    <path class="fringe" d="M372 68 C 386 100 334 140 208 152"/>`;
  }

  // The whole moth, as SVG markup (no outer <svg>). Used live on the page and on the postcard.
  function mothMarkup(moth) {
    const m = {...DEFAULT_MOTH, ...moth};
    for (const k of Object.keys(PARTS)) m[k] = toHex(parseHex(m[k]) || parseHex(DEFAULT_MOTH[k]));
    return `
  <g class="moth">
    <g class="half right">${wingHalf(m)}</g>
    <g class="half left" transform="translate(400 0) scale(-1 1)">${wingHalf(m)}</g>
    <path class="antenna" d="M195 98 C 186 72 172 56 156 50 M205 98 C 214 72 228 56 244 50"/>
    <path class="antenna-fluff" d="M180 70 l-8 -2 M174 62 l-8 -1 M166 55 l-7 0 M220 70 l8 -2 M226 62 l8 -1 M234 55 l7 0"/>
    <ellipse class="body fuzz" data-part="fuzz" fill="${m.fuzz}" cx="200" cy="168" rx="13" ry="50"/>
    <ellipse class="collar fuzz" data-part="fuzz" fill="${m.fuzz}" cx="200" cy="124" rx="17" ry="13"/>
    <circle class="head fuzz" data-part="fuzz" fill="${m.fuzz}" cx="200" cy="105" r="12"/>
    <circle class="eye" cx="194" cy="103" r="3.2"/><circle class="eye" cx="206" cy="103" r="3.2"/>
    <circle class="glint" cx="195" cy="102" r="1"/><circle class="glint" cx="207" cy="102" r="1"/>
    <path class="smile" d="M196 110 Q 200 113 204 110"/>
  </g>`;
  }

  const MOTH_STYLE = `
    .vein { fill: none; stroke: rgba(40,25,10,.28); stroke-width: 1.6; stroke-linecap: round; }
    .fringe { fill: none; stroke: rgba(255,255,255,.35); stroke-width: 3; stroke-dasharray: 2 5; stroke-linecap: round; }
    .wing { stroke: rgba(40,25,10,.55); stroke-width: 2; }
    .spot { stroke: rgba(40,25,10,.4); stroke-width: 1.5; }
    .pupil, .eye { fill: #1b1420; }
    .glint { fill: #fff; }
    .antenna, .antenna-fluff, .smile { fill: none; stroke: #3a2a20; stroke-width: 2; stroke-linecap: round; }
    .fuzz { stroke: rgba(40,25,10,.4); stroke-width: 1.5; }`;

  /* ---------------------------------------------------------------- the postcard */
  function wingNames(moth) {
    const m = {...DEFAULT_MOTH, ...moth};
    return Object.fromEntries(Object.keys(PARTS).map(k => [k, nameColour(m[k])]));
  }

  function postcardText(moth, customer = 'A moth') {
    const n = wingNames(moth);
    const who = String(customer).trim() || 'A moth';
    return `Greetings from the Wing-Paint Shop! ${who} has been repainted: ` +
      `forewings in ${n.fore}, hindwings in ${n.hind}, eye-spots in ${n.spots}, fuzz in ${n.fuzz}. ` +
      `Wish you were here (the porch light is lovely this time of year).`;
  }

  function postcardSVG(moth, customer = 'A moth') {
    const n = wingNames(moth);
    const who = esc(String(customer).trim().slice(0, 40) || 'A moth');
    const lines = [
      ['Forewings', n.fore], ['Hindwings', n.hind], ['Eye-spots', n.spots], ['Fuzz', n.fuzz],
    ].map(([k, v], i) => `<text x="440" y="${178 + i * 30}" class="pc-small"${(k.length + v.length) > 34 ? ' textLength="335" lengthAdjust="spacingAndGlyphs"' : ''}><tspan class="pc-k">${k}:</tspan> ${esc(v)}</text>`).join('\n  ');
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="440" viewBox="0 0 800 440">
  <title>A postcard from the Wing-Paint Shop</title>
  <style>${MOTH_STYLE}
    .pc-big, .pc-small, .pc-tiny { font-family: Georgia, 'Times New Roman', serif; fill: #3a2a20; }
    .pc-big { font-size: 30px; font-style: italic; }
    .pc-small { font-size: 17px; }
    .pc-k { font-weight: bold; }
    .pc-tiny { font-size: 13px; fill: #7a6250; }
  </style>
  <rect x="8" y="8" width="784" height="424" rx="18" fill="#fbf3e2" stroke="#c9a978" stroke-width="4"/>
  <rect x="22" y="22" width="756" height="396" rx="12" fill="none" stroke="#e2cfa8" stroke-width="2" stroke-dasharray="10 6"/>
  <circle cx="200" cy="215" r="150" fill="#ffe7b0" opacity=".55"/>
  <g transform="translate(0 70)">${mothMarkup(moth)}</g>
  <line x1="420" y1="60" x2="420" y2="390" stroke="#e2cfa8" stroke-width="2"/>
  <text x="440" y="86" class="pc-big">Greetings from</text>
  <text x="440" y="122" class="pc-big">the Wing-Paint Shop!</text>
  <text x="440" y="150" class="pc-small"${who.length > 14 ? ' textLength="335" lengthAdjust="spacingAndGlyphs"' : ''}>${who} has been repainted in:</text>
  ${lines}
  <text x="440" y="320" class="pc-small">Wish you were here.</text>
  <text x="440" y="344" class="pc-small">Love, the porch.</text>
  <text x="440" y="400" class="pc-tiny" textLength="330" lengthAdjust="spacingAndGlyphs">Gallery CXXIX · The Sandbox Museum of Questionable Software</text>
  <g transform="translate(688 292)">
    <rect width="76" height="90" fill="#f2a93b" stroke="#fbf3e2" stroke-width="4" stroke-dasharray="6 4"/>
    <circle cx="38" cy="40" r="16" fill="#ffd77a"/>
    <text x="38" y="80" text-anchor="middle" class="pc-tiny" style="fill:#3a2a20">1 crumb</text>
  </g>
</svg>`;
  }

  root.PaintShop = {
    HOUSE, PARTS, DEFAULT_MOTH, MOTH_STYLE,
    parseHex, toHex, mix, distance, nearest, byName, nameColour, remark, lightness, saturation,
    mothMarkup, postcardText, postcardSVG, esc,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
