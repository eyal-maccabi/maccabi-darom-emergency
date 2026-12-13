// Service Worker — מסך בקרה חירום (ריבוי ערים)
// אסטרטגיה: network-first עם timeout קצר ונפילה למטמון — כך שעדכוני נתונים/קוד (כולל קבצי data/ מ-GitHub)
// מופיעים מיד כשיש רשת, ובלי רשת (או רשת איטית מ-4 שניות) האפליקציה והנתונים נטענים מהמטמון.
// (בעבר: cache-first — גרם להצגת נתונים ישנים עד רענון שני.)

const CACHE_NAME = "emergency-ashkelon-v20";
const APP_SHELL = [
  "./emergency-dashboard.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.includes("google.com") || url.hostname.includes("googleusercontent.com")) return;
  if (url.hostname === "api.github.com" || url.hostname.endsWith("workers.dev")) return;
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost" && url.port === "8792") return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
      const resp = await fetch(req, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (resp && resp.status === 200) cache.put(req, resp.clone());
      return resp;
    } catch (e) {
      const cached = await cache.match(req);
      if (cached) return cached;
      throw e;
    }
  })());
});
