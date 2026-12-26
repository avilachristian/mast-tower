import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { estimateInlineImagesUsage } from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import {
  MAX_SYNC_INTERVAL_MINUTES,
  MIN_SYNC_INTERVAL_MINUTES,
} from '@/shared/storage/cloudSync';
import { formatStorageBytes } from '@/shared/storage/r2Quota';
import {
  doesSafetyRecordNeedSync,
  hydrateSafetyCloudWorkspace,
  syncActiveSafetyProjectNow,
  syncAllPendingSafetyProjects,
  useSafetyWorkspaceStore,
} from '@/shared/storage/safetyCloudSync';

const INTERVAL_PRESETS = [5, 15, 30, 60] as const;

function formatCountdownShort(msRemaining: number): string {
  if (msRemaining <= 0) return 'due';
  const totalSec = Math.ceil(msRemaining / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.ceil(totalSec / 60);
  return `${mins}m`;
}

function formatCountdownDetailed(msRemaining: number): string {
  if (msRemaining <= 0) return 'Due now';
  const totalSec = Math.ceil(msRemaining / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function SafetyCloudSyncControls() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const customInputId = useId();

  const projects = useSafetyWorkspaceStore((s) => s.projects);
  const activeProjectId = useSafetyWorkspaceStore((s) => s.activeProjectId);
  const isSyncing = useSafetyWorkspaceStore((s) => s.isSyncing);
  const lastSyncedAt = useSafetyWorkspaceStore((s) => s.lastSyncedAt);
  const lastError = useSafetyWorkspaceStore((s) => s.lastError);
  const pendingDeleteIds = useSafetyWorkspaceStore((s) => s.pendingDeleteIds);
  const autoSyncEnabled = useSafetyWorkspaceStore((s) => s.autoSyncEnabled);
  const intervalMinutes = useSafetyWorkspaceStore((s) => s.intervalMinutes);
  const nextAutoSyncAt = useSafetyWorkspaceStore((s) => s.nextAutoSyncAt);
  const setAutoSyncConfig = useSafetyWorkspaceStore((s) => s.setAutoSyncConfig);
  const offlineCached = useAuthStore((s) => s.offlineCached);

  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState(String(intervalMinutes));

  useEffect(() => {
    setCustomMinutes(String(intervalMinutes));
  }, [intervalMinutes]);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), open ? 1000 : 15_000);
    return () => window.clearInterval(timer);
  }, [open, nextAutoSyncAt]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeRecord = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const activeDisplayName =
    activeRecord?.state.reportDetails?.projectName?.trim() ||
    activeRecord?.state.projectName ||
    'Safety Workspace';

  const activeNeedsSync = doesSafetyRecordNeedSync(activeRecord ?? undefined);
  const activeStagedImages = useMemo(
    () => estimateInlineImagesUsage(activeRecord?.state),
    [activeRecord?.state]
  );
  const totalUnsyncedProjects = useMemo(
    () => projects.filter((p) => doesSafetyRecordNeedSync(p)).length,
    [projects]
  );

  const isOffline = offlineCached || !browserOnline;
  const isConflict = activeRecord?.syncStatus === 'conflict';
  const remainingMs =
    autoSyncEnabled && nextAutoSyncAt !== null
      ? Math.max(0, nextAutoSyncAt - nowMs)
      : null;

  const totalPendingOps = totalUnsyncedProjects + pendingDeleteIds.length;

  let pillClass =
    'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200';
  let pillLabel =
    remainingMs !== null ? `Synced · ${formatCountdownShort(remainingMs)}` : 'Synced';

  if (isOffline) {
    pillClass = 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300';
    pillLabel =
      totalPendingOps > 0 ? `Offline (${totalPendingOps} local)` : 'Offline Mode';
  } else if (isSyncing) {
    pillClass = 'bg-sky-50 text-sky-700 border-sky-200';
    pillLabel = 'Syncing...';
  } else if (isConflict) {
    pillClass = 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300';
    pillLabel = 'Sync Conflict';
  } else if (activeNeedsSync || totalPendingOps > 0) {
    pillClass = 'bg-sky-600 hover:bg-sky-700 text-white border-sky-600';
    pillLabel =
      activeStagedImages.uniqueCount > 0
        ? `Sync (${activeStagedImages.uniqueCount} ${activeStagedImages.uniqueCount === 1 ? 'photo' : 'photos'})`
        : totalPendingOps > 1
          ? `Sync (${totalPendingOps})`
          : 'Sync Changes';
  }

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(customMinutes, 10);
    if (!Number.isFinite(parsed)) return;
    setAutoSyncConfig({ autoSyncEnabled: true, intervalMinutes: parsed });
  };

  return (
    <div ref={containerRef} className="sm:relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Safety Officer Cloud Sync & Offline Storage"
        className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer shadow-2xs ${pillClass}`}
      >
        {isOffline ? (
          <CloudOff className="w-3.5 h-3.5 shrink-0" />
        ) : isSyncing ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : isConflict ? (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        ) : activeNeedsSync || totalPendingOps > 0 ? (
          <CloudUpload className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Check className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="whitespace-nowrap">{pillLabel}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Safety Cloud Sync Settings"
          className="absolute left-3 right-3 sm:left-auto sm:right-0 top-full mt-1.5 sm:w-80 rounded-xl border border-slate-200 bg-white shadow-xl p-3.5 z-50 text-xs space-y-3"
        >
          {/* Active Project Status */}
          <div className="space-y-1 border-b border-slate-100 pb-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 truncate">
                {activeDisplayName}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                  isOffline
                    ? 'bg-amber-100 text-amber-800'
                    : isConflict
                      ? 'bg-rose-100 text-rose-700'
                      : activeNeedsSync
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {isOffline
                  ? 'Offline'
                  : isConflict
                    ? 'Conflict'
                    : activeRecord?.syncStatus === 'local_only'
                      ? 'Local Draft'
                      : activeNeedsSync
                        ? 'Unsynced'
                        : 'Synced'}
              </span>
            </div>

            <p className="text-[11px] text-slate-500">
              {isOffline
                ? 'Edits, new safety projects, and photos are saved locally in IndexedDB and will sync when you reconnect.'
                : lastSyncedAt
                  ? `Last cloud sync: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                  : 'Saved locally in IndexedDB; sync pushes safety reports & photos to Cloudflare D1 + R2.'}
            </p>

            {activeStagedImages.uniqueCount > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-sky-700 bg-sky-50 border border-sky-200 rounded-md px-2 py-1 mt-1">
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {activeStagedImages.uniqueCount} local{' '}
                  {activeStagedImages.uniqueCount === 1 ? 'photo' : 'photos'} (
                  {formatStorageBytes(activeStagedImages.estimatedBytes)}) queued
                  for R2 upload
                </span>
              </div>
            )}

            {pendingDeleteIds.length > 0 && (
              <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 mt-1">
                {pendingDeleteIds.length} offline project{' '}
                {pendingDeleteIds.length === 1 ? 'deletion' : 'deletions'} queued
                for next sync
              </div>
            )}

            {lastError && (
              <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-1 mt-1">
                {lastError}
              </div>
            )}
          </div>

          {/* Sync Actions */}
          <div className="space-y-1.5">
            {activeRecord && (
              <button
                type="button"
                disabled={isSyncing || isOffline}
                onClick={() => {
                  void syncActiveSafetyProjectNow().then(() => setOpen(false));
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-semibold cursor-pointer transition"
              >
                {isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>
                  {isSyncing ? 'Syncing to Cloud...' : 'Sync Active Project Now'}
                </span>
              </button>
            )}

            {(totalUnsyncedProjects > 1 ||
              (totalUnsyncedProjects === 1 && !activeNeedsSync) ||
              pendingDeleteIds.length > 0) && (
              <button
                type="button"
                disabled={isSyncing || isOffline}
                onClick={() => {
                  void syncAllPendingSafetyProjects().then(() => setOpen(false));
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-800 font-semibold cursor-pointer transition"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Sync All Pending ({totalPendingOps})</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSyncing || isOffline}
              onClick={() => {
                void hydrateSafetyCloudWorkspace({ manual: true }).then(() =>
                  setOpen(false)
                );
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-semibold cursor-pointer transition"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>Pull Latest from Cloud</span>
            </button>
          </div>

          {/* Auto-Sync Schedule (matches Mast Foundation CloudSyncControls) */}
          <div className="border-t border-slate-100 pt-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Periodic Auto-Sync</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoSyncEnabled}
                onClick={() =>
                  setAutoSyncConfig({ autoSyncEnabled: !autoSyncEnabled })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  autoSyncEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    autoSyncEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {autoSyncEnabled ? (
              <>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Every {intervalMinutes} min</span>
                  <span className="font-mono text-slate-700">
                    {remainingMs !== null
                      ? `Next: ${formatCountdownDetailed(remainingMs)}`
                      : 'Scheduled'}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {INTERVAL_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        setAutoSyncConfig({
                          autoSyncEnabled: true,
                          intervalMinutes: mins,
                        })
                      }
                      className={`py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                        intervalMinutes === mins
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={handleApplyCustomMinutes}
                  className="flex items-center gap-1.5"
                >
                  <label htmlFor={customInputId} className="sr-only">
                    Custom auto-sync interval in minutes
                  </label>
                  <input
                    id={customInputId}
                    type="number"
                    min={MIN_SYNC_INTERVAL_MINUTES}
                    max={MAX_SYNC_INTERVAL_MINUTES}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-20 h-7 px-2 rounded-md border border-slate-300 text-xs"
                  />
                  <span className="text-[11px] text-slate-500">min</span>
                  <button
                    type="submit"
                    className="ml-auto px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Set
                  </button>
                </form>
              </>
            ) : (
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>Manual sync only. Edits stay saved locally until you click Sync.</span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
