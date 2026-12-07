// The rules of precedence, checked in node. Run: node projects/order-of-precedence/test/core.test.mjs
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const P = createRequire(import.meta.url)(path.join(ROOT, 'precedence-core.js'));

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => {
  ok ? pass++ : fail++;
  console.log(`${ok ? '  IN ORDER ' : '  OUT OF ORDER '} ${name}${detail ? `  (${detail})` : ''}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\nThe Lord Chamberlain checks the rules');

const ids = P.GUESTS.map(g => g.id);
check('nine guests, ranks 1 to 9, the Patron first and Bloop last', ids.length === 9 && P.isInOrder(ids) && ids[0] === 'patron' && ids.at(-1) === 'bloop');
check('every guest and latecomer has a unique id', new Set(Object.keys(P.ALL)).size === P.GUESTS.length + P.ARRIVALS.length);
check('Sir Bartholomew Wigglesworth III is given his full name, and never cuts', P.ALL.bartholomew.name === 'Sir Bartholomew Wigglesworth III' && P.ALL.bartholomew.audacity === 0);
check('the Patron never cuts either', P.ALL.patron.audacity === 0);
check('Gerald is the boldest guest', P.GUESTS.every(g => g.id === 'gerald' || g.audacity < P.ALL.gerald.audacity));
check('the Porch Knocker says "BOO! hihi", and Sir Bartholomew is not startled', /BOO! hihi/.test(P.ALL.knocker.title) && /not startled/.test(P.ALL.knocker.arrival));
check('the Soup is ranked last of all', P.ALL.soup.rank === Math.max(...Object.values(P.ALL).map(g => g.rank)));

// rng
{
  const a = P.rng(42), b = P.rng(42), c = P.rng(43);
  const sa = Array.from({length: 20}, a), sb = Array.from({length: 20}, b), sc = Array.from({length: 20}, c);
  check('the generator is deterministic for a seed', same(sa, sb));
  check('a different seed gives different chaos', !same(sa, sc));
  check('values lie in [0, 1)', sa.every(x => x >= 0 && x < 1));
}

// opening queue
{
  const q = P.openingQueue(1131);
  check('the opening queue holds every guest exactly once', same([...q].sort(), [...ids].sort()));
  check('the opening queue is deterministic', same(q, P.openingQueue(1131)));
  check('the opening queue is a little out of order (it is a queue)', P.inversions(q) > 0, `${P.inversions(q)} inversions`);
  const many = Array.from({length: 50}, (_, s) => P.openingQueue(s));
  check('every seed’s opening queue is a permutation of the guests', many.every(m => same([...m].sort(), [...ids].sort())));
}

// inversions
check('inversions: sorted is 0, reversed is n(n-1)/2', P.inversions(ids) === 0 && P.inversions([...ids].reverse()) === 36);

// applyMove
{
  const q = ['a', 'b', 'c', 'd', 'e'];
  const byId = Object.fromEntries(q.map((id, i) => [id, {id, name: id.toUpperCase(), rank: i + 1}]));
  check('cut: d cuts before b', same(P.applyMove(q, {type: 'cut', actor: 'd', target: 'b'}), ['a', 'd', 'b', 'c', 'e']));
  check('defer: b steps behind d', same(P.applyMove(q, {type: 'defer', actor: 'b', target: 'd'}), ['a', 'c', 'd', 'b', 'e']));
  check('swap: e and b trade places', same(P.applyMove(q, {type: 'swap', actor: 'e', target: 'b'}), ['a', 'e', 'c', 'd', 'b']));
  check('banish: a goes to the back', same(P.applyMove(q, {type: 'banish', actor: 'a'}), ['b', 'c', 'd', 'e', 'a']));
  check('applyMove does not mutate the queue it is given', same(q, ['a', 'b', 'c', 'd', 'e']));
  let threw = false; try { P.applyMove(q, {type: 'tango', actor: 'a', target: 'b'}); } catch { threw = true; }
  check('an unknown move is refused', threw);
  check('offended: d cutting before b wrongs b and c', same(P.offended(q, {type: 'cut', actor: 'd', target: 'b'}, byId), ['b', 'c']));
  check('offended: stepping back wrongs nobody', P.offended(q, {type: 'defer', actor: 'b', target: 'd'}, byId).length === 0);
  check('offended: a senior guest passing juniors wrongs nobody', P.offended(['c', 'a'], {type: 'cut', actor: 'a', target: 'c'}, byId).length === 0);
}

// planMove + chaos
{
  const rand = P.rng(1131);
  let q = P.openingQueue(1131);
  const moves = [];
  let neverBold = true, alwaysPermutation = true;
  for (let i = 0; i < 500; i++) {
    const m = P.planMove(q, rand);
    if (!m) continue;
    moves.push(m);
    if (P.ALL[m.actor].audacity === 0) neverBold = false;
    q = P.applyMove(q, m);
    if (!same([...q].sort(), [...ids].sort())) alwaysPermutation = false;
  }
  check('500 rounds of chaos: a move every time', moves.length === 500);
  check('the Patron and Sir Bartholomew never make a move', neverBold && !moves.some(m => m.actor === 'patron' || m.actor === 'bartholomew'));
  check('chaos never loses or duplicates a guest', alwaysPermutation);
  const types = new Set(moves.map(m => m.type));
  check('chaos includes cuts, swaps and polite deferrals', types.has('cut') && types.has('swap') && types.has('defer'));
  const actors = moves.reduce((o, m) => (o[m.actor] = (o[m.actor] || 0) + 1, o), {});
  check('Gerald makes the most moves', Object.entries(actors).every(([id, n]) => id === 'gerald' || n < actors.gerald), JSON.stringify(actors));
  const replay = (() => { const r = P.rng(1131); let qq = P.openingQueue(1131); return Array.from({length: 500}, () => { const m = P.planMove(qq, r); qq = P.applyMove(qq, m); return m; }); })();
  check('the same seed replays the same 500 moves', same(moves, replay));
  check('nobody bold, nothing happens', P.planMove(['patron', 'bartholomew'], P.rng(1)) === null);
  check('a queue of one has no chaos', P.planMove(['gerald'], P.rng(1)) === null);
}

// restorePlan
{
  let ok = true, maxMoves = 0;
  for (let s = 0; s < 200; s++) {
    let q = P.openingQueue(s);
    const r = P.rng(s);
    for (let i = 0; i < 30; i++) q = P.applyMove(q, P.planMove(q, r));
    const plan = P.restorePlan(q);
    maxMoves = Math.max(maxMoves, plan.length);
    const fixed = plan.reduce(P.applyMove, q);
    if (!P.isInOrder(fixed) || plan.some(m => m.type !== 'cut') || plan.length > q.length - 1) ok = false;
  }
  check('the Chamberlain restores 200 scrambled queues to perfect order, with at most n-1 cuts', ok, `worst: ${maxMoves} cuts`);
  check('a perfect queue needs no restoring', P.restorePlan(ids).length === 0);
  const withLate = [...P.openingQueue(5), 'knocker', 'soup', 'trifle', 'semicolon'];
  check('latecomers take their proper place when restored', same(P.restorePlan(withLate).reduce(P.applyMove, withLate), P.sortedIds(withLate)));
}

// the herald
{
  const line = P.proclaim({type: 'cut', actor: 'gerald', target: 'mittens'}, 0);
  check('the herald names the cutter and the cut', line === 'Gerald cuts in ahead of Mayor Mittens; the hall gasps.', line);
  const bloop = P.proclaim({type: 'cut', actor: 'bloop', target: 'gerald'}, 0);
  check('Bloop eats every semicolon in the herald’s line', !bloop.includes(';') && /Bloop has eaten the semicolons/.test(bloop), bloop);
  const bloopT = P.proclaim({type: 'swap', actor: 'gerald', target: 'bloop'}, 0);
  check('even when Bloop is merely the target', !bloopT.includes(';'), bloopT);
  check('banishment is announced', /escorted to the back/.test(P.proclaim({type: 'banish', actor: 'gerald'})));
  check('the herald varies the wording', P.proclaim({type: 'cut', actor: 'flutter', target: 'dusty'}, 1) !== P.proclaim({type: 'cut', actor: 'flutter', target: 'dusty'}, 0));
}

// the files
{
  const all = ['index.html', 'precedence.css', 'precedence.js', 'precedence-core.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('no PaymentRequest anywhere', !/PaymentRequest/.test(all));
  check('no external requests (no CDNs, no packages)', !/(src|href)="(https?:)?\/\//.test(all) && !/fetch\(|import\s.*from\s+['"]http/.test(all));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('the page has the toys: template, popover, dialog, invoker commands, live region',
    /<template id="guest-tpl">/.test(html) && /popover="manual"/.test(html) && /<dialog id="objection"/.test(html)
    && /command="show-modal" commandfor="objection"/.test(html) && /command="close" commandfor="objection" value="sustained"/.test(html)
    && /command="--chaos"/.test(html) && /role="log" aria-live="polite"/.test(html));
  const js = fs.readFileSync(path.join(ROOT, 'precedence.js'), 'utf8');
  check('the hall uses before(), after() and replaceWith()', /\.before\(a\)/.test(js) && /\.after\(a\)/.test(js) && /\.replaceWith\(/.test(js));
  check('the hall has fallbacks for invokers, popovers and showModal', /if \(!hasCommands\)/.test(js) && /no-popover/.test(js) && /setAttribute\('open'/.test(js));
}

console.log(`\n${pass} in order, ${fail} out of order\n`);
process.exit(fail ? 1 : 0);
