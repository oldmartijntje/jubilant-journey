// The Royal Tapestry Works: the loom room. Hires the weaver-moths, hands each a strip of the tapestry
// (an OffscreenCanvas, if the browser allows), and keeps the shuttle flying on the main thread to prove it is free.
(() => {
  'use strict';
  const W = window.Weave;
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const WIDTH = 960, HEIGHT = 640;
  const log = [];
  const say = s => { log.push(s); $('#log').textContent = log.slice(-6).join('\n'); };

  /* ------------------------------------------------------------- what this browser allows */
  const caps = {
    workers: typeof Worker === 'function',
    transfer: typeof HTMLCanvasElement === 'function' && typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
      && typeof OffscreenCanvas === 'function',
  };
  let mode = !caps.workers ? 'main-thread' : caps.transfer ? 'offscreen' : 'courier';
  const wanted = Number(qs.get('weavers')) || navigator.hardwareConcurrency || 4;

  const state = {
    kind: 'mandelbrot', view: {...W.HOME.mandelbrot}, palette: 'royal',
    seed: [-0.8, 0.156], target: [-0.8, 0.156], wovenSeed: null, follow: true,
    gen: 0, woven: 0, t0: 0, lastMs: 0, iterOverride: Number(qs.get('iter')) || 0, maxIter: 0,
  };
  const results = [];
  let weavers = [], strips = [], ctxs = [];

  /* ------------------------------------------------------------- hiring the weavers */
  const workerSource = `'use strict';\n(${weaverSpirit})(self, (${WeaveLib})());\n`;
  function hireWorker() {
    const url = URL.createObjectURL(new Blob([workerSource], {type: 'text/javascript'}));
    const w = new Worker(url, {name: 'weaver'});
    w.onmessage = ev => receive(ev.data);
    w.onerror = ev => { say(`a weaver fell ill: ${ev.message ?? 'unknown'}`); ev.preventDefault?.(); };
    return w;
  }
  // The lone weaver of the main thread: the very same spirit, talking through a stand-in instead of a Worker.
  function hireLocal() {
    const scope = {postMessage: m => queueMicrotask(() => receive(m)), onmessage: null};
    weaverSpirit(scope, W);
    return {postMessage: m => setTimeout(() => scope.onmessage({data: m}), 0), terminate() {}};
  }

  function setUp() {
    let n = mode === 'main-thread' ? 1 : Math.max(2, Math.min(W.MAX_WEAVERS, wanted | 0));
    if (mode !== 'main-thread') {
      try {
        for (let i = 0; i < n; i++) weavers.push(hireWorker());
      } catch (e) {
        say(`the Workers would not come (${e.message}); the main hall it is`);
        weavers.forEach(w => w.terminate());
        weavers = []; mode = 'main-thread'; n = 1;
      }
    }
    if (mode === 'main-thread') weavers = [hireLocal()];
    strips = W.splitStrips(HEIGHT, mode === 'main-thread' ? 4 : n);

    const frame = $('#tapestry');
    for (const s of strips) {
      const who = mode === 'main-thread' ? W.WEAVERS[0] : W.WEAVERS[s.index];
      const wrap = document.createElement('div');
      wrap.className = 'strip';
      wrap.dataset.strip = s.index;
      const c = document.createElement('canvas');
      c.width = WIDTH; c.height = s.y1 - s.y0;
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = who.name.replace('Weaver ', '');
      wrap.append(c, tag);
      frame.append(wrap);
      if (mode === 'offscreen') {
        const off = c.transferControlToOffscreen();
        weavers[s.index].postMessage({type: 'canvas', strip: s.index, canvas: off}, [off]);
      } else {
        ctxs[s.index] = c.getContext('2d');
      }
      results[s.index] = {strip: s.index, weaver: who.name, y0: s.y0, y1: s.y1, done: 0, of: s.y1 - s.y0, ms: null, stats: null};
    }
    buildRoster();
    document.documentElement.dataset.mode = mode;
    const notice = $('#notice');
    if (mode === 'courier') {
      notice.hidden = false;
      notice.textContent = 'This loom cannot hand over its canvas (no transferControlToOffscreen). The weavers weave in their own rooms '
        + 'and send each finished row home by courier, as transferable ArrayBuffers, and the page sews them on.';
    } else if (mode === 'main-thread') {
      notice.hidden = false;
      notice.textContent = 'The Works regrets: this browser has no Web Workers. Weaver Agatha must weave every strip herself, on the '
        + 'main thread, a few rows at a time. She is very sorry for the wait, and pauses between rows so the shuttle can still fly.';
    }
    say(`${mode}: ${weavers.length} weaver${weavers.length > 1 ? 's' : ''}, ${strips.length} strips, ${WIDTH}x${HEIGHT}`);
  }

  /* ------------------------------------------------------------- the roster (who wove what) */
  function buildRoster() {
    const body = $('#roster tbody');
    body.textContent = '';
    for (const r of results) {
      const who = W.WEAVERS.find(w => w.name === r.weaver);
      const tr = document.createElement('tr');
      tr.dataset.strip = r.strip;
      tr.innerHTML = `<td class="who"><b></b><small></small></td><td class="rows"></td>
        <td><div class="bar"><i></i></div></td><td class="ms"></td><td class="remark"></td>`;
      tr.querySelector('b').textContent = r.weaver;
      tr.querySelector('small').textContent = who.note;
      tr.querySelector('.rows').textContent = `rows ${r.y0}–${r.y1 - 1}`;
      body.append(tr);
    }
  }
  function paintRow(r) {
    const tr = $(`#roster tr[data-strip="${r.strip}"]`);
    tr.querySelector('.bar i').style.width = `${(100 * r.done / r.of).toFixed(1)}%`;
    tr.querySelector('.ms').textContent = r.ms == null ? (r.done ? 'weaving…' : 'waiting') : `${r.ms.toFixed(0)} ms`;
    tr.classList.toggle('finished', r.ms != null);
    let remark = '';
    if (r.stats) {
      remark = r.stats.dropped ? `dropped ${r.stats.dropped} stitch${r.stats.dropped > 1 ? 'es' : ''}` : '';
      if (r.stats.knots) remark += `${remark ? ', ' : ''}${r.stats.knots} knot${r.stats.knots > 1 ? 's' : ''}`;
    }
    tr.querySelector('.remark').textContent = remark;
  }

  /* ------------------------------------------------------------- weaving */
  function weave() {
    const gen = ++state.gen;
    state.maxIter = state.iterOverride || W.iterationsFor(state.view, state.kind, state.kind === 'julia' ? 180 : 260);
    state.t0 = performance.now();
    state.wovenSeed = state.seed.slice();
    const base = {kind: state.kind, view: {...state.view}, width: WIDTH, height: HEIGHT, maxIter: state.maxIter,
      seed: state.seed.slice(), palette: state.palette, cell: 4};
    for (const r of results) { r.done = 0; r.ms = null; r.stats = null; paintRow(r); }
    const job = s => ({...base, strip: s.index, y0: s.y0, y1: s.y1, drops: results[s.index].weaver === 'Weaver Bloop'});
    if (mode === 'main-thread') weavers[0].postMessage({type: 'weave', gen, jobs: strips.map(job), chunkRows: 4});
    else strips.forEach(s => weavers[s.index].postMessage({type: 'weave', gen, jobs: [job(s)], chunkRows: 16}));
    document.documentElement.dataset.weaving = 'yes';
    $('#status').textContent = `Weaving… (${state.maxIter} passes of the shuttle per stitch, at most)`;
    describe();
  }

  const pending = new Map();
  let inspectId = 0;
  function receive(m) {
    if (m.type === 'inspected') { pending.get(m.id)?.(m); pending.delete(m.id); return; }
    if (m.gen !== state.gen) return;              // an abandoned commission
    const r = results[m.strip];
    if (m.type === 'rows') {
      ctxs[m.strip].putImageData(new ImageData(new Uint8ClampedArray(m.buffer), m.width, m.rows), 0, m.yOff);
      r.done = m.done;
    } else if (m.type === 'progress') {
      r.done = m.done;
    } else if (m.type === 'done') {
      r.done = r.of; r.ms = m.ms; r.stats = m.stats;
      if (results.every(x => x.ms != null)) finished();
    }
    paintRow(r);
  }
  function finished() {
    state.woven = state.gen;
    state.lastMs = performance.now() - state.t0;
    document.documentElement.dataset.weaving = 'no';
    document.documentElement.dataset.woven = String(state.gen);
    const dropped = results.reduce((a, r) => a + r.stats.dropped, 0);
    const people = mode === 'main-thread' ? 'Weaver Agatha, alone, on the main thread' : `${weavers.length} weaver-moths`;
    $('#status').textContent = `Woven in ${state.lastMs.toFixed(0)} ms by ${people}.${dropped ? ` Bloop dropped ${dropped} stitches.` : ''}`;
  }

  /* ------------------------------------------------------------- inspecting the cloth (for the curious and the tests) */
  function inspect() {
    return Promise.all(strips.map(s => {
      if (mode === 'offscreen') {
        return new Promise(res => { const id = ++inspectId; pending.set(id, res); weavers[s.index].postMessage({type: 'inspect', id, strip: s.index}); });
      }
      const c = ctxs[s.index].canvas, data = ctxs[s.index].getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      const colours = new Set();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 255) opaque++;
        if (i % 64 === 0) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      }
      return {strip: s.index, opaque, total: c.width * c.height, colours: colours.size, print: W.fingerprint(data)};
    }));
  }

  /* ------------------------------------------------------------- the controls */
  function describe() {
    const v = state.view, zoom = W.HOME[state.kind].span / v.span;
    $('#where').textContent = `${state.kind === 'julia' ? 'Julia' : 'Mandelbrot'} at ${v.cx.toFixed(6)} ${v.cy < 0 ? '−' : '+'} ${Math.abs(v.cy).toFixed(6)}i, `
      + `detail ×${zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)}`;
    $('#seed').textContent = `c = ${state.seed[0].toFixed(3)} ${state.seed[1] < 0 ? '−' : '+'} ${Math.abs(state.seed[1]).toFixed(3)}i`;
    $('#seed-row').hidden = state.kind !== 'julia';
  }
  function tapestryXY(ev) {
    const r = $('#tapestry').getBoundingClientRect();
    return [(ev.clientX - r.left) / r.width * WIDTH, (ev.clientY - r.top) / r.height * HEIGHT, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
  }
  function zoomPx(px, py, factor) {
    state.view = W.zoomAt(state.view, WIDTH, HEIGHT, px, py, factor);
    say(factor >= 1 ? `commissioned a detail ×${factor} at (${px | 0}, ${py | 0})` : `unpicked ×${Math.round(1 / factor)} around (${px | 0}, ${py | 0})`);
    weave();
  }
  function setKind(kind) {
    if (kind === state.kind) return;
    state.kind = kind;
    state.view = {...W.HOME[kind]};
    document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
    weave();
  }
  function setPalette(key) {
    state.palette = key;
    document.querySelectorAll('[data-palette]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.palette === key)));
    document.documentElement.dataset.palette = key;
    weave();
  }
  function home() { state.view = {...W.HOME[state.kind]}; weave(); }

  $('#tapestry').addEventListener('click', ev => {
    const [px, py] = tapestryXY(ev);
    zoomPx(px, py, ev.shiftKey || ev.altKey ? 1 / 3 : 3);
  });
  $('#tapestry').addEventListener('contextmenu', ev => { ev.preventDefault(); const [px, py] = tapestryXY(ev); zoomPx(px, py, 1 / 3); });
  $('#tapestry').addEventListener('pointermove', ev => {
    if (state.kind !== 'julia' || !state.follow) return;
    const [, , u, v] = tapestryXY(ev);
    state.target = W.seedFromPointer(u, v, HEIGHT / WIDTH);
  });
  document.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));
  document.querySelectorAll('[data-palette]').forEach(b => b.addEventListener('click', () => setPalette(b.dataset.palette)));
  $('#home').addEventListener('click', home);
  $('#unpick').addEventListener('click', () => zoomPx(WIDTH / 2, HEIGHT / 2, 1 / 3));
  $('#follow').addEventListener('change', ev => { state.follow = ev.target.checked; });
  document.addEventListener('keydown', ev => {
    if (ev.target.closest?.('input, select, textarea')) return;
    if (ev.key === '+' || ev.key === '=') zoomPx(WIDTH / 2, HEIGHT / 2, 3);
    else if (ev.key === '-') zoomPx(WIDTH / 2, HEIGHT / 2, 1 / 3);
  });

  /* ------------------------------------------------------------- the shuttle (proof that the main thread is free) */
  const ticks = [];
  setInterval(() => { ticks.push(performance.now()); if (ticks.length > 2000) ticks.splice(0, 1000); }, 20);
  const shuttle = {x: 0, passes: 0, frames: 0, dir: 1};
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function fly(t) {
    shuttle.frames++;
    const phase = (t / 1400) % 2, x = phase < 1 ? phase : 2 - phase;
    const dir = phase < 1 ? 1 : -1;
    if (dir !== shuttle.dir) { shuttle.passes++; shuttle.dir = dir; $('#passes').textContent = shuttle.passes; }
    shuttle.x = x;
    const track = $('#track');
    const travel = track.clientWidth - 64;
    $('#shuttle').style.transform = `translateX(${(still.matches ? 0.5 : x) * travel}px) scaleX(${dir})`;
    $('#thread').style.width = `${x * travel + 32}px`;
    // The Julia seed drifts towards the pointer, and the weavers are re-commissioned whenever they are idle.
    if (state.kind === 'julia' && state.follow) {
      state.seed = W.ease(state.seed, state.target, 0.08);
      const ws = state.wovenSeed ?? [NaN, NaN];
      if (state.woven === state.gen && Math.hypot(ws[0] - state.seed[0], ws[1] - state.seed[1]) > 0.002) weave();
      else describe();
    }
    requestAnimationFrame(fly);
  }

  setUp();
  window.loom = {state, results, get mode() { return mode; }, strips, log, ticks, shuttle, WIDTH, HEIGHT,
    weave, inspect, zoomPx, setKind, setPalette, home, weaverCount: () => weavers.length};
  requestAnimationFrame(fly);
  weave();
  document.documentElement.dataset.ready = 'yes';
})();
