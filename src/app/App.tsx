import {
  clearOwnerSyncMemory,
  hydrateCloudWorkspace,
  initializeCloudSync,
} from '@/shared/storage/cloudSync';
import { Suspense, useEffect, useState } from 'react';
import { useAppRoute } from '@/shared/lib/router';
import {
  forceRefreshAppCache,
  lazyWithRecovery,
} from '@/shared/pwa/bundleRecovery';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import {
  useProjectStore,
  clearOwnerWorkspaceMemory,
  setProjectStoreScopedMode,
} from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { AppDialogModal } from '@/widgets/common/AppDialogModal';
import { AppErrorBoundary } from '@/widgets/common/AppErrorBoundary';
import { ToastBanner } from '@/widgets/common/ToastBanner';

const STUCK_SPINNER_HINT_DELAY_MS = 8000;

const FirmPortfolioView = lazyWithRecovery(() =>
  import('@/widgets/client-showcase/FirmPortfolioView').then((m) => ({
    default: m.FirmPortfolioView,
  }))
);
const ClientShowcaseView = lazyWithRecovery(() =>
  import('@/widgets/client-showcase/ClientShowcaseView').then((m) => ({
    default: m.ClientShowcaseView,
  }))
);
const AdminLoginView = lazyWithRecovery(() =>
  import('@/widgets/auth/AdminLoginView').then((m) => ({
    default: m.AdminLoginView,
  }))
);
const AdminWorkspace = lazyWithRecovery(() =>
  import('./AdminWorkspace').then((m) => ({
    default: m.AdminWorkspace,
  }))
);

const SafetyOfficerWorkspace = lazyWithRecovery(() =>
  import('./SafetyOfficerWorkspace').then((m) => ({
    default: m.SafetyOfficerWorkspace,
  }))
);
const WorkerIdVerificationView = lazyWithRecovery(() =>
  import('@/widgets/manpower/WorkerIdVerificationView').then((m) => ({
    default: m.WorkerIdVerificationView,
  }))
);

function ScopedWorkspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    setProjectStoreScopedMode(true);
    const stopSync = initializeCloudSync();
    void hydrateCloudWorkspace()
      .catch(() => undefined)
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
      stopSync();
      useFeedbackStore.getState().clearAllFeedback();
      clearOwnerWorkspaceMemory();
      clearOwnerSyncMemory();
    };
  }, []);
  return ready ? (
    <AdminWorkspace />
  ) : (
    <RouteLoadingFallback label="Loading assigned workspace..." />
  );
}

function OwnerWorkspace() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;

    void useProjectStore
      .getState()
      .hydrateFromStorage()
      .catch(() => undefined)
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
      useFeedbackStore.getState().clearAllFeedback();
      clearOwnerWorkspaceMemory();
      clearOwnerSyncMemory();
    };
  }, []);
  return ready ? (
    <AdminWorkspace />
  ) : (
    <RouteLoadingFallback label="Loading project records..." />
  );
}

function RouteLoadingFallback({ label }: { label: string }) {
  const [slowLoad, setSlowLoad] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSlowLoad(true);
    }, STUCK_SPINNER_HINT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-dvh bg-slate-50 flex items-center justify-center p-6">
      <div className="rounded-2xl border border-slate-200 bg-white px-8 py-6 text-center space-y-2.5 shadow-xs max-w-sm w-full">
        <div className="w-8 h-8 rounded-full border-2 border-sky-600 border-t-transparent animate-spin mx-auto" />
        <div className="text-xs font-semibold text-slate-600">{label}</div>
        {slowLoad && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <p className="text-[11px] text-slate-500">
              Taking longer than expected? A cached app update may need a clean reload.
            </p>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                void forceRefreshAppCache();
              }}
              className="w-full px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              {refreshing ? 'Refreshing App Cache...' : 'Refresh & Clear App Cache'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function App() {
  const route = useAppRoute();
  const user = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);
  const checkSession = useAuthStore((s) => s.checkSession);
  const projectBrowserOpen = useUiStore((s) => s.projectBrowserOpen);
  const activeProjectType = useProjectStore((s) => s.project.projectType);

  useEffect(() => {
    if (route.kind !== 'admin') return;
    if (authStatus === 'unknown') {
      void checkSession();
    }
  }, [route.kind, authStatus, checkSession]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootEl = document.documentElement;
    if (route.kind === 'admin') {
      rootEl.dataset.adminStyle = 'swiss';
    } else {
      delete rootEl.dataset.adminStyle;
    }
    return () => {
      delete rootEl.dataset.adminStyle;
    };
  }, [route.kind]);

  useEffect(() => {
    useFeedbackStore.getState().clearAllFeedback();
  }, [route.kind, authStatus, user?.id]);

  const showAdminBottomNav =
    route.kind === 'admin' &&
    authStatus === 'authenticated' &&
    (user?.role === 'super_admin' || user?.role === 'staff') &&
    !projectBrowserOpen &&
    activeProjectType !== 'safety_officer' &&
    activeProjectType !== 'site_survey';

  return (
    <AppErrorBoundary>
      {route.kind === 'verify_id' ? (
        <Suspense
          fallback={<RouteLoadingFallback label="Verifying worker ID..." />}
        >
          <WorkerIdVerificationView
            projectId={route.projectId}
            memberId={route.memberId}
          />
        </Suspense>
      ) : route.kind === 'client' ? (
        route.slug ? (
          <Suspense
            fallback={<RouteLoadingFallback label="Loading project dossier..." />}
          >
            <ClientShowcaseView slug={route.slug} />
          </Suspense>
        ) : (
          <Suspense
            fallback={<RouteLoadingFallback label="Loading firm portfolio..." />}
          >
            <FirmPortfolioView />
          </Suspense>
        )
      ) : authStatus === 'unknown' ? (
        <RouteLoadingFallback label="Verifying administrator session..." />
      ) : authStatus === 'unauthenticated' ? (
        <Suspense
          fallback={
            <RouteLoadingFallback label="Loading administrator sign in..." />
          }
        >
          <AdminLoginView />
        </Suspense>
      ) : (
        <Suspense
          fallback={<RouteLoadingFallback label="Loading workspace..." />}
        >
          {user?.role === 'super_admin' ? (
            <OwnerWorkspace key={user.id} />
          ) : user?.role === 'safety_officer' ? (
            <SafetyOfficerWorkspace key={user.id} />
          ) : (
            <ScopedWorkspace key={user?.id ?? 'staff'} />
          )}
        </Suspense>
      )}

      {/* App-Wide Custom Alert / Confirm Modal & Status Toasts */}
      <AppDialogModal />
      <ToastBanner hasBottomNav={showAdminBottomNav} />
    </AppErrorBoundary>
  );
}

export default App;
