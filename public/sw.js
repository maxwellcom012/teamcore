/* SHABANA FC app-shell service worker.
 * App-shell caching + Web Push handlers. Registration is guarded in
 * src/lib/pwa.ts so this file never runs in Lovable preview/dev.
 */
const CACHE_VERSION = "club-shell-v14";
const OFFLINE_URL = "/offline.html";
const APP_SHELL_URL = "/";
const APP_SHELL = [OFFLINE_URL, APP_SHELL_URL, "/manifest.webmanifest", "/favicon.png"];

async function cacheCleanResponse(cache, request, response) {
  // Safari/iOS rejects redirected Responses returned from a service worker.
  // Never cache a response that was produced by an HTTP redirect chain.
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return;
  await cache.put(request, response.clone());
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.allSettled(
        APP_SHELL.map(async (url) => {
          const request = new Request(url, { cache: "reload" });
          const response = await fetch(request);
          await cacheCleanResponse(cache, request, response);
        }),
      );
      await self.skipWaiting();
    })(),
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

  // Never intercept dynamic app data: TanStack server functions, API routes,
  // and Supabase-backed calls. Caching these produces stale/empty payloads
  // (all-zero player stats, blank team stats) on returning visitors.
  if (
    url.pathname.startsWith("/_serverFn") ||
    url.pathname.startsWith("/_server") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/rest/") ||
    url.pathname.startsWith("/auth/v1") ||
    url.pathname.startsWith("/functions/v1")
  ) {
    return;
  }

  // Match analysis video must never enter the PWA cache: files are huge, are
  // served with Range requests, and are per-match working material.
  if (
    req.destination === "video" ||
    req.headers.has("range") ||
    /\.(mp4|m4v|mov|webm|mkv|avi|m3u8|ts)(\?|$)/i.test(url.pathname)
  ) {
    return;
  }

  // HTML navigations: network-first, fall back to cached same-URL, then app shell, then offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const fresh = await fetch(req);
          // Opportunistically cache successful navigations so the app can re-open offline.
          cacheCleanResponse(cache, req, fresh).catch(() => {});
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

  // JavaScript and CSS carry application behaviour. Always prefer the current
  // deployed version so installed devices cannot keep an old tagging form
  // after a release. The cached copy remains the offline fallback.
  if (req.destination === "script" || req.destination === "style") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const fresh = await fetch(req);
          cacheCleanResponse(cache, req, fresh).catch(() => {});
          return fresh;
        } catch {
          return (
            (await cache.match(req)) ||
            new Response("Offline", { status: 503, statusText: "Offline" })
          );
        }
      })(),
    );
    return;
  }

  // Other same-origin static assets: cache-first with background refresh.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          cacheCleanResponse(cache, req, res).catch(() => {});
          return res;
        })
        .catch(() => cached || new Response("Offline", { status: 503, statusText: "Offline" }));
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
      requireInteraction: Boolean(payload && payload.urgent),
      vibrate: payload && payload.urgent ? [200, 100, 200] : undefined,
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

    // Fire-and-forget presence receipt for wellness dispatches.
    if (payload && payload.push_id) {
      try {
        await fetch("/api/public/hooks/push-received", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ push_id: payload.push_id }),
          keepalive: true,
        });
      } catch (_e) {
        /* best-effort */
      }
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
      const destination = new URL(targetUrl, origin);
      const absolute = destination.origin === origin ? destination.href : new URL('/notifications', origin).href;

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
