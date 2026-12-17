import { useMemo, useState } from 'react';
import {
  Building2,
  Compass,
  FileText,
  Plus,
  Printer,
} from 'lucide-react';
import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeSiteSurveySummary,
  createEmptySiteSurveyReport,
  DEFAULT_SITE_SURVEY_KICKER,
  DEFAULT_SITE_SURVEY_TITLE,
  ensureSiteSurveyData,
} from '@/entities/project/siteSurvey';
import type {
  MastProjectState,
  ReportDetailsSpec,
  SiteSurveyReportEntry,
  SiteSurveyWorkspaceData,
} from '@/entities/project/types';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { ProjectReportDetailsPanel } from '@/widgets/project-details/ProjectReportDetailsPanel';
import { SiteSurveyPrintModal } from './SiteSurveyPrintModal';
import { SiteSurveyReportEditor } from './SiteSurveyReportEditor';

type WorkspaceSection = 'reports' | 'project_info';

export function SiteSurveyWorkspaceView({
  project,
  projectId,
  onUpdateSiteSurveyData,
  onUpdateReportDetails,
}: {
  project: MastProjectState;
  projectId: string;
  onUpdateSiteSurveyData: (
    updater: (current: SiteSurveyWorkspaceData) => SiteSurveyWorkspaceData
  ) => void;
  onUpdateReportDetails: (patch: Partial<ReportDetailsSpec>) => void;
}) {
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);
  const surveyData = useMemo(
    () => ensureSiteSurveyData(project.siteSurveyData),
    [project.siteSurveyData]
  );

  const [section, setSection] = useState<WorkspaceSection>('reports');
  const [selectedReportId, setSelectedReportId] = useState<string>(
    () => surveyData.reports[0]?.id ?? ''
  );
  const [printReportId, setPrintReportId] = useState<string | null>(null);

  const selectedReport = useMemo<SiteSurveyReportEntry | undefined>(
    () =>
      surveyData.reports.find((r) => r.id === selectedReportId) ??
      surveyData.reports[0],
    [surveyData.reports, selectedReportId]
  );

  const printReport = useMemo<SiteSurveyReportEntry | null>(() => {
    if (!printReportId) return null;
    return (
      surveyData.reports.find((r) => r.id === printReportId) ??
      selectedReport ??
      null
    );
  }, [printReportId, surveyData.reports, selectedReport]);

  const handleCreateReport = (includeSampleData = false) => {
    const entry = createEmptySiteSurveyReport({
      index: surveyData.reports.length + 1,
      preparedBy: project.reportDetails?.preparedBy || project.preparedBy,
      includeSampleData,
    });
    onUpdateSiteSurveyData((curr) => ({
      reports: [entry, ...curr.reports],
    }));
    setSelectedReportId(entry.id);
    setSection('reports');
  };

  const handleUpdateReport = (next: SiteSurveyReportEntry) => {
    onUpdateSiteSurveyData((curr) => ({
      reports: curr.reports.map((r) => (r.id === next.id ? next : r)),
    }));
  };

  const handleDeleteReport = async (report: SiteSurveyReportEntry) => {
    const label =
      report.reportNo.trim() ||
      report.customTitle?.trim() ||
      formatDateWithWeekday(report.surveyDate);
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Site Survey Report?',
      message: `Delete "${label}"? This removes all situation items, hazards, and attached photos in this survey report.`,
      confirmLabel: 'Delete Report',
    });
    if (!ok) return;
    onUpdateSiteSurveyData((curr) => ({
      reports: curr.reports.filter((r) => r.id !== report.id),
    }));
    if (selectedReportId === report.id) {
      setSelectedReportId('');
    }
  };

  return (
    <div className="min-h-full bg-slate-50 py-4 px-3 sm:px-5">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Workspace Navigation */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">
                {project.reportDetails?.projectName?.trim() || project.projectName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {project.reportDetails?.projectLocation?.trim() ||
                  project.location ||
                  'Independent Site Survey & Investigation Project'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSection('reports')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                section === 'reports'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Site Survey Reports</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                  section === 'reports'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {surveyData.reports.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('project_info')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                section === 'project_info'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Project Info</span>
            </button>

            {selectedReport && (
              <button
                type="button"
                onClick={() => setPrintReportId(selectedReport.id)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Report</span>
              </button>
            )}
          </div>
        </div>

        {section === 'project_info' ? (
          <div className="-mx-3 sm:-mx-5">
            <ProjectReportDetailsPanel
              project={project}
              projectId={projectId}
              mode="site_survey"
              defaultReportTitle={DEFAULT_SITE_SURVEY_TITLE}
              reportKicker={DEFAULT_SITE_SURVEY_KICKER}
              description="Configure header logos, site details, and engineering signatories for this Site Survey project. Edits here stay independent from your Mast Tower projects."
              onChange={onUpdateReportDetails}
              onOpenReport={
                selectedReport
                  ? () => setPrintReportId(selectedReport.id)
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Survey Report Selector Strip */}
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {surveyData.reports.map((item, idx) => {
                  const active = selectedReport?.id === item.id;
                  const s = computeSiteSurveySummary(item);
                  const label =
                    item.reportNo.trim() ||
                    `Survey #${surveyData.reports.length - idx}`;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedReportId(item.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{label}</span>
                      {item.surveyDate && (
                        <span className="text-[10px] opacity-75 font-mono">
                          {item.surveyDate}
                        </span>
                      )}
                      {s.hazardTotal > 0 && (
                        <span
                          className={`px-1 rounded text-[10px] tabular-nums ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          {s.hazardTotal}H
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleCreateReport(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Site Survey</span>
              </button>
            </div>

            {selectedReport ? (
              <SiteSurveyReportEditor
                key={selectedReport.id}
                project={project}
                projectId={projectId}
                report={selectedReport}
                onChange={handleUpdateReport}
                onDelete={() => void handleDeleteReport(selectedReport)}
                onOpenPrint={() => setPrintReportId(selectedReport.id)}
              />
            ) : (
              <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-2.5">
                <Compass className="w-8 h-8 text-indigo-500 mx-auto" />
                <div className="text-sm font-bold text-slate-900">
                  No Site Survey Reports Yet
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Start a new Site Investigation report to capture site particulars, situation assessment, hazards with photos and remarks, and recommendations.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCreateReport(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Clean Site Survey</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateReport(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <span>Load Sample Survey</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <SiteSurveyPrintModal
        open={Boolean(printReport)}
        onClose={() => setPrintReportId(null)}
        project={project}
        report={printReport}
      />
    </div>
  );
}
