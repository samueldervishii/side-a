// Keeps the app itself on the phone so it opens with no signal. The build fills in FILES and VERSION; requests to /api are never kept.
const VERSION = "__VERSION__", FILES = __FILES__;
addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => skipWaiting())));
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== VERSION).map((n) => caches.delete(n)))).then(() => clients.claim())));
addEventListener("fetch", (e) => { const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request.mode === "navigate" ? "/" : e.request)).then((r) => r || fetch(e.request))); });
