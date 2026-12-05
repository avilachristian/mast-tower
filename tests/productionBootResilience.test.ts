import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, requestJson } from '../src/shared/api/client';
import { isChunkLoadError } from '../src/shared/pwa/bundleRecovery';
import {
  buildServiceWorkerSource,
  extractIndexEntryAssets,
  selectCorePrecacheUrls,
} from '../src/shared/pwa/swBuilder';
import { createWorkerApp } from '../worker/index';
import type { Env } from '../worker/types';
import { createTestD1 } from './helpers/d1';

function makeWorkerEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: createTestD1(),
    IMAGES_BUCKET: {
      get: async () => null,
      put: async () => null,
      delete: async () => undefined,
      list: async () => ({ objects: [], truncated: false }),
    } as unknown as Env['IMAGES_BUCKET'],
    ...overrides,
  };
}

describe('PWA Service Worker builder resilience', () => {
  it('precaches only the core shell and index.html entry assets, excluding lazy chunks and _headers', () => {
    const indexHtml = `<!doctype html>
      <html>
        <head>
          <script type="module" crossorigin src="/assets/index-ABC123.js"></script>
          <link rel="stylesheet" crossorigin href="/assets/index-DEF456.css">
        </head>
        <body><div id="root"></div></body>
      </html>`;

    const allDistFiles = [
      '_headers',
      'index.html',
      'manifest.webmanifest',
      'icons/icon.svg',
      'icons/icon-192.png',
      'icons/apple-touch-icon.png',
      'assets/index-ABC123.js',
      'assets/index-DEF456.css',
      'assets/MastTower3DShowcase-HUGE999.js',
      'assets/AdminWorkspace-XYZ789.js',
      'assets/ClientShowcaseView-QWE111.js',
    ];

    expect(extractIndexEntryAssets(indexHtml)).toEqual([
      'assets/index-ABC123.js',
      'assets/index-DEF456.css',
    ]);

    const selected = selectCorePrecacheUrls(allDistFiles, indexHtml);
    expect(selected).toEqual([
      '/',
      '/assets/index-ABC123.js',
      '/assets/index-DEF456.css',
      '/icons/apple-touch-icon.png',
      '/icons/icon-192.png',
      '/icons/icon.svg',
      '/manifest.webmanifest',
    ]);
    expect(selected).not.toContain('/_headers');
    expect(selected).not.toContain('/assets/MastTower3DShowcase-HUGE999.js');
    expect(selected).not.toContain('/assets/AdminWorkspace-XYZ789.js');
  });

  it('emits skipWaiting, allSettled precaching, and MIME validation against SPA HTML fallback poisoning', () => {
    const sw = buildServiceWorkerSource({
      appVersion: '1.0.0',
      buildId: 'deadbeef1234',
      precacheUrls: ['/', '/assets/index-ABC123.js'],
    });

    expect(sw).toContain('Promise.allSettled');
    expect(sw).toContain('self.skipWaiting()');
    expect(sw).toContain('isValidAssetResponse');
    expect(sw).toContain("cache: 'no-cache'");
    expect(sw).toContain('status: 404');
  });
});

describe('API client timeout and JSON validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws REQUEST_TIMEOUT (408) when a request stalls past timeoutMs', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    await expect(
      requestJson('/api/auth/me', { timeoutMs: 25 })
    ).rejects.toMatchObject({
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });
  });

  it('throws INVALID_API_RESPONSE (502) when an API endpoint returns 200 HTML instead of JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><html><body>SPA Fallback</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    );

    await expect(requestJson('/api/client/projects')).rejects.toMatchObject({
      status: 502,
      code: 'INVALID_API_RESPONSE',
    });
  });

  it('returns parsed JSON cleanly on valid 200 JSON responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ authenticated: false, user: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      })
    );

    const result = await requestJson<{ authenticated: boolean; user: null }>(
      '/api/auth/me'
    );
    expect(result).toEqual({ authenticated: false, user: null });
  });

  it('preserves structured ApiError for non-2xx JSON errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    await expect(requestJson('/api/admin/projects')).rejects.toBeInstanceOf(
      ApiError
    );
  });
});

describe('Bundle chunk error detection', () => {
  it('recognizes stale chunk and MIME mismatch errors across browsers', () => {
    expect(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://example.com/assets/ClientShowcaseView-OLD.js'
        )
      )
    ).toBe(true);
    expect(
      isChunkLoadError(new Error('Importing a module script failed.'))
    ).toBe(true);
    expect(
      isChunkLoadError(
        new Error(
          'Expected a JavaScript module script but the server responded with a MIME type of "text/html".'
        )
      )
    ).toBe(true);
    expect(isChunkLoadError(new Error('Normal validation failure'))).toBe(
      false
    );
  });
});

describe('Cloudflare Worker API fallback hardening', () => {
  it('returns JSON 404 for unknown /api/* routes instead of falling through to SPA ASSETS', async () => {
    const envWithAssets = makeWorkerEnv({
      ASSETS: {
        fetch: async () =>
          new Response('<!doctype html><html><body>SPA</body></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
      },
    });
    const app = createWorkerApp({ edgeCache: null });

    const res = await app.fetch(
      new Request('https://mast.example.com/api/does-not-exist'),
      envWithAssets
    );

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = (await res.json()) as { code: string; error: string };
    expect(body.code).toBe('NOT_FOUND');
  });

  it('returns structured JSON 500 on unexpected Worker/D1 errors', async () => {
    const brokenEnv = makeWorkerEnv({
      DB: {
        prepare: () => {
          throw new Error('D1 connection unavailable');
        },
        batch: async () => [],
      } as unknown as Env['DB'],
    });
    const app = createWorkerApp({ edgeCache: null });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await app.fetch(
        new Request('https://mast.example.com/api/client/projects'),
        brokenEnv
      );

      expect(res.status).toBe(500);
      expect(res.headers.get('content-type')).toContain('application/json');
      const body = (await res.json()) as { code: string; error: string };
      expect(body.code).toBe('INTERNAL_ERROR');
    } finally {
      errorSpy.mockRestore();
    }
  });
});
