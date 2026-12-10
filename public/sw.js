/* SPE service worker: offline app shell. Same-origin GETs only; the optional proxy is never cached. */
const VERSION = "spe-v2";
// other caches (e.g. "spe-models-v1" for downloaded AI models) belong to the app and are kept
const BASE = new URL("./", self.location).pathname; // honours the GitHub Pages basePath

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll([BASE, BASE + "manifest.webmanifest", BASE + "icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => /^spe-v\d+$/.test(k) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const immutable = (p) => p.includes("/_next/static/") || p.includes("/ffmpeg/") || /\.(woff2?|wasm)$/.test(p);

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (req.headers.has("range")) return;

  if (req.mode === "navigate") {
    // network first so deploys show up; cached page (or the home page) when offline
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) caches.open(VERSION).then((c) => c.put(req, r.clone()));
          return r;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match(BASE))),
    );
    return;
  }

  if (immutable(url.pathname)) {
    // hashed / versioned assets: cache first
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((r) => {
            if (r.ok) caches.open(VERSION).then((c) => c.put(req, r.clone()));
            return r;
          }),
      ),
    );
    return;
  }

  // everything else: stale-while-revalidate
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((r) => {
          if (r.ok) caches.open(VERSION).then((c) => c.put(req, r.clone()));
          return r;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
