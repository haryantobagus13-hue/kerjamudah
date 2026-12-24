/* Monetag publisher service worker integration */
self.options = {
    "domain": "5gvci.com",
    "zoneId": 12558869
};
self.lary = "";
importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw');

const CACHE = "kerjamudah-preview-v42";
const CORE_FILES = [
  "./index.html",
  "./app-v2.css",
  "./app-v2.js",
  "./services.html",
  "./feed.css",
  "./feed.js",
  "./styles.css",
  "./app.js",
  "./jobs.html",
  "./jobs.css",
  "./jobs.js",
  "./login.html",
  "./register.html",
  "./auth.css",
  "./auth.js",
  "./session.js",
  "./profile.html",
  "./profile.css",
  "./profile.js",
  "./explore.html",
  "./explore.js",
  "./chat.html",
  "./chat.js",
  "./public-profile.html",
  "./public-profile.js",
  "./connections.html",
  "./connections.js",
  "./friend-requests.html",
  "./friend-requests.js",
  "./blocked-users.html",
  "./blocked-users.js",
  "./social.css",
  "./social-redesign.css",
  "./admin.html",
  "./admin.js",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("kerjamudah-preview-") && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Always check the network first for page navigation so a stale cached
  // homepage cannot break the Back/Beranda navigation after a deployment.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        // HTML uses cache-busting query strings (for example jobs.js?v=...).
    // Match the precached canonical asset when the device is offline.
    const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Only the actual homepage may fall back to the cached homepage.
        if (url.pathname === "/" || url.pathname.endsWith("/index.html")) {
          const home = await caches.match("./index.html");
          if (home) return home;
        }
        return new Response("Halaman belum tersedia. Periksa koneksi internet lalu muat ulang.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })());
    return;
  }

  // Authentication code must be network-first so an old password-login script cannot survive a release.
  if (/\/(auth|session)\.js$/i.test(url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok && response.type === "basic") {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(request, { ignoreSearch: true });
        return cached || new Response("Layanan autentikasi belum tersedia. Periksa koneksi lalu muat ulang.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    })());
    return;
  }

  // Cache-first for other same-origin static assets. Cache version changes on releases.
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response("Konten belum tersedia. Periksa koneksi lalu muat ulang.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());});
