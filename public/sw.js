/* TeamCore app-shell service worker.
 * App-shell caching + Web Push handlers. Registration is guarded in
 * src/lib/pwa.ts so this file never runs in Lovable preview/dev.
 */
const CACHE_VERSION = "club-shell-v4";
const OFFLINE_URL = "/offline.html";
const APP_SHELL = [OFFLINE_URL];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(APP_SHELL.map((url) => cache.add(new Request(url, { cache: "reload" })))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => /^(teamcore-shell-|club-shell-)/.test(k) && k !== CACHE_VERSION)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML navigations: network-first, fall back to cached shell or offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_VERSION);
          return (
            (await cache.match(OFFLINE_URL)) ||
            new Response("Offline", { status: 503, statusText: "Offline" })
          );
        }
      })(),
    );
    return;
  }

  // Same-origin static assets: cache-first with background refresh.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic") cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })(),
  );
});

/* ---------------- Web Push ---------------- */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "SHABANA FC", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "SHABANA FC";
  const options = {
    body: payload.body || "New notification",
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    tag: payload.tag || undefined,
    // iOS 16.4+ requires the notification to be user-visible. requireInteraction
    // and renotify improve reliability of display on iOS installed PWAs.
    requireInteraction: false,
    renotify: Boolean(payload.tag),
    data: { url: payload.url || "/" },
  };

  event.waitUntil(
    self.registration.showNotification(title, options).catch((err) => {
      // As a last-resort fallback show a generic notification so iOS never
      // silently drops the push (which counts against the site's quota).
      console.warn("[sw] showNotification failed", err);
      return self.registration.showNotification("SHABANA FC", {
        body: "You have a new update.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const origin = self.location.origin;
      const absolute = new URL(targetUrl, origin).href;

      for (const client of allClients) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === origin) {
            await client.focus();
            if ("navigate" in client && client.url !== absolute) {
              try {
                await client.navigate(absolute);
              } catch {
                /* ignore navigate failures on cross-scope clients */
              }
            }
            return;
          }
        } catch {
          /* ignore */
        }
      }
      await self.clients.openWindow(absolute);
    })(),
  );
});
