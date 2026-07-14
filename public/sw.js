/* TeamCore app-shell service worker.
 * App-shell caching + Web Push handlers. Registration is guarded in
 * src/lib/pwa.ts so this file never runs in Lovable preview/dev.
 */
const CACHE_VERSION = "club-shell-v7";
const OFFLINE_URL = "/offline.html";
const APP_SHELL_URL = "/";
const APP_SHELL = [OFFLINE_URL, APP_SHELL_URL, "/manifest.webmanifest", "/favicon.png"];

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

  // HTML navigations: network-first, fall back to cached same-URL, then app shell, then offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const fresh = await fetch(req);
          // Opportunistically cache successful navigations so the app can re-open offline.
          if (fresh && fresh.ok && fresh.type === "basic") {
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          const cachedExact = await cache.match(req, { ignoreSearch: true });
          if (cachedExact) return cachedExact;
          const shell = await cache.match(APP_SHELL_URL);
          if (shell) return shell;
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
          if (res.ok && res.type === "basic") cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })(),
  );
});

/* ---------------- Web Push ---------------- */

self.addEventListener("push", (event) => {
  // iOS is uniquely strict: every push MUST synchronously call
  // showNotification inside event.waitUntil, or iOS silently drops future
  // pushes when the app is closed. We always show *something*, even on
  // malformed or empty payloads, and we do it as the single top-level
  // promise passed to waitUntil.
  const shownPromise = (async () => {
    let payload = {};
    try {
      if (event.data) {
        try {
          payload = event.data.json();
        } catch {
          payload = { title: "SHABANA FC", body: event.data.text() };
        }
      }
    } catch {
      payload = {};
    }

    const title = (payload && payload.title) || "SHABANA FC";
    const options = {
      body: (payload && payload.body) || "New notification",
      icon: (payload && payload.icon) || "/icons/icon-192.png",
      badge: (payload && payload.badge) || "/icons/icon-192.png",
      tag: (payload && payload.tag) || undefined,
      requireInteraction: false,
      renotify: Boolean(payload && payload.tag),
      data: { url: (payload && payload.url) || "/" },
    };

    try {
      await self.registration.showNotification(title, options);
    } catch (err) {
      // Last-resort fallback — iOS penalises silent pushes.
      console.warn("[sw] showNotification failed", err);
      await self.registration.showNotification("SHABANA FC", {
        body: "You have a new update.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });
    }
  })();

  event.waitUntil(shownPromise);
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
