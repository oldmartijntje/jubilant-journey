// The Wing-Paint Shop: the bit that runs the counter.
(function () {
  'use strict';
  const P = window.PaintShop;
  const $ = id => document.getElementById(id);

  const moth = {...P.DEFAULT_MOTH};
  let part = 'fore';
  let tub = [];          // hex dollops
  let mixed = null;      // the stirred result, if stirred

  const el = {
    body: $('moth-body'), caption: $('moth-caption'), remark: $('remark'),
    customer: $('customer'), colour: $('colour'), fetch: $('fetch-book'),
    name: $('colour-name'), nameHint: $('name-hint'),
    swatches: $('house-swatches'), names: $('house-names'), shelf: $('swatch-shelf'),
    tubPaint: $('tub-paint'), dollops: $('dollops'), tubResult: $('tub-result'),
    add: $('add-dollop'), stir: $('stir'), use: $('use-mix'), rinse: $('rinse'),
    preview: $('postcard-preview'), share: $('share'), svg: $('download-svg'),
    png: $('download-png'), copy: $('copy-words'), status: $('post-status'),
  };

  /* ---------------------------------------------------------------- the colour book */
  for (const c of P.HOUSE) {
    el.swatches.append(new Option(c.name, c.hex));     // value = hex: shown as swatches by the colour input
    el.names.append(new Option(c.hex, c.name));        // value = name: suggested in the text box
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.setProperty('--c', c.hex);
    b.dataset.hex = c.hex;
    b.title = `${c.name}: ${c.note}`;
    b.innerHTML = `<span class="blob" aria-hidden="true"></span><span class="label">${P.esc(c.name)}</span>`;
    b.addEventListener('click', () => paint(c.hex));
    el.shelf.append(b);
  }

  /* ---------------------------------------------------------------- the moth */
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = P.MOTH_STYLE;
  $('moth').prepend(style);

  function drawMoth() {
    el.body.innerHTML = P.mothMarkup(moth);
    for (const n of el.body.querySelectorAll('[data-part]')) n.classList.toggle('chosen', n.dataset.part === part);
    el.caption.textContent = `${el.customer.value.trim() || 'A moth'}: ` +
      Object.entries(P.PARTS).map(([k, label]) => `${label} ${P.nameColour(moth[k])}`).join(' · ');
    drawPostcard();
  }

  function choosePart(p, say = true) {
    part = p;
    document.querySelector(`input[name=part][value="${p}"]`).checked = true;
    el.colour.value = moth[p];
    for (const n of el.body.querySelectorAll('[data-part]')) n.classList.toggle('chosen', n.dataset.part === part);
    if (say) el.remark.textContent = `The ${P.PARTS[p]}, then. Currently ${P.nameColour(moth[p])}.`;
  }

  function paint(hex, {quiet = false} = {}) {
    const h = P.toHex(P.parseHex(hex));
    moth[part] = h;
    el.colour.value = h;
    drawMoth();
    if (!quiet) el.remark.textContent = P.remark(h, part);
    document.body.classList.remove('splash'); void document.body.offsetWidth; document.body.classList.add('splash');
  }

  el.body.addEventListener('click', e => {
    const n = e.target.closest('[data-part]');
    if (n) choosePart(n.dataset.part);
  });
  for (const r of document.querySelectorAll('input[name=part]')) r.addEventListener('change', () => choosePart(r.value));

  // Live painting while the picker is open (input), and a remark once it closes (change).
  el.colour.addEventListener('input', () => paint(el.colour.value, {quiet: true}));
  el.colour.addEventListener('change', () => paint(el.colour.value));
  el.customer.addEventListener('input', drawMoth);

  el.fetch.addEventListener('click', () => {
    try {
      if (typeof el.colour.showPicker === 'function') el.colour.showPicker();
      else el.colour.click();
      el.remark.textContent = 'Here is the colour book. Mind the pages, they are still wet.';
    } catch {
      // showPicker can refuse (no user gesture, inside a cross-origin frame, ...). Poke the input instead.
      el.colour.focus();
      el.colour.click();
      el.remark.textContent = 'The colour book is stuck on the shelf. Have the little pot instead.';
    }
  });

  el.name.addEventListener('input', () => {
    const c = P.byName(el.name.value);
    if (c) {
      paint(c.hex);
      el.nameHint.textContent = `${c.name} (${c.hex}): ${c.note}`;
    } else if (el.name.value.trim()) {
      const close = P.HOUSE.filter(h => h.name.toLowerCase().includes(el.name.value.trim().toLowerCase()));
      el.nameHint.textContent = close.length ? `Did you mean ${close.slice(0, 3).map(h => h.name).join(', or ')}?` : 'We have never heard of that one. We could mix it?';
    } else el.nameHint.textContent = '';
  });

  /* ---------------------------------------------------------------- the tub */
  const MAX = 5;
  function drawTub() {
    el.dollops.replaceChildren(...tub.map((h, i) => {
      const d = document.createElement('span');
      d.className = 'dollop';
      d.style.setProperty('--c', h);
      d.style.setProperty('--i', i);
      d.title = P.nameColour(h);
      return d;
    }));
    el.tubPaint.style.setProperty('--c', mixed || 'transparent');
    el.tubPaint.classList.toggle('full', !!mixed);
    el.dollops.hidden = !!mixed;
    el.add.disabled = tub.length >= MAX;
    el.stir.disabled = tub.length < 2 || !!mixed;
    el.use.disabled = !mixed;
  }
  el.add.addEventListener('click', () => {
    if (tub.length >= MAX) return;
    if (mixed) { tub = [mixed]; mixed = null; }  // dollop into an already-stirred tub: keep stirring from there
    tub.push(el.colour.value);
    el.tubResult.textContent = tub.length === 1
      ? `One dollop of ${P.nameColour(tub[0])}. Lonely. Add another.`
      : `${tub.length} dollops: ${tub.map(P.nameColour).join(' + ')}.`;
    drawTub();
  });
  el.stir.addEventListener('click', () => {
    mixed = P.mix(tub);
    el.tubResult.textContent = `Stir, stir, stir... and out comes ${P.nameColour(mixed)} (${mixed}).`;
    $('tub').classList.remove('stirring'); void $('tub').offsetWidth; $('tub').classList.add('stirring');
    drawTub();
  });
  el.use.addEventListener('click', () => {
    if (!mixed) return;
    paint(mixed);
    el.tubResult.textContent = `Brush loaded with ${P.nameColour(mixed)}, and slapped on the ${P.PARTS[part]}.`;
  });
  el.rinse.addEventListener('click', () => {
    tub = []; mixed = null;
    el.tubResult.textContent = 'Rinsed. The water is now a sort of Puddle-Adjacent Gerald Goose-Grey.';
    drawTub();
  });

  /* ---------------------------------------------------------------- the postcard */
  const customer = () => el.customer.value.trim() || 'A moth';
  const fileStem = () => 'wing-paint-postcard-' + (customer().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moth');
  let previewTimer = 0;
  function drawPostcard() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const svg = P.postcardSVG(moth, customer());
      el.preview.innerHTML = svg.replace(/^<\?xml[^>]*>\s*/, '');
    }, 60);
  }

  function svgBlob() {
    return new Blob([P.postcardSVG(moth, customer())], {type: 'image/svg+xml'});
  }

  function pngBlob() {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(svgBlob());
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 1600; c.height = 880;
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(b => b ? resolve(b) : reject(new Error('no png')), 'image/png');
        } catch (e) { reject(e); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('the postcard would not draw')); };
      img.src = url;
    });
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async function copyWords() {
    const text = P.postcardText(moth, customer());
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  const say = (msg, kind = '') => { el.status.textContent = msg; el.status.dataset.kind = kind; };

  // The Web Share API, with a graceful fallback. Returns what happened (the test reads it too).
  async function sendPostcard() {
    const title = 'A postcard from the Wing-Paint Shop';
    const text = P.postcardText(moth, customer());
    if (typeof navigator.share === 'function') {
      const data = {title, text};
      try {
        const png = await pngBlob();
        const files = [new File([png], fileStem() + '.png', {type: 'image/png'})];
        if (typeof navigator.canShare === 'function' && navigator.canShare({files})) data.files = files;
      } catch { /* words only, then */ }
      try {
        await navigator.share(data);
        say(data.files ? 'Postcard sent, picture and all. The postmoth salutes you.' : 'Postcard words sent. (The picture was too shy to travel.)', 'ok');
        return data.files ? 'shared-with-picture' : 'shared-words';
      } catch (e) {
        if (e && e.name === 'AbortError') { say('Changed your mind? The postcard is back on the counter.', ''); return 'aborted'; }
        // Any other refusal: fall through to the fallback.
      }
    }
    download(svgBlob(), fileStem() + '.svg');
    const copied = await copyWords();
    say(copied
      ? 'Your browser cannot post things, so the postcard was downloaded and the words copied. Paste them anywhere!'
      : 'Your browser cannot post things, so the postcard was downloaded. (The words would not copy; they are under the picture.)', 'fallback');
    return copied ? 'fallback-downloaded-and-copied' : 'fallback-downloaded';
  }

  el.share.addEventListener('click', () => { window.__lastPost = sendPostcard(); });
  el.svg.addEventListener('click', () => { download(svgBlob(), fileStem() + '.svg'); say('Postcard downloaded (SVG). Frame it.', 'ok'); });
  el.png.addEventListener('click', async () => {
    try { download(await pngBlob(), fileStem() + '.png'); say('Postcard downloaded (PNG).', 'ok'); }
    catch { say('The PNG press is jammed. Try the SVG, it never jams.', 'fallback'); }
  });
  el.copy.addEventListener('click', async () => {
    say(await copyWords() ? 'Words copied. Off you flutter.' : 'The words would not copy. Here they are: ' + P.postcardText(moth, customer()), '');
  });

  if (typeof navigator.share !== 'function') el.share.title = 'Sharing is not available here, so this downloads the postcard and copies the words instead.';

  // For curious visitors (and the test).
  window.WingPaintShop = {moth, get part() { return part; }, get tub() { return [...tub]; }, get mixed() { return mixed; }, sendPostcard, paint, choosePart};

  drawTub();
  choosePart('fore', false);
  drawMoth();
})();
