// Tin Lid 1.0.0, a very small story format. It plays the <tw-storydata> on this page:
// one passage at a time, [[links]] as buttons, ''bold'', //italic//, a Back button.
(function () {
  'use strict';
  var data = document.querySelector('tw-storydata');
  var byName = {}, byPid = {};
  Array.prototype.forEach.call(data.querySelectorAll('tw-passagedata'), function (p) {
    byName[p.getAttribute('name')] = p; byPid[p.getAttribute('pid')] = p;
  });
  var start = byPid[data.getAttribute('startnode')].getAttribute('name');
  var out = document.getElementById('passage'), back = document.getElementById('back');
  var trail = [];

  // [[text->Target]] (the last ->), [[Target<-text]] (the first <-), [[text|Target]], [[Target]]
  function splitLink(inner) {
    var i = inner.lastIndexOf('->');
    if (i >= 0) return [inner.slice(0, i), inner.slice(i + 2)];
    i = inner.indexOf('<-');
    if (i >= 0) return [inner.slice(i + 2), inner.slice(0, i)];
    i = inner.indexOf('|');
    if (i >= 0) return [inner.slice(0, i), inner.slice(i + 1)];
    return [inner, inner];
  }

  function inline(parent, text) {
    text.split(/(''[\s\S]*?''|\/\/[\s\S]*?\/\/)/).forEach(function (bit) {
      if (!bit) return;
      var tag = bit.slice(0, 2) === "''" ? 'strong' : bit.slice(0, 2) === '//' ? 'em' : null;
      if (tag && bit.length > 4) { var el = document.createElement(tag); el.textContent = bit.slice(2, -2); parent.appendChild(el); }
      else parent.appendChild(document.createTextNode(bit));
    });
  }

  function show(name) {
    var p = byName[name];
    out.textContent = '';
    var h = document.createElement('h2'); h.textContent = name; out.appendChild(h);
    if (/(^| )ending( |$)/.test(p.getAttribute('tags'))) out.className = 'passage ending'; else out.className = 'passage';
    var choices = document.createElement('div'); choices.className = 'choices';
    p.textContent.split(/\n{2,}/).forEach(function (para) {
      var only = para.trim().split('\n').every(function (l) { return /^\[\[.*\]\]$/.test(l.trim()); });
      var el = only ? choices : out.appendChild(document.createElement('p'));
      para.split(/(\[\[[\s\S]*?\]\])/).forEach(function (bit) {
        var m = bit.match(/^\[\[([\s\S]*)\]\]$/);
        if (!m) { if (!only) inline(el, bit); return; }
        var link = splitLink(m[1]), b = document.createElement('button');
        b.type = 'button'; b.className = 'link'; b.textContent = link[0];
        b.addEventListener('click', function () { trail.push(name); show(link[1]); });
        el.appendChild(b);
      });
    });
    if (choices.firstChild) out.appendChild(choices);
    back.disabled = !trail.length;
    out.focus({ preventScroll: true });
  }

  back.addEventListener('click', function () { if (trail.length) show(trail.pop()); });
  document.getElementById('restart').addEventListener('click', function () { trail = []; show(start); });
  show(start);

  // #walk=0,1,b clicks choice 0, then choice 1, then Back (the smoke test walks a path this way).
  var walk = location.hash.match(/^#walk=([\db,]+)$/);
  if (walk) walk[1].split(',').forEach(function (step) {
    if (step === 'b') back.click(); else out.querySelectorAll('button.link')[+step].click();
  });
})();
