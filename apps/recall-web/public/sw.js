/*
 * Lets Recall open without a connection, as far as saying so. It keeps that page and the opening scene, with nothing
 * personal in them. Everything else always comes from the network, so a shared phone never holds somebody's stories.
 */
const KEPT = "recall-offline-2";
const PAGE = "/offline.html";
// Kept on the device so the app opens on its scene at once. Raise the number in KEPT when a scene changes.
const SCENE = ["light", "dark", "sky-light", "sky-dark"].map((n) => `/opening/${n}.svg`);

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(KEPT)
      .then((c) => c.addAll([PAGE, ...SCENE].map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== KEPT) await caches.delete(name);
      // The page is asked for while this file wakes up, so it is never slower.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (e) => {
  if (SCENE.includes(new URL(e.request.url).pathname)) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((kept) => kept ?? fetch(e.request)));
    return;
  }
  if (e.request.mode !== "navigate") return;
  e.respondWith(
    (async () => {
      try {
        return (await e.preloadResponse) ?? (await fetch(e.request));
      } catch {
        return (await caches.match(PAGE)) ?? Response.error();
      }
    })(),
  );
});
