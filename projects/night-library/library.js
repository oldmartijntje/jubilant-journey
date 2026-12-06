// The Night Library: shelves, reading room, lending card, the night porter and the candle.
import { BOOKS, byId } from "./books.js";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

// ---------- little drawings for the books ----------
const ART = {
  semicolon: `<circle cx="100" cy="40" r="16" fill="currentColor"/><circle cx="100" cy="100" r="16" fill="currentColor"/><path d="M114 104q0 30-26 44" stroke="currentColor" stroke-width="12" fill="none" stroke-linecap="round"/>`,
  goose: `<ellipse cx="96" cy="110" rx="46" ry="26" fill="#f4f1ea" stroke="currentColor" stroke-width="3"/><path d="M126 100q14-30 4-58" stroke="currentColor" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M126 100q14-30 4-58" stroke="#f4f1ea" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M136 40l18 4-16 6z" fill="#e2a93b"/><circle cx="132" cy="40" r="2.5" fill="currentColor"/><text x="66" y="62" font-size="28" fill="currentColor">;</text>`,
  egg: `<ellipse cx="100" cy="86" rx="38" ry="50" fill="#f4f1ea" stroke="currentColor" stroke-width="3"/><path d="M80 70l8 6 8-8 8 8 8-6" stroke="currentColor" stroke-width="2" fill="none"/>`,
  bread: `<path d="M50 120q-10-50 50-56 60 6 50 56z" fill="#d9a35b" stroke="currentColor" stroke-width="3"/><path d="M78 84l8 14M100 78l6 16M122 84l4 14" stroke="#8a5a26" stroke-width="4" stroke-linecap="round"/>`,
  sunpatch: `<path d="M30 130l40-70h80l-30 70z" fill="#f6d46b" opacity=".7"/><ellipse cx="110" cy="112" rx="26" ry="10" fill="currentColor" opacity=".25"/><text x="132" y="52" font-size="22" fill="currentColor">?!</text>`,
  paw: `<ellipse cx="100" cy="104" rx="24" ry="20" fill="currentColor"/><circle cx="72" cy="76" r="9" fill="currentColor"/><circle cx="90" cy="62" r="9" fill="currentColor"/><circle cx="110" cy="62" r="9" fill="currentColor"/><circle cx="128" cy="76" r="9" fill="currentColor"/>`,
  yarn: `<circle cx="96" cy="88" r="42" fill="#b48bc2" stroke="currentColor" stroke-width="3"/><path d="M62 70q34 10 64-12M58 94q40 6 76-20M66 116q36-4 66-36M80 50q-8 40 14 78" stroke="currentColor" stroke-width="2" fill="none"/><path d="M136 100q30 10 20 36" stroke="currentColor" stroke-width="3" fill="none"/>`,
  scarf: `<ellipse cx="100" cy="70" rx="14" ry="22" fill="#8a7a6a"/><path d="M70 60q-40-30-40 10 10 20 40 0zM130 60q40-30 40 10-10 20-40 0z" fill="#d8cfc4" stroke="currentColor" stroke-width="2"/><path d="M84 82h32v10H84zM104 90h10v40h-10z" fill="#9a6fa8"/><path d="M104 98h10M104 108h10M104 118h10" stroke="#fbf1ff" stroke-width="2"/><path d="M92 50l-8-16M108 50l8-16" stroke="currentColor" stroke-width="2"/>`,
  lamp: `<rect x="96" y="70" width="8" height="70" fill="currentColor"/><path d="M76 70l8-30h32l8 30z" fill="#e2a93b" stroke="currentColor" stroke-width="3"/><circle cx="100" cy="76" r="40" fill="#ffd36b" opacity=".25"/><path d="M146 56q8-8 14 0-6 8-14 0zM148 56q-6-10-14-4M148 56q-6 10-14 4" stroke="currentColor" stroke-width="2" fill="none"/>`,
  moon: `<path d="M120 30a52 52 0 1 0 0 104 40 40 0 1 1 0-104z" fill="#f2e6b8" stroke="currentColor" stroke-width="2"/><path d="M40 140q4-6 10 0-6 6-10 0z" fill="currentColor"/>`,
  sunbeam: `<path d="M20 10l60 0 100 150H90z" fill="#f6d46b" opacity=".5"/>${Array.from({ length: 24 }, (_, i) => `<circle cx="${60 + ((i * 37) % 90)}" cy="${30 + ((i * 53) % 110)}" r="${1 + (i % 3)}" fill="#fff8d0"/>`).join("")}`,
  hanky: `<path d="M50 60l50-24 50 24-50 70z" fill="#eef4fa" stroke="currentColor" stroke-width="3"/><path d="M60 64l40-18 40 18M100 46v80" stroke="#5b7f9e" stroke-width="2" fill="none"/>`,
  bell: `<path d="M70 110q0-60 30-60t30 60z" fill="#d9a441" stroke="currentColor" stroke-width="3"/><rect x="62" y="108" width="76" height="8" rx="4" fill="currentColor"/><circle cx="100" cy="124" r="7" fill="currentColor"/><text x="140" y="60" font-size="18" fill="currentColor">x154</text>`,
  candle: `<circle cx="100" cy="60" r="44" fill="#ffb43a" opacity=".22"/><path d="M84 140V78q16 5 32 0v62z" fill="#f3ead6" stroke="currentColor" stroke-width="2"/><path d="M100 36c8 10 9 18 0 28-9-10-8-18 0-28z" fill="#ffb43a"/>`,
};
const drawing = (name, caption) =>
  `<figure class="art"><svg viewBox="0 0 200 160" role="img" aria-label="${caption}">${ART[name] || ""}</svg><figcaption>${caption}</figcaption></figure>`;

