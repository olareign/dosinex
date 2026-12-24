// Keeps two things only: the offline screen, and the scene shown while the app opens. Pages, sign-in and account data are never stored on the device.
const CACHE = "dosinex-offline-v3";
const OFFLINE = "/offline.html";
// Kept on the device so the app opens on its scene at once. Raise the version in CACHE when a scene changes.
const SCENE = ["light", "dark", "sky-light", "sky-dark"].map((name) => `/opening/${name}.svg`);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE, ...SCENE]))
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
  if (event.request.url && SCENE.includes(new URL(event.request.url).pathname)) {
    event.respondWith(caches.match(event.request).then((kept) => kept ?? fetch(event.request)));
    return;
  }
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
