/*
 * QCMS service worker.
 *
 * - Hashed Next.js chunks, fonts, icons, and the favicon use cache-first.
 * - Page navigations use network-first. When the network is unavailable,
 *   the self-contained /offline.html page is shown.
 * - API calls and auth routes are never intercepted or cached. Pages are
 *   never cached either, so users never see stale or private data.
 *
 * A new worker waits until the user clicks "Reload" in the app (see
 * pwa-register.tsx), so an update never reloads a page during form input.
 */

const VERSION = "v1";
const STATIC_CACHE = `qcms-static-${VERSION}`;
const ASSET_CACHE = `qcms-assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";
// One production build has about 80 hashed files. This leaves room for the
// next build while old entries are trimmed oldest-first.
const ASSET_CACHE_LIMIT = 160;

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => undefined),
          ),
        ),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("qcms-") && key !== STATIC_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isCacheableAsset(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname.startsWith("/icons/")) return true;
  if (url.pathname === "/favicon.ico") return true;
  return false;
}

async function trimAssetCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - ASSET_CACHE_LIMIT;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Cache only complete, same-origin 200 responses. Never cache redirects.
  if (response && response.ok && !response.redirected && response.type === "basic") {
    await cache.put(request, response.clone());
    trimAssetCache(cache).catch(() => undefined);
  }
  return response;
}

async function networkFirstNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(STATIC_CACHE);
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response(
      "<!doctype html><title>Offline · QCMS</title><h1>You are offline</h1><p>Check your connection and try again.</p>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // API calls and auth routes are private. Never handle or cache them.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (request.mode === "navigate") {
    // Never cache page responses. They can contain private QC data.
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Only static, content-hashed assets are cached. Everything else passes
  // straight to the network.
  if (isCacheableAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
