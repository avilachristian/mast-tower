import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  FileText,
  Info,
  Plus,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  createEmptyHiracReport,
  createEmptyIncidentReport,
  createEmptyShesReport,
  createEmptyToolboxReport,
  ensureSafetyData,
  formatSafetyReportChipLabel,
} from '@/entities/project/safetyReports';
import type {
  MastProjectState,
  ReportDetailsSpec,
  SafetyOfficerWorkspaceData,
} from '@/entities/project/types';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { ProjectReportDetailsPanel } from '@/widgets/project-details/ProjectReportDetailsPanel';
import { HiracReportEditor } from './HiracReportEditor';
import { SafetyReportPrintModal } from './SafetyReportPrintModal';
import type { SafetyPrintReportTarget } from './SafetyReportPrintSheet';
import { ShesReportEditor } from './ShesReportEditor';
import {
  IncidentWairReportEditor,
  ToolboxReportEditor,
} from './ToolboxAndIncidentEditors';

function nextSequentialReportIndex(
  existingDocNos: readonly (string | undefined)[]
): number {
  let maxNo = existingDocNos.length;
  for (const raw of existingDocNos) {
    const match = raw?.match(/(\d+)\s*$/);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNo) {
        maxNo = parsed;
      }
    }
  }
  return maxNo + 1;
}

export type SafetyModuleTab =
  | 'hirac'
  | 'shes'
  | 'tbm'
  | 'incidents'
  | 'project_info';

