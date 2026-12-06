// The Royal Stained-Glass Window: the page. WebGL if the browser will glaze, Canvas 2D if not.
(function () {
  'use strict';
  const G = window.Glass;
  const $ = s => document.querySelector(s);
  const canvas = $('#window');
  const params = new URLSearchParams(location.search);

  const state = {
    hour: G.clockHour(),
    follow: true,                    // follow the real local clock until the slider is touched
    selected: -1,                    // panel index whose legend is open
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    start: performance.now(),
    renderer: 'none',
    log: [],
  };
  if (params.has('hour')) { state.hour = Math.min(24, Math.max(0, Number(params.get('hour')) || 0)); state.follow = false; }

  /* ---------------------------------------------------------------- sizing */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }
    return false;
  }
  // CSS coordinates (relative to the viewport) to device pixels with y UP, like gl_FragCoord.
  function cssToFrag(cx, cy) {
    const r = canvas.getBoundingClientRect();
    const fx = (cx - r.left) / r.width * canvas.width, fyDown = (cy - r.top) / r.height * canvas.height;
    return [fx, canvas.height - fyDown];
  }
  function fragToCss(fx, fy) {
    const r = canvas.getBoundingClientRect();
    return [r.left + fx / canvas.width * r.width, r.top + (canvas.height - fy) / canvas.height * r.height];
  }

  /* ---------------------------------------------------------------- WebGL */
  let gl = null, prog = null, U = {};

  function compile(type, src, name) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS);
    const info = (gl.getShaderInfoLog(sh) || '').trim();
    state.log.push(`${name}: ${ok ? 'compiled' : 'FAILED'}${info ? ' - ' + info : ' (no complaints)'}`);
    if (!ok) throw new Error(`${name} did not compile: ${info}`);
    return sh;
  }

  function initGL() {
    const opts = {antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power'};
    let kind = 'webgl2';
    gl = params.get('glazier') === 'regrets' ? null : canvas.getContext('webgl2', opts);
    if (!gl && params.get('glazier') !== 'regrets') { kind = 'webgl'; gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts); }
    if (!gl) { state.log.push('No WebGL context was offered.'); return false; }
    try {
      const S = window.GLAZIER_SHADERS;
      const vs = compile(gl.VERTEX_SHADER, S.vert, 'window.vert');
      const fs = compile(gl.FRAGMENT_SHADER, S.frag, 'window.frag');
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.bindAttribLocation(prog, 0, 'a_corner');
      gl.linkProgram(prog);
      const linked = gl.getProgramParameter(prog, gl.LINK_STATUS);
      const info = (gl.getProgramInfoLog(prog) || '').trim();
      state.log.push(`program: ${linked ? 'linked' : 'FAILED to link'}${info ? ' - ' + info : ' (no complaints)'}`);
      if (!linked) throw new Error('the program did not link: ' + info);
      state.linked = true;
    } catch (e) {
      console.error('The glazier regrets:', e.message);
      gl = null;
      return false;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['u_resolution', 'u_time', 'u_hour', 'u_motion', 'u_selected', 'u_debug']) U[n] = gl.getUniformLocation(prog, n);
    state.renderer = kind;
    return true;
  }

  function drawGL(debug = false) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.u_resolution, canvas.width, canvas.height);
    gl.uniform1f(U.u_time, state.motion ? (performance.now() - state.start) / 1000 : 0);
    gl.uniform1f(U.u_hour, state.hour);
    gl.uniform1f(U.u_motion, state.motion ? 1 : 0);
    gl.uniform1f(U.u_selected, state.selected);
    gl.uniform1f(U.u_debug, debug ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------------------------------------------------------------- Canvas 2D: the glazier regrets */
  let ctx2d = null;
  const FALLBACK_TINT = ['#3a2a8c', '#e8a020', '#1f8a45', '#2a2470', '#78b4f0', '#7a2a9c'];
  const FALLBACK_SIGN = ['♛', ';', 'III', '☀', 'HONK', '⃠'];

  function draw2D() {
    const c = ctx2d, w = canvas.width, h = canvas.height;
    const day = G.daylight(state.hour), sun = G.sunColour(state.hour);
    const toPx = (x, y) => { const [fx, fy] = G.fromWindow(x, y, w, h); return [fx, h - fy]; };
    const unit = toPx(1, 0)[0] - toPx(0, 0)[0];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#2b2622'; c.fillRect(0, 0, w, h);
    // The opening: the rectangle and the pointed arch, as paths.
    const opening = new Path2D();
    const [lx, by] = toPx(-1, -1.4), [rx] = toPx(1, -1.4), [, sy] = toPx(0, 0.5);
    const [cxL, cy] = toPx(-0.5, 0.5), [cxR] = toPx(0.5, 0.5), [ax, ay] = toPx(0, 1.914);
    const ang = Math.asin(1.414 / 1.5);
    opening.moveTo(lx, by); opening.lineTo(lx, sy);
    opening.arc(cxR, cy, 1.5 * unit, Math.PI, Math.PI + ang, false);
    opening.lineTo(ax, ay);
    opening.arc(cxL, cy, 1.5 * unit, -ang, 0, false);
    opening.lineTo(rx, by); opening.closePath();
    c.lineWidth = 0.14 * unit; c.strokeStyle = '#6b6158'; c.stroke(opening);
    c.save(); c.clip(opening);
    c.fillStyle = '#8aa6c8'; c.fillRect(0, 0, w, h);
    // Diamond quarries, in the old manner.
    c.strokeStyle = '#111'; c.lineWidth = Math.max(1, 0.02 * unit);
    for (let k = -30; k <= 30; k++) {
      const [x0, y0] = toPx(k * 0.25 - 3, -2), [x1, y1] = toPx(k * 0.25 + 3, 4);
      const [x2, y2] = toPx(k * 0.25 + 3, -2), [x3, y3] = toPx(k * 0.25 - 3, 4);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.moveTo(x2, y2); c.lineTo(x3, y3); c.stroke();
    }
    G.PANELS.forEach((P, i) => {
      const [px, py] = toPx(P.x, P.y);
      c.beginPath(); c.arc(px, py, P.r * unit, 0, 2 * Math.PI);
      c.fillStyle = i === state.selected ? '#fff3a0' : '#d6a62a'; c.fill();
      c.lineWidth = Math.max(1.5, 0.025 * unit); c.stroke();
      c.beginPath(); c.arc(px, py, (P.r - G.BAND) * unit, 0, 2 * Math.PI);
      c.fillStyle = FALLBACK_TINT[i]; c.fill(); c.stroke();
      c.fillStyle = '#f6ecd0'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `${Math.round((P.r - G.BAND) * unit * (FALLBACK_SIGN[i].length > 2 ? 0.45 : 0.9))}px Georgia, serif`;
      c.fillText(FALLBACK_SIGN[i], px, py);
    });
    // The light of the hour, laid over everything as one wash.
    c.globalCompositeOperation = 'multiply';
    const lit = sun.map(v => Math.round(255 * Math.min(1, v * (0.25 + 0.8 * day) * day + (1 - day) * 0.25)));
    if (day < 0.5) { lit[2] = Math.max(lit[2], Math.round(150 * (1 - day))); }
    c.fillStyle = `rgb(${lit.join(',')})`; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  /* ---------------------------------------------------------------- rendering */
  function render() {
    resize();
    if (gl) drawGL(); else if (ctx2d) draw2D();
  }
  let rafOn = false;
  function frame() {
    if (state.follow) state.hour = G.clockHour();
    render();
    if (state.motion && gl && !gl.isContextLost()) requestAnimationFrame(frame); else rafOn = false;
  }
  function kick() { if (!rafOn && state.motion && gl) { rafOn = true; requestAnimationFrame(frame); } else render(); }

  /* ---------------------------------------------------------------- the controls */
  const slider = $('#hour'), hourOut = $('#hour-out'), lightOut = $('#light-out'), followBtn = $('#follow');
  function syncControls() {
    slider.value = String(Math.round(state.hour * 4) / 4);
    hourOut.textContent = G.formatHour(state.hour) + (state.follow ? ' (the real time)' : '');
    lightOut.textContent = G.lightName(state.hour);
    followBtn.disabled = state.follow;
    document.documentElement.dataset.hour = state.hour.toFixed(2);
  }
  slider.addEventListener('input', () => { state.follow = false; state.hour = Number(slider.value); syncControls(); kick(); });
  followBtn.addEventListener('click', () => { state.follow = true; state.hour = G.clockHour(); syncControls(); kick(); });
  setInterval(() => { if (state.follow) { state.hour = G.clockHour(); syncControls(); if (!state.motion || !gl) render(); } }, 30000);

  const legend = $('#legend');
  function showLegend(code) {
    const info = G.describe(code);
    state.selected = code >= 2 ? code - 2 : -1;
    $('#legend-title').textContent = info.name;
    $('#legend-text').textContent = info.legend;
    legend.dataset.key = info.key;
    legend.hidden = false;
    document.querySelectorAll('#panels button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.panel) === state.selected)));
    kick();
  }
  function hideLegend() {
    legend.hidden = true; state.selected = -1; delete legend.dataset.key;
    document.querySelectorAll('#panels button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    kick();
  }
  canvas.addEventListener('click', ev => {
    const [fx, fy] = cssToFrag(ev.clientX, ev.clientY);
    const [x, y] = G.toWindow(fx, fy, canvas.width, canvas.height);
    showLegend(G.regionAt(x, y));
  });
  $('#legend-close').addEventListener('click', hideLegend);
  addEventListener('keydown', ev => { if (ev.key === 'Escape' && !legend.hidden) hideLegend(); });
  const list = $('#panels');
  G.PANELS.forEach((P, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.panel = String(i); b.textContent = P.name; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => showLegend(i + 2));
    const li = document.createElement('li'); li.append(b); list.append(li);
  });

  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', () => { state.motion = !mq.matches; document.documentElement.dataset.motion = state.motion ? 'drifting' : 'still'; kick(); });
  addEventListener('resize', () => render());

  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); state.log.push('context lost; awaiting the glazier'); });
  canvas.addEventListener('webglcontextrestored', () => { state.log.length = 0; initGL(); kick(); });

  /* ---------------------------------------------------------------- start */
  if (!initGL()) {
    ctx2d = canvas.getContext('2d');
    state.renderer = 'canvas2d';
    $('#regrets').hidden = false;
  }
  $('#log').textContent = state.log.join('\n');
  $('#renderer').textContent = {webgl2: 'WebGL 2', webgl: 'WebGL 1', canvas2d: 'Canvas 2D (the glazier regrets)'}[state.renderer];
  document.documentElement.dataset.renderer = state.renderer;
  document.documentElement.dataset.motion = state.motion ? 'drifting' : 'still';
  syncControls();
  render();
  kick();

  /* ---------------------------------------------------------------- for the curious, and for the tests */
  window.glazier = {
    state, get log() { return state.log.slice(); },
    setHour(h) { state.follow = false; state.hour = h; syncControls(); render(); },
    // The colour at a CSS point, freshly rendered: [r, g, b] in 0..255.
    pixel(cx, cy) {
      render();
      const [fx, fy] = cssToFrag(cx, cy);
      const x = Math.floor(fx), y = Math.floor(fy);
      if (gl) { const out = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); return [...out.slice(0, 3)]; }
      return [...ctx2d.getImageData(x, canvas.height - 1 - y, 1, 1).data.slice(0, 3)];
    },
    // Where a point in window space appears on screen, in CSS pixels.
    screenOf(x, y) { const [fx, fy] = G.fromWindow(x, y, canvas.width, canvas.height); return fragToCss(fx, fy); },
    // Render the shader's region codes and compare them with Glass.regionAt on an n-by-n grid.
    audit(n = 60) {
      if (!gl) return null;
      resize(); drawGL(true);
      const w = canvas.width, h = canvas.height, px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const s = Math.max(3.9 / h, 2.6 / w);
      let checked = 0, skipped = 0; const wrong = [], seen = new Set();
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const X = Math.floor((i + 0.5) / n * w), Y = Math.floor((j + 0.5) / n * h);
        const [x, y] = G.toWindow(X + 0.5, Y + 0.5, w, h);
        if (G.boundaryDistance(x, y) < 2 * s) { skipped++; continue; }
        const gpu = Math.round(px[(Y * w + X) * 4] / 32), js = G.regionAt(x, y);
        checked++; seen.add(js);
        if (gpu !== js) wrong.push({X, Y, gpu, js});
      }
      render();
      return {checked, skipped, wrong: wrong.slice(0, 10), mismatches: wrong.length, regions: [...seen].sort((a, b) => a - b)};
    },
  };
  document.documentElement.dataset.ready = 'yes';
})();
