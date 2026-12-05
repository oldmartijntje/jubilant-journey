/* His Mothship's Customs House: the desks.
 * Every device string is foreign and therefore untrusted: it only ever goes in via textContent.
 * Nothing is fetched, stored or sent. The page's own CSP says connect-src 'none' to make sure. */
(function () {
  'use strict';
  const C = window.Customs;
  const $ = s => document.querySelector(s);

  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') e.textContent = v;
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  const row = (k, v) => el('tr', {}, el('th', {scope: 'row', text: k}), el('td', {text: v}));

  function stamp(target, verdict) {
    const s = el('div', {class: `stamp ${verdict.kind}`, role: 'status', dataset: {kind: verdict.kind}},
      el('strong', {text: verdict.stamp}), el('span', {text: verdict.reason}));
    target.replaceChildren(s);
  }
  function note(target, text, kind = 'note') {
    target.replaceChildren(el('p', {class: kind, text}));
  }

  /* -------------------------------------------------------------- the Herald's Audit */
  const audit = [];
  function proclaim(feature, ok, remark) {
    audit.push({feature, ok});
    $('#audit').append(el('tr', {dataset: {ok: String(ok)}},
      el('td', {text: feature}), el('td', {text: ok ? 'Present' : 'Regrettably absent'}), el('td', {text: remark})));
  }

  const hasUsb = 'usb' in navigator && typeof navigator.usb?.requestDevice === 'function';
  const hasBt = 'bluetooth' in navigator && typeof navigator.bluetooth?.requestDevice === 'function';
  const hasGeoEl = typeof window.HTMLGeolocationElement === 'function';
  const hasGeo = 'geolocation' in navigator && typeof navigator.geolocation?.getCurrentPosition === 'function';
  const hasWt = typeof window.WebTransport === 'function';

  proclaim('Secure context', window.isSecureContext, window.isSecureContext
    ? 'The Customs House stands on trustworthy ground (https, localhost or file).'
    : 'The device desks refuse to open on insecure ground. Try http://127.0.0.1 or https.');
  proclaim('WebUSB', hasUsb, hasUsb ? 'navigator.usb.requestDevice(): the USB desk is open.'
    : 'No navigator.usb. Firefox and Safari decline it on principle; the USB desk is closed.');
  proclaim('Web Bluetooth', hasBt, hasBt ? 'navigator.bluetooth.requestDevice(): the Bluetooth desk is open.'
    : 'No navigator.bluetooth (absent outside Chromium, and sometimes absent on Linux until a flag is set).');
  proclaim('<geolocation> element', hasGeoEl, hasGeoEl ? 'HTMLGeolocationElement: the browser draws the button itself and asks in its own voice.'
    : 'Very new and experimental; the Cartographer uses an ordinary button instead.');
  proclaim('Geolocation API', hasGeo, hasGeo ? 'navigator.geolocation, called only when you press the button.'
    : 'No navigator.geolocation. The Cartographer will have to guess, and he refuses to guess.');
  proclaim('WebTransport', hasWt, hasWt ? 'The Royal Courier exists, but needs an HTTP/3 server. See his desk.'
    : 'The Royal Courier was never born in this browser.');

  /* ---------------------------------------------------------------------- the USB desk */
  function renderUsbPapers(p) {
    const t = el('table', {class: 'papers'});
    t.append(
      row('Vendor ID', C.hex4(p.vendorId)),
      row('Product ID', C.hex4(p.productId)),
      row('Manufacturer', p.manufacturerName ?? '(not declared)'),
      row('Product', p.productName ?? '(not declared)'),
      row('Serial number', p.hasSerial ? "Redacted for the visitor's privacy" : '(none carried)'),
      row('USB version', p.usbVersion),
      row('Device version', p.deviceVersion),
      row('Device class', `${C.hex2(p.deviceClass)} ${C.className(p.deviceClass)} (sub ${C.hex2(p.deviceSubclass)}, proto ${C.hex2(p.deviceProtocol)})`),
      row('Configurations', String(p.configurations.length)),
    );
    const list = el('ul', {class: 'configs'});
    for (const c of p.configurations) {
      const ifs = el('ul');
      for (const i of c.interfaces) for (const a of i.alternates) {
        ifs.append(el('li', {text: `Interface ${i.number}${a.setting ? ` (alt ${a.setting})` : ''}: ${C.hex2(a.cls)} ${C.className(a.cls)}` +
          `, sub ${C.hex2(a.subclass)}, proto ${C.hex2(a.protocol)}${a.name ? `, "${a.name}"` : ''}; ${a.endpoints.length} endpoint${a.endpoints.length === 1 ? '' : 's'}` +
          (a.endpoints.length ? ` (${a.endpoints.map(e => `${e.direction} ${e.type}`).join(', ')})` : '')}));
      }
      list.append(el('li', {text: `Configuration ${c.value}${c.name ? ` "${c.name}"` : ''}`}, ifs));
    }
    return [t, list];
  }

  async function usbDesk() {
    const out = $('#usb-out');
    note(out, 'The Officer adjusts his monocle and awaits your choice...');
    let device;
    try {
      device = await navigator.usb.requestDevice({filters: []});
    } catch (e) {
      note(out, e?.name === 'NotFoundError' ? 'No gadget was presented. The Officer returns to his crossword.'
        : `The desk jammed: ${e?.name ?? 'Error'}. No gadget was inspected.`);
      return;
    }
    // Descriptors only: no open(), no claimInterface(), no transfers. Ever.
    const papers = C.declareUsb(device);
    const verdict = C.judgeUsb(papers);
    const v = el('div');
    stamp(v, verdict);
    out.replaceChildren(...renderUsbPapers(papers), v);
    out.dataset.verdict = verdict.kind;
    // Hand the papers back: revoke this page's permission so it cannot see the gadget again.
    const forgot = $('#usb-forgot');
    try { await device.forget?.(); forgot.textContent = 'Papers returned: the page has asked the browser to forget the gadget (USBDevice.forget()).'; }
    catch { forgot.textContent = 'The browser would not forget the gadget, but this page never stored it anyway.'; }
    forgot.hidden = false;
  }

  /* ---------------------------------------------------------------- the Bluetooth desk */
  async function btDesk() {
    const out = $('#bt-out');
    note(out, 'The Officer cups a wing to his ear...');
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({acceptAllDevices: true});
    } catch (e) {
      note(out, e?.name === 'NotFoundError' ? 'No gadget stepped forward. The Officer sighs, dignifiedly.'
        : `The desk jammed: ${e?.name ?? 'Error'}. No gadget was inspected.`);
      return;
    }
    // Name only. No GATT connection is made.
    const papers = C.declareBluetooth(device);
    const verdict = C.judgeBluetooth(papers);
    const v = el('div');
    stamp(v, verdict);
    out.replaceChildren(el('table', {class: 'papers'}, row('Declared name', papers.name ?? '(declined to say)')), v);
    out.dataset.verdict = verdict.kind;
    try { await device.forget?.(); } catch { /* never kept it anyway */ }
  }

  /* ------------------------------------------------------------ the Royal Cartographer */
  function report(lat, lon) {
    const r = C.cartographerReport(lat, lon);   // the coordinates go no further than this call
    const out = $('#geo-out');
    note(out, r.text, r.ok ? 'report' : 'note');
    out.dataset.ok = String(r.ok);
  }
  function geoError(err) {
    const msg = {1: 'You declined to say. The Cartographer respects that and draws a sea monster instead.',
                 2: 'Your papers could not be located. Possibly lost in the post.',
                 3: 'The Cartographer waited, and waited, and fell asleep.'}[err?.code] ?? 'The Cartographer is baffled.';
    note($('#geo-out'), msg);
    $('#geo-out').dataset.ok = 'false';
  }

  function cartographer() {
    const slot = $('#geo-slot');
    if (hasGeoEl) {
      const g = document.createElement('geolocation');
      g.id = 'geo-element';
      g.addEventListener('location', () => {
        if (g.position) report(g.position.coords.latitude, g.position.coords.longitude);
        else geoError(g.error);
      });
      g.addEventListener('promptdismiss', () => geoError({code: 1}));
      slot.replaceChildren(g);
      $('#geo-how').textContent = 'The browser drew that button itself (<geolocation>), so it is the browser, not this page, who asks you.';
    } else if (hasGeo) {
      const b = el('button', {type: 'button', id: 'geo-button', text: 'Show the Cartographer your papers'});
      b.addEventListener('click', () => {
        note($('#geo-out'), 'The Cartographer unrolls a very large map...');
        navigator.geolocation.getCurrentPosition(p => report(p.coords.latitude, p.coords.longitude), geoError,
          {enableHighAccuracy: false, maximumAge: 600000, timeout: 20000});
      });
      slot.replaceChildren(b);
      $('#geo-how').textContent = 'An ordinary button: navigator.geolocation is called only when you press it.';
    } else {
      note(slot, 'Regrettably absent: this browser has no way to say where it is. The Cartographer has gone for tea.');
    }
  }

  /* ---------------------------------------------------------------- the Royal Courier */
  function courier() {
    $('#courier-out').textContent = hasWt
      ? 'The Royal Courier is present and in full livery. Alas, he travels only by HTTP/3 (QUIC), to a server that speaks ' +
        'WebTransport, and the museum is a quiet static gallery with no such server. He therefore never sets out, and never arrives. ' +
        '(No connection is attempted; the page forbids all connections anyway.)'
      : 'Regrettably absent: there is no WebTransport in this browser, so there is no Courier, so nothing fails to arrive. Philosophically tidy.';
  }

  /* ---------------------------------------------------------------------- opening up */
  function desk(btnSel, ok, fn, absentText) {
    const b = $(btnSel);
    if (ok) b.addEventListener('click', fn);
    else { b.disabled = true; note(b.closest('section').querySelector('.out'), absentText); }
  }
  desk('#usb-button', hasUsb && window.isSecureContext, usbDesk, 'Regrettably absent: this browser has no WebUSB. The USB desk is closed, with apologies.');
  desk('#bt-button', hasBt && window.isSecureContext, btDesk, 'Regrettably absent: this browser has no Web Bluetooth. The Bluetooth desk is closed, with apologies.');
  cartographer();
  courier();
  document.documentElement.dataset.ready = 'yes';
})();
