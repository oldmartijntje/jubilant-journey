// The Porch Seed Catalogue: the shop counter. Renders the catalogue, keeps the order slip, adds up buttons.
// The fancy bits (customizable <select>, scroll-state queries, sibling-index()) are all CSS; JS only builds
// the markup, does the sums and adds a small fallback for the sticky slip in browsers without scroll-state.
(function () {
  'use strict';
  const S = window.SeedCore;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const supports = {
    select: CSS.supports('appearance', 'base-select'),
    scrollState: CSS.supports('container-type', 'scroll-state'),
    siblingIndex: CSS.supports('order', 'sibling-index()'),
  };
  document.documentElement.dataset.select = supports.select ? 'fancy' : 'plain';

  // A little seed packet in SVG: a paper envelope with a flap and the plant drawn on the front.
  function packetSVG(colour, scale = 1, cls = '') {
    const w = Math.round(28 * scale), h = Math.round(36 * scale);
    return `<svg class="pkt ${cls}" viewBox="0 0 28 36" width="${w}" height="${h}" aria-hidden="true" focusable="false">` +
      `<rect x="1" y="3" width="26" height="32" rx="2" fill="var(--pkt-paper, #efe2bf)" stroke="#3b2a1a" stroke-width="1.2"/>` +
      `<path d="M1 5 L14 13 L27 5" fill="none" stroke="#3b2a1a" stroke-width="1"/>` +
      `<path d="M14 31 V20" stroke="#2f5d3a" stroke-width="1.4"/>` +
      `<circle cx="14" cy="19" r="4.5" fill="${colour}" stroke="#3b2a1a" stroke-width=".8"/>` +
      `<circle cx="14" cy="19" r="1.4" fill="#3b2a1a" opacity=".6"/>` +
      `<path d="M14 27 q-5 -1 -6 -5 q5 0 6 5Z" fill="#2f5d3a"/></svg>`;
  }

  // Options get rich content: a packet drawing, a name and a note. Old browsers drop the tags and keep the
  // words, so each option still reads as plain text ("A Packet · 40 seeds · 12 buttons").
  function sizeOptions(p) {
    return `<button type="button" class="fancy__button"><selectedcontent></selectedcontent></button>` +
      S.SIZES.map((s, i) => `<option value="${s.id}"${i === 1 ? ' selected' : ''}>` +
        `${packetSVG(p.colour, s.scale)}<span class="opt__name">${esc(s.name)}</span> ` +
        `<span class="opt__note">· ${S.plural(s.seeds - (p.nibbled ? 1 : 0), 'seed', 'seeds')} · ${S.formatMoney(S.unitPrice(p.id, s.id))}</span></option>`).join('');
  }

  const coinSVG = {
    buttons: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#c9962b" stroke="#3b2a1a"/><circle cx="7.5" cy="8" r="1.2" fill="#3b2a1a"/><circle cx="12.5" cy="8" r="1.2" fill="#3b2a1a"/><circle cx="7.5" cy="12" r="1.2" fill="#3b2a1a"/><circle cx="12.5" cy="12" r="1.2" fill="#3b2a1a"/></svg>',
    acorns: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 8 Q10 3 16 8Z" fill="#6b4a2b" stroke="#3b2a1a"/><path d="M5 8 Q5 17 10 18 Q15 17 15 8Z" fill="#b8823f" stroke="#3b2a1a"/><path d="M10 3 V5" stroke="#3b2a1a" stroke-width="1.5"/></svg>',
    iou: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="2" y="4" width="16" height="12" fill="#fff8e6" stroke="#3b2a1a"/><path d="M5 8 H15 M5 11 H13 M9 14 q2 -2 5 0" stroke="#a8322d" stroke-width="1" fill="none"/></svg>',
  };
  const postSVG = {
    moth: '<svg viewBox="0 0 20 14" width="22" height="16" aria-hidden="true"><path d="M10 7 C5 0 1 1 1.5 5 C2 9 6 9 10 7 C14 9 18 9 18.5 5 C19 1 15 0 10 7Z" fill="#8a7a5c" stroke="#3b2a1a" stroke-width=".7"/></svg>',
    goose: '<svg viewBox="0 0 20 16" width="22" height="16" aria-hidden="true"><path d="M3 12 Q3 7 9 8 L12 3 Q14 1 15 3 L13 9 Q13 14 7 14 Q3 14 3 12Z" fill="#f4f1ea" stroke="#3b2a1a" stroke-width=".8"/><path d="M15 3 L18 3.5 L15 4.5Z" fill="#e08a2b"/></svg>',
    snail: '<svg viewBox="0 0 20 14" width="22" height="16" aria-hidden="true"><circle cx="11" cy="7" r="5" fill="#c9962b" stroke="#3b2a1a" stroke-width=".8"/><path d="M11 7 m-2 0 a2 2 0 1 1 2 2" fill="none" stroke="#3b2a1a" stroke-width=".7"/><path d="M2 13 H18 M4 13 Q3 9 5 8" stroke="#3b2a1a" stroke-width=".8" fill="none"/></svg>',
  };

  // ---- the fan of window boxes in the masthead --------------------------------------------------------
  const porch = S.PLANTS.filter(p => p.box);
  $('#fan').innerHTML = porch.map(p => `<li class="fan__packet" style="--plant:${p.colour}" title="Window box No. ${p.box}: ${esc(p.name)}">` +
    packetSVG(p.colour, 2.4) + `<span class="fan__label">No. ${p.box}<br>${esc(p.name)}</span></li>`).join('');

  // ---- the shelf (carousel) -----------------------------------------------------------------------------
  $('#shelf-track').innerHTML = S.PLANTS.map(p => `<li class="shelf__packet" data-plant="${p.id}">` +
    `<div class="shelf__card">${packetSVG(p.colour, 3)}<strong>${esc(p.name)}</strong><em>${esc(p.latin)}</em>` +
    `<span class="shelf__price">from ${S.formatMoney(S.unitPrice(p.id, 'pinch'))}</span>` +
    `<button type="button" class="shelf__add" data-plant="${p.id}">Add a packet</button></div></li>`).join('');

  const caption = $('#now-showing');
  const shelf = $('#shelf');
  const showOnCounter = el => { if (el?.dataset.plant) caption.textContent = 'On the counter: ' + S.plant(el.dataset.plant).name; };
  // scrollsnapchange says which packet snapped; without it, the caption just stays put.
  shelf.addEventListener('scrollsnapchange', e => showOnCounter(e.snapTargetInline));

  // ---- the catalogue cards ------------------------------------------------------------------------------
  $('#plants').innerHTML = S.PLANTS.map((p, i) => `<li class="seed-card" id="seed-${p.id}" style="--plant:${p.colour}">` +
    `<div class="seed-card__art">${packetSVG(p.colour, 2.2)}</div>` +
    `<div class="seed-card__text"><h3><span class="seed-card__no">No. ${i + 1}</span> ${esc(p.name)}</h3>` +
    `<p class="latin">${esc(p.latin)}</p><p class="blurb">${esc(p.blurb)}</p>` +
    (p.box ? `<p class="badge">Growing in window box No. ${p.box}</p>` : '') +
    (p.nibbled ? `<p class="badge badge--bloop">Nibbled by Bloop</p>` : '') + `</div>` +
    `<form class="buy" data-plant="${p.id}">` +
    `<div class="field"><label for="size-${p.id}">Packet</label><select class="fancy" id="size-${p.id}" name="size"></select></div>` +
    `<div class="field field--qty"><label for="qty-${p.id}">How many</label><input id="qty-${p.id}" name="qty" type="number" min="1" max="99" value="1" inputmode="numeric"></div>` +
    `<output class="buy__price" name="price" for="size-${p.id} qty-${p.id}"></output>` +
    `<button type="submit" class="buy__add">Add to slip</button></form></li>`).join('');

  for (const form of document.querySelectorAll('form.buy')) {
    const p = S.plant(form.dataset.plant);
    form.elements.size.innerHTML = sizeOptions(p);
    form.elements.size.value = 'packet'; // innerHTML lost the 'selected' in some parsers; be explicit
    const reprice = () => { form.elements.price.value = S.formatMoney(S.unitPrice(p.id, form.elements.size.value) * S.clampQty(form.elements.qty.value)); };
    form.addEventListener('input', reprice);
    form.addEventListener('change', reprice);
    form.addEventListener('submit', e => {
      e.preventDefault();
      add(p.id, form.elements.size.value, form.elements.qty.value);
      form.elements.qty.value = 1; reprice();
    });
    reprice();
  }

  // ---- currency and postage selects ---------------------------------------------------------------------
  const currency = $('#currency'), post = $('#postage');
  currency.innerHTML = `<button type="button" class="fancy__button"><selectedcontent></selectedcontent></button>` +
    S.CURRENCIES.map(c => `<option value="${c.id}">${coinSVG[c.id]}<span class="opt__name">${esc(c.name)}</span></option>`).join('');
  post.innerHTML = `<button type="button" class="fancy__button"><selectedcontent></selectedcontent></button>` +
    S.POSTAGE.map(p => `<option value="${p.id}">${postSVG[p.id]}<span class="opt__name">${esc(p.name)}</span> ` +
      `<span class="opt__note">· ${p.cost ? S.formatMoney(p.cost) : 'free'}${p.freeFrom ? ' (free over ' + p.freeFrom + ')' : ''} · ${esc(p.note)}</span></option>`).join('');
  currency.value = 'buttons'; post.value = 'moth';
  currency.addEventListener('change', render);
  post.addEventListener('change', render);

  // ---- the order slip -----------------------------------------------------------------------------------
  let lines = [];
  function add(plantId, sizeId, qty) { lines = S.addLine(lines, { plant: plantId, size: sizeId, qty }); $('#receipt').textContent = ''; render(); }

  function render() {
    const cur = currency.value, t = S.totals(lines, post.value);
    const money = b => S.formatMoney(b, cur);
    $('#order-lines tbody').innerHTML = lines.map((l, i) => {
      const p = S.plant(l.plant), s = S.size(l.size);
      return `<tr><th scope="row">${esc(p.name)}${p.nibbled ? ' <small>(Bloop has had one)</small>' : ''}</th>` +
        `<td>${esc(s.name)}</td><td>${l.qty}</td><td>${esc(money(S.lineTotal(l)))}</td>` +
        `<td><button type="button" class="lines__remove" data-index="${i}" aria-label="Remove ${esc(p.name)}">&times;</button></td></tr>`;
    }).join('');
    $('#order-lines').hidden = !lines.length;
    $('#order-empty').hidden = !!lines.length;
    $('#sum-seeds').textContent = money(t.subtotal);
    $('#sum-postage').textContent = lines.length && !t.postage ? 'free' : money(t.postage);
    $('#sum-total').textContent = money(t.total);
    $('#bar-summary').textContent = lines.length
      ? S.plural(t.packets, 'packet', 'packets') + ' · ' + money(t.total)
      : 'empty, like a pocket before payday';
    document.body.dataset.packets = t.packets;
  }

  $('#order-lines').addEventListener('click', e => {
    const b = e.target.closest('.lines__remove');
    if (b) { lines = S.removeLine(lines, Number(b.dataset.index)); render(); }
  });
  shelf.addEventListener('click', e => {
    const b = e.target.closest('.shelf__add');
    if (b) add(b.dataset.plant, 'packet', 1);
  });

  $('#order-form').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, err = $('#order-error'), name = f.elements.customer.value.trim();
    err.textContent = '';
    if (!lines.length) { err.textContent = 'The slip is empty. Even Gerald orders something.'; return; }
    if (!name) { err.textContent = 'Please write your name, so the moth knows whose porch it is.'; f.elements.customer.focus(); return; }
    const t = S.totals(lines, post.value), cur = currency.value, method = S.postage(post.value);
    const ref = S.orderRef(lines, name);
    const seeds = lines.reduce((n, l) => n + S.seedsDelivered(l.plant, l.size, l.qty), 0);
    $('#receipt').innerHTML = `<p class="receipt__ref">Order ${ref}</p>` +
      `<p>Thank you, <strong>${esc(name)}</strong>. ${S.plural(t.packets, 'packet', 'packets')} (${seeds} seeds) will travel by ` +
      `<strong>${esc(method.name)}</strong> to ${esc(f.elements.porch.value.trim() || 'your porch')}.</p>` +
      `<p>Total: <strong>${esc(S.formatMoney(t.total, cur))}</strong>.` +
      ` No buttons have actually left your coat: this is a pretend catalogue and nothing was charged, sent or stored.</p>` +
      (method.id === 'snail' ? '<p>Expected: next spring. The snail sends its regards.</p>' : '') +
      (lines.some(l => S.plant(l.plant).nibbled) ? '<p>Bloop has signed the packing slip with a small bite.</p>' : '');
    $('#receipt').dataset.ref = ref;
  });

  // ---- sticky slip fallback -----------------------------------------------------------------------------
  // With scroll-state queries, CSS alone notices the slip is stuck. Without, a sentinel just above it does.
  if (!supports.scrollState && 'IntersectionObserver' in window) {
    const bar = $('#order-bar');
    new IntersectionObserver(([en]) => bar.classList.toggle('is-stuck', !en.isIntersecting && en.boundingClientRect.top < 0))
      .observe($('#stuck-sentinel'));
  }

  render();
  window.__seeds = { ready: true, supports, get lines() { return lines; }, add, render };
})();
