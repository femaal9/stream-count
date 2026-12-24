// Stream Count service worker: l'app si apre anche offline.
// Pagina e dati: prima la rete (numeri freschi), poi la copia salvata. Font e icone: prima la copia.
const VERSION = "streamcount-v2";
const SHELL = ["./", "index.html", "app.js", "data.js", "manifest.webmanifest", "fonts/rubik-var.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon.svg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("streamcount-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const key = req.mode === "navigate" ? new URL("./", self.registration.scope).href : url.origin + url.pathname;
  if (req.mode === "navigate" || /\.(js|html|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copia = res.clone(); caches.open(VERSION).then(c => c.put(key, copia)); }
      return res;
    }).catch(async () => (await caches.match(key)) || Response.error()));
    return;
  }
  e.respondWith(caches.match(key).then(hit => hit || fetch(req)));
});
