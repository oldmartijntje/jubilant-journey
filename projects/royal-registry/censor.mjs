// The Court Censor. Petitions are rendered ONLY through Element.setHTML() (the Sanitizer API)
// or, failing that, through textContent. Never innerHTML. The Censor has a very small pen.

export const ALLOWED = ['b', 'strong', 'i', 'em', 'u', 's', 'p', 'br', 'small', 'mark'];

export function sanitizerSupported() {
  return typeof Element.prototype.setHTML === 'function';
}

/** Count the offences in a petition by parsing it into an inert document (nothing executes there). */
export function auditPetition(petition) {
  const doc = new DOMParser().parseFromString(`<body>${petition}`, 'text/html');
  const all = [...doc.body.querySelectorAll('*')];
  const scripts = all.filter(e => e.localName === 'script').length;
  const handlers = all.reduce((n, e) => n + [...e.attributes].filter(a => /^on/i.test(a.name)).length, 0);
  const jsUrls = all.filter(e => /^\s*javascript:/i.test(e.getAttribute('href') ?? '')).length;
  const other = all.filter(e => !ALLOWED.includes(e.localName) && e.localName !== 'script').map(e => e.localName);
  return {scripts, handlers, jsUrls, other: [...new Set(other)]};
}

/**
 * Scrub `petition` into `target`. Returns {method, audit}.
 * method is 'sanitizer' (setHTML with our allow-list), 'sanitizer-default' (setHTML's own safe
 * defaults) or 'textContent' (the dignified fallback: the petition is read out verbatim, tags and all).
 */
export function censor(target, petition) {
  const audit = auditPetition(petition);
  if (sanitizerSupported()) {
    try {
      const config = {elements: ALLOWED};
      const sanitizer = typeof Sanitizer === 'function' ? new Sanitizer(config) : config;
      target.setHTML(petition, {sanitizer});
      return {method: 'sanitizer', audit};
    } catch {
      try { target.setHTML(petition); return {method: 'sanitizer-default', audit}; }
      catch { /* fall through to the quill */ }
    }
  }
  target.textContent = petition;
  return {method: 'textContent', audit};
}

export function verdict({method, audit}) {
  const struck = [];
  if (audit.scripts) struck.push(`${audit.scripts} <script> (confiscated)`);
  if (audit.handlers) struck.push(`${audit.handlers} on* handler${audit.handlers > 1 ? 's' : ''} (pruned)`);
  if (audit.jsUrls) struck.push(`${audit.jsUrls} javascript: link${audit.jsUrls > 1 ? 's' : ''} (defused)`);
  if (audit.other.length) struck.push(`unapproved tags: ${audit.other.map(t => `<${t}>`).join(' ')}`);
  if (method === 'textContent') {
    return 'The Sanitizer API is regrettably absent in this browser, so the Censor reads the petition out verbatim, ' +
      'markup and all, as plain text. Nothing was executed; nothing was rendered.' +
      (struck.length ? ` Offences noted for the record: ${struck.join('; ')}.` : '');
  }
  return struck.length
    ? `The Censor, via setHTML(), has struck out: ${struck.join('; ')}.`
    : 'The Censor finds this petition entirely respectable. Suspiciously so.';
}
