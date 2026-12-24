/*
 * Lets Recall open without a connection, as far as saying so. It keeps one page, with nothing personal on it. Everything
 * else always comes from the network, so a shared phone never holds somebody's stories.
 */
const KEPT = "recall-offline-1";
const PAGE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(KEPT)
      .then((c) => c.add(new Request(PAGE, { cache: "reload" })))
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
