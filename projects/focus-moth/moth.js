// Focus Moth. Wherever keyboard focus goes, the moth goes.
// No packages, no build step. Everything is real buttons, links and dialogs.
"use strict";

const $ = id => document.getElementById(id);
const narrator = $("narrator");
const moth = $("moth");
const garden = $("garden");
const shed = $("shed");
const gerald = $("gerald");
const bloop = $("bloop");
const helpDialog = $("help-dialog");
const ballDialog = $("ball-dialog");

// ------------------------------------------------------------ the lamp bed
// Three rows of four, numbers planted out of order so you have to fly about.
const LAYOUT = [
  [7, 2, 11, 4],
  [1, 9, 5, 12],
  [10, 3, 8, 6],
];
const ROWS = LAYOUT.length, COLS = LAYOUT[0].length, TOTAL = ROWS * COLS;
const BLOOP_AFTER = [4, 9]; // Bloop borrows the moth after these lamps are lit

let nextLamp = 1;
let geraldMoved = false;
let mischief = true;
let bloopReturnTo = null;

for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const n = LAYOUT[r][c];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lamp grid-lamp";
    b.dataset.n = n; b.dataset.row = r; b.dataset.col = c;
    // the roving tabindex: exactly one lamp is a Tab stop, the rest are -1
    b.tabIndex = r === 0 && c === 0 ? 0 : -1;
    b.innerHTML = `<span class="bulb" aria-hidden="true"></span><span class="num" aria-hidden="true">${n}</span>` +
      `<span class="vh">Lamp ${n}</span><span class="vh state">, unlit</span>`;
    garden.append(b);
  }
}
const lampAt = (r, c) => garden.querySelector(`[data-row="${r}"][data-col="${c}"]`);
const isLit = el => el.classList.contains("lit");

function rove(to) {
  for (const l of garden.querySelectorAll(".grid-lamp")) l.tabIndex = l === to ? 0 : -1;
  to.focus();
}

garden.addEventListener("keydown", e => {
  const lamp = e.target.closest(".grid-lamp");
  if (!lamp) return;
  let r = +lamp.dataset.row, c = +lamp.dataset.col;
  const moves = {
    ArrowRight: [r, c + 1], ArrowLeft: [r, c - 1], ArrowDown: [r + 1, c], ArrowUp: [r - 1, c],
    Home: e.ctrlKey ? [0, 0] : [r, 0], End: e.ctrlKey ? [ROWS - 1, COLS - 1] : [r, COLS - 1],
  };
  if (!(e.key in moves)) return;
  e.preventDefault();
  const [nr, nc] = moves[e.key];
  if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) {
    say(`Bump. The moth flies into the garden wall. It is still at Lamp ${lamp.dataset.n}.`);
    moth.classList.remove("bump"); void moth.offsetWidth; moth.classList.add("bump");
    return;
  }
  rove(lampAt(nr, nc));
});

garden.addEventListener("click", e => {
  const lamp = e.target.closest(".grid-lamp");
  if (!lamp) return;
  const n = +lamp.dataset.n;
  if (isLit(lamp)) return say(`Lamp ${n} is already glowing.`);
  if (n !== nextLamp) return say(`Lamp ${n} stays dark. The lamps must be lit in order. Lamp ${nextLamp} is next.`);
  light(lamp);
  nextLamp++;
  $("lit-count").textContent = n;
  $("next-lamp").textContent = nextLamp > TOTAL ? "nothing, they are all lit" : `Lamp ${nextLamp}`;
  if (nextLamp > TOTAL) {
    say(`Lamp ${n} glows. All twelve lamps are lit! ${geraldMoved ? "" : "Now Gerald must get off the path."}`);
    tryOpenShed();
  } else {
    say(`Lamp ${n} glows. Lamp ${nextLamp} is next.`);
  }
  if (BLOOP_AFTER.includes(n)) setTimeout(bloopStealsFocus, 700);
});

function light(lamp) {
  lamp.classList.add("lit");
  lamp.querySelector(".state").textContent = ", lit";
}

