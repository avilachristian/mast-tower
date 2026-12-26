import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const PWA_CACHE_PREFIX = 'mast2-pwa-';
const RECOVERY_STORAGE_KEY = 'mast2-bundle-recovery-ts-v1';
const RECOVERY_COOLDOWN_MS = 60_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /unable to preload css/i,
  /chunkloaderror/i,
  /loading chunk [\w-]+ failed/i,
  /expected a javascript module script/i,
];

export function isChunkLoadError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === 'string'
        ? err
        : '';
  if (!message) return false;
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}

/**
 * Clears ONLY Service Worker static asset caches (`mast2-pwa-*`) and unregisters
 * active Service Workers so stale hashed chunks cannot poison page boot.
 * Never touches IndexedDB or localStorage project records.
 */
export async function clearPwaAssetCachesAndUnregister(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // Ignore SW unregister errors
  }

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.allSettled(
        keys
          .filter((key) => key.startsWith(PWA_CACHE_PREFIX))
          .map((key) => window.caches.delete(key))
      );
    }
  } catch {
    // Ignore Cache Storage errors
  }
}

export function canAttemptAutoBundleRecovery(nowMs = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return true;
    const prevMs = Number.parseInt(raw, 10);
    return !Number.isFinite(prevMs) || nowMs - prevMs > RECOVERY_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function recordAutoBundleRecovery(nowMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, String(nowMs));
  } catch {
    // Ignore sessionStorage errors
  }
}

/**
 * Attempts a single bounded automatic recovery when a stale cached shell fails
 * to load a lazy route chunk after a Cloudflare deployment.
 */
export async function attemptAutoBundleRecovery(): Promise<boolean> {
  if (!canAttemptAutoBundleRecovery()) return false;
  recordAutoBundleRecovery();
  await clearPwaAssetCachesAndUnregister();
  window.location.reload();
  return true;
}

/**
 * User-triggered escape hatch (from Error Boundary or stuck loading spinner):
 * clears static PWA asset caches without touching user data in IndexedDB/localStorage,
 * then reloads the current page cleanly.
 */
export async function forceRefreshAppCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  await clearPwaAssetCachesAndUnregister();
  window.location.reload();
}

/**
 * React.lazy wrapper that detects stale-chunk / MIME-mismatch import failures
 * after a new deployment and triggers one-time self-healing cache recovery.
 */
export function lazyWithRecovery<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      if (isChunkLoadError(err) && canAttemptAutoBundleRecovery()) {
        const reloaded = await attemptAutoBundleRecovery();
        if (reloaded) {
          // Keep Suspense pending briefly while the browser navigates/reloads
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    }
  });
}