// ---------- the shelf ----------
const shelf = $("shelf");
shelf.innerHTML = BOOKS.map((b, i) => `
  <li class="slot" style="--c:${b.colour};--ci:${b.ink};--tilt:${[0, -1.5, 1, 0, 2, -1, 0.5][i % 7]}deg;--h:${[100, 92, 97, 88, 95, 90, 99][i % 7]}%;--hf:${[1, .92, .97, .88, .95, .9, .99][i % 7]}">
    <button type="button" class="book pattern-${b.pattern}" data-id="${b.id}" aria-describedby="slip-${b.id}">
      <span class="book-title">${b.title}</span><span class="book-author">${b.author}</span>
    </button>
    <span class="slip" id="slip-${b.id}"></span>
  </li>`).join("");
const bookButton = id => shelf.querySelector(`.book[data-id="${id}"]`);

// The container queries decide the shape; we just read the answer back out of a custom property.
const layout = () => getComputedStyle(shelf).getPropertyValue("--layout").trim() || "unknown";
const shapeWords = { wide: "wide (a proper bookcase)", narrow: "narrow (books lying in a pile)", stool: "very narrow (a single book on a stool)" };
function sayShape() { if (!$("bookcase").offsetWidth) return; /* hidden while reading */ $("shape").textContent = "This shelf is: " + (shapeWords[layout()] || layout()) + "."; }
new ResizeObserver(sayShape).observe($("bookcase"));
$("alcove").addEventListener("input", e => {
  $("bookcase").style.inlineSize = e.target.value == 100 ? "" : e.target.value + "%";
});

// ---------- the reading room, with view transitions ----------
let current = null;
const stats = { started: 0, ready: 0, finished: 0, instant: 0, pseudos: [] };

function fillReader(book) {
  $("reader").style.setProperty("--c", book.colour);
  $("reader").style.setProperty("--ci", book.ink);
  $("reader-cover").className = "cover pattern-" + book.pattern;
  $("reader-title").textContent = book.title;
  $("reader-author").textContent = book.author;
  $("pages").innerHTML = `<p class="blurb">${book.blurb}</p>` + book.chapters.map(ch => `
    <section class="chapter"><h3>${ch.h}</h3>${ch.p.map(blk =>
      typeof blk === "string" ? `<p>${blk}</p>`
      : blk.art ? drawing(blk.art, blk.caption)
      : `<p class="honk"><span lang="x-goose">${blk.honk}</span> <span class="tr">${blk.tr}</span></p>`).join("")}
    </section>`).join("");
  showLoan();
}

// Run a DOM change as a view transition when we can, or just do it when we cannot.
function transition(change) {
  if (!document.startViewTransition || reduceMotion.matches || document.visibilityState === "hidden") {
    change(); stats.instant++; return Promise.resolve();
  }
  stats.started++;
  const t = document.startViewTransition(change);
  t.ready.then(() => {
    stats.ready++;
    stats.pseudos = document.documentElement.getAnimations({ subtree: true }).map(a => a.effect?.pseudoElement).filter(Boolean);
  }, () => {});
  return t.finished.then(() => { stats.finished++; });
}

