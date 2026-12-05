// The Royal Registry: wires the staff into the palace and audits the visiting browser.
import {defineStaff, supports as staffSupports} from './elements.mjs';
import {conveneRivalCourts, scopedRegistriesSupported} from './courts.mjs';
import {censor, verdict, sanitizerSupported} from './censor.mjs';
import {seat, admit, ARRIVALS} from './precedence.mjs';
import {openPalace, supports as roomSupports} from './rooms.mjs';

const $ = s => document.querySelector(s);

/* --------------------------------------------------------- the Herald's Audit */
const audit = [
  ['Custom Elements', staffSupports.customElements, 'The staff could not be appointed.'],
  ['Declarative Shadow DOM', staffSupports.declarativeShadowDom, 'The first seal was painted by JS instead, after a short delay.'],
  ['ElementInternals (form-associated)', staffSupports.elementInternals, 'The signet ring cannot join forms; the form below is closed.'],
  ['Custom states, :state()', staffSupports.customStates, 'The ring still works; it simply cannot change its outfit.'],
  ['Scoped Custom Element Registries', scopedRegistriesSupported(), 'Both rival courts share one herald (see below).'],
  ['Sanitizer API, setHTML()', sanitizerSupported(), 'Petitions are read verbatim via textContent.'],
  ['Navigation API', roomSupports.navigation, 'Rooms are announced by hashchange instead.'],
  ['URLPattern', roomSupports.urlPattern, 'Rooms are matched by a regex understudy.'],
  ['Speculation Rules', roomSupports.speculationRules, 'The antechamber will be prepared only when you arrive.'],
];
const tbody = $('#audit tbody');
for (const [name, ok, shortfall] of audit) {
  const tr = document.createElement('tr');
  tr.dataset.ok = String(ok);
  const cells = [name, ok ? 'Granted' : 'Regrettably absent', ok ? '' : shortfall];
  for (const c of cells) tr.append(Object.assign(document.createElement('td'), {textContent: c}));
  tbody.append(tr);
}

/* ------------------------------------------------------------- appoint staff */
const appointed = defineStaff();
$('#appointed').textContent = appointed.map(n => `<${n}>`).join(', ');
await customElements.whenDefined('royal-seal');
for (const seal of document.querySelectorAll('royal-seal')) {
  const out = seal.parentElement.querySelector('.paint');
  if (out) out.textContent = seal.dataset.paint === 'declarative'
    ? 'painted declaratively, before any script ran'
    : 'painted by JavaScript, as a fallback';
}
document.querySelectorAll('royal-seal').forEach(s => s.addEventListener('click', () => s.press()));

/* ------------------------------------------------------------- signet ring form */
const form = $('#decree');
const result = $('#decree-result');
if (!staffSupports.elementInternals) {
  form.querySelector('fieldset').disabled = true;
  result.textContent = 'This browser lacks ElementInternals, so the signet ring cannot take part in forms. The decree is postponed indefinitely.';
} else {
  const ring = form.querySelector('signet-ring');
  const status = $('#ring-status');
  const showRing = () => {
    status.textContent = ring.validity.valid
      ? `Sealed with the ${ring.value} crest.`
      : ring.validationMessage;
  };
  ring.addEventListener('change', showRing);
  form.addEventListener('reset', () => queueMicrotask(showRing));
  showRing();
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    result.textContent = `Decree accepted. FormData: ${[...data].map(([k, v]) => `${k}=${v}`).join(', ')}`;
    document.querySelector('header royal-seal')?.press();
  });
  form.addEventListener('invalid', () => {
    result.textContent = `Decree refused: ${ring.validationMessage || 'the form is incomplete.'}`;
  }, true);
}

/* --------------------------------------------------------------- Court Censor */
const herald = $('#censor-herald');
const censorNote = $('#censor-verdict');
$('#petition-form').addEventListener('submit', e => {
  e.preventDefault();
  const petition = $('#petition').value;
  const p = document.createElement('div');
  const outcome = censor(p, petition); // setHTML (Sanitizer API) or textContent; never innerHTML
  herald.announce(p);
  censorNote.textContent = verdict(outcome);
  censorNote.dataset.method = outcome.method;
});

/* ------------------------------------------------------- Order of Precedence */
const queue = $('#queue');
const template = $('#guest-template');
const circular = $('#circular');
let next = 0;
const admitBtn = $('#admit');
seat(queue, template);
admitBtn.addEventListener('click', () => {
  const guest = ARRIVALS[next++];
  const li = document.createElement('li');
  li.textContent = admit(queue, template, guest);
  circular.prepend(li);
  if (next >= ARRIVALS.length) { admitBtn.disabled = true; admitBtn.textContent = 'The doors are closed'; }
});
$('#reseat').addEventListener('click', () => {
  next = 0; seat(queue, template); circular.replaceChildren();
  admitBtn.disabled = false; admitBtn.textContent = 'Open the doors to the next guest';
});

/* --------------------------------------------------------------- Rival Courts */
conveneRivalCourts($('#court-north'), $('#court-south'), $('#courts-note'));

/* -------------------------------------------------------------- Palace rooms */
openPalace($('#room-title'), $('#room-body'), $('#room-via'));
$('#spec-note').textContent = roomSupports.speculationRules
  ? 'Speculation Rules granted: the footmen are quietly preparing the Antechamber in advance. Walk through and it will report whether it was ready for you.'
  : 'Speculation Rules regrettably absent: the Antechamber will be prepared only when you arrive, like an ordinary room.';

document.documentElement.dataset.ready = 'yes';
