const CACHE_NAME = "po-directory-v91";
const REF_FILES_CACHE_NAME = "dakmitra-batch-refs-v1";
const VENDOR_CDN_CACHE_NAME = "dakmitra-vendor-cdn-v3";

const IS_LOCAL_DEV =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1" ||
  self.location.hostname === "[::1]";

const LOCAL_ASSETS = [
  "./",
  "./manifest.json",
  "./icon-192.png",
  // Modular Stylesheets
  "./css/01-base-layout.css",
  "./css/02-components.css",
  "./css/03-views.css",
  "./css/03b-views-deferred.css",
  "./css/04-learn.css",
  "./css/05-superadmin.css",
  // Modular Scripts
  "./js/01-config.js",
  "./js/02-utils.js",
  "./js/03-ui-shell.js",
  "./js/04-data-sync.js",
  "./js/05-auth-profile.js",
  "./js/06-search-ai.js",
  "./js/07-directory-staff.js",
  "./js/08-records-upload.js",
  "./js/09-approvals-favs.js",
  "./js/11-feedback.js",
  "./js/12-learn-quiz.js",
  "./js/13-superadmin.js",
  "./js/14-ref-viewer.js",
  "./js/10-settings-boot.js",
];

const CDN_ASSETS = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js",
];

const GOOGLE_FONT_CSS_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400..800&display=swap";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    Promise.all([
      caches.open(CACHE_NAME).then((cache) =>
        // Bypass browser HTTP cache on install so GitHub Pages always delivers the latest CSS/JS
        cache.addAll(
          LOCAL_ASSETS.map((url) => new Request(url, { cache: "no-cache" }))
        )
      ),
      caches.open(VENDOR_CDN_CACHE_NAME).then((vendorCache) => {
        const cacheCdn = CDN_ASSETS.map(async (url) => {
          if (await vendorCache.match(url, { ignoreVary: true })) return;
          const res = await fetch(url);
          if (res && res.status === 200) return vendorCache.put(url, res);
        });

        // Fetch Google Font CSS + latin variable .woff2 once and serve from cache forever
        const cacheGoogleFont = (async () => {
          let cssRes = await vendorCache.match(GOOGLE_FONT_CSS_URL, {
            ignoreVary: true,
          });
          if (!cssRes) {
            const netRes = await fetch(GOOGLE_FONT_CSS_URL, { mode: "cors" });
            if (!netRes || netRes.status !== 200) return;
            await vendorCache.put(GOOGLE_FONT_CSS_URL, netRes.clone());
            cssRes = netRes;
          }
          const cssText = await cssRes.clone().text();
          const latinMatch = cssText.match(
            /\/\*\s*latin\s*\*\/[\s\S]*?url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/i
          );
          const fontUrl = latinMatch && latinMatch[1];
          if (
            fontUrl &&
            !(await vendorCache.match(fontUrl, { ignoreVary: true }))
          ) {
            const fontRes = await fetch(fontUrl, { mode: "cors" });
            if (fontRes && fontRes.status === 200) {
              await vendorCache.put(fontUrl, fontRes);
            }
          }
        })();

        return Promise.allSettled([...cacheCdn, cacheGoogleFont]);
      }),
    ])
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (
              key !== CACHE_NAME &&
              key !== REF_FILES_CACHE_NAME &&
              key !== VENDOR_CDN_CACHE_NAME
            ) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (!event.request.url.startsWith("http")) return;

  const isPublicAvatar = event.request.url.includes(
    "/storage/v1/object/public/avatars/"
  );

  if (
    (!isPublicAvatar && event.request.url.includes("supabase.co")) ||
    event.request.url.includes("generate_204") ||
    event.request.url.includes("postalpincode.in")
  ) {
    return;
  }

  const reqUrl = new URL(event.request.url);
  const isSameOrigin = reqUrl.origin === self.location.origin;
  const isNavigation =
    event.request.mode === "navigate" ||
    (isSameOrigin &&
      (reqUrl.pathname.endsWith("/") ||
        reqUrl.pathname.endsWith("/index.html")));
  const isPersistentVendorCdn =
    (reqUrl.hostname === "cdn.jsdelivr.net" &&
      (reqUrl.pathname.includes("/@supabase/supabase-js") ||
        reqUrl.pathname.includes("/fuse.js") ||
        reqUrl.pathname.includes("/pdfjs-dist@") ||
        reqUrl.pathname.includes("/xlsx/"))) ||
    reqUrl.hostname === "fonts.googleapis.com" ||
    reqUrl.hostname === "fonts.gstatic.com";
  const targetCacheName = isPersistentVendorCdn
    ? VENDOR_CDN_CACHE_NAME
    : CACHE_NAME;

  const cacheKey = isNavigation ? "./" : event.request;
  const fetchInput = isNavigation
    ? "./"
    : isSameOrigin
    ? event.request.url
    : event.request;
  const fetchInit =
    isNavigation || isSameOrigin ? { cache: "no-cache" } : undefined;

  let pendingCacheWrite = Promise.resolve();

  const fetchAndCache = () =>
    fetch(fetchInput, fetchInit)
      .then((networkResponse) => {
        const isCacheable = isNavigation
          ? Boolean(
              networkResponse &&
                networkResponse.status === 200 &&
                !networkResponse.redirected
            )
          : Boolean(
              networkResponse &&
                (networkResponse.status === 200 ||
                  (isPublicAvatar && networkResponse.type === "opaque"))
            );

        if (isCacheable) {
          const responseToCache = networkResponse.clone();
          pendingCacheWrite = caches
            .open(targetCacheName)
            .then((cache) => cache.put(cacheKey, responseToCache))
            .catch(() => {});
        }
        return networkResponse;
      })
      .catch(() => Response.error());

  // Local dev (localhost / 127.0.0.1): Network-First for local files, Cache fallback when offline
  if (IS_LOCAL_DEV && (isNavigation || isSameOrigin)) {
    const responsePromise = fetchAndCache().then(async (networkResponse) => {
      if (networkResponse && networkResponse.ok) return networkResponse;
      const cached = await caches
        .open(CACHE_NAME)
        .then((cache) => cache.match(cacheKey, { ignoreSearch: true }));
      return cached || networkResponse;
    });
    event.respondWith(responsePromise);
    event.waitUntil(responsePromise.then(() => pendingCacheWrite));
    return;
  }

  // Production (GitHub Pages) & cross-origin assets: Strict 0ms Cache-First (no redundant boot re-fetches)
  const ignoreSearch = reqUrl.hostname !== "fonts.googleapis.com";
  const responsePromise = caches
    .open(targetCacheName)
    .then((cache) => cache.match(cacheKey, { ignoreSearch, ignoreVary: true }))
    .then((cachedResponse) => cachedResponse || fetchAndCache());

  event.respondWith(responsePromise);
  event.waitUntil(responsePromise.then(() => pendingCacheWrite));
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = String(payload.title || "DakMitra Admin Alert");
  const body = String(
    payload.body || "New Superadmin update requires attention."
  );
  const badgeCount = Math.max(0, Number(payload.badgeCount ?? 1) || 0);
  const targetTab = payload.targetTab === "users" ? "users" : "alerts";
  const tag = String(payload.tag || "dakmitra-superadmin-badge");

  const tasks = [];

  if (typeof self.registration?.showNotification === "function") {
    tasks.push(
      self.registration.showNotification(title, {
        body,
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        tag,
        renotify: true,
        data: { targetTab, badgeCount },
      })
    );
  }

  if (typeof self.navigator?.setAppBadge === "function") {
    const badgeTask =
      badgeCount > 0
        ? self.navigator.setAppBadge(badgeCount)
        : self.navigator.clearAppBadge();
    tasks.push(Promise.resolve(badgeTask).catch(() => {}));
  }

  if (tasks.length > 0) {
    event.waitUntil(Promise.allSettled(tasks));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetTab =
    event.notification?.data?.targetTab === "users" ? "users" : "alerts";

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of allClients) {
        if (client.url.startsWith(self.location.origin)) {
          client.postMessage({
            type: "DAKMITRA_OPEN_SUPERADMIN_TAB",
            tab: targetTab,
          });
          if (typeof client.focus === "function") {
            await client.focus();
          }
          return;
        }
      }

      if (typeof self.clients.openWindow === "function") {
        await self.clients.openWindow(
          `./?saTab=${encodeURIComponent(targetTab)}`
        );
      }
    })()
  );
});