export function SafetyOfficerReportsView({
  project,
  projectId,
  onUpdateSafetyData,
  onUpdateReportDetails,
  showProjectInfoTab = true,
  initialTab = 'hirac',
}: {
  project: MastProjectState;
  projectId: string;
  onUpdateSafetyData: (
    updater: (current: SafetyOfficerWorkspaceData) => SafetyOfficerWorkspaceData
  ) => void;
  onUpdateReportDetails: (patch: Partial<ReportDetailsSpec>) => void;
  showProjectInfoTab?: boolean;
  initialTab?: SafetyModuleTab;
}) {
  const safetyData = useMemo(
    () => ensureSafetyData(project.safetyData),
    [project.safetyData]
  );

  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [activeTab, setActiveTab] = useState<SafetyModuleTab>(initialTab);
  const [selectedHiracId, setSelectedHiracId] = useState<string>(
    () => safetyData.hiracReports[0]?.id ?? ''
  );
  const [selectedShesId, setSelectedShesId] = useState<string>(
    () => safetyData.shesReports[0]?.id ?? ''
  );
  const [selectedTbmId, setSelectedTbmId] = useState<string>(
    () => safetyData.toolboxReports[0]?.id ?? ''
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    () => safetyData.incidentReports[0]?.id ?? ''
  );
  const [printSelection, setPrintSelection] = useState<{
    kind: SafetyPrintReportTarget['kind'];
    id: string;
  } | null>(null);

  const defaultLocation =
    project.reportDetails?.projectLocation !== undefined
      ? project.reportDetails.projectLocation.trim()
      : project.location?.trim() || '';

  const activeHirac =
    safetyData.hiracReports.find((r) => r.id === selectedHiracId) ??
    safetyData.hiracReports[0] ??
    null;
  const activeShes =
    safetyData.shesReports.find((r) => r.id === selectedShesId) ??
    safetyData.shesReports[0] ??
    null;
  const activeTbm =
    safetyData.toolboxReports.find((r) => r.id === selectedTbmId) ??
    safetyData.toolboxReports[0] ??
    null;
  const activeIncident =
    safetyData.incidentReports.find((r) => r.id === selectedIncidentId) ??
    safetyData.incidentReports[0] ??
    null;

  const printTarget = useMemo<SafetyPrintReportTarget | null>(() => {
    if (!printSelection) return null;
    if (printSelection.kind === 'hirac') {
      const r = safetyData.hiracReports.find((x) => x.id === printSelection.id);
      return r ? { kind: 'hirac', report: r } : null;
    }
    if (printSelection.kind === 'shes') {
      const r = safetyData.shesReports.find((x) => x.id === printSelection.id);
      return r ? { kind: 'shes', report: r } : null;
    }
    if (printSelection.kind === 'tbm') {
      const r = safetyData.toolboxReports.find((x) => x.id === printSelection.id);
      return r ? { kind: 'tbm', report: r } : null;
    }
    const r = safetyData.incidentReports.find((x) => x.id === printSelection.id);
    return r ? { kind: 'incident', report: r } : null;
  }, [printSelection, safetyData]);

  const handleCreateHirac = (includeStarterRows: boolean) => {
    const entry = createEmptyHiracReport({
      index: nextSequentialReportIndex(
        safetyData.hiracReports.map((r) => r.documentNo)
      ),
      locationArea: defaultLocation,
      includeStarterRows,
    });
    onUpdateSafetyData((curr) => ({
      ...curr,
      hiracReports: [entry, ...curr.hiracReports],
    }));
    setSelectedHiracId(entry.id);
    setActiveTab('hirac');
  };

  const handleCreateShes = () => {
    const entry = createEmptyShesReport({
      index: nextSequentialReportIndex(
        safetyData.shesReports.map((r) => r.reportNo)
      ),
    });
    onUpdateSafetyData((curr) => ({
      ...curr,
      shesReports: [entry, ...curr.shesReports],
    }));
    setSelectedShesId(entry.id);
    setActiveTab('shes');
  };

  const handleCreateTbm = () => {
    const entry = createEmptyToolboxReport({
      index: nextSequentialReportIndex(
        safetyData.toolboxReports.map((r) => r.tbmNo)
      ),
      location: defaultLocation,
    });
    onUpdateSafetyData((curr) => ({
      ...curr,
      toolboxReports: [entry, ...curr.toolboxReports],
    }));
    setSelectedTbmId(entry.id);
    setActiveTab('tbm');
  };

  const handleCreateIncident = () => {
    const entry = createEmptyIncidentReport({
      index: nextSequentialReportIndex(
        safetyData.incidentReports.map((r) => r.reportNo)
      ),
      location: defaultLocation,
    });
    onUpdateSafetyData((curr) => ({
      ...curr,
      incidentReports: [entry, ...curr.incidentReports],
    }));
    setSelectedIncidentId(entry.id);
    setActiveTab('incidents');
  };

  const confirmAndDeleteReport = async (
    label: string,
    onConfirmed: () => void
  ) => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Safety Report?',
      message: `Permanently delete "${label}"? This action cannot be undone.`,
      confirmLabel: 'Delete Report',
    });
    if (!ok) return;
    onConfirmed();
    pushToast({
      tone: 'info',
      title: 'Safety Report Deleted',
      message: `"${label}" has been removed.`,
    });
  };

  const navTabs: Array<{
    id: SafetyModuleTab;
    label: string;
    count?: number;
    icon: typeof AlertTriangle;
  }> = [
    {
      id: 'hirac',
      label: 'HIRAC',
      count: safetyData.hiracReports.length,
      icon: AlertTriangle,
    },
    {
      id: 'shes',
      label: 'SHES Report',
      count: safetyData.shesReports.length,
      icon: ClipboardCheck,
    },
    {
      id: 'tbm',
      label: 'Toolbox Meetings',
      count: safetyData.toolboxReports.length,
      icon: Users,
    },
    {
      id: 'incidents',
      label: 'Incident / WAIR & Inspection',
      count: safetyData.incidentReports.length,
      icon: ShieldAlert,
    },
    ...(showProjectInfoTab
      ? [
          {
            id: 'project_info' as const,
            label: 'Project Info',
            icon: Info,
          },
        ]
      : []),
  ];

  return (
    <div className="h-full flex flex-col bg-slate-50 overflow-hidden">
      {/* Top Safety Module Navigation Bar */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-emerald-800 text-emerald-100'
                        : 'bg-white text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'hirac' && (
            <button
              type="button"
              onClick={() => handleCreateHirac(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> New HIRAC
            </button>
          )}
          {activeTab === 'shes' && (
            <button
              type="button"
              onClick={handleCreateShes}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> New SHES Report
            </button>
          )}
          {activeTab === 'tbm' && (
            <button
              type="button"
              onClick={handleCreateTbm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> New Toolbox Meeting
            </button>
          )}
          {activeTab === 'incidents' && (
            <button
              type="button"
              onClick={handleCreateIncident}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> New Incident / Inspection
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'project_info' ? (
        <div className="flex-1 overflow-hidden">
          <ProjectReportDetailsPanel
            project={project}
            projectId={projectId}
            mode="safety"
            defaultReportTitle="OCCUPATIONAL SAFETY & HEALTH (OSH) REPORT"
            reportKicker="Safety Officer · DOLE OSH Compliance"
            description="Configure header logos, project information, and default signatories inherited across all HIRAC, SHES, Toolbox Meeting, and Incident/WAIR reports."
            onChange={onUpdateReportDetails}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-7xl mx-auto space-y-4">
            {/* HIRAC TAB */}
            {activeTab === 'hirac' && (
              <>
                {safetyData.hiracReports.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {safetyData.hiracReports.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedHiracId(item.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                          activeHirac?.id === item.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatSafetyReportChipLabel(
                          [item.documentNo, item.assessmentDate],
                          'HIRAC Report'
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {activeHirac ? (
                  <HiracReportEditor
                    key={activeHirac.id}
                    project={project}
                    projectId={projectId}
                    report={activeHirac}
                    onChange={(next) =>
                      onUpdateSafetyData((curr) => ({
                        ...curr,
                        hiracReports: curr.hiracReports.map((r) =>
                          r.id === next.id ? next : r
                        ),
                      }))
                    }
                    onDelete={() =>
                      void confirmAndDeleteReport(
                        formatSafetyReportChipLabel(
                          [activeHirac.documentNo, activeHirac.assessmentDate],
                          'HIRAC Report'
                        ),
                        () =>
                          onUpdateSafetyData((curr) => ({
                            ...curr,
                            hiracReports: curr.hiracReports.filter(
                              (r) => r.id !== activeHirac.id
                            ),
                          }))
                      )
                    }
                    onPrint={() =>
                      setPrintSelection({ kind: 'hirac', id: activeHirac.id })
                    }
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <FileText className="w-8 h-8 text-emerald-600 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        No HIRAC Reports Yet
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Create a Hazard Identification, Risk Assessment &amp; Control (HIRAC) table aligned with DOLE RA 11058.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCreateHirac(true)}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        + Create HIRAC with Starter Hazards
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCreateHirac(false)}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        + Blank HIRAC
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* SHES TAB */}
            {activeTab === 'shes' && (
              <>
                {safetyData.shesReports.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {safetyData.shesReports.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedShesId(item.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                          activeShes?.id === item.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatSafetyReportChipLabel(
                          [
                            item.reportNo
                              ? `${item.reportNo.trim()} (${item.reportingPeriodType})`
                              : item.reportingPeriodType,
                            item.periodStartDate,
                          ],
                          'SHES Report'
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {activeShes ? (
                  <ShesReportEditor
                    key={activeShes.id}
                    project={project}
                    projectId={projectId}
                    report={activeShes}
                    onChange={(next) =>
                      onUpdateSafetyData((curr) => ({
                        ...curr,
                        shesReports: curr.shesReports.map((r) =>
                          r.id === next.id ? next : r
                        ),
                      }))
                    }
                    onDelete={() =>
                      void confirmAndDeleteReport(
                        formatSafetyReportChipLabel(
                          [activeShes.reportNo, activeShes.periodStartDate],
                          'SHES Report'
                        ),
                        () =>
                          onUpdateSafetyData((curr) => ({
                            ...curr,
                            shesReports: curr.shesReports.filter(
                              (r) => r.id !== activeShes.id
                            ),
                          }))
                      )
                    }
                    onPrint={() =>
                      setPrintSelection({ kind: 'shes', id: activeShes.id })
                    }
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <ClipboardCheck className="w-8 h-8 text-emerald-600 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        No SHES Reports Yet
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Create a Safety, Health &amp; Environment Summary (SHES) report with Man-Hours, Toolbox Meetings, PPE Inspection, EHS Hazards, and DOLE WAIR tables.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateShes}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      + Create SHES Report
                    </button>
                  </div>
                )}
              </>
            )}

            {/* TOOLBOX MEETINGS TAB */}
            {activeTab === 'tbm' && (
              <>
                {safetyData.toolboxReports.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {safetyData.toolboxReports.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedTbmId(item.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                          activeTbm?.id === item.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatSafetyReportChipLabel(
                          [item.tbmNo, item.date],
                          'Toolbox Meeting'
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {activeTbm ? (
                  <ToolboxReportEditor
                    key={activeTbm.id}
                    project={project}
                    projectId={projectId}
                    report={activeTbm}
                    onChange={(next) =>
                      onUpdateSafetyData((curr) => ({
                        ...curr,
                        toolboxReports: curr.toolboxReports.map((r) =>
                          r.id === next.id ? next : r
                        ),
                      }))
                    }
                    onDelete={() =>
                      void confirmAndDeleteReport(
                        formatSafetyReportChipLabel(
                          [activeTbm.tbmNo, activeTbm.date],
                          'Toolbox Meeting'
                        ),
                        () =>
                          onUpdateSafetyData((curr) => ({
                            ...curr,
                            toolboxReports: curr.toolboxReports.filter(
                              (r) => r.id !== activeTbm.id
                            ),
                          }))
                      )
                    }
                    onPrint={() =>
                      setPrintSelection({ kind: 'tbm', id: activeTbm.id })
                    }
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <Users className="w-8 h-8 text-emerald-600 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        No Toolbox Meeting Records Yet
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Log daily pre-shift Toolbox Meetings with safety topics, reminders, attendee PPE verification table, and optional group photos.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateTbm}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      + Create Toolbox Meeting
                    </button>
                  </div>
                )}
              </>
            )}

            {/* INCIDENT / WAIR & INSPECTION TAB */}
            {activeTab === 'incidents' && (
              <>
                {safetyData.incidentReports.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {safetyData.incidentReports.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedIncidentId(item.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                          activeIncident?.id === item.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatSafetyReportChipLabel(
                          [
                            item.reportNo,
                            item.date
                              ? `${item.recordType} (${item.date})`
                              : item.recordType,
                          ],
                          item.recordType
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {activeIncident ? (
                  <IncidentWairReportEditor
                    key={activeIncident.id}
                    project={project}
                    projectId={projectId}
                    report={activeIncident}
                    onChange={(next) =>
                      onUpdateSafetyData((curr) => ({
                        ...curr,
                        incidentReports: curr.incidentReports.map((r) =>
                          r.id === next.id ? next : r
                        ),
                      }))
                    }
                    onDelete={() =>
                      void confirmAndDeleteReport(
                        formatSafetyReportChipLabel(
                          [activeIncident.reportNo, activeIncident.recordType],
                          activeIncident.recordType
                        ),
                        () =>
                          onUpdateSafetyData((curr) => ({
                            ...curr,
                            incidentReports: curr.incidentReports.filter(
                              (r) => r.id !== activeIncident.id
                            ),
                          }))
                      )
                    }
                    onPrint={() =>
                      setPrintSelection({
                        kind: 'incident',
                        id: activeIncident.id,
                      })
                    }
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                    <ShieldAlert className="w-8 h-8 text-emerald-600 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        No Incident / WAIR or Inspection Reports Yet
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Log Work Accident / Illness Reports (DOLE WAIR), Near-Miss investigations, Site Safety Inspections, or Permits-to-Work (PTW).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateIncident}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      + Create Report
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <SafetyReportPrintModal
        open={Boolean(printTarget)}
        onClose={() => setPrintSelection(null)}
        project={project}
        target={printTarget}
      />
    </div>
  );
}
