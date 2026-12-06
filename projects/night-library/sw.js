// The night porter. A service worker for the Night Library ONLY: it is registered with
// scope "./" from projects/night-library/, so it never sees any other room in the museum.
// It keeps one versioned cupboard (cache), throws out old cupboards of its own, and never
// touches caches belonging to other exhibits on the same origin.

const VERSION = "v1";
const PREFIX = "night-library-";
const CACHE = PREFIX + VERSION;
const BOOKS_AND_FURNITURE = [
  "./",
  "index.html",
  "library.css",
  "library.js",
  "books.js",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
];
const NICE_TO_HAVE = ["README.md"]; // kept if it can be fetched; the library still opens without it
const NEVER_KEEP = /\/lamp\.txt$/; // the power check must always ask the real network

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(BOOKS_AND_FURNITURE.map(u => new Request(u, { cache: "reload" })))
        .then(() => Promise.all(NICE_TO_HAVE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const candleLit = () => new Response("The power's out. (The lamp could not be reached.)", {
  status: 503, headers: { "content-type": "text/plain; charset=utf-8", "x-night-library": "candlelight" },
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (NEVER_KEEP.test(url.pathname)) {
    event.respondWith(fetch(req).catch(candleLit));
    return;
  }

  // Network first, so a reader online always gets the newest edition, and the cupboard is
  // topped up as they go. If the network is gone, the cupboard answers.
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh.ok && fresh.type === "basic") {
        const copy = fresh.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put(req.mode === "navigate" ? stripSearch(req) : req, copy)));
      }
      return fresh;
    } catch {
      const cupboard = await caches.open(CACHE);
      const kept = (await cupboard.match(req, { ignoreSearch: req.mode === "navigate" }))
        || (req.mode === "navigate" ? await cupboard.match("index.html") : undefined);
      return kept || new Response("This page was not in the cupboard when the power went out.", {
        status: 504, headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  })());
});

function stripSearch(req) {
  const u = new URL(req.url);
  u.search = "";
  return u.href;
}

self.addEventListener("message", event => {
  if (event.data?.ask !== "status" || !event.ports[0]) return;
  event.waitUntil(caches.open(CACHE).then(c => c.keys()).then(keys => {
    event.ports[0].postMessage({ cache: CACHE, count: keys.length, files: keys.map(k => new URL(k.url).pathname) });
  }));
});
