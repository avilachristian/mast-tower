const CORE_STATIC_SHELL_FILES = new Set([
  'index.html',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
]);

/**
 * Extracts root-relative entry asset paths (main script/stylesheet) referenced
 * directly by the built index.html so the Service Worker precaches only the
 * lightweight app shell instead of firing dozens of concurrent requests for
 * every lazy route chunk during install.
 */
export function extractIndexEntryAssets(indexHtml: string): string[] {
  const found = new Set<string>();
  const attrRegex = /\b(?:src|href)=["'](\/assets\/[^"'?#]+)["']/gi;
  let match: RegExpExecArray | null = attrRegex.exec(indexHtml);
  while (match) {
    const assetPath = match[1]?.trim();
    if (assetPath) {
      found.add(assetPath.replace(/^\/+/, ''));
    }
    match = attrRegex.exec(indexHtml);
  }
  return Array.from(found).sort();
}

/**
 * Selects only the lightweight shell URLs to precache at install time.
 * Lazy route chunks are cached on demand once validated by Content-Type.
 */
export function selectCorePrecacheUrls(
  relativeFiles: string[],
  indexHtml = ''
): string[] {
  const entryAssets = new Set(extractIndexEntryAssets(indexHtml));
  const urls: string[] = [];

  for (const rel of relativeFiles) {
    if (CORE_STATIC_SHELL_FILES.has(rel) || entryAssets.has(rel)) {
      urls.push(rel === 'index.html' ? '/' : encodeURI(`/${rel}`));
    }
  }

  return Array.from(new Set(urls)).sort();
}

export function buildServiceWorkerSource(params: {
  appVersion: string;
  buildId: string;
  precacheUrls: string[];
  modelsBuildId?: string;
}): string {
  const { appVersion, buildId, precacheUrls, modelsBuildId = 'v1' } = params;

  return `/* Auto-generated offline service worker for Mast Tower */
const CACHE_PREFIX = 'mast2-pwa-';
const CACHE_NAME = '${'mast2-pwa-'}' + '${buildId}';
const IMAGE_CACHE_NAME = 'mast2-images-v1';
const MODEL_CACHE_PREFIX = 'mast2-models-';
const MODEL_CACHE_NAME = MODEL_CACHE_PREFIX + '${modelsBuildId}';
const MAX_IMAGE_CACHE_ENTRIES = 120;
const APP_VERSION = '${appVersion}';
const BUILD_ID = '${buildId}';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

const NON_HTML_ASSET_RE = /\\.(?:mjs|js|css|map|json|webmanifest|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|otf|glb|gltf|wasm)$/i;

function isHtmlResponse(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

function isValidAssetResponse(pathname, response) {
  if (!response || !response.ok) return false;
  if (NON_HTML_ASSET_RE.test(pathname) && isHtmlResponse(response)) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const results = await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (!isValidAssetResponse(url, response)) {
            throw new Error('Invalid precache response for ' + url + ' (' + response.status + ')');
          }
          const cleanResponse = response.redirected
            ? new Response(response.body, {
                status: response.status,
                statusText: response.statusText,
                headers: response.headers,
              })
            : response;
          await cache.put(url, cleanResponse);
        })
      );
      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        throw new Error('Failed to precache ' + failed.length + ' core shell asset(s)');
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) ||
                (key.startsWith(MODEL_CACHE_PREFIX) && key !== MODEL_CACHE_NAME)
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: APP_VERSION, buildId: BUILD_ID });
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept update-check or live auth/admin/client API endpoints with cached assets.
  if (url.pathname === '/sw.js' || url.pathname === '/version.json' || url.pathname === '/_headers') {
    return;
  }

  if (url.pathname.startsWith('/api/images/')) {
    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached && !isHtmlResponse(cached)) return cached;
        if (cached) {
          await cache.delete(request);
        }
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok && !isHtmlResponse(networkResponse)) {
            await cache.put(request, networkResponse.clone());
            const keys = await cache.keys();
            if (keys.length > MAX_IMAGE_CACHE_ENTRIES) {
              await Promise.all(
                keys
                  .slice(0, keys.length - MAX_IMAGE_CACHE_ENTRIES)
                  .map((key) => cache.delete(key))
              );
            }
          }
          return networkResponse;
        } catch {
          return new Response('Offline', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  if (url.pathname.startsWith('/models/')) {
    event.respondWith(
      caches.open(MODEL_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached && isValidAssetResponse(url.pathname, cached)) return cached;
        if (cached) {
          await cache.delete(request);
        }
        try {
          const networkResponse = await fetch(request);
          if (
            networkResponse.type === 'basic' &&
            isValidAssetResponse(url.pathname, networkResponse)
          ) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return new Response('Offline', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkResponse = await fetch(url.toString(), {
            cache: 'no-cache',
            credentials: 'same-origin',
          });
          if (
            networkResponse.ok &&
            !networkResponse.redirected &&
            isHtmlResponse(networkResponse)
          ) {
            void cache.put('/', networkResponse.clone()).catch(() => undefined);
          }
          return networkResponse;
        } catch {
          const cachedIndex = await cache.match('/');
          if (cachedIndex) return cachedIndex;
          return new Response('Offline — open the app once while online to finish caching.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached && isValidAssetResponse(url.pathname, cached)) {
        return cached;
      }
      if (cached) {
        await cache.delete(request);
      }
      try {
        const networkResponse = await fetch(request);
        if (NON_HTML_ASSET_RE.test(url.pathname) && isHtmlResponse(networkResponse)) {
          // Cloudflare SPA fallback returned index.html for a deleted hashed chunk.
          // Return 404 without caching so the client can trigger stale-bundle recovery.
          return new Response('Asset not found', {
            status: 404,
            statusText: 'Not Found',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
        if (
          networkResponse.type === 'basic' &&
          isValidAssetResponse(url.pathname, networkResponse)
        ) {
          void cache.put(request, networkResponse.clone()).catch(() => undefined);
        }
        return networkResponse;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })
  );
});
`;
}
