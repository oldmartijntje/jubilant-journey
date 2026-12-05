// The Order of Precedence: <template> cloning plus element.before(), so that late arrivals
// cut into the queue ahead of anyone they outrank. To great scandal.

export const SEATED = [
  {name: 'The Duke of Dustshire', rank: 2, title: 'Duke'},
  {name: 'The Earl of Flutterby', rank: 4, title: 'Earl'},
  {name: 'Baron von Lampshade', rank: 6, title: 'Baron'},
  {name: 'A Commoner named Gerald', rank: 9, title: 'Commoner'},
];

// Who arrives, in order, when the doors open. `cut` is how they place themselves.
export const ARRIVALS = [
  {name: 'The Marquess of Wickham', rank: 3, title: 'Marquess', cut: 'rank'},
  {name: 'Viscount Mothball', rank: 5, title: 'Viscount', cut: 'rank'},
  {name: 'Sir Bartholomew Wigglesworth III', rank: 1, title: 'Knight (self-appointed Archduke)', cut: 'rank'},
  {name: 'Bloop', rank: 99, title: 'Gremlin', cut: 'front'},
  {name: 'A Second Commoner, also named Gerald', rank: 9, title: 'Commoner', cut: 'rank'},
];

const SCANDAL = {
  rank: (who, victim) => victim
    ? `${who.name} cuts in ahead of ${victim.dataset.name}. Gasps from the gallery.`
    : `${who.name} joins the back of the queue, as is proper. Nobody is interested.`,
  front: who => `${who.name} outranks nobody, yet walks straight to the front and eats the Duke's place card. Smelling salts are fetched.`,
};

export function makeGuest(template, guest) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.dataset.name = guest.name;
  node.dataset.rank = String(guest.rank);
  node.querySelector('.guest-name').textContent = guest.name;
  node.querySelector('.guest-title').textContent = guest.title;
  return node;
}

export function seat(queue, template, guests = SEATED) {
  queue.replaceChildren(...guests.map(g => makeGuest(template, g)));
}

/** Admit one guest. Returns a line for the Court Circular. */
export function admit(queue, template, guest) {
  const node = makeGuest(template, guest);
  node.classList.add('arrived');
  if (guest.cut === 'front' && queue.firstElementChild) {
    // Having eaten the place card, Bloop now holds rank 0 by right of digestion,
    // so nobody can later cut in ahead of him on the grounds that he is a gremlin.
    node.dataset.rank = '0';
    queue.firstElementChild.before(node);
    return SCANDAL.front(guest);
  }
  // The first person they strictly outrank (lower number = grander) gets cut in front of.
  const victim = [...queue.children].find(el => Number(el.dataset.rank) > guest.rank);
  if (victim) victim.before(node); else queue.append(node);
  return SCANDAL.rank(guest, victim);
}

export const order = queue => [...queue.children].map(el => el.dataset.name);
