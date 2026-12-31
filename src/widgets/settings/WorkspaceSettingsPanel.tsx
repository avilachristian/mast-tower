import { lazy, Suspense, useMemo } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Check,
  Cloud,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  getDefaultModulesForProjectType,
  PROJECT_MODULE_CATALOG,
  resolveProjectEnabledModules,
} from '@/entities/project/projectModules';
import type {
  MastProjectState,
  ProjectModuleKey,
  ReportDetailsSpec,
} from '@/entities/project/types';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import type { SettingsSubTab } from '@/shared/state/uiStore';
import { CloudSyncPanel } from '@/widgets/storage/CloudSyncControls';
import { R2StorageHeaderPill } from '@/widgets/storage/R2StorageStatusBadge';
import { GoogleDriveSettingsCard } from './GoogleDriveSettingsCard';

const ProjectReportDetailsPanel = lazy(() =>
  import('@/widgets/project-details/ProjectReportDetailsPanel').then((m) => ({
    default: m.ProjectReportDetailsPanel,
  }))
);
const AccountAccessPanel = lazy(() =>
  import('./AccountAccessPanel').then((m) => ({
    default: m.AccountAccessPanel,
  }))
);
const ClientPortfolioSettingsPanel = lazy(() =>
  import('./ClientPortfolioSettingsPanel').then((m) => ({
    default: m.ClientPortfolioSettingsPanel,
  }))
);

export interface WorkspaceSettingsPanelProps {
  activeSubTab: SettingsSubTab;
  onChangeSubTab: (subTab: SettingsSubTab) => void;
  isSuperAdmin?: boolean;
  isStandaloneProject: boolean;
  project: MastProjectState;
  projectDisplayName: string;
  onUpdateReportDetails: (patch: Partial<ReportDetailsSpec>) => void;
  onOpenReport?: () => void;
  clientEnabled: boolean;
  onOpenClientShare?: () => void;
  onOpenClientView?: () => void;
  openingClientView: boolean;
  conflictProjectId: string | null;
  fetchingConflictServer: boolean;
  onOpenConflictDiff: () => void;
  onExportJson: () => void;
  onImportJsonClick: () => void;
  onResetAll: () => void;
  authUsername: string;
  onSignOut: () => void;
  updateAvailable: boolean;
  isUpdating: boolean;
  onApplyUpdate: () => void;
  isOffline: boolean;
  syncNeedsAttention?: boolean;
}

/**
 * Tabbed workspace Settings panel unifying Sync & Storage, Project Details, Client Portal, Backups & Account.
 */