// ------------------------------------------------------------ Gerald
gerald.addEventListener("keydown", e => {
  if (geraldMoved || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1 || e.key === " ") return;
  e.preventDefault();
  if (e.key.toLowerCase() === "g") {
    geraldMoved = true;
    gerald.classList.add("moved");
    gerald.querySelector(".critter-name").textContent = "Gerald, resting on the lawn";
    $("gerald-says").textContent = `Gerald: "HONK!" (He waddles off the path onto the lawn.)`;
    say(`You press G. Gerald honks and waddles onto the lawn. The path is clear.${nextLamp > TOTAL ? "" : " The shed still wants all twelve lamps lit."}`);
    tryOpenShed();
  } else {
    say(`Gerald does not move for "${e.key}". HONK.`);
  }
});
gerald.addEventListener("click", () => {
  if (geraldMoved) return say(`Gerald is resting on the lawn. He honks fondly.`);
  $("gerald-says").textContent = `Gerald: "HONK. I move for the first letter of my name. HONK."`;
  say(`Gerald says: HONK. I move for the first letter of my name.`);
});

// ------------------------------------------------------------ the inert shed
function tryOpenShed() {
  if (!shed.inert || nextLamp <= TOTAL || !geraldMoved) return;
  shed.inert = false;
  $("shed-wrap").classList.add("open");
  $("shed-status").textContent = "The shed door is open. Three lamps were hidden inside.";
  setTimeout(() => say("The shed door creaks open. Something glints inside. Tab onwards to find the hidden lamps."), 1200);
}

shed.addEventListener("click", e => {
  const lamp = e.target.closest(".hidden-lamp");
  if (!lamp) return;
  if (isLit(lamp)) return say(`You already lit ${lamp.dataset.name}.`);
  light(lamp);
  const left = shed.querySelectorAll(".hidden-lamp:not(.lit)").length;
  if (left) return say(`You light ${lamp.dataset.name}. ${left} hidden ${left === 1 ? "lamp" : "lamps"} to go.`);
  say(`You light ${lamp.dataset.name}. That is every lamp in the garden.`);
  $("end-text").textContent = "Every lamp is lit. The moths held their ball here. You can still fly about.";
  setTimeout(() => openDialog(ballDialog), 600);
});

// ------------------------------------------------------------ Bloop
function bloopStealsFocus() {
  if (!mischief || !bloop.hidden || document.querySelector("dialog[open]")) return;
  bloopReturnTo = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  bloop.hidden = false;
  bloop.focus();
  say("Bloop the gremlin has politely borrowed the moth. He says sorry, he only wanted to hold it. Press Tab to fly past him.");
}
function bloopLeaves(returnFocus) {
  if (bloop.hidden) return;
  bloop.hidden = true;
  if (returnFocus && bloopReturnTo && bloopReturnTo.isConnected) {
    const back = bloopReturnTo;
    bloopReturnTo = null;
    lastQuietFocus = performance.now();
    back.focus();
    say(`You fly past Bloop. He waves. The moth flutters back to ${describe(back)}.`);
  }
}
bloop.addEventListener("keydown", e => {
  if (e.key === "Tab") { e.preventDefault(); bloopLeaves(true); }
});
bloop.addEventListener("click", () => say("Bloop says: bloop. He is not letting go until you press Tab."));
bloop.addEventListener("blur", () => setTimeout(() => bloopLeaves(false), 0));

$("mischief-btn").addEventListener("click", e => {
  mischief = !mischief;
  e.currentTarget.setAttribute("aria-pressed", mischief);
  e.currentTarget.textContent = `Mischief: ${mischief ? "on" : "off"}`;
  say(mischief ? "Mischief is on. Bloop may borrow the moth." : "Mischief is off. Bloop has been sent to bed.");
});

