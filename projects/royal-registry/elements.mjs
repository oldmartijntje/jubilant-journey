// The Royal Registry of Components: the palace staff, each a Custom Element.
//   <royal-seal>     Declarative Shadow DOM: painted before any JS arrives.
//   <court-herald>   Reads things aloud (into a slot), with a fanfare.
//   <bloop-gremlin>  Eats semicolons typed near him. Refuses kale.
//   <signet-ring>    Form-associated via ElementInternals, with :state() custom states.
// Nothing here ever assigns a petition to innerHTML. Shadow templates are our own constant strings.

export const supports = {
  customElements: 'customElements' in window,
  declarativeShadowDom: Object.hasOwn(HTMLTemplateElement.prototype, 'shadowRootMode'),
  elementInternals: 'attachInternals' in HTMLElement.prototype,
  customStates: (() => { try { return CSS.supports('selector(:state(x))'); } catch { return false; } })(),
};

/* ------------------------------------------------------------------ royal-seal */

const SEAL_STYLE = `
  :host { display: inline-grid; place-items: center; width: var(--size, 7rem); aspect-ratio: 1;
          border-radius: 50%; background: radial-gradient(circle at 35% 30%, #c2414b, #7d1420 70%);
          box-shadow: inset 0 0 0 .35rem #9d1e2b, inset 0 0 0 .5rem #5b0d16, 0 .3rem .6rem #0005;
          color: #f6d98a; font: 600 .7rem/1.1 Georgia, serif; text-align: center; rotate: -6deg; }
  .crest { font-size: 2.1rem; line-height: 1; }
  .motto { letter-spacing: .08em; text-transform: uppercase; }
  :host([pressed]) { animation: press .4s ease-out; }
  @keyframes press { 40% { scale: .85; } }`;

export class RoyalSeal extends HTMLElement {
  connectedCallback() {
    // If the parser already attached a declarative shadow root, keep it: that is the whole point.
    if (this.shadowRoot) {
      this.dataset.paint ??= 'declarative';
    } else {
      const root = this.attachShadow({mode: 'open'});
      const style = document.createElement('style');
      style.textContent = SEAL_STYLE;
      const crest = Object.assign(document.createElement('span'), {className: 'crest', textContent: '}i{'});
      const motto = Object.assign(document.createElement('span'), {className: 'motto'});
      motto.append(document.createElement('slot'));
      root.append(style, crest, document.createElement('br'), motto);
      this.dataset.paint = 'imperative';
    }
    this.dataset.upgraded = 'yes';
  }
  press() {
    this.removeAttribute('pressed');
    void this.offsetWidth; // restart the animation, with dignity
    this.setAttribute('pressed', '');
  }
}
export const sealStyle = SEAL_STYLE;

/* ---------------------------------------------------------------- court-herald */

export class CourtHerald extends HTMLElement {
  static fanfare = 'Hear ye, hear ye!';
  static court = 'the Palace';
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = `
      :host { display: block; border-left: .35rem solid var(--herald, #6b3fa0); padding: .4rem .8rem;
              background: #fffaf0; margin: .5rem 0; font-family: Georgia, serif; }
      .fanfare { font-variant: small-caps; color: var(--herald, #6b3fa0); font-weight: bold; }
      .court { font-size: .75rem; color: #7a6a55; }`;
    const fanfare = Object.assign(document.createElement('div'), {className: 'fanfare'});
    fanfare.textContent = this.constructor.fanfare;
    const court = Object.assign(document.createElement('div'), {className: 'court'});
    court.textContent = `herald of ${this.constructor.court}`;
    root.append(style, fanfare, document.createElement('slot'), court);
    this.dataset.court = this.constructor.court;
  }
  /** Read aloud a node the Censor has already approved (never a raw string of HTML). */
  announce(node) {
    this.replaceChildren(node);
    this.animate?.([{background: '#f6d98a'}, {background: '#fffaf0'}], {duration: 600});
  }
}

/* --------------------------------------------------------------- bloop-gremlin */

export class BloopGremlin extends HTMLElement {
  #eaten = 0;
  #face; #tally;
  #onInput = e => this.#maybeEat(e.target);

