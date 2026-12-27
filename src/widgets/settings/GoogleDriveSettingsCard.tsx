import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  FolderOpen,
  Loader2,
  Unplug,
} from 'lucide-react';
import { formatFileSizeBytes } from '@/entities/project/projectFiles';
import { apiClient, type GoogleDriveStatusDto } from '@/shared/api/client';
import { useFeedbackStore } from '@/shared/state/feedbackStore';

export function GoogleDriveSettingsCard() {
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const [status, setStatus] = useState<GoogleDriveStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rootFolderInput, setRootFolderInput] = useState('');

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getGoogleDriveStatus();
      setStatus(res.status);
      setRootFolderInput(res.status.rootFolderId ?? '');
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleConnect = async () => {
    setBusy(true);
    try {
      const { authUrl } = await apiClient.getGoogleDriveAuthUrl('/');
      window.location.assign(authUrl);
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to start Google Drive authorization.',
      });
      setBusy(false);
    }
  };

  const handleSaveRootFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiClient.updateGoogleDriveConfig(rootFolderInput);
      setStatus(res.status);
      setRootFolderInput(res.status.rootFolderId ?? '');
      pushToast({
        tone: 'success',
        message: res.status.rootFolderId
          ? 'Google Drive root folder saved.'
          : 'Cleared custom root folder (default folder will be used).',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to save root folder.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Disconnect Google Drive?',
      message:
        'Remove the connected Google Drive account from this server? Existing file links saved inside projects will remain.',
      confirmLabel: 'Disconnect',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await apiClient.disconnectGoogleDrive();
      setStatus(res.status);
      setRootFolderInput('');
      pushToast({ tone: 'info', message: 'Google Drive disconnected.' });
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to disconnect Google Drive.',
      });
    } finally {
      setBusy(false);
    }
  };

  const callbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/admin/google-drive/callback`
      : '/api/admin/google-drive/callback';

  return (
    <section className="border border-stone-300 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-neutral-700" />
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
            Google Drive File Storage
          </h3>
        </div>
        {!loading && status && (
          <span
            className={`px-2 py-0.5 border text-[10px] font-mono font-bold uppercase ${
              status.connected
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : status.configured
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-stone-300 bg-stone-100 text-neutral-600'
            }`}
          >
            {status.connected
              ? 'Connected'
              : status.configured
                ? 'Ready to Connect'
                : 'OAuth Secrets Needed'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-neutral-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Checking Google Drive configuration...</span>
        </div>
      ) : !status?.configured ? (
        <div className="space-y-2 text-[11px] text-neutral-600">
          <p>
            Configure <code className="px-1 bg-stone-100 font-mono">GOOGLE_CLIENT_ID</code> and{' '}
            <code className="px-1 bg-stone-100 font-mono">GOOGLE_CLIENT_SECRET</code> on your Cloudflare Worker to enable direct file uploads (up to{' '}
            {formatFileSizeBytes(status?.maxUploadBytes ?? 25 * 1024 * 1024)} per file) &amp; private inline previews.
          </p>
          <div className="bg-[#F7F6F2] border border-stone-200 p-2 text-[10.5px] font-mono break-all">
            Authorized Redirect URI: {callbackUrl}
          </div>
          <p className="text-neutral-500">
            Even before connecting, you can paste Google Drive file &amp; folder links in the <strong>Project Files</strong> section.
          </p>
        </div>
      ) : !status.connected ? (
        <div className="space-y-2.5 text-xs">
          <p className="text-[11px] text-neutral-600">
            Connect the company Google Drive account once so the Admin workspace can upload plans, reports &amp; references directly into organized project folders.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConnect()}
            className="w-full py-2 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Cloud className="w-4 h-4" />
            )}
            <span>Connect Google Drive</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="bg-emerald-50/70 border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-emerald-950">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">
                  {status.accountEmail || 'Connected Google Account'}
                </span>
              </div>
              <div className="text-[10.5px] text-emerald-800 mt-0.5">
                Max direct upload: {formatFileSizeBytes(status.maxUploadBytes)} per file
              </div>
            </div>
            {status.rootFolderId && (
              <a
                href={`https://drive.google.com/drive/folders/${encodeURIComponent(status.rootFolderId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 border border-emerald-300 bg-white text-[10.5px] font-semibold text-emerald-900"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Root Folder</span>
              </a>
            )}
          </div>

          <form onSubmit={handleSaveRootFolder} className="space-y-1.5">
            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600">
              Root Folder ID or URL (Optional)
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={rootFolderInput}
                onChange={(e) => setRootFolderInput(e.target.value)}
                placeholder="Paste folder URL or leave blank for auto folder"
                className="flex-1 min-w-0 min-h-8 border border-stone-300 px-2.5 py-1 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1 border border-stone-300 bg-[#F7F6F2] hover:border-neutral-950 text-[11px] font-semibold text-neutral-800 cursor-pointer shrink-0 inline-flex items-center gap-1"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Save</span>
              </button>
            </div>
          </form>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConnect()}
              className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Reconnect / Switch Google Account
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 cursor-pointer"
            >
              <Unplug className="w-3 h-3" />
              <span>Disconnect</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
