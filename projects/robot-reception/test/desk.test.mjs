// The reception desk's brain under Node: no browser, no robots, no bell.
// node projects/robot-reception/test/desk.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const RD = require('../reception-desk.js');

let n = 0, failed = 0;
async function t(name, fn) {
  n++;
  try { await fn(); console.log('  bonk  ' + name); }
  catch (e) { failed++; console.log('  FIZZ  ' + name + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const call = (desk, name, input) => RD.callTool(desk, name, input, 'pretend');

console.log('The Robot Reception Desk, brain only (Node ' + process.version + ')');

await t('eight tools, including the five from the brief', () => {
  const names = RD.TOOLS.map(x => x.name);
  for (const want of ['feed_bloop', 'ask_gerald', 'ring_porch_bell', 'request_tour', 'file_complaint']) assert.ok(names.includes(want), want);
  assert.equal(names.length, 8);
  assert.equal(new Set(names).size, 8, 'names are unique');
});
await t('every tool becomes a valid WebMCP descriptor', () => {
  for (const tool of RD.TOOLS) assert.ok(RD.isValidToolDescriptor(RD.toWebMCPTool(tool, () => ({}))), tool.name);
});
await t('the descriptor checker rejects nonsense', () => {
  const good = RD.toWebMCPTool(RD.TOOLS[0], () => ({}));
  assert.ok(!RD.isValidToolDescriptor({ ...good, name: 'Feed Bloop!' }));
  assert.ok(!RD.isValidToolDescriptor({ ...good, execute: 'yes' }));
  assert.ok(!RD.isValidToolDescriptor({ ...good, inputSchema: { type: 'object', properties: {}, required: ['snack'] } }));
  assert.ok(!RD.isValidToolDescriptor(null));
});
await t('Bloop eats semicolons and counts them', () => {
  const d = RD.createDesk();
  const e = call(d, 'feed_bloop', { snack: ';;;' });
  assert.ok(e.ok); assert.match(e.reply, /eats 3 semicolons/);
  assert.equal(d.semicolonsEaten, 3); assert.equal(d.bloop.mood, 'delighted');
  call(d, 'feed_bloop', { snack: 'a semicolon sandwich' });
  assert.equal(d.semicolonsEaten, 4);
});
await t('Greek question marks count as semicolons (Bloop is not fooled by Unicode)', () => {
  assert.equal(RD.bloopTaste(';;').eaten, 2);
});
await t('Bloop refuses kale, in any case', () => {
  for (const s of ['kale', 'KALE;;;', 'a nice Kale smoothie']) {
    const r = RD.bloopTaste(s); assert.equal(r.mood, 'refusing', s); assert.equal(r.eaten, 0);
  }
});
await t('other snacks: brackets are chewy, bread goes to Gerald, the rest is sniffed', () => {
  assert.equal(RD.bloopTaste('{}').mood, 'curious');
  assert.match(RD.bloopTaste('bread').text, /Gerald/);
  assert.equal(RD.bloopTaste('a sock').mood, 'sniffing');
});
await t('Gerald always honks', () => {
  for (const q of ['What is the meaning of life?', 'hi', 'Is the swan nice?', 'Do you like bread?', 'x'.repeat(200)]) assert.match(RD.geraldAnswer(q), /HO+NK/, q);
});
await t('Gerald does not speak of the swan', () => assert.match(RD.geraldAnswer('tell me about the swan'), /does not speak of the swan/));
await t('the porch bell rings every chime, and refuses made-up ones', () => {
  const d = RD.createDesk();
  for (const c of RD.CHIMES) { const e = call(d, 'ring_porch_bell', { chime: c }); assert.ok(e.ok, c); assert.equal(e.bell, c); }
  const bad = call(d, 'ring_porch_bell', { chime: 'air horn' });
  assert.equal(bad.ok, false); assert.match(bad.reply, /must be one of/);
});
await t('tours: every wing but the basement', () => {
  const d = RD.createDesk();
  for (const w of RD.WINGS.filter(w => w !== 'basement')) assert.ok(call(d, 'request_tour', { wing: w }).ok, w);
  const b = call(d, 'request_tour', { wing: 'basement' });
  assert.equal(b.ok, false); assert.match(b.reply, /closed/);
});
await t('Sir Bartholomew stamps complaints with numbered references', () => {
  const d = RD.createDesk();
  const a = call(d, 'file_complaint', { text: 'The lamp is too bright' });
  const b = call(d, 'file_complaint', { text: 'There was kale in the gift shop' });
  assert.match(a.stamp, /^SBW-0001: /); assert.match(b.stamp, /^SBW-0002: UPHELD/);
  assert.match(a.reply, /Sir Bartholomew Wigglesworth III/);
  assert.equal(d.complaints, 2);
});
await t('an empty (whitespace) complaint is refused', () => assert.equal(call(RD.createDesk(), 'file_complaint', { text: '   ' }).ok, false));
await t('the guest book remembers robots and who brought them', () => {
  const d = RD.createDesk();
  RD.callTool(d, 'sign_guest_book', { name: 'Unit 7', from: 'the cloud' }, 'webmcp');
  call(d, 'sign_guest_book', { name: 'Definitely A Robot' });
  assert.deepEqual(d.guests.map(g => [g.name, g.via]), [['Unit 7', 'webmcp'], ['Definitely A Robot', 'pretend']]);
  assert.equal(d.guests[1].from, 'somewhere in the cloud');
});
await t('bonk_lamp: integers 1 to 5 only (strings of digits are forgiven)', () => {
  const d = RD.createDesk();
  assert.equal(call(d, 'bonk_lamp', { times: 3 }).reply.split('BONK').length - 1, 3);
  assert.ok(call(d, 'bonk_lamp', { times: '2' }).ok);
  for (const bad of [0, 6, 2.5, 'lots']) assert.equal(call(d, 'bonk_lamp', { times: bad }).ok, false, String(bad));
  assert.equal(d.bonks, 5);
});
await t('read_visitor_log reads back the log', () => {
  const d = RD.createDesk();
  assert.match(call(d, 'read_visitor_log', {}).reply, /empty/);
  call(d, 'ask_gerald', { question: 'why' });
  assert.match(call(d, 'read_visitor_log', { last: 1 }).reply, /^#2 ask_gerald \(pretend\): HO+NK/);
});
await t('missing, wrong-typed, too long and unknown tools are refused politely and logged', () => {
  const d = RD.createDesk();
  assert.match(call(d, 'feed_bloop', {}).reply, /Missing "snack"/);
  assert.match(call(d, 'feed_bloop', { snack: 42 }).reply, /must be a string/);
  assert.match(call(d, 'feed_bloop', { snack: ';'.repeat(201) }).reply, /too long/);
  assert.match(call(d, 'launch_rockets', {}).reply, /no tool called/);
  assert.match(call(d, 'ask_gerald', 'honk').reply, /must be an object/);
  assert.equal(d.log.length, 5); assert.ok(d.log.every(e => !e.ok));
});
await t('unknown keys are ignored, not stored', () => {
  const e = call(RD.createDesk(), 'ask_gerald', { question: 'hi', __proto__x: 'evil', extra: 1 });
  assert.ok(e.ok); assert.deepEqual(Object.keys(e.input), ['question']);
});
await t('execute() returns MCP-style text content, isError on refusal', async () => {
  const d = RD.createDesk();
  const tool = RD.toWebMCPTool(RD.TOOLS.find(x => x.name === 'feed_bloop'), (name, input) => RD.callTool(d, name, input, 'webmcp'));
  const good = await tool.execute({ snack: ';' });
  assert.equal(good.content[0].type, 'text'); assert.match(good.content[0].text, /semicolon/); assert.equal(good.isError, undefined);
  const bad = await tool.execute({ snack: 'kale' });
  assert.ok(!bad.isError, 'refusing kale is a valid answer, not an error');
  const worse = await tool.execute({});
  assert.equal(worse.isError, true); assert.match(worse.content[0].text, /^Refused:/);
  assert.equal(d.log[0].via, 'webmcp');
});
await t('findModelContext checks document first, then navigator, else null', () => {
  assert.equal(RD.findModelContext({ navigator: {}, document: {} }), null);
  assert.equal(RD.findModelContext({ navigator: { modelContext: {} }, document: {} }).where, 'navigator.modelContext');
  assert.equal(RD.findModelContext({ navigator: { modelContext: {} }, document: { modelContext: {} } }).where, 'document.modelContext');
  assert.equal(RD.findModelContext(null), null);
});
await t('registerAll uses registerTool with the abort signal, one tool at a time', async () => {
  const got = []; const ac = new AbortController();
  const r = await RD.registerAll({ registerTool: async (tool, opts) => { got.push([tool.name, opts.signal === ac.signal]); } }, [{ name: 'a' }, { name: 'b' }], ac.signal);
  assert.deepEqual(got, [['a', true], ['b', true]]); assert.equal(r.how, 'registerTool'); assert.equal(r.registered, 2);
});
await t('registerAll survives a tool being refused at the door', async () => {
  const r = await RD.registerAll({ registerTool: async t => { if (t.name === 'b') throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } }, [{ name: 'a' }, { name: 'b' }]);
  assert.equal(r.registered, 1); assert.deepEqual(r.failed, ['b (NotAllowedError)']);
});
await t('registerAll falls back to provideContext({ tools }) (the older shape)', async () => {
  let seen; const r = await RD.registerAll({ provideContext: c => { seen = c; } }, [{ name: 'a' }]);
  assert.equal(r.how, 'provideContext'); assert.deepEqual(seen.tools.map(x => x.name), ['a']);
});
await t('bell recipes: quiet partials for every chime, triple ding strikes thrice', () => {
  for (const c of RD.CHIMES) { const p = RD.bellPartials(c); assert.ok(p.length >= 3); assert.ok(p.every(x => x.freq > 0 && x.amp <= 1 && x.decay > 0)); }
  assert.equal(new Set(RD.bellPartials('triple ding').map(p => p.at)).size, 3);
});

console.log((failed ? 'FIZZ: ' + failed + ' of ' : 'BONK: all ') + n + ' desk checks' + (failed ? ' failed' : ' passed'));
process.exit(failed ? 1 : 0);
