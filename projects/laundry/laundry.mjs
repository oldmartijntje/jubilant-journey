// The Museum Laundry's washing rules. Shared by the page and the tests.
// handWash() is Bloop's fallback for browsers without Element.setHTML(), and also runs once more after the
// machine wash, so every browser folds the same laundry the same way.

export const BASKETS = {
  gerald: `<h3 onclick="honk()">Gerald's Good Coat</h3>
<p>Size: <b>goose</b>. Pockets: <i>full of bread</i>.</p>
<script>alert('HONK')</script>
<a href="javascript:steal('all the bread')">Care instructions</a>
<img src="coat.png" onerror="honk(); honk(); honk()" alt="a coat with a beak-shaped stain">`,

  mittens: `<div style="border:2px solid gold" onmouseover="banSoup()">
  <h3>Sash of the Mayor</h3>
  <p>Embroidered: <em>NO SOUP</em>; NO EXCEPTIONS; NOT EVEN BISQUE;</p>
  <iframe src="https://example.com/soup-lobby"></iframe>
  <ul><li>Wash cold;</li><li>Never near a ladle;</li></ul>
</div>`,

  bloop: `<p>Bloop's bib, mostly semicolons;;;;</p>
<style>* { font-family: "Comic Sans MS" !important; }</style>
<table><tr><td>stain</td><td>; ; ;</td></tr></table>
<button onclick="eat(';')">feed me</button>
<object data="snack.swf"></object>`,

  moths: `<section>
  <h3>Three pairs of wings (delicate!)</h3>
  <p><span style="color:#c9a227">Dusty's</span>, <span onanimationstart="bonk()">Flutter's</span>,
     and <strong>Sir Bartholomew Wigglesworth III's</strong>.</p>
  <form action="javascript:void(lamp())"><input name="lamp" value="BRIGHT"><button>fly towards</button></form>
  <svg width="40" height="20"><circle cx="10" cy="10" r="8" onclick="bonk()"></circle><script>bonk()</script></svg>
</section>`,

  sirb: `<blockquote cite="https://example.com/heralds" onfocus="trumpet()">
  <p>A ruff of <b>forty-seven</b> pleats, starched to the consistency of <i>parliamentary procedure</i>.</p>
</blockquote>
<marquee>HIS EXCELLENCY APPROACHES</marquee>
<meta http-equiv="refresh" content="0; url=https://example.com/throne">
<a href="https://example.com/etiquette" target="_blank">On the correct folding of ruffs</a>
<embed src="fanfare.mid">`,
};

// Thrown out with everything inside them, on every cycle.
export const DANGEROUS = new Set(['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'noscript',
  'template', 'link', 'meta', 'base', 'applet', 'noembed', 'noframes', 'plaintext', 'xmp']);
const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'srcdoc', 'data', 'poster', 'background']);
const STARCH = ['p', 'b', 'i', 'em', 'strong', 'a', 'ul', 'li', 'br'];
// Common elements the Royal Starch unwraps (keeps the words, loses the element). Disjoint from STARCH.
const UNWRAP = ['div', 'span', 'section', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'table', 'tbody', 'thead', 'tr', 'td', 'th',
  'form', 'button', 'label', 'marquee', 'svg', 'circle', 'img', 'input', 'ol', 'code', 'pre', 'small', 'u', 's', 'article', 'header', 'footer', 'figure', 'figcaption'];

export const CYCLES = {
  delicates: { label: 'Delicates', allow: null, config: null },
  starch: { label: 'Royal Starch', allow: new Set(STARCH), attrs: { a: new Set(['href']) },
    config: { elements: STARCH, replaceWithChildrenElements: UNWRAP, attributes: ['href'] } },
  boil: { label: 'Boil Wash', allow: new Set(), config: { elements: [], replaceWithChildrenElements: [...STARCH, ...UNWRAP] } },
  bloop: { label: 'Bloop Spin', allow: null, config: null, bloop: true },
};

export const isNastyUrl = v => /^\s*(javascript|vbscript|data\s*:\s*text\/html)/i.test(String(v).replace(/[\u0000-\u001f]/g, ''));

// Returns a fresh <div> holding cleaned copies of root's children. root itself is never put in the page.
export function handWash(root, cycle, doc) {
  const box = doc.createElement('div');
  const copy = (node, into) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) { into.append(doc.createTextNode(child.data)); continue; }
      if (child.nodeType !== 1) continue; // comments and other oddities go in the bin
      const tag = child.localName;
      if (DANGEROUS.has(tag)) continue;
      if (cycle.allow && !cycle.allow.has(tag)) { copy(child, into); continue; } // unwrap: keep the words
      const el = doc.createElementNS(child.namespaceURI, tag);
      for (const a of child.attributes) {
        const name = a.name.toLowerCase();
        if (name.startsWith('on')) continue;
        if (URL_ATTRS.has(name) && isNastyUrl(a.value)) continue;
        if (name === 'http-equiv' || name === 'srcdoc') continue;
        if (cycle.allow && !(cycle.attrs?.[tag]?.has(name))) continue;
        try { el.setAttribute(a.name, a.value); } catch { /* an attribute name only a goose could love */ }
      }
      copy(child, el);
      into.append(el);
    }
  };
  copy(root, box);
  return box;
}

// Bloop licks semicolons out of every text node. Returns how many he ate.
export function bloopEatSemicolons(root, doc) {
  let n = 0;
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const m = t.data.match(/;/g);
    if (m) { n += m.length; t.data = t.data.replace(/;/g, ''); }
  }
  return n;
}

// What's in the basket: "<tag>" and "tag@attr" counts (javascript: URLs get their own label). The root isn't counted.
export function inventory(root) {
  const counts = new Map();
  const bump = k => counts.set(k, (counts.get(k) || 0) + 1);
  for (const el of root.querySelectorAll('*')) {
    bump(`<${el.localName}>`);
    for (const a of el.attributes) {
      const name = a.name.toLowerCase();
      bump(URL_ATTRS.has(name) && isNastyUrl(a.value) ? `${el.localName}@${name}=javascript:` : `${el.localName}@${name}`);
    }
  }
  return counts;
}

// before minus after, positives only.
export function diffInventory(before, after) {
  const gone = new Map();
  for (const [k, n] of before) { const d = n - (after.get(k) || 0); if (d > 0) gone.set(k, d); }
  return gone;
}

export function describeLint(gone, semis = 0) {
  const items = [...gone].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => n > 1 ? `${k} ×${n}` : k);
  if (semis) items.push(semis > 1 ? `; ×${semis}` : ';');
  return items;
}
