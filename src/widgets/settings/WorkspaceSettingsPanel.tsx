import {
  AlertTriangle,
  Building2,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Settings,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { CloudSyncPanel } from '@/widgets/storage/CloudSyncControls';
import { R2StorageHeaderPill } from '@/widgets/storage/R2StorageStatusBadge';

export interface WorkspaceSettingsPanelProps {
  isStandaloneProject: boolean;
  projectDisplayName: string;
  clientEnabled: boolean;
  onOpenClientShare?: () => void;
  onOpenClientView?: () => void;
  openingClientView: boolean;
  conflictProjectId: string | null;
  fetchingConflictServer: boolean;
  onOpenConflictDiff: () => void;
  onOpenProjectDetails?: () => void;
  onExportJson: () => void;
  onImportJsonClick: () => void;
  onResetAll: () => void;
  authUsername: string;
  onSignOut: () => void;
  updateAvailable: boolean;
  isUpdating: boolean;
  onApplyUpdate: () => void;
  isOffline: boolean;
}

/**
 * Dedicated Settings panel housing cloud sync, R2 storage quota, client sharing, JSON backups, and account controls.
 */
export function WorkspaceSettingsPanel({
  isStandaloneProject,
  projectDisplayName,
  clientEnabled,
  onOpenClientShare,
  onOpenClientView,
  openingClientView,
  conflictProjectId,
  fetchingConflictServer,
  onOpenConflictDiff,
  onOpenProjectDetails,
  onExportJson,
  onImportJsonClick,
  onResetAll,
  authUsername,
  onSignOut,
  updateAvailable,
  isUpdating,
  onApplyUpdate,
  isOffline,
}: WorkspaceSettingsPanelProps) {
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header Banner */}
      <div className="border border-stone-300 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 bg-neutral-950 text-white flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
              System &amp; Sync Configuration
            </div>
            <h2 className="text-base sm:text-lg font-bold text-neutral-950 truncate">
              Workspace Settings
            </h2>
            <p className="text-xs text-neutral-600 truncate">
              Active project: <span className="font-semibold text-neutral-900">{projectDisplayName}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-mono uppercase ${
              isOffline
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }`}
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{isOffline ? 'Offline Mode' : 'Online'}</span>
          </span>
        </div>
      </div>

      {/* Sync & Storage Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cloud Sync Panel */}
        <section className="lg:col-span-7 border border-stone-300 bg-white p-4 space-y-3">
          <div className="border-b border-stone-200 pb-2.5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                Cloud Sync &amp; Auto-Save Schedule
              </h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Configure D1 cloud synchronization intervals, push staged photos, or pull latest team changes.
              </p>
            </div>
          </div>

          {conflictProjectId && (
            <div className="border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-semibold">
                  Sync conflict detected against cloud copy.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenConflictDiff}
                disabled={fetchingConflictServer}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {fetchingConflictServer ? 'Loading...' : 'Review Differences'}
              </button>
            </div>
          )}

          <CloudSyncPanel />
        </section>

        {/* Storage + Client Portal */}
        <div className="lg:col-span-5 space-y-4">
          <section className="border border-stone-300 bg-white p-4 space-y-2.5">
            <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
              <HardDrive className="w-4 h-4 text-neutral-700" />
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                R2 Photo Storage Quota
              </h3>
            </div>
            <p className="text-[11px] text-neutral-500">
              Monitor Cloudflare R2 bucket allowance for staged and uploaded site documentation images.
            </p>
            <R2StorageHeaderPill showAlways />
          </section>

          {!isStandaloneProject && (
            <section className="border border-stone-300 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                  Client Showcase Portal
                </h3>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                    clientEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-stone-300 bg-stone-100 text-neutral-600'
                  }`}
                >
                  {clientEnabled ? 'Public Live' : 'Private'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Control client visibility permissions and open the read-only showcase portal.
              </p>
              <div className="space-y-2 pt-0.5">
                {onOpenClientShare && (
                  <button
                    type="button"
                    onClick={onOpenClientShare}
                    className="w-full py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>Client Share Settings</span>
                    </span>
                    <span className="text-[10px] font-mono uppercase text-neutral-500">
                      Configure
                    </span>
                  </button>
                )}

                {onOpenClientView && (
                  <button
                    type="button"
                    disabled={openingClientView}
                    onClick={onOpenClientView}
                    className="w-full py-2 px-3 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {openingClientView ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ExternalLink className="w-4 h-4" />
                    )}
                    <span>
                      {openingClientView ? 'Syncing & Opening Client View...' : 'Open Client View'}
                    </span>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Project Setup, Backups & Account */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 border border-stone-300 bg-white p-4 space-y-3">
          <div className="border-b border-stone-200 pb-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
              Project Setup &amp; Local JSON Backups
            </h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Edit letterhead/signatories or export, import, and reset local project data.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {!isStandaloneProject && onOpenProjectDetails && (
              <button
                type="button"
                onClick={onOpenProjectDetails}
                className="px-3 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center gap-2 cursor-pointer"
              >
                <Building2 className="w-4 h-4 text-neutral-700" />
                <span>Edit Project Details &amp; Logos</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExportJson}
              className="px-3 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-neutral-700" />
              <span>Export Project JSON</span>
            </button>

            <button
              type="button"
              onClick={onImportJsonClick}
              className="px-3 py-2 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-neutral-700" />
              <span>Import JSON into Project</span>
            </button>
          </div>

          <div className="pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-neutral-500">
              Resetting clears current progress logs and materials while keeping project metadata.
            </span>
            <button
              type="button"
              onClick={onResetAll}
              className="px-3 py-2 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Project Data</span>
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 border border-stone-300 bg-white p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="border-b border-stone-200 pb-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                Account &amp; Application
              </h3>
            </div>
            <div className="bg-[#F7F6F2] border border-stone-200 px-3 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                Signed In As
              </div>
              <div className="text-sm font-bold text-neutral-950 mt-0.5 truncate">
                {authUsername}
              </div>
            </div>

            {updateAvailable && (
              <button
                type="button"
                onClick={onApplyUpdate}
                disabled={isUpdating}
                className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'Updating App...' : 'Install New App Version'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-2 px-3 border border-stone-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      </div>
    </div>
  );
}
