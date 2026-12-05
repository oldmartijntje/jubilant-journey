// The Rival Courts: two shadow roots, each with its OWN CustomElementRegistry,
// each defining its own <court-herald>. Same tag name, different heralds, no war.
// Where Scoped Custom Element Registries are missing, we explain ourselves and fall back.
import {CourtHerald} from './elements.mjs';

class NorthHerald extends CourtHerald {
  static fanfare = 'OYEZ! By order of the Northern Court, kindly be quiet.';
  static court = 'the Court of the North Lamp';
}
class SouthHerald extends CourtHerald {
  static fanfare = 'Hark! The Southern Court says the North is wrong.';
  static court = 'the Court of the South Lamp';
}

export function scopedRegistriesSupported() {
  try { return typeof CustomElementRegistry === 'function' && !!new CustomElementRegistry(); }
  catch { return false; }
}

// Our own constant markup for each court room; contains no petitions, only a herald tag.
const COURT_ROOM = (colour, text) => {
  const frag = document.createDocumentFragment();
  const style = document.createElement('style');
  style.textContent = `:host { display:block; padding:.6rem; border:2px solid ${colour}; border-radius:.6rem; --herald:${colour}; }`;
  const herald = document.createElement('court-herald');
  herald.textContent = text;
  frag.append(style, herald);
  return frag;
};

/** Build one court inside `host`. Returns {scoped, heraldClass}. */
function buildCourt(host, HeraldClass, colour, text) {
  if (scopedRegistriesSupported()) {
    const registry = new CustomElementRegistry();
    registry.define('court-herald', HeraldClass);
    let root;
    try {
      root = host.attachShadow({mode: 'open', customElementRegistry: registry});
    } catch {
      root = null;
    }
    if (root) {
      // Elements must be created *by* the scoped registry: createElement on the shadow root's
      // registry, via document.createElement(name, {customElementRegistry}).
      const style = document.createElement('style');
      style.textContent = `:host { display:block; padding:.6rem; border:2px solid ${colour}; border-radius:.6rem; --herald:${colour}; }`;
      let herald;
      try { herald = document.createElement('court-herald', {customElementRegistry: registry}); }
      catch { herald = document.createElement('court-herald'); }
      herald.textContent = text;
      root.append(style, herald);
      if (!(herald instanceof HeraldClass)) registry.initialize?.(root);
      const scoped = herald instanceof HeraldClass;
      return {scoped, root, herald};
    }
  }
  // Fallback: no scoped registries, so both courts must share the one global <court-herald>.
  const root = host.shadowRoot ?? host.attachShadow({mode: 'open'});
  root.append(COURT_ROOM(colour, text));
  return {scoped: false, root, herald: root.querySelector('court-herald')};
}

export function conveneRivalCourts(north, south, note) {
  const a = buildCourt(north, NorthHerald, '#2e5e8c', 'The North demands the last biscuit.');
  const b = buildCourt(south, SouthHerald, '#8c4a2e', 'The South has already eaten it.');
  const scoped = a.scoped && b.scoped;
  note.textContent = scoped
    ? 'Scoped Custom Element Registries granted: each court defined its own <court-herald>, and neither herald knows the other exists. Diplomacy achieved through encapsulation.'
    : 'Regrettably, this browser keeps a single registry for the whole realm, so both courts must share the Palace herald. ' +
      'In a browser with Scoped Custom Element Registries each court would define its own <court-herald> under the same name. ' +
      'The courts have been informed and are sulking identically.';
  note.dataset.scoped = String(scoped);
  return {scoped, north: a, south: b};
}
