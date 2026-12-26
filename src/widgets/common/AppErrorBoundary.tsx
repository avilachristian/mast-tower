import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, Download, RefreshCw, RotateCcw } from 'lucide-react';
import {
  getProjectStorageKey,
  idbGet,
  WORKSPACE_INDEX_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '@/shared/storage/indexedDb';
import { useProjectStore } from '@/shared/state/projectStore';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  attemptAutoBundleRecovery,
  forceRefreshAppCache,
  isChunkLoadError,
} from '@/shared/pwa/bundleRecovery';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  exporting: boolean;
  exportSuccess: boolean;
  exportError: string | null;
  clearingCache: boolean;
}

export class AppErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      exporting: false,
      exportSuccess: false,
      exportError: null,
      clearingCache: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Unhandled application crash in React tree:', error, errorInfo);
    if (isChunkLoadError(error)) {
      void attemptAutoBundleRecovery();
    }
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleClearCacheAndReload = () => {
    this.setState({ clearingCache: true });
    void forceRefreshAppCache();
  };

  private handleExportBackup = async () => {
    this.setState({ exporting: true, exportError: null });
    try {
      const index = (await idbGet(WORKSPACE_INDEX_STORAGE_KEY)) as
        | { activeProjectId?: string; projectIds?: string[]; version?: number }
        | null;
      let backupPayload: unknown = null;
      if (index && Array.isArray(index.projectIds) && index.projectIds.length > 0) {
        const projects = (
          await Promise.all(index.projectIds.map((id) => idbGet(getProjectStorageKey(id))))
        ).filter(Boolean);
        backupPayload = {
          version: index.version ?? 2,
          activeProjectId: index.activeProjectId ?? null,
          projects,
        };
      } else {
        const legacyRaw = await idbGet(WORKSPACE_STORAGE_KEY);
        if (legacyRaw) {
          backupPayload = legacyRaw;
        } else {
          const store = useProjectStore.getState();
          backupPayload = {
            version: 2,
            activeProjectId: store.activeProjectId,
            projects: store.projects,
          };
        }
      }
      const jsonStr = JSON.stringify(backupPayload ?? {}, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mast-tower-emergency-backup-${todayLocalIso()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.setState({ exporting: false, exportSuccess: true });
    } catch (err) {
      console.error('Failed to export emergency backup:', err);
      this.setState({
        exporting: false,
        exportError:
          'Could not export local backup automatically. You can still clear the app cache safely without deleting local records.',
      });
    }
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      const chunkError = isChunkLoadError(this.state.error);
      return (
        <div className="min-h-dvh bg-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 shadow-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <AlertOctagon className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 leading-tight">
                  {chunkError
                    ? 'App Update Required'
                    : 'Application Encountered an Error'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {chunkError
                    ? 'A newer version of the app was deployed and cached files need to refresh.'
                    : 'An unexpected issue occurred while rendering the workspace.'}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs font-mono text-red-700 break-words line-clamp-3">
                {this.state.error?.message || 'Unknown error'}
              </p>
            </div>

            {this.state.exportError && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {this.state.exportError}
              </p>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                disabled={this.state.clearingCache}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {this.state.clearingCache
                  ? 'Clearing App Cache...'
                  : 'Clear App Cache & Reload'}
              </button>

              <button
                type="button"
                onClick={this.handleReload}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                Reload Application
              </button>

              <button
                type="button"
                onClick={this.handleExportBackup}
                disabled={this.state.exporting}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                {this.state.exporting
                  ? 'Exporting Local Backup...'
                  : this.state.exportSuccess
                    ? 'Backup Downloaded!'
                    : 'Download Local Data Backup (JSON)'}
              </button>
            </div>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              Your offline data in local storage is safe. Clearing the app cache only refreshes downloaded code files and preserves your saved records.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
