// town.js: the page's half of the streetlight swap. The browser's own WebSocket, and nothing else.
// It never makes a sound.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var postsEl = $('posts'), statusEl = $('status'), newsEl = $('news'), playersEl = $('players'), whoEl = $('who');
  var me = null, world = null, picked = null, claim = '', ws = null, tries = 0, everOpen = false;
  var cards = {};

  function setStatus(text) { statusEl.textContent = text; }

  function goDark(why) {
    $('dark').hidden = false;
    if (why) $('dark-why').textContent = why;
    setStatus('The town is dark. See above for how to light it.');
  }

  // --- the connection -------------------------------------------------------
  function connect() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      goDark('This page was opened as a file, so there is no server to talk to. It is a toy for several people at once, and it needs its little server to be lit.');
      return;
    }
    var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/town';
    try { ws = new WebSocket(url); } catch (e) { goDark(); return; }
    ws.addEventListener('open', function () { everOpen = true; tries = 0; $('dark').hidden = true; });
    ws.addEventListener('message', function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'welcome') me = m.you;
      else if (m.t === 'world') draw(m.world);
      else if (m.t === 'say') say(m.text, m.title);
    });
    ws.addEventListener('close', function () {
      if (!everOpen) { goDark(); return; }
      tries += 1;
      var wait = Math.min(30, 2 * tries);
      setStatus('The connection went out like a light. Trying again in ' + wait + ' seconds…');
      setTimeout(connect, wait * 1000);
    });
  }

  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
    else setStatus('Not connected yet. The lamps are still being lit.');
  }

  // --- what the town says ---------------------------------------------------
  function say(text, title) {
    var li = document.createElement('li');
    var at = title ? text.indexOf(title) : -1;
    if (at >= 0) {
      li.appendChild(document.createTextNode(text.slice(0, at)));
      var b = document.createElement('span');
      b.className = 'title';
      b.textContent = title;
      li.appendChild(b);
      li.appendChild(document.createTextNode(text.slice(at + title.length)));
    } else {
      li.textContent = text;
    }
    newsEl.appendChild(li);
    while (newsEl.children.length > 40) newsEl.removeChild(newsEl.firstChild);
  }

  // --- the street -----------------------------------------------------------
  function build(posts) {
    posts.forEach(function (p, i) {
      var li = document.createElement('li');
      li.className = 'post';
      li.dataset.post = p.id;
      var lamp = document.createElement('div');
      lamp.className = 'lamp';
      lamp.setAttribute('aria-hidden', 'true');
      var head = document.createElement('div');
      head.className = 'head';
      lamp.appendChild(head);
      var h = document.createElement('h3');
      h.id = 'place-' + p.id;
      h.textContent = p.place;
      var hang = document.createElement('button');
      hang.type = 'button';
      hang.className = 'hang';
      hang.setAttribute('aria-pressed', 'false');
      hang.dataset.index = String(i);
      hang.innerHTML = '<span class="name"></span><span class="kind"></span><span class="belongs"></span>';
      hang.setAttribute('aria-describedby', 'state-' + p.id);
      hang.addEventListener('click', function () { choose(p.id); });
      hang.addEventListener('keydown', walk);
      var keep = document.createElement('button');
      keep.type = 'button';
      keep.className = 'keep';
      keep.setAttribute('aria-pressed', 'false');
      keep.innerHTML = 'Let it stay<span class="vh"></span>';
      keep.addEventListener('click', function () {
        send({ t: 'keep', post: p.id, keep: keep.getAttribute('aria-pressed') !== 'true' });
      });
      var state = document.createElement('p');
      state.className = 'state';
      state.id = 'state-' + p.id;
      var here = document.createElement('p');
      here.className = 'here';
      li.appendChild(lamp); li.appendChild(h); li.appendChild(hang); li.appendChild(keep); li.appendChild(state); li.appendChild(here);
      postsEl.appendChild(li);
      cards[p.id] = { li: li, head: head, hang: hang, keep: keep, state: state, here: here };
    });
  }

  function draw(w) {
    var first = !world;
    world = w;
    if (first) build(w.posts);
    document.body.classList.toggle('dawn', !!w.dawn);
    w.posts.forEach(function (p) {
      var c = cards[p.id];
      c.li.classList.toggle('wrong', !p.home && !p.kept);
      c.head.style.setProperty('--glow', p.light.colour);
      c.hang.querySelector('.name').textContent = p.light.name;
      c.hang.querySelector('.kind').textContent = p.light.kind;
      c.hang.querySelector('.belongs').textContent = p.home ? 'home, where it belongs' : 'belongs at ' + p.light.belongs;
      c.hang.setAttribute('aria-pressed', picked === p.id ? 'true' : 'false');
      // One steady label; aria-pressed says whether the promise has been made.
      c.keep.querySelector('.vh').textContent = ' (' + p.light.name + ' at ' + p.place + ')';
      c.keep.setAttribute('aria-pressed', p.kept ? 'true' : 'false');
      c.keep.disabled = p.home || !!w.dawn;
      c.state.className = 'state ' + (p.home ? 'home' : p.kept ? 'kept' : 'wrong');
      c.state.textContent = p.home ? 'Home' : p.kept ? (p.likes ? 'Staying: it likes it here' : 'Staying, by kind permission') : (p.likes ? 'Wrong post, but it likes it here' : 'Wrong post');
      var standing = w.players.filter(function (q) { return q.at === p.id; });
      c.here.textContent = '';
      standing.forEach(function (q) {
        var dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.background = q.colour;
        dot.setAttribute('aria-hidden', 'true');
        c.here.appendChild(dot);
        c.here.appendChild(document.createTextNode((me && q.id === me.id ? 'you' : q.scarf + ' scarf') + ' '));
      });
    });
    playersEl.textContent = '';
    w.players.forEach(function (q) {
      var li = document.createElement('li');
      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = q.colour;
      dot.setAttribute('aria-hidden', 'true');
      li.appendChild(dot);
      var where = q.at ? ', at ' + w.posts.filter(function (p) { return p.id === q.at; })[0].place : '';
      li.appendChild(document.createTextNode('The lamplighter in the ' + q.scarf + ' scarf' + (me && q.id === me.id ? ' (you)' : '') + where));
      playersEl.appendChild(li);
    });
    if (me) whoEl.textContent = 'You are the lamplighter in the ' + me.scarf + ' scarf' + (claim ? '. You have told the town you are "' + claim + '".' : '.');
    $('again').hidden = !w.dawn;
    var home = w.posts.filter(function (p) { return p.home; }).length, kept = w.posts.filter(function (p) { return p.kept; }).length;
    if (picked) return;
    setStatus(w.dawn ? 'Dawn. Every light is settled. Start another night when you are ready.'
      : 'Night ' + w.night + ': ' + home + ' of ' + w.posts.length + ' lights home' + (kept ? ', ' + kept + ' staying where they are' : '') + '. Pick a light to move.');
  }

  function choose(id) {
    if (!world) return;
    if (world.dawn) { setStatus('It is morning. The lights are asleep.'); return; }
    var post = world.posts.filter(function (p) { return p.id === id; })[0];
    if (picked === null) {
      picked = id;
      cards[id].hang.setAttribute('aria-pressed', 'true');
      setStatus('You are up the ladder at ' + post.place + ' with ' + post.light.name + '. Now pick the post to swap with, or press Escape.');
      send({ t: 'stand', post: id });
    } else if (picked === id) {
      drop('You climb down. ' + post.light.name + ' stays at ' + post.place + '.');
    } else {
      var a = picked;
      picked = null;
      cards[a].hang.setAttribute('aria-pressed', 'false');
      send({ t: 'swap', a: a, b: id });
    }
  }

  function drop(text) {
    if (picked) cards[picked].hang.setAttribute('aria-pressed', 'false');
    picked = null;
    setStatus(text);
  }

  // Arrow keys walk along the street; Home and End go to either end of it.
  function walk(e) {
    var all = Array.prototype.slice.call(postsEl.querySelectorAll('.hang'));
    var i = all.indexOf(e.currentTarget), to = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % all.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + all.length) % all.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = all.length - 1;
    if (to !== null) { e.preventDefault(); all[to].focus(); }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && picked) {
      var back = cards[picked].hang;
      drop('You put the ladder down.');
      back.focus();
    }
  });

  $('title-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('title-input').value.trim();
    if (!v) { setStatus('Type what the town should call you first.'); $('title-input').focus(); return; }
    claim = v.slice(0, 40);
    send({ t: 'title', title: claim });
    $('title-input').value = '';
    if (me) whoEl.textContent = 'You are the lamplighter in the ' + me.scarf + ' scarf. You have told the town you are "' + claim + '".';
  });

  $('again').addEventListener('click', function () {
    send({ t: 'again' });
    $('town').focus();
  });

  window.streetlightSwap = { choose: choose, send: send, state: function () { return { me: me, world: world, picked: picked }; } };
  connect();
})();
