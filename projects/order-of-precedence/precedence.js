/* The Order of Precedence: the hall itself. The rules live in precedence-core.js. */
(function () {
  'use strict';
  const P = window.Precedence;
  const $ = id => document.getElementById(id);
  const queue = $('queue'), hall = $('hall'), tpl = $('guest-tpl'), heraldLog = $('herald');
  const banner = $('proclamation'), objection = $('objection'), objectBtn = $('btn-object');

  /* ---------------------------------------------------------------- support & fallbacks */
  const hasCommands = 'command' in HTMLButtonElement.prototype && 'commandForElement' in HTMLButtonElement.prototype;
  const hasPopover = typeof HTMLElement.prototype.showPopover === 'function';
  const hasModal = typeof window.HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function';
  document.documentElement.classList.toggle('no-popover', !hasPopover);
  document.documentElement.dataset.invokers = hasCommands ? 'native' : 'scripted';

  const isOpen = el => hasPopover ? el.matches(':popover-open') : el.classList.contains('open');
  const showPop = el => { if (isOpen(el)) return; hasPopover ? el.showPopover() : el.classList.add('open'); };
  const hidePop = el => { if (!isOpen(el)) return; hasPopover ? el.hidePopover() : el.classList.remove('open'); };
  const togglePop = el => (isOpen(el) ? hidePop(el) : showPop(el));
  const showModal = d => { if (d.open) return; hasModal ? d.showModal() : d.setAttribute('open', ''); };
  const closeDialog = (d, value) => {
    if (typeof d.close === 'function') d.close(value);
    else { d.returnValue = value; d.removeAttribute('open'); d.dispatchEvent(new Event('close')); }
  };

  /* Without invoker commands, the same buttons are driven from here. preventDefault keeps popovertarget out of it. */
  if (!hasCommands) {
    document.addEventListener('click', e => {
      const btn = e.target.closest('button[command][commandfor]');
      if (!btn || btn.disabled) return;
      const target = $(btn.getAttribute('commandfor'));
      if (!target) return;
      e.preventDefault();
      runCommand(btn.getAttribute('command'), target, btn);
    });
  }
  function runCommand(command, target, source) {
    switch (command) {
      case 'show-modal': return showModal(target);
      case 'close': return closeDialog(target, source.value);
      case 'toggle-popover': return togglePop(target);
      case 'show-popover': return showPop(target);
      case 'hide-popover': return hidePop(target);
      default: if (command.startsWith('--')) desk(command, source);
    }
  }

  /* ---------------------------------------------------------------- state */
  const params = new URLSearchParams(location.search);
  const seed = Number.parseInt(params.get('seed') ?? '', 10);
  const SEED = Number.isFinite(seed) ? seed : 1131;
  $('seed').textContent = String(SEED);
  let rand, lines, arrivals, offence, admitted;

  const order = () => [...queue.children].map(li => li.dataset.id);
  const li = id => queue.querySelector(`[data-id="${id}"]`);

  function stamp(g) {
    const node = tpl.content.cloneNode(true).firstElementChild;
    node.dataset.id = g.id;
    node.style.setProperty('--tint', g.tint);
    node.querySelector('.mono').textContent = g.mono;
    node.querySelector('.name').textContent = g.name;
    node.querySelector('.title').textContent = g.title;
    node.querySelector('.rank').textContent = `Rank ${g.rank}`;
    const dossier = node.querySelector('.dossier'), btn = node.querySelector('.dossier-button');
    dossier.id = `dossier-${g.id}`;
    btn.setAttribute('commandfor', dossier.id);
    btn.setAttribute('aria-label', `Dossier: ${g.name}`);
    btn.style.setProperty('anchor-name', `--dossier-${g.id}`);
    dossier.style.setProperty('position-anchor', `--dossier-${g.id}`);
    node.querySelector('.dossier-name').textContent = `${g.name}, ${g.title}`;
    node.querySelector('.dossier-motto').innerHTML = g.motto;
    node.querySelector('.dossier-rank').textContent = `Order of precedence: ${g.rank}`;
    if (!hasPopover) dossier.classList.add('fallback-pop');
    return node;
  }

  /* ---------------------------------------------------------------- the herald */
  let bannerTimer = 0;
  function herald(text) {
    const p = document.createElement('p');
    p.textContent = text;
    heraldLog.append(p);
    while (heraldLog.children.length > 6) heraldLog.firstElementChild.remove();
    heraldLog.scrollTop = heraldLog.scrollHeight;
    banner.textContent = text;
    showPop(banner);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => hidePop(banner), 2600);
  }

  /* ---------------------------------------------------------------- the queue, refreshed after every move */
  let focusId = null;
  function refresh() {
    const ids = order();
    if (!ids.includes(focusId)) focusId = ids[0] ?? null;
    [...queue.children].forEach((node, i) => {
      const g = P.ALL[node.dataset.id];
      node.tabIndex = node.dataset.id === focusId ? 0 : -1;
      node.setAttribute('aria-label', `Place ${i + 1}: ${g.name}, ${g.title}, rank ${g.rank}`);
      node.classList.toggle('out-of-place', i > 0 && P.rankOf(ids[i - 1]) > g.rank);
    });
    const inv = P.inversions(ids);
    $('disorder').textContent = !ids.length ? 'The queue is empty.' : inv === 0 ? 'In perfect order.' : `Out of order: ${inv} ${inv === 1 ? 'grievance' : 'grievances'}.`;
    $('disorder').dataset.inversions = String(inv);
    const ok = admitted.filter(a => a.ok).length, bad = admitted.length - ok;
    $('tally').textContent = admitted.length ? `${admitted.length} seated: ${ok} with propriety, ${bad} ${bad === 1 ? 'scandal' : 'scandals'}.` : 'Nobody has entered yet.';
    objectBtn.disabled = !offence;
    $('btn-admit').disabled = !ids.length;
    $('btn-chaos').disabled = ids.length < 2;
    $('btn-arrive').disabled = arrivals.length === 0;
  }

  function jostle(node) {
    node.classList.remove('jostled');
    void node.offsetWidth;
    node.classList.add('jostled');
  }

  /* One move, done with the real DOM methods. Returns the herald's line. */
  function perform(move, {announce = true} = {}) {
    const before = order();
    const a = li(move.actor), t = move.target ? li(move.target) : null;
    const hadFocus = document.activeElement === a;
    if (move.type === 'cut') t.before(a);
    else if (move.type === 'defer') t.after(a);
    else if (move.type === 'swap') {
      const mark = document.createComment('swap');
      a.replaceWith(mark);
      t.replaceWith(a);
      mark.replaceWith(t);
    } else if (move.type === 'banish') queue.lastElementChild.after(a);
    const expected = P.applyMove(before, move);
    if (order().join() !== expected.join()) throw new Error('the hall and the rules disagree');
    const wronged = P.offended(before, move);
    if (move.type !== 'banish') offence = wronged.length ? {move, wronged} : offence;
    if (hadFocus) a.focus();
    jostle(a);
    const line = P.proclaim(move, lines++);
    if (announce) herald(line);
    refresh();
    return line;
  }

  /* ---------------------------------------------------------------- the Lord Chamberlain's desk */
  function desk(command) {
    switch (command) {
      case '--chaos': {
        const move = P.planMove(order(), rand);
        if (move) perform(move); else herald('Everyone stands perfectly still. Suspicious.');
        break;
      }
      case '--admit': {
        const ids = order();
        if (!ids.length) return herald('The queue is empty; the hall is full of moths and goodwill.');
        const first = ids[0], g = P.ALL[first];
        const senior = P.sortedIds(ids)[0];
        const ok = P.rankOf(senior) === g.rank;
        const node = li(first);
        const wasFocused = document.activeElement === node;
        node.tabIndex = -1;
        node.removeAttribute('aria-label');
        hall.append(node);
        admitted.push({id: first, ok});
        if (offence && (offence.move.actor === first || !order().includes(offence.move.actor))) offence = null;
        herald(ok ? `Admitted to the Great Hall: ${g.name}. Precedence observed.`
          : `Admitted to the Great Hall: ${g.name}. Scandal! ${P.ALL[senior].name} still waits outside.`);
        refresh();
        if (wasFocused && queue.firstElementChild) queue.firstElementChild.focus();
        break;
      }
      case '--arrive': {
        const g = arrivals.shift();
        if (!g) return herald('The doors are shut. No more guests.');
        const node = stamp(g);
        if (queue.lastElementChild) queue.lastElementChild.after(node); else queue.append(node);
        jostle(node);
        herald(`Arriving: ${g.name}, who ${g.arrival}.`);
        refresh();
        break;
      }
      case '--restore': {
        const plan = P.restorePlan(order());
        plan.forEach(m => perform(m, {announce: false}));
        offence = null;
        herald(plan.length ? `The Lord Chamberlain restores precedence in ${plan.length} ${plan.length === 1 ? 'move' : 'moves'}. Gerald is unrepentant.`
          : 'The Lord Chamberlain finds the queue in perfect order, and is quietly disappointed.');
        refresh();
        break;
      }
      case '--reset': reset(); herald('The procession begins again. Places, everyone.'); break;
    }
  }
  queue.addEventListener('command', e => { if (e.command.startsWith('--')) desk(e.command, e.source); });

  /* ---------------------------------------------------------------- Objection! */
  objection.addEventListener('beforetoggle', e => { if (e.newState === 'open') writeCharge(); });
  if (!('onbeforetoggle' in HTMLDialogElement.prototype)) objectBtn.addEventListener('click', writeCharge, true);
  function writeCharge() {
    objection.returnValue = '';
    const charge = $('objection-charge');
    if (!offence) { charge.textContent = 'There is nothing to object to. Sir Bartholomew is pleased.'; return; }
    const names = offence.wronged.map(id => P.ALL[id].name);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    charge.textContent = `${P.ALL[offence.move.actor].name} has passed ${list}, who ${names.length > 1 ? 'outrank' : 'outranks'} them. How does the court rule?`;
  }
  objection.addEventListener('close', () => {
    const ruling = objection.returnValue;
    if (!offence || !ruling) return;
    const {actor} = offence.move;
    offence = null;
    if (ruling === 'sustained') {
      if (li(actor)) perform({type: 'banish', actor}); else refresh();
    } else if (ruling === 'overruled') {
      herald(actor === 'gerald' ? 'Objection overruled. Gerald honks in triumph.' : `Objection overruled. ${P.ALL[actor].name} stays put, smugly.`);
      refresh();
    }
  });

  /* ---------------------------------------------------------------- the keyboard walks the queue */
  queue.addEventListener('keydown', e => {
    const node = e.target.closest('.guest');
    if (!node || e.target !== node) return;
    const kids = [...queue.children], i = kids.indexOf(node);
    let go = null;
    if (e.altKey && e.key === 'ArrowUp') {
      if (i > 0) perform({type: 'cut', actor: node.dataset.id, target: kids[i - 1].dataset.id});
      e.preventDefault(); return;
    }
    if (e.altKey && e.key === 'ArrowDown') {
      if (i < kids.length - 1) perform({type: 'defer', actor: node.dataset.id, target: kids[i + 1].dataset.id});
      e.preventDefault(); return;
    }
    if (e.key === 'ArrowUp') go = kids[i - 1];
    else if (e.key === 'ArrowDown') go = kids[i + 1];
    else if (e.key === 'Home') go = kids[0];
    else if (e.key === 'End') go = kids.at(-1);
    else if (e.key === 'Enter' || e.key === ' ') { togglePop(node.querySelector('.dossier')); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    if (go) { focusId = go.dataset.id; refresh(); go.focus(); }
  });
  queue.addEventListener('focusin', e => {
    const node = e.target.closest('.guest');
    if (node && node.dataset.id !== focusId) { focusId = node.dataset.id; refresh(); }
  });
  /* Without the Popover API, Escape still closes the fallback popovers. */
  if (!hasPopover) document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('[popover].open').forEach(hidePop); });

  /* ---------------------------------------------------------------- begin */
  function reset() {
    rand = P.rng(SEED);
    lines = 0;
    arrivals = P.ARRIVALS.slice();
    offence = null;
    admitted = [];
    focusId = null;
    hall.replaceChildren();
    queue.replaceChildren(...P.openingQueue(SEED).map(id => stamp(P.ALL[id])));
    refresh();
  }
  reset();
  herald('Hear ye! The procession into the Great Hall is assembling. Strictly by rank. Allegedly.');
  window.__precedence = {order, perform, desk, get offence() { return offence; }, hasCommands, hasPopover};
})();
