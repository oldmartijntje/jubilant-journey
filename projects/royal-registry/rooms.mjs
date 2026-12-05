// Palace rooms by hash: #/throne-room, #/kitchens/:dish, #/gallery.
// URLPattern does the matching (with a modest regex understudy) and the Navigation API
// announces each move (with a hashchange understudy).

export const supports = {
  urlPattern: typeof URLPattern === 'function',
  navigation: 'navigation' in window && typeof navigation?.addEventListener === 'function',
  speculationRules: HTMLScriptElement.supports?.('speculationrules') ?? false,
};

const DISHES = {
  'lamp-soup': 'Lamp Soup: warm, faintly glowing, served in a sconce.',
  'semicolon-souffle': 'Semicolon Souffle. Bloop has already been at it; it is now a colon souffle.',
  'kale': 'Kale. The chef weeps. Bloop has left the building.',
};

const ROUTES = [
  {pattern: '/throne-room', render: () => ['The Throne Room', 'An empty throne, a dusty cushion, and a sign: "Back in 5 centuries."']},
  {pattern: '/kitchens/:dish', render: ({dish}) => ['The Royal Kitchens',
    DISHES[dish] ?? `The kitchens have never heard of "${dish}" but will boil it regardless.`]},
  {pattern: '/kitchens', render: () => ['The Royal Kitchens', 'Try #/kitchens/lamp-soup or #/kitchens/semicolon-souffle.']},
  {pattern: '/gallery', render: () => ['The Long Gallery', 'Portraits of moths, each staring at a lamp just out of frame.']},
];

function compile(pattern) {
  if (supports.urlPattern) {
    const p = new URLPattern({hash: pattern});
    return url => p.exec(url)?.hash.groups ?? null;
  }
  // Understudy: turn '/kitchens/:dish' into ^/kitchens/(?<dish>[^/]+)$
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
  return url => {
    const m = re.exec(new URL(url).hash.slice(1));
    return m ? (m.groups ?? {}) : null;
  };
}
const compiled = ROUTES.map(r => ({...r, match: compile(r.pattern)}));

export function resolve(url) {
  for (const r of compiled) {
    const groups = r.match(url);
    if (groups) return r.render(Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, decodeURIComponent(v ?? '')])));
  }
  return ['The Entrance Hall', 'Choose a room. Footmen are standing by, mostly asleep.'];
}

export function openPalace(titleEl, bodyEl, viaEl) {
  const show = (url, via) => {
    const [title, body] = resolve(url);
    titleEl.textContent = title;
    bodyEl.textContent = body;
    viaEl.textContent = via;
    document.querySelectorAll('nav.rooms a').forEach(a =>
      a.toggleAttribute('aria-current', a.href === url));
  };
  const how = `${supports.urlPattern ? 'URLPattern' : 'a regex understudy (URLPattern regrettably absent)'}, ` +
              `announced by ${supports.navigation ? 'the Navigation API' : 'the hashchange event (Navigation API regrettably absent)'}`;
  if (supports.navigation) {
    navigation.addEventListener('navigate', e => {
      if (!e.hashChange || !e.canIntercept) return;
      e.intercept({handler: async () => show(e.destination.url, `Matched by ${how}.`)});
    });
  } else {
    addEventListener('hashchange', () => show(location.href, `Matched by ${how}.`));
  }
  show(location.href, `Matched by ${how}.`);
}
