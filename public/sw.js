/* Service worker de Cap : coquille de l'application en cache, API toujours en réseau. */
const CACHE = "cap-shell-v2";
const scope = self.registration.scope;
const appUrl = (path) => new URL(path, scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon.svg"].map(appUrl)),
      )
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Navigation : réseau d'abord (pour recevoir la dernière version), cache en secours hors-ligne.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(appUrl("./"), copy)).catch(() => undefined);
          return response;
        })
        .catch(() => caches.match(appUrl("./")).then((cached) => cached || caches.match(appUrl("index.html")))),
    );
    return;
  }

  // Fichiers statiques (JS/CSS hachés, polices, icônes) : cache d'abord.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(appUrl("./")));
    }),
  );
});