function open(id, { push = true } = {}) {
  const book = byId(id);
  if (!book) return Promise.resolve();
  const btn = bookButton(id);
  btn.style.viewTransitionName = "book-cover";
  const done = transition(() => {
    btn.style.viewTransitionName = "";
    current = book;
    fillReader(book);
    root.dataset.view = "reader";
    $("shelf-view").hidden = true;
    $("reader").hidden = false;
    scrollTo(0, 0);
  });
  if (push) history.pushState({ book: id }, "", "?book=" + id);
  document.title = book.title + " · The Night Library";
  return done.then(() => $("back").focus({ preventScroll: true }));
}

function close({ push = true } = {}) {
  if (!current) return Promise.resolve();
  const btn = bookButton(current.id);
  const done = transition(() => {
    root.dataset.view = "shelf";
    $("reader").hidden = true;
    $("shelf-view").hidden = false;
    btn.style.viewTransitionName = "book-cover";
    current = null;
  });
  if (push) history.pushState({}, "", location.pathname);
  document.title = "The Night Library";
  return done.then(() => { btn.style.viewTransitionName = ""; btn.focus({ preventScroll: true }); });
}

shelf.addEventListener("click", e => { const b = e.target.closest(".book"); if (b) open(b.dataset.id); });
$("back").addEventListener("click", () => close());
$("to-top").addEventListener("click", e => { e.preventDefault(); scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" }); });
addEventListener("popstate", () => {
  const id = new URLSearchParams(location.search).get("book");
  if (id && byId(id)) open(id, { push: false }); else close({ push: false });
});

// ---------- lending, across tabs, by BroadcastChannel ----------
const me = Math.random().toString(36).slice(2, 10);
const loans = new Map(); // id -> { tab, when }
const channel = "BroadcastChannel" in window ? new BroadcastChannel("night-library-lending") : null;
const say = msg => channel && channel.postMessage({ ...msg, from: me });
let lastNews = "";

function showLoan() {
  for (const b of BOOKS) {
    const loan = loans.get(b.id), btn = bookButton(b.id), slip = $("slip-" + b.id);
    const state = !loan ? "" : loan.tab === me ? "mine" : "away";
    btn.closest(".slot").dataset.loan = state;
    slip.textContent = state === "mine" ? "On loan to you" : state === "away" ? "On loan (another tab)" : "";
  }
  if (current) {
    const loan = loans.get(current.id), borrow = $("borrow"), note = $("loan-note");
    if (!loan) {
      borrow.textContent = "Borrow this book"; borrow.disabled = false; borrow.dataset.act = "borrow";
      note.textContent = lastNews.startsWith(current.id + ":") ? lastNews.slice(current.id.length + 1) : "On the shelf. You may borrow it.";
    } else if (loan.tab === me) {
      borrow.textContent = "Return this book"; borrow.disabled = false; borrow.dataset.act = "return";
      note.textContent = "Borrowed by you. Due back before dawn.";
    } else {
      borrow.textContent = "On loan"; borrow.disabled = true; borrow.dataset.act = "";
      note.textContent = "Someone in another tab has borrowed this. You may still read it here in the reading room.";
    }
  }
  const mine = BOOKS.filter(b => loans.get(b.id)?.tab === me);
  $("card").innerHTML = mine.length
    ? mine.map(b => `<li><span class="stamp-mark" aria-hidden="true">DUE</span> ${b.title}</li>`).join("")
    : `<li class="empty">Nothing borrowed yet.</li>`;
}

function borrow(id) {
  if (loans.has(id)) return false;
  const when = Date.now();
  loans.set(id, { tab: me, when });
  say({ t: "borrow", id, when });
  lastNews = "";
  showLoan();
  return true;
}
function giveBack(id) {
  if (loans.get(id)?.tab !== me) return false;
  loans.delete(id);
  say({ t: "return", id });
  showLoan();
  return true;
}
$("borrow").addEventListener("click", () => {
  if (!current) return;
  if ($("borrow").dataset.act === "return") giveBack(current.id); else borrow(current.id);
});

if (channel) {
  channel.onmessage = ({ data: m }) => {
    if (!m || m.from === me) return;
    if (m.t === "hello") say({ t: "roll", loans: [...loans].filter(([, l]) => l.tab === me).map(([id, l]) => [id, l.when]) });
    if (m.t === "roll") for (const [id, when] of m.loans) if (!loans.has(id)) loans.set(id, { tab: m.from, when });
    if (m.t === "borrow") {
      const held = loans.get(m.id);
      // Two tabs reached for the same book at once: the earlier hand wins (ties go to the smaller name).
      if (held && held.tab === me && (held.when < m.when || (held.when === m.when && me < m.from))) say({ t: "borrow", id: m.id, when: held.when });
      else {
        if (held && held.tab === me) lastNews = m.id + ":Oh! Someone in another tab got there first.";
        loans.set(m.id, { tab: m.from, when: m.when });
      }
    }
    if (m.t === "return" && loans.get(m.id)?.tab === m.from) loans.delete(m.id);
    if (m.t === "bye") for (const [id, l] of [...loans]) if (l.tab === m.from) loans.delete(id);
    showLoan();
  };
  say({ t: "hello" });
  // When a tab closes, the night porter collects its books and puts them back.
  addEventListener("pagehide", () => say({ t: "bye" }));
  addEventListener("pageshow", e => { if (e.persisted) say({ t: "hello" }); });
}

// ---------- power: the lamp or the candle ----------
let powerOn = true;
function setPower(on, why = "") {
  powerOn = on;
  root.dataset.power = on ? "on" : "out";
  $("power").textContent = on
    ? "The lamp is on. The library is open."
    : "The power's out. The library is open by candlelight." + (why ? " " + why : "");
}
// lamp.txt is never kept by the night porter: if it cannot be fetched fresh, the power is out.
async function checkPower() {
  if (!navigator.onLine) { setPower(false); return false; }
  try {
    const r = await fetch("lamp.txt?t=" + Date.now(), { cache: "no-store" });
    setPower(r.ok);
    return r.ok;
  } catch { setPower(false); return false; }
}
addEventListener("online", checkPower);
addEventListener("offline", checkPower);
setInterval(() => { if (document.visibilityState === "visible") checkPower(); }, 20000);

// ---------- the night porter (service worker) ----------
const porter = { supported: "serviceWorker" in navigator, scope: null, cache: null, count: 0 };
async function askPorter() {
  const reg = await navigator.serviceWorker.ready;
  const worker = navigator.serviceWorker.controller || reg.active;
  const reply = await new Promise(resolve => {
    const ch = new MessageChannel();
    ch.port1.onmessage = e => resolve(e.data);
    worker.postMessage({ ask: "status" }, [ch.port2]);
    setTimeout(() => resolve(null), 3000);
  });
  if (reply) Object.assign(porter, reply);
  porter.scope = reg.scope;
  $("porter").textContent = reply
    ? `The night porter has put ${reply.count} things away for the night (in the "${reply.cache}" cupboard). If the internet goes out, the library stays open.`
    : "The night porter is on duty.";
  return porter;
}
if (porter.supported) {
  navigator.serviceWorker.register("sw.js", { scope: "./" })
    .then(() => askPorter())
    .catch(err => { $("porter").textContent = "The night porter could not start (" + err.message + "), so the library closes when the internet does."; });
  navigator.serviceWorker.addEventListener("message", e => { if (e.data?.candle) setPower(false); });
} else {
  $("porter").textContent = "This browser has no night porter (no service workers), so the library closes when the internet does. It is still open now.";
}

// ---------- installing ----------
let installEvent = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; $("install").hidden = false; });
$("install").addEventListener("click", async () => { if (!installEvent) return; installEvent.prompt(); await installEvent.userChoice; installEvent = null; $("install").hidden = true; });

// ---------- start ----------
const first = new URLSearchParams(location.search).get("book");
if (first && byId(first)) {
  current = byId(first);
  fillReader(current);
  root.dataset.view = "reader";
  $("shelf-view").hidden = true;
  $("reader").hidden = false;
  history.replaceState({ book: first }, "", location.href);
}
showLoan();
sayShape();
const powerChecked = checkPower();

window.library = {
  open, close, borrow, giveBack, layout, checkPower, askPorter, powerChecked,
  stats, me, porter,
  get power() { return powerOn; },
  get current() { return current && current.id; },
  loans: () => Object.fromEntries([...loans].map(([id, l]) => [id, l.tab === me ? "mine" : "away"])),
};