  connectedCallback() {
    if (!this.shadowRoot) {
      const root = this.attachShadow({mode: 'open'});
      const style = document.createElement('style');
      style.textContent = `
        :host { display: inline-flex; gap: .5rem; align-items: center; font: .85rem ui-monospace, monospace;
                background: #213; color: #9f9; padding: .3rem .6rem; border-radius: 1rem; }
        .face { font-size: 1.2rem; display: inline-block; }
        :host([munching]) .face { animation: munch .25s 3; }
        :host([offended]) { background: #520; color: #fc9; }
        @keyframes munch { 50% { transform: scaleY(.6); } }`;
      this.#face = Object.assign(document.createElement('span'), {className: 'face', textContent: '(o.o)'});
      this.#tally = document.createElement('span');
      root.append(style, this.#face, this.#tally);
    }
    this.#render('Bloop is watching your semicolons.');
    for (const t of this.targets) t.addEventListener('input', this.#onInput);
  }
  disconnectedCallback() {
    for (const t of this.targets) t.removeEventListener('input', this.#onInput);
  }
  /** Fields "near" Bloop: those named in for="a b", else every text field in his section. */
  get targets() {
    const ids = (this.getAttribute('for') || '').split(/\s+/).filter(Boolean);
    if (ids.length) return ids.map(id => document.getElementById(id)).filter(Boolean);
    return [...(this.closest('section') ?? document).querySelectorAll('textarea, input[type=text]')];
  }
  get eaten() { return this.#eaten; }

  #maybeEat(field) {
    const v = field.value;
    if (/kale/i.test(v)) {
      this.setAttribute('offended', '');
      return this.#render('KALE detected. Bloop refuses to eat anything in this field.', '(ಠ_ಠ)');
    }
    this.removeAttribute('offended');
    const n = (v.match(/;/g) || []).length;
    if (!n) return;
    const caret = field.selectionStart ?? v.length;
    const before = (v.slice(0, caret).match(/;/g) || []).length;
    field.value = v.replaceAll(';', '');
    try { field.setSelectionRange(caret - before, caret - before); } catch { /* not all fields have carets */ }
    this.#eaten += n;
    this.setAttribute('munching', '');
    setTimeout(() => this.removeAttribute('munching'), 800);
    this.#render(n === 1 ? 'crunch.' : `${n} crunches!`, '(^o^)');
    this.dispatchEvent(new CustomEvent('bloop-ate', {detail: {count: n, total: this.#eaten}, bubbles: true}));
  }
  #render(msg, face = '(o.o)') {
    if (!this.#face) return;
    this.#face.textContent = face;
    this.#tally.textContent = `${msg}  [semicolons eaten: ${this.#eaten}]`;
  }
}

/* ----------------------------------------------------------------- signet-ring */

const CRESTS = [
  ['moth', '}i{', 'The Moth Rampant'],
  ['lamp', '(*)', 'The Lamp Eternal'],
  ['bloop', '(o.o)', 'The Gremlin Couchant'],
];

export class SignetRing extends HTMLElement {
  static formAssociated = true;
  static observedAttributes = ['required'];
  #internals; #buttons = []; #value = '';

  constructor() {
    super();
    this.#internals = this.attachInternals();
    const root = this.attachShadow({mode: 'open', delegatesFocus: true});
    const style = document.createElement('style');
    style.textContent = `
      :host { display: inline-flex; gap: .4rem; padding: .3rem; border-radius: .6rem; border: 2px dashed #b9a27a; }
      :host(:state(pressed)) { border-style: solid; border-color: #7d1420; background: #fbeaea; }
      :host(:state(disabled)) { opacity: .5; }
      button { font: 1rem ui-monospace, monospace; padding: .4rem .6rem; border-radius: .4rem; cursor: pointer;
               border: 1px solid #b9a27a; background: #fffaf0; }
      button[aria-pressed=true] { background: #7d1420; color: #f6d98a; border-color: #5b0d16; }`;
    root.append(style);
    for (const [value, glyph, title] of CRESTS) {
      const b = Object.assign(document.createElement('button'), {type: 'button', textContent: glyph, title});
      b.dataset.crest = value;
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', title);
      b.addEventListener('click', () => this.press(value));
      this.#buttons.push(b);
      root.append(b);
    }
    this.#internals.role = 'radiogroup';
  }
  connectedCallback() { this.#sync(); }
  attributeChangedCallback() { this.#sync(); }

  get form() { return this.#internals.form; }
  get name() { return this.getAttribute('name'); }
  get type() { return this.localName; }
  get value() { return this.#value; }
  set value(v) { this.#value = CRESTS.some(([c]) => c === v) ? v : ''; this.#sync(); }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  get willValidate() { return this.#internals.willValidate; }
  checkValidity() { return this.#internals.checkValidity(); }
  reportValidity() { return this.#internals.reportValidity(); }

  press(crest) {
    if (this.matches(':disabled')) return;
    this.value = crest;
    this.dispatchEvent(new Event('input', {bubbles: true}));
    this.dispatchEvent(new Event('change', {bubbles: true}));
  }

  formResetCallback() { this.value = ''; }
  formStateRestoreCallback(state) { this.value = state; }
  formDisabledCallback(disabled) {
    for (const b of this.#buttons) b.disabled = disabled;
    this.#state('disabled', disabled);
  }

  #state(name, on) {
    const s = this.#internals.states;
    if (!s) return;
    try { on ? s.add(name) : s.delete(name); } catch { /* very old builds wanted '--name'; we do not */ }
  }
  #sync() {
    const v = this.#value;
    for (const b of this.#buttons) b.setAttribute('aria-pressed', String(b.dataset.crest === v));
    this.#internals.setFormValue(v || null, v);
    this.#state('pressed', !!v);
    this.#state('empty', !v);
    if (!v && this.hasAttribute('required')) {
      this.#internals.setValidity({valueMissing: true}, 'A seal must be pressed.', this.#buttons[0]);
    } else {
      this.#internals.setValidity({});
    }
  }
}

/* -------------------------------------------------------------------- define */

export function defineStaff(registry = customElements) {
  const staff = {'royal-seal': RoyalSeal, 'court-herald': CourtHerald, 'bloop-gremlin': BloopGremlin};
  if (supports.elementInternals) staff['signet-ring'] = SignetRing;
  for (const [name, cls] of Object.entries(staff)) if (!registry.get(name)) registry.define(name, cls);
  return Object.keys(staff);
}
