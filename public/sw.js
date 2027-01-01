const CACHE_VERSION = 'v4.1.0';
const SHELL_CACHE = `cobbledex-shell-${CACHE_VERSION}`;
const DATA_CACHE = `cobbledex-data-${CACHE_VERSION}`;
const SPRITE_CACHE = `cobbledex-sprites-${CACHE_VERSION}`;
const MAX_SPRITE_ENTRIES = 1800;

const CORE_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

const CORE_DATA_ASSETS = [
  '/data/dex-index.json',
  '/data/biomes-db.json',
  '/data/moves-db.json',
  '/data/abilities-db.json',
  '/data/sets-db.json',
  '/data/items-db.json'
];

const ALL_DATA_FILES = [
  '/data/dex-index.json',
  '/data/biomes-db.json',
  '/data/moves-db.json',
  '/data/abilities-db.json',
  '/data/sets-db.json',
  '/data/items-db.json',
  '/data/chunks/gen-1.json',
  '/data/chunks/gen-2.json',
  '/data/chunks/gen-3.json',
  '/data/chunks/gen-4.json',
  '/data/chunks/gen-5.json',
  '/data/chunks/gen-6.json',
  '/data/chunks/gen-7.json',
  '/data/chunks/gen-8.json',
  '/data/chunks/gen-9.json',
  ...['g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'bdsp', 'g9', 'hack'].map((g) => `/data/games/${g}.json`)
];

const SPRITE_HOSTS = new Set([
  'cobblemon.tools',
  'play.pokemonshowdown.com',
  'raw.githubusercontent.com'
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [shellCache, dataCache] = await Promise.all([
        caches.open(SHELL_CACHE),
        caches.open(DATA_CACHE)
      ]);
      await Promise.allSettled([
        ...CORE_SHELL_ASSETS.map((url) => shellCache.add(url)),
        ...CORE_DATA_ASSETS.map((url) => dataCache.add(url))
      ]);
      self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, DATA_CACHE, SPRITE_CACHE]);
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !validCaches.has(k)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CHECK_OFFLINE_STATUS') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        let cachedCount = 0;
        for (const url of ALL_DATA_FILES) {
          if (await cache.match(url)) cachedCount++;
        }
        const clients = await self.clients.matchAll({ includeUncontrolled: true });
        for (const client of clients) {
          client.postMessage({
            type: 'OFFLINE_STATUS',
            cachedCount,
            total: ALL_DATA_FILES.length,
            ready: cachedCount === ALL_DATA_FILES.length
          });
        }
      })()
    );
    return;
  }

  if (data.type === 'PRECACHE_ALL_DATA') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        let completed = 0;
        let cachedCount = 0;
        const total = ALL_DATA_FILES.length;
        for (const url of ALL_DATA_FILES) {
          try {
            const existing = await cache.match(url);
            if (existing) {
              cachedCount++;
            } else {
              const res = await fetch(url, { cache: 'no-cache' });
              if (res.ok) {
                await cache.put(url, res.clone());
                cachedCount++;
              }
            }
          } catch {
            // Ignore offline errors during background precache
          }
          completed++;
          const clients = await self.clients.matchAll({ includeUncontrolled: true });
          for (const client of clients) {
            client.postMessage({
              type: 'PRECACHE_PROGRESS',
              completed,
              cachedCount,
              total,
              ready: cachedCount === total
            });
          }
        }
      })()
    );
  }
});

async function trimSpriteCache() {
  const cache = await caches.open(SPRITE_CACHE);
  const keys = await cache.keys();
  if (keys.length > MAX_SPRITE_ENTRIES) {
    const excess = keys.length - MAX_SPRITE_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 1. SPA Navigation requests -> Network first with instant cache fallback to /index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const netRes = await fetch(request);
          if (netRes.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put('/index.html', netRes.clone());
          }
          return netRes;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
        }
      })()
    );
    return;
  }

  // 2. Local data JSON chunks -> Cache-first with background refresh
  if (url.origin === self.location.origin && url.pathname.startsWith('/data/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(DATA_CACHE);
        const cached = await cache.match(request);
        if (cached) {
          // Silently check freshness in background when online
          fetch(request)
            .then((res) => {
              if (res && res.ok) cache.put(request, res.clone());
            })
            .catch(() => {});
          return cached;
        }
        try {
          const netRes = await fetch(request);
          if (netRes.ok) await cache.put(request, netRes.clone());
          return netRes;
        } catch {
          return new Response(JSON.stringify({ offline: true }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      })()
    );
    return;
  }

  // 3. Same-origin static assets (JS/CSS/icons) -> Cache-first
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const netRes = await fetch(request);
          if (netRes.ok) cache.put(request, netRes.clone());
          return netRes;
        } catch {
          return Response.error();
        }
      })()
    );
    return;
  }

  // 4. External Pokémon sprites -> Cache-first with LRU eviction (minimal RAM/disk)
  if (SPRITE_HOSTS.has(url.hostname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SPRITE_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const netRes = await fetch(request);
          if (netRes.ok || netRes.type === 'opaque') {
            cache.put(request, netRes.clone()).then(() => trimSpriteCache());
          }
          return netRes;
        } catch {
          return Response.error();
        }
      })()
    );
  }
});
