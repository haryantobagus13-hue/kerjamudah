const CACHE = "kerjamudah-preview-v27";
const CORE_FILES = [
  "./index.html",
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

  // Cache exact static files only. Never substitute the homepage for a
  // missing stylesheet, script, image, or other request.
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    const network = fetch(request).then(async (response) => {
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    });
    if (cached) {
      event.waitUntil(network.catch(() => undefined));
      return cached;
    }
    try {
      return await network;
    } catch {
      return new Response("Konten belum tersedia. Periksa koneksi lalu muat ulang.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
