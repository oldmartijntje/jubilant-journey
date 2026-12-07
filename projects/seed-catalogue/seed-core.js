// The Porch Seed Catalogue: the ledger. Plants, packet sizes, postage and the sums.
// Pure and DOM-free, so node can check the arithmetic. Prices are in buttons (the coat kind).
// No real money and no payment APIs: the catalogue runs on buttons, acorns and Gerald's word.
(function (root) {
  'use strict';

  const PLANTS = [
    { id: 'moonflower', name: 'Moonflower', latin: 'Ipomoea alba porchiensis', price: 4, box: 1, colour: '#e9e4c8',
      blurb: 'Opens at dusk like a polite white gramophone. Window box No. 1, and the moths\' favourite reading lamp.' },
    { id: 'lamp-lily', name: 'Lamp-lily', latin: 'Lilium lucernum', price: 6, box: 2, colour: '#f2b544',
      blurb: 'Glows faintly amber from the stamens. Does not need a bulb, only a compliment now and then.' },
    { id: 'pondweed', name: 'Gerald\'s Pondweed', latin: 'Potamogeton geraldii', price: 3, box: 3, colour: '#5f8f5a',
      blurb: 'Gerald insists it is the finest pondweed in the parish. Gerald is a goose and may be biased.' },
    { id: 'snowdrop', name: 'Snowdrop', latin: 'Galanthus nivalis \'December\'', price: 2, box: 4, colour: '#dfe9ee',
      blurb: 'Rings a tiny silent bell when the first frost arrives. Hardy, modest, early to every party.' },
    { id: 'semicolon-fern', name: 'Semicolon Fern', latin: 'Polypodium punctuatum', price: 5, box: 5, colour: '#7aa36b', nibbled: true,
      blurb: 'Fronds pause; then carry on. Bloop nibbles it, so every packet ships one seed lighter. We apologise for Bloop.' },
    { id: 'lanternwort', name: 'Night-blooming Lanternwort', latin: 'Lanterna nocturna', price: 7, colour: '#c9733a',
      blurb: 'Hangs paper-thin lanterns at midnight and folds them away by breakfast. Pairs well with moths.' },
    { id: 'goose-grass', name: 'Goose-grass', latin: 'Galium anserinum', price: 2, colour: '#9db35c',
      blurb: 'Honks faintly at dawn. Gerald finds it either flattering or a provocation, depending on the morning.' },
    { id: 'trifle-vine', name: 'Trifle-vine', latin: 'Vitis custardensis', price: 8, colour: '#d9798f',
      blurb: 'Fruits in layers: sponge, jelly, custard, cream. Grow it up a trellis and a spoon.' },
    { id: 'sock-thistle', name: 'Sock-thistle', latin: 'Cirsium dissimile', price: 3, colour: '#8b6fae',
      blurb: 'Every seed head is a single odd sock. Never a pair. Science has stopped asking why.' },
    { id: 'kettle-bell', name: 'Kettle-bell', latin: 'Campanula fervens', price: 4, colour: '#b55d4c',
      blurb: 'Whistles gently when the water in its saucer is just right. A cutting from the Staff Kitchen.' },
  ];

  // Packet sizes: how many seeds, and how many times the pinch price. Bigger packets are a little kinder.
  const SIZES = [
    { id: 'pinch', name: 'A Pinch', seeds: 12, times: 1, scale: 0.6 },
    { id: 'packet', name: 'A Packet', seeds: 40, times: 3, scale: 0.8 },
    { id: 'sack', name: 'A Sack', seeds: 150, times: 8, scale: 1 },
    { id: 'barrow', name: 'A Wheelbarrow', seeds: 500, times: 20, scale: 1.2 },
  ];

  // How it reaches the porch. Moth Post is free once the seeds come to 40 buttons or more.
  const POSTAGE = [
    { id: 'moth', name: 'Moth Post', cost: 3, freeFrom: 40, note: 'by night, slightly dusty' },
    { id: 'goose', name: 'Goose Express', cost: 6, note: 'fast, loud, Gerald' },
    { id: 'snail', name: 'Snail Mail', cost: 0, note: 'free, arrives next spring' },
  ];

  // Pretend currencies. 1 acorn = 4 buttons. Gerald's IOUs are worth whatever Gerald says.
  const ACORN = 4;
  const CURRENCIES = [
    { id: 'buttons', name: 'Buttons' },
    { id: 'acorns', name: 'Acorns' },
    { id: 'iou', name: 'Gerald\'s IOUs' },
  ];

  const byId = (list, id) => list.find(x => x.id === id);
  const plant = id => byId(PLANTS, id);
  const size = id => byId(SIZES, id);
  const postage = id => byId(POSTAGE, id);

  function clampQty(q) {
    q = Math.floor(Number(q));
    if (!Number.isFinite(q) || q < 1) return 1;
    return Math.min(q, 99);
  }

  // Price of one packet of plant p in size s, in buttons.
  function unitPrice(plantId, sizeId) {
    const p = plant(plantId), s = size(sizeId);
    if (!p || !s) throw new Error('No such seed: ' + plantId + '/' + sizeId);
    return p.price * s.times;
  }

  // Seeds actually delivered (Bloop takes one from every semicolon fern packet).
  function seedsDelivered(plantId, sizeId, qty) {
    const p = plant(plantId), s = size(sizeId);
    return (s.seeds - (p.nibbled ? 1 : 0)) * clampQty(qty);
  }

  function lineTotal(line) { return unitPrice(line.plant, line.size) * clampQty(line.qty); }

  function postageCost(postageId, subtotal, lineCount) {
    const p = postage(postageId) || POSTAGE[0];
    if (!lineCount) return 0;
    if (p.freeFrom != null && subtotal >= p.freeFrom) return 0;
    return p.cost;
  }

  function totals(lines, postageId) {
    const subtotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);
    const post = postageCost(postageId, subtotal, lines.length);
    const packets = lines.reduce((n, l) => n + clampQty(l.qty), 0);
    return { subtotal, postage: post, total: subtotal + post, packets };
  }

  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  // 37 buttons -> "37 buttons" | "9 acorns and 1 button" | "an IOU for 37 buttons, signed Gerald".
  function formatMoney(buttons, currency = 'buttons') {
    if (currency === 'acorns') {
      const a = Math.floor(buttons / ACORN), b = buttons % ACORN;
      if (!a) return plural(b, 'button', 'buttons');
      return b ? plural(a, 'acorn', 'acorns') + ' and ' + plural(b, 'button', 'buttons') : plural(a, 'acorn', 'acorns');
    }
    if (currency === 'iou') return buttons ? 'an IOU for ' + plural(buttons, 'button', 'buttons') + ', signed Gerald' : 'nothing (Gerald is relieved)';
    return plural(buttons, 'button', 'buttons');
  }

  // Merge a new line into the order: same plant and size just adds to the quantity.
  function addLine(lines, line) {
    const q = clampQty(line.qty);
    const same = lines.find(l => l.plant === line.plant && l.size === line.size);
    if (same) return lines.map(l => (l === same ? { ...l, qty: clampQty(l.qty + q) } : l));
    unitPrice(line.plant, line.size); // throws for nonsense
    return [...lines, { plant: line.plant, size: line.size, qty: q }];
  }

  function removeLine(lines, index) { return lines.filter((_, i) => i !== index); }

  // A friendly order reference, deterministic for a given order so tests can check it.
  function orderRef(lines, name = '') {
    let h = 7;
    for (const ch of JSON.stringify(lines) + '|' + name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return 'PSC-' + String(h % 100000).padStart(5, '0');
  }

  const api = { PLANTS, SIZES, POSTAGE, CURRENCIES, ACORN, plant, size, postage, clampQty, unitPrice, seedsDelivered,
    lineTotal, postageCost, totals, formatMoney, addLine, removeLine, orderRef, plural };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SeedCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
