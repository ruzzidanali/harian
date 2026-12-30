// Keeps the app itself for when there is no signal, and shows notifications.
// It never stores answers from /api, so none of your data is kept here.
const CACHE = "harian-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

async function keep(request, response) {
  if (response.ok && response.type === "basic") (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  // These files never change, because their names do.
  if (url.pathname.startsWith("/_next/static/"))
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
  // Pages, the model and icons: newest first, saved copy when offline.
  else if (e.request.mode === "navigate" || url.pathname.startsWith("/model/") || url.pathname.startsWith("/icons/"))
    e.respondWith(fetch(e.request).then((r) => keep(e.request, r)).catch(async () =>
      (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" && (await caches.match("/"))) || Response.error()));
});

self.addEventListener("push", (e) => {
  let note = {};
  try { note = e.data.json(); } catch { /* show the plain one */ }
  e.waitUntil(self.registration.showNotification(note.title || "Harian", {
    body: note.body || "Open Harian", icon: "/icons/192.png", tag: note.url || "/", data: { url: note.url || "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", location.origin);
  if (url.origin !== location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (open) => {
    for (const c of open) if ("navigate" in c) { await c.focus(); return c.navigate(url.href).catch(() => self.clients.openWindow(url.href)); }
    return self.clients.openWindow(url.href);
  }));
});