// ------------------------------------------------------------ dialogs
// showModal() makes everything outside inert. We also wrap Tab inside the
// dialog (so the moth never escapes to the browser toolbar) and send focus
// back to whatever opened it when it closes.
const openers = new WeakMap();
function openDialog(d) {
  openers.set(d, document.activeElement);
  d.append(moth);
  d.showModal();
  placeMoth(document.activeElement);
}
for (const d of [helpDialog, ballDialog]) {
  d.addEventListener("close", () => {
    document.body.append(moth);
    const back = openers.get(d);
    if (back && back.isConnected) {
      lastQuietFocus = performance.now();
      back.focus();
      say(`The note is closed. The moth flutters back to ${describe(back)}.`);
    }
  });
  d.addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const f = [...d.querySelectorAll("button, a[href], input, [tabindex]:not([tabindex='-1'])")];
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}
$("help-btn").addEventListener("click", () => openDialog(helpDialog));
$("ball-close").addEventListener("click", () => ballDialog.close());
$("ball-dance").addEventListener("click", () => {
  ballDialog.classList.toggle("dancing");
  const p = $("ball-text");
  p.textContent = ballDialog.classList.contains("dancing")
    ? "You dance. The moth does a loop-the-loop. Gerald honks in three-four time."
    : "You sit this one out. Bloop plays a slow one.";
});

// ------------------------------------------------------------ narration
let sayTimer;
function say(text) {
  // clear then set, so repeating the same sentence is still announced
  clearTimeout(sayTimer);
  narrator.textContent = "";
  sayTimer = setTimeout(() => { narrator.textContent = text; }, 40);
}
function describe(el) {
  if (el.classList.contains("grid-lamp")) return `Lamp ${el.dataset.n}. It is ${isLit(el) ? "lit" : "unlit"}`;
  if (el.classList.contains("hidden-lamp")) return `${el.dataset.name}. It is ${isLit(el) ? "lit" : "unlit"}`;
  if (el === gerald) return geraldMoved ? "Gerald, resting on the lawn" : "Gerald, who is sitting on the path";
  if (el === bloop) return "Bloop";
  return `the ${el.textContent.trim().replace(/\s+/g, " ")} ${el.tagName === "A" ? "link" : el.tagName === "BUTTON" ? "button" : "heading"}`;
}

// ------------------------------------------------------------ the moth itself
function placeMoth(el) {
  let x = 18, y = 18; // the porch
  if (el && el !== document.body && el.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    x = r.right - 26; y = r.top - 22;
  }
  moth.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  moth.classList.toggle("resting", !el || el === document.body);
}
document.addEventListener("focusin", e => {
  const el = e.target;
  placeMoth(el);
  if (el === bloop) return; // Bloop does his own announcing
  if (bloopJustLeft()) return;
  say(`The moth flutters to ${describe(el)}.`);
});
document.addEventListener("focusout", e => { if (!e.relatedTarget) setTimeout(() => placeMoth(document.activeElement), 0); });
// when Bloop or a dialog hands the moth back, their own sentence wins over the focusin one
let lastQuietFocus = 0;
function bloopJustLeft() { return performance.now() - lastQuietFocus < 50; }
// things that move (Bloop popping up, Gerald waddling) take the moth along
for (const t of ["animationend", "transitionend"]) document.addEventListener(t, e => { if (!moth.contains(e.target)) placeMoth(document.activeElement); });
addEventListener("scroll", () => placeMoth(document.activeElement), { passive: true });
addEventListener("resize", () => placeMoth(document.activeElement));
placeMoth(null);

// ------------------------------------------------------------ the sign for mouse users
// Mouse users may watch. A real mouse click has detail >= 1; keyboard and
// screen-reader activation have detail 0, so those still work.
const sign = $("mouse-sign");
let signTimer;
function showSign() {
  sign.hidden = false;
  sign.classList.remove("wobble"); void sign.offsetWidth; sign.classList.add("wobble");
  clearTimeout(signTimer);
  signTimer = setTimeout(() => sign.classList.remove("wobble"), 800);
}
document.addEventListener("pointerdown", e => {
  if (e.pointerType !== "mouse" || e.target.closest("a[href]")) return;
  e.preventDefault(); // the moth stays where the keyboard put it
  showSign();
}, { capture: true });
document.addEventListener("click", e => {
  if (e.detail > 0 && e.target.closest("button")) {
    e.preventDefault();
    e.stopImmediatePropagation();
    showSign();
  }
}, { capture: true });
let wiggle = 0;
document.addEventListener("mousemove", e => { if ((wiggle += Math.abs(e.movementX) + Math.abs(e.movementY)) > 120) showSign(); }, { passive: true });