export function WorkspaceSettingsPanel({
  activeSubTab,
  onChangeSubTab,
  isSuperAdmin = true,
  isStandaloneProject,
  project,
  projectDisplayName,
  onUpdateReportDetails,
  onOpenReport,
  clientEnabled,
  onOpenClientShare,
  onOpenClientView,
  openingClientView,
  conflictProjectId,
  fetchingConflictServer,
  onOpenConflictDiff,
  onExportJson,
  onImportJsonClick,
  onResetAll,
  authUsername,
  onSignOut,
  updateAvailable,
  isUpdating,
  onApplyUpdate,
  isOffline,
  syncNeedsAttention = false,
}: WorkspaceSettingsPanelProps) {
  const tabs = useMemo(
    () =>
      isSuperAdmin
        ? ([
            {
              id: 'sync_storage' as const,
              label: 'Sync & Storage',
              Icon: Cloud,
              badgeDot: syncNeedsAttention,
            },
            ...(!isStandaloneProject
              ? [
                  {
                    id: 'project_details' as const,
                    label: 'Project Details',
                    Icon: Building2,
                    badgeDot: false,
                  },
                  {
                    id: 'modules' as const,
                    label: 'Workspace Modules',
                    Icon: Layers,
                    badgeDot: false,
                  },
                ]
              : []),
            {
              id: 'portfolio' as const,
              label: 'Client Portfolio',
              Icon: Briefcase,
              badgeDot: false,
            },
            {
              id: 'accounts' as const,
              label: 'Accounts & Access',
              Icon: Shield,
              badgeDot: false,
            },
            {
              id: 'general' as const,
              label: isStandaloneProject
                ? 'Backups & Account'
                : 'Portal, Backups & Account',
              Icon: ShieldCheck,
              badgeDot: updateAvailable,
            },
          ] as const)
        : ([
            {
              id: 'general' as const,
              label: 'My Account',
              Icon: ShieldCheck,
              badgeDot: updateAvailable,
            },
          ] as const),
    [isSuperAdmin, isStandaloneProject, syncNeedsAttention, updateAvailable]
  );

  const setProjectEnabledModules = useProjectStore(
    (s) => s.setProjectEnabledModules
  );
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const enabledModulesSet = useMemo(
    () => resolveProjectEnabledModules(project),
    [project]
  );

  const handleToggleProjectModule = (key: ProjectModuleKey) => {
    const next = new Set(enabledModulesSet);
    if (next.has(key)) {
      if (next.size <= 1) {
        pushToast({
          tone: 'warning',
          message: 'At least one workspace module must remain enabled.',
        });
        return;
      }
      next.delete(key);
    } else {
      next.add(key);
    }
    setProjectEnabledModules(Array.from(next));
  };

  const effectiveSubTab: SettingsSubTab = !isSuperAdmin
    ? 'general'
    : isStandaloneProject &&
        (activeSubTab === 'project_details' || activeSubTab === 'modules')
      ? 'sync_storage'
      : activeSubTab;

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header + Settings Tabs */}
      <div className="border border-stone-300 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 bg-neutral-950 text-white flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                Workspace &amp; Project Configuration
              </div>
              <h2 className="text-base sm:text-lg font-bold text-neutral-950 truncate">
                Settings — {projectDisplayName}
              </h2>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-mono uppercase shrink-0 ${
              isOffline
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }`}
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{isOffline ? 'Offline Mode' : 'Online'}</span>
          </span>
        </div>

        {/* Settings Tab Switcher */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex flex-wrap gap-1.5 pt-3 border-t border-stone-200"
        >
          {tabs.map((tab) => {
            const active = effectiveSubTab === tab.id;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSubTab(tab.id)}
                className={`relative inline-flex items-center gap-2 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition ${
                  active
                    ? 'bg-neutral-950 text-white font-bold'
                    : 'border border-stone-300 bg-[#F7F6F2] text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.badgeDot && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Sync & Storage */}
      {effectiveSubTab === 'sync_storage' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-7 border border-stone-300 bg-white p-4 space-y-3">
            <div className="border-b border-stone-200 pb-2.5">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                Cloud Sync &amp; Auto-Save Schedule
              </h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Configure D1 cloud synchronization intervals, push staged photos, or pull latest team changes.
              </p>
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

          <div className="lg:col-span-5 space-y-4">
            <section className="border border-stone-300 bg-white p-4 space-y-3">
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

            <GoogleDriveSettingsCard />
          </div>
        </div>
      )}

      {/* Tab 2: Project Details, Logos & Signatories */}
      {effectiveSubTab === 'project_details' && !isStandaloneProject && (
        <Suspense
          fallback={
            <div className="border border-stone-300 bg-white p-8 flex items-center justify-center gap-2 text-xs font-semibold text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading project details...</span>
            </div>
          }
        >
          <ProjectReportDetailsPanel
            embedded
            project={project}
            onChange={onUpdateReportDetails}
            onOpenReport={onOpenReport}
          />
        </Suspense>
      )}

      {/* Tab 2B: Composable Workspace Modules */}
      {effectiveSubTab === 'modules' && !isStandaloneProject && (
        <section className="border border-stone-300 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                Composable Workspace Modules ({enabledModulesSet.size} Enabled)
              </h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Add or remove modules freely for this project. Disabling a module hides its navigation &amp; tools without deleting saved data.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const defaults = getDefaultModulesForProjectType(
                    project.projectType ?? 'foundation',
                    project.generalConstruction?.template ?? 'building'
                  );
                  setProjectEnabledModules(defaults);
                  pushToast({
                    tone: 'success',
                    message: 'Reset workspace modules to template defaults.',
                  });
                }}
                className="px-2.5 py-1 border border-stone-300 bg-[#F7F6F2] hover:border-neutral-950 text-[11px] font-mono uppercase cursor-pointer"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectEnabledModules(
                    PROJECT_MODULE_CATALOG.map((m) => m.key)
                  );
                  pushToast({
                    tone: 'success',
                    message: 'Enabled all workspace modules.',
                  });
                }}
                className="px-2.5 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-mono uppercase cursor-pointer"
              >
                Enable All
              </button>
            </div>
          </div>

          {(['Planning & Scope', 'Operations & Logistics', 'Compliance & Docs'] as const).map(
            (groupName) => (
              <div key={groupName} className="space-y-2">
                <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                  {groupName}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {PROJECT_MODULE_CATALOG.filter((m) => m.group === groupName).map(
                    (mod) => {
                      const active = enabledModulesSet.has(mod.key);
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => handleToggleProjectModule(mod.key)}
                          aria-pressed={active}
                          className={`text-left border p-3 transition cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? 'border-neutral-950 bg-[#F7F6F2]'
                              : 'border-stone-300 bg-white opacity-75 hover:opacity-100 hover:border-neutral-500'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-5 h-5 shrink-0 border flex items-center justify-center ${
                              active
                                ? 'bg-neutral-950 border-neutral-950 text-white'
                                : 'bg-white border-stone-400 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-neutral-950">
                              {mod.label}
                            </span>
                            <span className="block text-[11px] text-neutral-600 mt-0.5 leading-snug">
                              {mod.description}
                            </span>
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Tab 3: Multi-Project Firm Portfolio Settings */}
      {effectiveSubTab === 'portfolio' && isSuperAdmin && (
        <Suspense
          fallback={
            <div className="border border-stone-300 bg-white p-8 flex items-center justify-center gap-2 text-xs font-semibold text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading portfolio settings...</span>
            </div>
          }
        >
          <ClientPortfolioSettingsPanel
            onOpenLivePortfolio={onOpenClientView}
            isOffline={isOffline}
          />
        </Suspense>
      )}

      {/* Tab 4: Team Access Accounts */}
      {effectiveSubTab === 'accounts' && isSuperAdmin && (
        <Suspense
          fallback={
            <div className="border border-stone-300 bg-white p-8 flex items-center justify-center gap-2 text-xs font-semibold text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading accounts manager...</span>
            </div>
          }
        >
          <AccountAccessPanel />
        </Suspense>
      )}

      {/* Tab 4: Client Showcase, Local Backups & Account */}
      {effectiveSubTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {isSuperAdmin && !isStandaloneProject && (
            <section className="lg:col-span-6 border border-stone-300 bg-white p-4 space-y-3">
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
                Control client visibility permissions and open the read-only client portal.
              </p>
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onChangeSubTab('portfolio')}
                  className="w-full py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Briefcase className="w-4 h-4 shrink-0" />
                    <span>Firm Portfolio &amp; Project Order</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase text-neutral-500">
                    Manage
                  </span>
                </button>

                {onOpenClientShare && (
                  <button
                    type="button"
                    onClick={onOpenClientShare}
                    className="w-full py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>This Project Share Settings</span>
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

          {isSuperAdmin && (
            <section
              className={`${
                isStandaloneProject ? 'lg:col-span-7' : 'lg:col-span-6'
              } border border-stone-300 bg-white p-4 space-y-3`}
            >
            <div className="border-b border-stone-200 pb-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
                Local JSON Backups &amp; Data Reset
              </h3>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                Export, import, or reset local data for the active project.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-neutral-700" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                onClick={onImportJsonClick}
                className="py-2 px-3 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-neutral-700" />
                <span>Import JSON</span>
              </button>
            </div>

            <div className="pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500">
                Clears progress logs and materials while keeping project metadata.
              </span>
              <button
                type="button"
                onClick={onResetAll}
                className="px-3 py-2 border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Data</span>
              </button>
            </div>
          </section>
          )}

          <section
            className={`${
              !isSuperAdmin
                ? 'lg:col-span-12'
                : isStandaloneProject
                  ? 'lg:col-span-5'
                  : 'lg:col-span-12'
            } border border-stone-300 bg-white p-4 flex flex-wrap items-center justify-between gap-3`}
          >
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <div className="bg-[#F7F6F2] border border-stone-200 px-3 py-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                  Signed In As
                </div>
                <div className="text-sm font-bold text-neutral-950 truncate">
                  {authUsername}
                </div>
              </div>

              {updateAvailable && (
                <button
                  type="button"
                  onClick={onApplyUpdate}
                  disabled={isUpdating}
                  className="py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                >
                  <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                  <span>{isUpdating ? 'Updating App...' : 'Install New App Version'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="py-2 px-4 border border-stone-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
