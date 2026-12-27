import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Compass,
  Eye,
  ImagePlus,
  Map as MapIcon,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  computeSiteSurveySummary,
  createEmptySituationItem,
  createEmptySurveyHazard,
  createEmptySurveyPhoto,
  createEmptySurveyRecommendation,
  DEFAULT_SITE_SURVEY_TITLE,
  DEFAULT_SITUATION_CATEGORIES,
  SITE_SURVEY_CONDITION_OPTIONS,
  SITE_SURVEY_HAZARD_CATEGORIES,
  SITE_SURVEY_HAZARD_PRESETS,
  SITE_SURVEY_HAZARD_SEVERITIES,
  SITE_SURVEY_PURPOSE_SUGGESTIONS,
  SITE_SURVEY_RECOMMENDATION_PRIORITIES,
  SITE_SURVEY_SUITABILITY_OPTIONS,
  SITE_SURVEY_WEATHER_OPTIONS,
} from '@/entities/project/siteSurvey';
import type {
  MastProjectState,
  SiteSurveyConditionRating,
  SiteSurveyHazardCategory,
  SiteSurveyHazardItem,
  SiteSurveyHazardSeverity,
  SiteSurveyPhotoItem,
  SiteSurveyRecommendationItem,
  SiteSurveyRecommendationPriority,
  SiteSurveyReportEntry,
  SiteSurveySituationItem,
  SiteSurveySuitabilityVerdict,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { SiteSurveyPrintSheet } from './SiteSurveyPrintSheet';

type EditorTabId =
  | 'header'
  | 'situation'
  | 'hazards'
  | 'recommendations'
  | 'photos'
  | 'preview';

function severityButtonStyle(
  severity: SiteSurveyHazardSeverity,
  active: boolean
): string {
  if (!active) {
    return 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';
  }
  switch (severity) {
    case 'Critical':
      return 'border-rose-500 bg-rose-600 text-white font-bold';
    case 'High':
      return 'border-orange-500 bg-orange-600 text-white font-bold';
    case 'Medium':
      return 'border-amber-500 bg-amber-500 text-white font-bold';
    default:
      return 'border-emerald-600 bg-emerald-600 text-white font-bold';
  }
}

function conditionSelectStyle(condition: SiteSurveyConditionRating): string {
  switch (condition) {
    case 'Good':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold';
    case 'Fair':
      return 'border-sky-300 bg-sky-50 text-sky-900 font-semibold';
    case 'Challenging':
      return 'border-amber-300 bg-amber-50 text-amber-900 font-semibold';
    case 'Critical':
      return 'border-rose-300 bg-rose-50 text-rose-900 font-semibold';
    default:
      return 'border-slate-300 bg-white text-slate-700';
  }
}

export function SiteSurveyReportEditor({
  project,
  projectId,
  report,
  onChange,
  onDelete,
  onOpenPrint,
}: {
  project: MastProjectState;
  projectId: string;
  report: SiteSurveyReportEntry;
  onChange: (next: SiteSurveyReportEntry) => void;
  onDelete: () => void;
  onOpenPrint: () => void;
}) {
  const [activeTab, setActiveTab] = useState<EditorTabId>('header');
  const reportRef = useRef(report);
  reportRef.current = report;
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const summary = computeSiteSurveySummary(report);
  const projectInfoPreparedBy =
    project.reportDetails?.preparedBy?.trim() || project.preparedBy?.trim() || '';
  const projectInfoCheckedBy = project.reportDetails?.checkedBy?.trim() || '';
  const projectInfoApprovedBy = project.reportDetails?.approvedBy?.trim() || '';

  const patchReport = (
    patch:
      | Partial<SiteSurveyReportEntry>
      | ((curr: SiteSurveyReportEntry) => Partial<SiteSurveyReportEntry>)
  ) => {
    const curr = reportRef.current;
    const resolvedPatch = typeof patch === 'function' ? patch(curr) : patch;
    const next: SiteSurveyReportEntry = {
      ...curr,
      ...resolvedPatch,
      updatedAt: new Date().toISOString(),
    };
    reportRef.current = next;
    onChange(next);
  };

  // Situation Assessment handlers
  const updateSituationItem = (
    id: string,
    patch: Partial<SiteSurveySituationItem>
  ) => {
    patchReport({
      situationItems: report.situationItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const addSituationItem = () => {
    patchReport({
      situationItems: [...report.situationItems, createEmptySituationItem('')],
    });
  };

  const removeSituationItem = (id: string) => {
    patchReport({
      situationItems: report.situationItems.filter((item) => item.id !== id),
    });
  };

  // Hazard Assessment handlers
  const addHazard = (preset?: Partial<Omit<SiteSurveyHazardItem, 'id'>>) => {
    patchReport({
      hazards: [...report.hazards, createEmptySurveyHazard(preset)],
    });
  };

  const updateHazard = (id: string, patch: Partial<SiteSurveyHazardItem>) => {
    patchReport({
      hazards: report.hazards.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    });
  };

  const removeHazard = (id: string) => {
    patchReport({
      hazards: report.hazards.filter((h) => h.id !== id),
    });
  };

  const handleUploadHazardPhoto = async (hazardId: string, file?: File | null) => {
    if (!file) return;
    const capturedReportId = report.id;
    const capturedProjectId = projectId;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: capturedProjectId,
      category: 'site_survey',
    });
    if (
      !uploaded ||
      projectIdRef.current !== capturedProjectId ||
      reportRef.current.id !== capturedReportId
    ) {
      return;
    }
    patchReport((curr) => ({
      hazards: curr.hazards.map((h) =>
        h.id === hazardId
          ? {
              ...h,
              photoDataUrl: uploaded.url,
              photoName: uploaded.name,
            }
          : h
      ),
    }));
  };

  // Recommendations handlers
  const addRecommendation = () => {
    patchReport({
      recommendations: [
        ...report.recommendations,
        createEmptySurveyRecommendation(),
      ],
    });
  };

  const updateRecommendation = (
    id: string,
    patch: Partial<SiteSurveyRecommendationItem>
  ) => {
    patchReport({
      recommendations: report.recommendations.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    });
  };

  const removeRecommendation = (id: string) => {
    patchReport({
      recommendations: report.recommendations.filter((r) => r.id !== id),
    });
  };

  // Site Sketch & General Photos handlers
  const handleUploadSketch = async (file?: File | null) => {
    if (!file) return;
    const capturedReportId = report.id;
    const capturedProjectId = projectId;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: capturedProjectId,
      category: 'site_survey',
      maxDimension: 1280,
    });
    if (
      !uploaded ||
      projectIdRef.current !== capturedProjectId ||
      reportRef.current.id !== capturedReportId
    ) {
      return;
    }
    patchReport({
      siteSketchDataUrl: uploaded.url,
      siteSketchName: uploaded.name,
    });
  };

  const addSitePhoto = () => {
    patchReport((curr) => ({
      photos: [...curr.photos, createEmptySurveyPhoto()],
    }));
  };

  const updateSitePhoto = (id: string, patch: Partial<SiteSurveyPhotoItem>) => {
    patchReport((curr) => ({
      photos: curr.photos.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const removeSitePhoto = (id: string) => {
    patchReport((curr) => ({
      photos: curr.photos.filter((p) => p.id !== id),
    }));
  };

  const handleUploadSitePhoto = async (photoId: string, file?: File | null) => {
    if (!file) return;
    const capturedReportId = report.id;
    const capturedProjectId = projectId;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: capturedProjectId,
      category: 'site_survey',
    });
    if (
      !uploaded ||
      projectIdRef.current !== capturedProjectId ||
      reportRef.current.id !== capturedReportId
    ) {
      return;
    }
    patchReport((curr) => ({
      photos: curr.photos.map((p) =>
        p.id === photoId
          ? {
              ...p,
              photoDataUrl: uploaded.url,
              photoName: uploaded.name,
            }
          : p
      ),
    }));
  };

  const tabs: Array<{
    id: EditorTabId;
    label: string;
    Icon: typeof Compass;
    count?: number;
  }> = [
    { id: 'header', label: '1. Header & Overview', Icon: Compass },
    {
      id: 'situation',
      label: '2. Situation Assessment',
      Icon: ClipboardList,
      count: summary.situationAssessedCount,
    },
    {
      id: 'hazards',
      label: '3. Hazard Assessment',
      Icon: AlertTriangle,
      count: summary.hazardTotal,
    },
    {
      id: 'recommendations',
      label: '4. Findings & Actions',
      Icon: CheckCircle2,
      count: summary.recommendationCount,
    },
    {
      id: 'photos',
      label: '5. Site Photos & Sketch',
      Icon: Camera,
      count: summary.sitePhotoCount + (report.siteSketchDataUrl ? 1 : 0),
    },
    { id: 'preview', label: 'Table Sheet Preview', Icon: Eye },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
      {/* Editor Header Bar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 truncate">
              {report.customTitle?.trim() || DEFAULT_SITE_SURVEY_TITLE}
            </h3>
            {report.reportNo.trim() && (
              <span className="text-[11px] font-mono font-semibold text-slate-600 bg-white border border-slate-300 px-1.5 py-0.5 rounded">
                {report.reportNo.trim()}
              </span>
            )}
            {report.suitabilityVerdict && (
              <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                {report.suitabilityVerdict}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
            <span>Assessed Areas: {summary.situationAssessedCount}</span>
            <span>Hazards: {summary.hazardTotal}</span>
            {summary.criticalHazards + summary.highHazards > 0 && (
              <span className="font-semibold text-rose-700">
                High / Critical: {summary.criticalHazards + summary.highHazards}
              </span>
            )}
            <span>Actions: {summary.recommendationCount}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete this Site Survey report"
            aria-label="Delete this Site Survey report"
            className="inline-flex items-center justify-center min-h-9 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-rose-300 hover:bg-rose-50 text-slate-500 hover:text-rose-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center gap-1.5 overflow-x-auto">
        {tabs.map(({ id, label, Icon, count }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              {count !== undefined && count > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="p-4 sm:p-5">
        {activeTab === 'header' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Report Title Override (Optional)
                </span>
                <input
                  type="text"
                  value={report.customTitle ?? ''}
                  onChange={(e) => patchReport({ customTitle: e.target.value })}
                  placeholder={`Default: ${DEFAULT_SITE_SURVEY_TITLE}`}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Survey Date
                </span>
                <input
                  type="date"
                  value={report.surveyDate}
                  onChange={(e) => patchReport({ surveyDate: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Survey Reference No. (Optional)
                </span>
                <input
                  type="text"
                  value={report.reportNo}
                  onChange={(e) => patchReport({ reportNo: e.target.value })}
                  placeholder="Leave blank to omit or inherit Project Info"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Revision (Optional)
                </span>
                <input
                  type="text"
                  value={report.revision}
                  onChange={(e) => patchReport({ revision: e.target.value })}
                  placeholder="Leave blank to omit (e.g. Rev 0)"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Weather Conditions
                </span>
                <select
                  value={report.weatherConditions}
                  onChange={(e) =>
                    patchReport({ weatherConditions: e.target.value })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select weather (optional)</option>
                  {SITE_SURVEY_WEATHER_OPTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Survey Purpose / Investigation Scope
                </span>
                <input
                  type="text"
                  list="site-survey-purpose-list"
                  value={report.surveyPurpose}
                  onChange={(e) => patchReport({ surveyPurpose: e.target.value })}
                  placeholder="e.g. Pre-Construction Site Investigation / Tower Siting Feasibility"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <datalist id="site-survey-purpose-list">
                  {SITE_SURVEY_PURPOSE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Elevation (m ASL)
                </span>
                <input
                  type="text"
                  value={report.elevationM}
                  onChange={(e) => patchReport({ elevationM: e.target.value })}
                  placeholder="e.g. 485 m ASL"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  GPS Coordinates (Lat / Lng)
                </span>
                <input
                  type="text"
                  value={report.coordinates}
                  onChange={(e) => patchReport({ coordinates: e.target.value })}
                  placeholder="e.g. 14.0825° N, 122.7914° E"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Access Route &amp; Distance Summary
                </span>
                <input
                  type="text"
                  value={report.accessSummary}
                  onChange={(e) => patchReport({ accessSummary: e.target.value })}
                  placeholder="e.g. Paved road to Barangay Hall; 450m steep unpaved trail to ridge crest"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="sm:col-span-3 block">
                <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Survey Team / Attendees Present
                </span>
                <input
                  type="text"
                  value={report.surveyTeam}
                  onChange={(e) => patchReport({ surveyTeam: e.target.value })}
                  placeholder="e.g. Site Engineer, Survey Aide, Contractor Foreman, Landowner Representative"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>

            {/* Per-Report Signatory Overrides */}
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Signatory Overrides (Optional)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Leave blank to automatically use Project Info&apos;s Prepared By, Checked By, Approved By, and uploaded signatures.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Prepared By (Override)
                  </span>
                  <input
                    type="text"
                    value={report.preparedBy}
                    onChange={(e) => patchReport({ preparedBy: e.target.value })}
                    placeholder={
                      projectInfoPreparedBy
                        ? `Project Info: ${projectInfoPreparedBy}`
                        : 'Inherits from Project Info'
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Checked / Reviewed By (Override)
                  </span>
                  <input
                    type="text"
                    value={report.checkedBy ?? ''}
                    onChange={(e) => patchReport({ checkedBy: e.target.value })}
                    placeholder={
                      projectInfoCheckedBy
                        ? `Project Info: ${projectInfoCheckedBy}`
                        : 'Inherits from Project Info'
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Approved By (Override)
                  </span>
                  <input
                    type="text"
                    value={report.approvedBy ?? ''}
                    onChange={(e) => patchReport({ approvedBy: e.target.value })}
                    placeholder={
                      projectInfoApprovedBy
                        ? `Project Info: ${projectInfoApprovedBy}`
                        : 'Inherits from Project Info'
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Executive Summary */}
            <div className="border-t border-slate-200 pt-4">
              <label className="block">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                  Executive Summary / General Site Overview
                </span>
                <textarea
                  rows={4}
                  value={report.executiveSummary}
                  onChange={(e) =>
                    patchReport({ executiveSummary: e.target.value })
                  }
                  placeholder="Summarize overall site conditions, buildability, access feasibility, and key investigation takeaways for management..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'situation' && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Site Situation Assessment
                </h4>
                <p className="text-[11px] text-slate-500">
                  Evaluate field conditions across engineering domains. Empty categories are omitted automatically on the printed report.
                </p>
              </div>
              <button
                type="button"
                onClick={addSituationItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Category</span>
              </button>
            </div>

            <div className="space-y-3">
              {report.situationItems.map((item, idx) => {
                const defaultHint =
                  DEFAULT_SITUATION_CATEGORIES.find(
                    (c) => c.category === item.category
                  )?.placeholder ?? 'Record site observations and field measurements...';

                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-slate-400 w-5 tabular-nums">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={item.category}
                        onChange={(e) =>
                          updateSituationItem(item.id, {
                            category: e.target.value,
                          })
                        }
                        placeholder="Assessment category (e.g. Water Source / Power Availability)"
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-slate-300 bg-white font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <select
                        aria-label={`Condition rating for ${item.category || `Item ${idx + 1}`}`}
                        value={item.condition}
                        onChange={(e) =>
                          updateSituationItem(item.id, {
                            condition: e.target.value as SiteSurveyConditionRating,
                          })
                        }
                        className={`h-8 px-2.5 rounded-md border text-xs focus:outline-none ${conditionSelectStyle(
                          item.condition
                        )}`}
                      >
                        <option value="">Condition: Not Rated</option>
                        {SITE_SURVEY_CONDITION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeSituationItem(item.id)}
                        title="Remove assessment category"
                        aria-label={`Remove ${item.category || `item ${idx + 1}`}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pl-0 sm:pl-7">
                      <label className="block">
                        <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Site Observations &amp; Findings
                        </span>
                        <textarea
                          rows={2}
                          value={item.observations}
                          onChange={(e) =>
                            updateSituationItem(item.id, {
                              observations: e.target.value,
                            })
                          }
                          placeholder={defaultHint}
                          className="w-full p-2 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          Preparation / Action Needed
                        </span>
                        <textarea
                          rows={2}
                          value={item.actionRequired}
                          onChange={(e) =>
                            updateSituationItem(item.id, {
                              actionRequired: e.target.value,
                            })
                          }
                          placeholder="Recommended site prep, equipment, or mitigation before work starts..."
                          className="w-full p-2 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'hazards' && (
          <div className="space-y-4 text-xs">
            {/* Severity KPI Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
              <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Total Hazards
                </div>
                <div className="text-lg font-bold text-slate-900">
                  {summary.hazardTotal}
                </div>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                  Critical
                </div>
                <div className="text-lg font-bold text-rose-800">
                  {summary.criticalHazards}
                </div>
              </div>
              <div className="rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                  High
                </div>
                <div className="text-lg font-bold text-orange-800">
                  {summary.highHazards}
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Medium
                </div>
                <div className="text-lg font-bold text-amber-900">
                  {summary.mediumHazards}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Low
                </div>
                <div className="text-lg font-bold text-emerald-800">
                  {summary.lowHazards}
                </div>
              </div>
            </div>

            {/* Action & Quick Presets Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  Quick Add:
                </span>
                {SITE_SURVEY_HAZARD_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      addHazard({
                        hazardTitle: preset.hazardTitle,
                        category: preset.category,
                        severity: preset.severity,
                        mitigationControl: preset.mitigationControl,
                        remarks: preset.remarks,
                      })
                    }
                    className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-[11px] font-medium text-slate-700 hover:text-indigo-800 cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => addHazard()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Hazard</span>
              </button>
            </div>

            {report.hazards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center space-y-2">
                <AlertTriangle className="w-7 h-7 text-slate-400 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  No Site Hazards Logged Yet
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Document identified hazards, assign severity (Low to Critical), attach field photo evidence, and add engineering controls and remarks.
                </p>
                <button
                  type="button"
                  onClick={() => addHazard()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer mt-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log First Hazard</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {report.hazards.map((hazard, idx) => (
                  <div
                    key={hazard.id}
                    className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                          Hazard #{idx + 1}
                        </span>
                        <select
                          aria-label={`Category for hazard ${idx + 1}`}
                          value={hazard.category}
                          onChange={(e) =>
                            updateHazard(hazard.id, {
                              category: e.target.value as SiteSurveyHazardCategory,
                            })
                          }
                          className="h-7 px-2 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-700"
                        >
                          {SITE_SURVEY_HAZARD_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-slate-500 mr-0.5">
                          Severity:
                        </span>
                        {SITE_SURVEY_HAZARD_SEVERITIES.map((sev) => (
                          <button
                            key={sev}
                            type="button"
                            onClick={() =>
                              updateHazard(hazard.id, { severity: sev })
                            }
                            className={`px-2 py-0.5 rounded border text-[11px] transition cursor-pointer ${severityButtonStyle(
                              sev,
                              hazard.severity === sev
                            )}`}
                          >
                            {sev}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => removeHazard(hazard.id)}
                          title="Delete hazard"
                          aria-label={`Delete hazard ${idx + 1}`}
                          className="ml-1 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-8 space-y-2.5">
                        <label className="block">
                          <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Identify Hazard *
                          </span>
                          <textarea
                            rows={2}
                            value={hazard.hazardTitle}
                            onChange={(e) =>
                              updateHazard(hazard.id, {
                                hazardTitle: e.target.value,
                              })
                            }
                            placeholder="Describe the observed site hazard clearly (e.g. Unstable steep cut slope near anchor corridor)..."
                            className="w-full p-2 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="block">
                            <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Location / Area on Site
                            </span>
                            <input
                              type="text"
                              value={hazard.locationArea}
                              onChange={(e) =>
                                updateHazard(hazard.id, {
                                  locationArea: e.target.value,
                                })
                              }
                              placeholder="e.g. East Slope / Access STA 0+200"
                              className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </label>

                          <label className="block">
                            <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Recommended Control / Mitigation
                            </span>
                            <input
                              type="text"
                              value={hazard.mitigationControl}
                              onChange={(e) =>
                                updateHazard(hazard.id, {
                                  mitigationControl: e.target.value,
                                })
                              }
                              placeholder="e.g. Install shoring, warning signage, clearance"
                              className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </label>
                        </div>

                        <label className="block">
                          <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Remarks
                          </span>
                          <textarea
                            rows={2}
                            value={hazard.remarks}
                            onChange={(e) =>
                              updateHazard(hazard.id, {
                                remarks: e.target.value,
                              })
                            }
                            placeholder="Additional field remarks, follow-up verification notes, or permit dependencies..."
                            className="w-full p-2 rounded-md border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </label>
                      </div>

                      {/* Hazard Photo Upload Panel */}
                      <div className="lg:col-span-4 flex flex-col gap-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Hazard Photo
                        </span>
                        {hazard.photoDataUrl ? (
                          <div className="space-y-2">
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 h-44 flex items-center justify-center overflow-hidden">
                              <img
                                src={hazard.photoDataUrl}
                                alt={hazard.hazardTitle || `Hazard ${idx + 1} photo`}
                                className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-slate-500 truncate">
                                {hazard.photoName || 'Attached photo'}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <label className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[10.5px] font-semibold text-slate-700 cursor-pointer">
                                  Replace
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleUploadHazardPhoto(
                                        hazard.id,
                                        e.target.files?.[0]
                                      );
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateHazard(hazard.id, {
                                      photoDataUrl: undefined,
                                      photoName: undefined,
                                    })
                                  }
                                  className="px-2 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[10.5px] font-semibold text-rose-700 cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <label className="flex-1 min-h-[140px] rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-indigo-50/30 flex flex-col items-center justify-center gap-1.5 p-4 text-center cursor-pointer text-slate-500 hover:text-indigo-700 transition">
                            <ImagePlus className="w-5 h-5" />
                            <span className="text-xs font-semibold">
                              Upload Hazard Photo
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Saved locally offline &amp; synced to R2
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleUploadHazardPhoto(
                                  hazard.id,
                                  e.target.files?.[0]
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'recommendations' && (
          <div className="space-y-5 text-xs">
            {/* Suitability Verdict */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Overall Site Suitability / Feasibility Verdict
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {SITE_SURVEY_SUITABILITY_OPTIONS.map((verdict) => {
                  const active = report.suitabilityVerdict === verdict;
                  return (
                    <button
                      key={verdict}
                      type="button"
                      onClick={() =>
                        patchReport({
                          suitabilityVerdict: active
                            ? ''
                            : (verdict as SiteSurveySuitabilityVerdict),
                        })
                      }
                      className={`px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600 text-indigo-950 font-bold'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium'
                      }`}
                    >
                      {verdict}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recommendations & Action Plan */}
            <div className="space-y-2.5 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Recommendations &amp; Pre-Mobilization Action Plan
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    List concrete engineering, clearing, access, or permit actions required before mobilization.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addRecommendation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Action Item</span>
                </button>
              </div>

              {report.recommendations.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 p-5 text-center text-slate-500">
                  No recommendations added yet. Click &ldquo;Add Action Item&rdquo; to log pre-mobilization actions.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {report.recommendations.map((rec, idx) => (
                    <div
                      key={rec.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start"
                    >
                      <div className="md:col-span-5">
                        <label className="block">
                          <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                            #{idx + 1} Recommended Action
                          </span>
                          <input
                            type="text"
                            value={rec.action}
                            onChange={(e) =>
                              updateRecommendation(rec.id, {
                                action: e.target.value,
                              })
                            }
                            placeholder="e.g. Grade access trail and stage lower stockyard"
                            className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900"
                          />
                        </label>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block">
                          <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                            Priority
                          </span>
                          <select
                            value={rec.priority}
                            onChange={(e) =>
                              updateRecommendation(rec.id, {
                                priority: e.target
                                  .value as SiteSurveyRecommendationPriority,
                              })
                            }
                            className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white text-slate-900"
                          >
                            {SITE_SURVEY_RECOMMENDATION_PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="md:col-span-3">
                        <label className="block">
                          <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                            Responsible Party
                          </span>
                          <input
                            type="text"
                            value={rec.responsibleParty}
                            onChange={(e) =>
                              updateRecommendation(rec.id, {
                                responsibleParty: e.target.value,
                              })
                            }
                            placeholder="e.g. Site Engineer"
                            className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white text-slate-900"
                          />
                        </label>
                      </div>
                      <div className="md:col-span-3">
                        <label className="block">
                          <span className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                            Target Timeline
                          </span>
                          <input
                            type="text"
                            value={rec.targetTimeline}
                            onChange={(e) =>
                              updateRecommendation(rec.id, {
                                targetTimeline: e.target.value,
                              })
                            }
                            placeholder="e.g. Pre-Mob"
                            className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white text-slate-900"
                          />
                        </label>
                      </div>
                      <div className="md:col-span-10" hidden />
                      <div className="md:col-span-1 flex md:justify-end md:pt-5">
                        <button
                          type="button"
                          onClick={() => removeRecommendation(rec.id)}
                          aria-label={`Delete recommendation ${idx + 1}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pre-Mobilization Notes & Conclusion */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-slate-200 pt-4">
              <label className="block">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                  Pre-Mobilization &amp; Resource Requirements
                </span>
                <textarea
                  rows={4}
                  value={report.preMobilizationNotes}
                  onChange={(e) =>
                    patchReport({ preMobilizationNotes: e.target.value })
                  }
                  placeholder="Equipment needed, stockyard staging requirements, water/power sources, barangay/LGU permits, clearing coordination..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                  Conclusion &amp; General Remarks
                </span>
                <textarea
                  rows={4}
                  value={report.conclusionRemarks}
                  onChange={(e) =>
                    patchReport({ conclusionRemarks: e.target.value })
                  }
                  placeholder="Closing engineering conclusion or sign-off notes printed in the footer Notes & Remarks box..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'photos' && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={report.showPhotosOnPrint !== false}
                  onChange={(e) =>
                    patchReport({ showPhotosOnPrint: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Site Sketch &amp; General Site Photos appendix on printed PDF</span>
              </label>
            </div>

            {/* Site Sketch / Location Map */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapIcon className="w-4 h-4 text-indigo-600" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Site Layout Sketch / Satellite Map (Optional)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Attach a site map screenshot, drone overview, or field layout sketch showing access trails and landmarks.
                    </p>
                  </div>
                </div>
                {report.siteSketchDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      patchReport({
                        siteSketchDataUrl: undefined,
                        siteSketchName: undefined,
                        siteSketchCaption: '',
                      })
                    }
                    className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
                  >
                    Remove Sketch
                  </button>
                )}
              </div>

              {report.siteSketchDataUrl ? (
                <div className="space-y-2">
                  <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                    <img
                      src={report.siteSketchDataUrl}
                      alt={report.siteSketchCaption || 'Site sketch'}
                      className="max-w-full max-h-72 w-auto h-auto object-contain rounded"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={report.siteSketchCaption ?? ''}
                      onChange={(e) =>
                        patchReport({ siteSketchCaption: e.target.value })
                      }
                      placeholder="Caption for site sketch / map..."
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900"
                    />
                    <label className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                      Replace Image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadSketch(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="h-32 rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-white flex flex-col items-center justify-center gap-1.5 cursor-pointer text-slate-500 hover:text-indigo-700 transition">
                  <ImagePlus className="w-5 h-5" />
                  <span className="text-xs font-semibold">
                    Upload Site Sketch / Map Image
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadSketch(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>

            {/* General Site Photos */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    General Site Documentation Photos
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Add panoramic site views, access road photos, laydown areas, or boundary landmarks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addSitePhoto}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Site Photo</span>
                </button>
              </div>

              {report.photos.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center text-slate-500">
                  No general site photos added yet. Hazard-specific photos are managed directly in Tab 3 (Hazard Assessment).
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {report.photos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 tabular-nums">
                          Site Photo #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSitePhoto(photo.id)}
                          aria-label={`Remove site photo ${idx + 1}`}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {photo.photoDataUrl ? (
                        <div className="space-y-1.5">
                          <div className="w-full h-48 rounded border border-slate-200 bg-slate-50 p-1.5 flex items-center justify-center overflow-hidden">
                            <img
                              src={photo.photoDataUrl}
                              alt={photo.caption || `Site photo ${idx + 1}`}
                              className="max-w-full max-h-full w-auto h-auto object-contain rounded"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-500 truncate">
                              {photo.photoName || 'Attached photo'}
                            </span>
                            <label className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[10.5px] font-semibold text-slate-700 cursor-pointer">
                              Replace
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  void handleUploadSitePhoto(
                                    photo.id,
                                    e.target.files?.[0]
                                  );
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ) : (
                        <label className="h-36 rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50/50 flex flex-col items-center justify-center gap-1 cursor-pointer text-slate-500 hover:text-indigo-700">
                          <ImagePlus className="w-5 h-5" />
                          <span className="text-xs font-semibold">Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadSitePhoto(
                                photo.id,
                                e.target.files?.[0]
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={photo.caption}
                          onChange={(e) =>
                            updateSitePhoto(photo.id, { caption: e.target.value })
                          }
                          placeholder="Photo caption..."
                          className="sm:col-span-2 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900"
                        />
                        <input
                          type="text"
                          value={photo.areaViewpoint ?? ''}
                          onChange={(e) =>
                            updateSitePhoto(photo.id, {
                              areaViewpoint: e.target.value,
                            })
                          }
                          placeholder="Viewpoint / Area (e.g. Facing North)"
                          className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900"
                        />
                        <input
                          type="date"
                          value={photo.date ?? ''}
                          onChange={(e) =>
                            updateSitePhoto(photo.id, { date: e.target.value })
                          }
                          className="h-8 px-2 rounded-md border border-slate-300 bg-white text-slate-900"
                        />
                        <input
                          type="text"
                          value={photo.remarks ?? ''}
                          onChange={(e) =>
                            updateSitePhoto(photo.id, { remarks: e.target.value })
                          }
                          placeholder="Optional remarks..."
                          className="sm:col-span-2 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-slate-900"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="overflow-x-auto bg-slate-100/75 p-3 sm:p-4 rounded-lg border border-slate-200">
            <div className="min-w-[720px] max-w-[920px] mx-auto bg-white border border-slate-300 shadow-xs">
              <SiteSurveyPrintSheet project={project} report={report} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
