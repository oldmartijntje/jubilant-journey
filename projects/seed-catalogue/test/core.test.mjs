// The ledger, checked in plain node: node projects/seed-catalogue/test/core.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const S = createRequire(import.meta.url)('../seed-core.js');

let n = 0, failed = 0;
function t(name, fn) { n++; try { fn(); console.log('  sprouted  ' + name); } catch (e) { failed++; console.log('  WILTED    ' + name + '\n            ' + e.message); } }
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

console.log('The Porch Seed Catalogue: the ledger');
t('ten plants, the five porch boxes numbered 1 to 5', () => {
  eq(S.PLANTS.length, 10);
  eq(S.PLANTS.filter(p => p.box).map(p => p.box), [1, 2, 3, 4, 5]);
  eq(S.PLANTS.filter(p => p.box).map(p => p.id), ['moonflower', 'lamp-lily', 'pondweed', 'snowdrop', 'semicolon-fern']);
  eq(new Set(S.PLANTS.map(p => p.id)).size, 10);
});
t('only the semicolon fern is nibbled by Bloop', () => eq(S.PLANTS.filter(p => p.nibbled).map(p => p.id), ['semicolon-fern']));
t('unit prices scale with packet size', () => {
  eq(S.unitPrice('moonflower', 'pinch'), 4);
  eq(S.unitPrice('moonflower', 'packet'), 12);
  eq(S.unitPrice('moonflower', 'sack'), 32);
  eq(S.unitPrice('trifle-vine', 'barrow'), 160);
});
t('nonsense seeds are refused', () => {
  let threw = false; try { S.unitPrice('money-tree', 'pinch'); } catch { threw = true; } eq(threw, true);
});
t('quantities are tidied to whole numbers 1..99', () => {
  eq([S.clampQty('3'), S.clampQty(0), S.clampQty(-4), S.clampQty('fish'), S.clampQty(2.9), S.clampQty(500)], [3, 1, 1, 1, 2, 99]);
});
t('Bloop takes one seed from every fern packet', () => {
  eq(S.seedsDelivered('semicolon-fern', 'pinch', 2), 22);
  eq(S.seedsDelivered('snowdrop', 'pinch', 2), 24);
});
t('addLine merges the same plant and size, removeLine removes', () => {
  let l = S.addLine([], { plant: 'snowdrop', size: 'pinch', qty: 2 });
  l = S.addLine(l, { plant: 'snowdrop', size: 'pinch', qty: 1 });
  l = S.addLine(l, { plant: 'snowdrop', size: 'sack', qty: 1 });
  eq(l, [{ plant: 'snowdrop', size: 'pinch', qty: 3 }, { plant: 'snowdrop', size: 'sack', qty: 1 }]);
  eq(S.removeLine(l, 0), [{ plant: 'snowdrop', size: 'sack', qty: 1 }]);
});
t('totals: moth post costs 3 under 40 buttons, free from 40', () => {
  const small = [{ plant: 'moonflower', size: 'packet', qty: 1 }];            // 12
  eq(S.totals(small, 'moth'), { subtotal: 12, postage: 3, total: 15, packets: 1 });
  const big = [{ plant: 'moonflower', size: 'packet', qty: 1 }, { plant: 'trifle-vine', size: 'packet', qty: 2 }]; // 12 + 48
  eq(S.totals(big, 'moth'), { subtotal: 60, postage: 0, total: 60, packets: 3 });
  eq(S.totals(big, 'goose').postage, 6);
  eq(S.totals(small, 'snail').total, 12);
  eq(S.totals([], 'goose'), { subtotal: 0, postage: 0, total: 0, packets: 0 });
});
t('money in buttons, acorns and Gerald\'s IOUs', () => {
  eq(S.formatMoney(1), '1 button');
  eq(S.formatMoney(37), '37 buttons');
  eq(S.formatMoney(37, 'acorns'), '9 acorns and 1 button');
  eq(S.formatMoney(8, 'acorns'), '2 acorns');
  eq(S.formatMoney(4, 'acorns'), '1 acorn');
  eq(S.formatMoney(3, 'acorns'), '3 buttons');
  eq(S.formatMoney(37, 'iou'), 'an IOU for 37 buttons, signed Gerald');
  eq(S.formatMoney(0, 'iou'), 'nothing (Gerald is relieved)');
});
t('order references are stable and look the part', () => {
  const l = [{ plant: 'snowdrop', size: 'pinch', qty: 1 }];
  eq(S.orderRef(l, 'Gerald'), S.orderRef(l, 'Gerald'));
  if (!/^PSC-\d{5}$/.test(S.orderRef(l, 'Gerald'))) throw new Error('bad ref ' + S.orderRef(l, 'Gerald'));
  if (S.orderRef(l, 'Gerald') === S.orderRef(l, 'Bloop')) throw new Error('refs should differ by name');
});
t('no real payments anywhere in the shop', () => {
  for (const f of ['seed-core.js', 'catalogue.js', 'index.html']) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    if (/PaymentRequest|fetch\(|XMLHttpRequest|7433/.test(src)) throw new Error(f + ' talks to the outside world');
  }
});

console.log(`\n${n - failed}/${n} seeds sprouted.`);
process.exit(failed ? 1 : 0);
