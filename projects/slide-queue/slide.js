// The Long Queue for the Short Slide: the page side. The queue itself is run by queue.wasm
// (from queue.wat); this file only fetches it, asks it what happened, and shows what it says.
// Every word this file puts on the page sits in WORDS below, and a test reads them for syllables.
(function () {
  'use strict';
  // words:start
  var WORDS = {
    times: ['Morn', 'Noon', 'Dusk', 'Night', 'Dawn'],
    then: ', then ',
    more: ', and ',
    moreEnd: ' more',
    noOne: 'no one',
    you: 'you',
    shut: 'The slide is shut: this page could not fetch its code. Please serve it from a web host.',
    wait: 'Wait',
    pass: 'Let time pass',
    stop: 'Stop time',
    done: 'You may queue once more, if you like.'
  };
  // words:end

  var $ = function (id) { return document.getElementById(id); };
  var SVG = 'http://www.w3.org/2000/svg';
  var ex = null, timer = null;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function read(n) { return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, 0, n)); }
  function num(n) { return read(ex.say(n)); }

  function seed() {
    var m = /[?&]seed=(\d+)/.exec(location.search);
    if (m) return Number(m[1]) >>> 0;
    var a = new Uint32Array(1);
    (window.crypto || { getRandomValues: function (x) { x[0] = Date.now(); } }).getRandomValues(a);
    return a[0] >>> 0;
  }

  // the line of folk, drawn as small shapes from the foot of the steps back to the left
  function drawLine() {
    var g = $('line'), ahead = ex.ahead(), show = Math.min(ahead, 44), phase = ex.phase();
    while (g.firstChild) g.removeChild(g.firstChild);
    for (var i = 0; i <= show; i++) {
      var you = i === show;
      if (you && phase > 0) break;
      var x = 455 - i * 10;
      var p = document.createElementNS(SVG, 'g');
      p.setAttribute('class', you ? 'you' : 'kid');
      p.setAttribute('transform', 'translate(' + x + ' 190)');
      var head = document.createElementNS(SVG, 'circle');
      head.setAttribute('cx', '0'); head.setAttribute('cy', '-17'); head.setAttribute('r', '4');
      var body = document.createElementNS(SVG, 'rect');
      body.setAttribute('x', '-3'); body.setAttribute('y', '-13'); body.setAttribute('width', '6'); body.setAttribute('height', '13'); body.setAttribute('rx', '2');
      p.appendChild(head); p.appendChild(body);
      if (you) {
        var t = document.createElementNS(SVG, 'text');
        t.setAttribute('x', '0'); t.setAttribute('y', '-26'); t.setAttribute('text-anchor', 'middle');
        t.textContent = WORDS.you;
        p.appendChild(t);
      }
      g.appendChild(p);
    }
  }

  function show() {
    var ahead = ex.ahead(), phase = ex.phase();
    $('ahead').textContent = num(ahead);
    $('gone').textContent = num(ex.gone());
    $('behind').textContent = num(ex.behind());
    var stage = ex.sun() % 5;
    $('time').textContent = WORDS.times[stage];
    $('scene').setAttribute('class', 'sky-' + stage);
    // the sun (or the moon) goes round: up on the left, high, low on the right, the moon, then dawn
    var sun = $('sun');
    sun.setAttribute('cx', String([80, 300, 420, 200, 40][stage]));
    sun.setAttribute('cy', String([60, 30, 80, 40, 110][stage]));
    var names = [];
    for (var i = 0; i < Math.min(ahead, 4); i++) names.push(read(ex.nameAt(i)));
    var top = names.length ? names.join(WORDS.then) : (phase === 0 ? WORDS.noOne : WORDS.you);
    if (ahead > 4) top += WORDS.more + num(ahead - 4) + WORDS.moreEnd;
    $('next').textContent = top;
    drawLine();
    var rider = $('rider');
    if (phase < 2) rider.setAttribute('hidden', ''); else rider.removeAttribute('hidden');
    rider.setAttribute('class', phase === 2 && !still ? 'rider go' : 'rider');
    var done = phase === 3;
    $('wait').disabled = done; $('lots').disabled = done; $('pass').disabled = done;
    $('again').hidden = !done;
    if (done) halt();
  }

  function say(text) {
    if (!text) return;
    var li = document.createElement('li');
    li.textContent = text;
    var log = $('log');
    log.insertBefore(li, log.firstChild);
    $('now').textContent = text;
  }

  function step() { var n = ex.step(); if (n) say(read(n)); show(); return n; }

  function halt() {
    if (timer) clearInterval(timer);
    timer = null;
    $('pass').setAttribute('aria-pressed', 'false');
    $('pass').textContent = WORDS.pass;
  }

  function begin() {
    $('log').textContent = '';
    say(read(ex.start(seed())));
    show();
  }

  function wire() {
    $('wait').addEventListener('click', step);
    $('lots').addEventListener('click', function () { for (var i = 0; i < 10; i++) if (!step() || ex.phase() > 0) break; });
    $('pass').addEventListener('click', function () {
      if (timer) return halt();
      timer = setInterval(function () { if (!step() || ex.phase() > 0) halt(); }, 700);
      $('pass').setAttribute('aria-pressed', 'true');
      $('pass').textContent = WORDS.stop;
    });
    $('again').addEventListener('click', function () {
      begin();
      $('wait').focus();
    });
  }

  fetch('queue.wasm')
    .then(function (r) { if (!r.ok) throw new Error('no wasm'); return r.arrayBuffer(); })
    .then(function (b) { return WebAssembly.instantiate(b); })
    .then(function (m) {
      ex = m.instance.exports;
      window.slideQueue = ex; // for the tests
      wire();
      begin();
    })
    .catch(function () {
      $('now').textContent = WORDS.shut;
      $('wait').disabled = true; $('lots').disabled = true; $('pass').disabled = true;
    });
})();
