import { ExternalLink, ImagePlus, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { resolveClientShowcaseSettings } from '@/entities/project/clientProjection';
import { DEFAULT_SAFETY_OFFICER_NAME } from '@/entities/project/materialConstants';
import { isPortfolioEligibleProjectType } from '@/entities/project/portfolio';
import type { MastProjectState, ReportDetailsSpec } from '@/entities/project/types';
import { createDefaultReportLogos, resolveReportLogos } from '@/shared/assets/defaultLogos';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { navigateTo } from '@/shared/lib/router';
import { useProjectStore } from '@/shared/state/projectStore';
import { ReportLetterhead } from '@/widgets/report/ReportLetterhead';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';
import { ProjectPresentationEditor } from '@/widgets/settings/ProjectPresentationEditor';

type LogoPosition = 'left' | 'center' | 'right';

export function ProjectReportDetailsPanel({
  project,
  projectId,
  mode,
  embedded = false,
  defaultReportTitle = 'CURRENT FOUNDATION ACTIVITY REPORT',
  reportKicker = 'Civil Works & Foundation Report',
  description = 'Configure header logos, project metadata, and engineering signatories included across Activity, Inspection, and Daily Log PDF reports.',
  onChange,
  onOpenReport,
}: {
  project: MastProjectState;
  projectId?: string;
  mode?: 'civil' | 'safety' | 'site_survey';
  embedded?: boolean;
  defaultReportTitle?: string;
  reportKicker?: string;
  description?: string;
  onChange: (patch: Partial<ReportDetailsSpec>) => void;
  onOpenReport?: () => void;
}) {
  const isSafetyMode =
    mode === 'safety' || (mode === undefined && project.projectType === 'safety_officer');
  const isSiteSurveyMode =
    mode === 'site_survey' || (mode === undefined && project.projectType === 'site_survey');
  const targetProjectId = projectId || useProjectStore((s) => s.activeProjectId);
  const projectRecord = useProjectStore((s) =>
    s.projects.find((p) => p.id === targetProjectId)
  );
  const updateProjectClientSettings = useProjectStore(
    (s) => s.updateProjectClientSettings
  );
  const showPresentationEditor =
    !isSafetyMode &&
    !isSiteSurveyMode &&
    Boolean(projectRecord) &&
    isPortfolioEligibleProjectType(project.projectType);
  const resolvedClientSettings = projectRecord
    ? resolveClientShowcaseSettings(projectRecord)
    : null;
  const details: ReportDetailsSpec = project.reportDetails ?? {};
  const resolvedLogos = resolveReportLogos(details.logos);
  const previewDetails: ReportDetailsSpec = isSafetyMode
    ? {
        ...details,
        documentTitle: '',
        referenceNo: '',
        revision: '',
        notes: '',
      }
    : details;

  const update = (patch: Partial<ReportDetailsSpec>) => {
    onChange(patch);
  };

  const handleUploadLogo = async (slot: LogoPosition, file?: File | null) => {
    if (!file) return;
    const uploaded = await uploadOrStageProjectImage({
      file,
      projectId: projectId || useProjectStore.getState().activeProjectId,
      category: 'logo',
    });
    if (!uploaded) return;
    const targetProject =
      (projectId
        ? useProjectStore.getState().projects.find((p) => p.id === projectId)?.state
        : null) ?? useProjectStore.getState().project;
    const latestLogos = resolveReportLogos(targetProject?.reportDetails?.logos ?? details.logos);
    update({
      logos: {
        ...latestLogos,
        [slot]: {
          dataUrl: uploaded.url,
          caption: latestLogos[slot]?.caption ?? '',
        },
      },
    });
  };

  const handleUpdateLogoCaption = (slot: LogoPosition, caption: string) => {
    const current = resolvedLogos[slot];
    if (!current?.dataUrl) return;
    update({
      logos: {
        ...resolvedLogos,
        [slot]: { ...current, caption },
      },
    });
  };

  const handleRemoveLogo = (slot: LogoPosition) => {
    update({
      logos: {
        ...resolvedLogos,
        [slot]: { dataUrl: '', caption: '' },
      },
    });
  };

  const handleResetDefaultLogos = () => {
    update({
      logos: createDefaultReportLogos(),
    });
  };

  return (
    <div className={embedded ? '' : 'h-full overflow-y-auto bg-slate-50 p-4 sm:p-6'}>
      <div className={embedded ? 'space-y-5' : 'max-w-5xl mx-auto space-y-5'}>
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Project &amp; Report Submittal Details
            </h2>
            <p className="text-[11px] text-slate-500">
              {description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => update({ reportDate: todayLocalIso() })}
              className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> Set Today&apos;s Date
            </button>
            {onOpenReport && (
              <button
                type="button"
                onClick={onOpenReport}
                title="Preview / Print Report"
                className="inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 sm:min-h-0 sm:min-w-0 px-3 py-2 sm:py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Preview / Print Report</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Letterhead Preview */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs overflow-x-auto">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">
            Live Report Header Preview
          </div>
          <ReportLetterhead
            details={previewDetails}
            kicker={reportKicker}
            defaultTitle={defaultReportTitle}
            allowDocumentTitleOverride={!isSafetyMode}
            fallbackProjectName={project.projectName}
            fallbackLocation={project.location}
            fallbackContractor={project.contractor}
            fallbackDate={project.lastUpdated}
          />
        </div>

        {/* 3-Logo Letterhead Uploader */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Report Header Logos (Up to 3: Left · Center · Right)
              </h3>
              <p className="text-[11px] text-slate-500">
                Upload company, client, consultant, or project stamps (PNG, JPG, WebP).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleResetDefaultLogos}
                className="inline-flex items-center gap-1.5 min-h-9 sm:min-h-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                title="Restore default GSL (Left), PGPC (Center), and GEDI (Right) logos"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore Default Logos
              </button>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <span className="font-medium">Logo Height:</span>
                <input
                  type="range"
                  min={32}
                  max={96}
                  step={4}
                  value={details.logoHeightPx ?? 52}
                  onChange={(e) =>
                    update({ logoHeightPx: parseInt(e.target.value, 10) || 52 })
                  }
                  className="w-24 accent-sky-600"
                />
                <span className="w-10 text-right font-mono text-[11px] font-semibold">
                  {details.logoHeightPx ?? 52}px
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  slot: 'left',
                  title: 'Left Logo',
                  hint: 'Default: GSL Logo',
                },
                {
                  slot: 'center',
                  title: 'Center Logo',
                  hint: 'Default: PGPC Logo',
                },
                {
                  slot: 'right',
                  title: 'Right Logo',
                  hint: 'Default: GEDI Logo',
                },
              ] as const
            ).map(({ slot, title, hint }) => {
              const logo = resolvedLogos[slot];
              return (
                <div
                  key={slot}
                  className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-800">{title}</div>
                      <div className="text-[10px] text-slate-500">{hint}</div>
                    </div>
                    {logo?.dataUrl && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLogo(slot)}
                        title={`Remove ${title}`}
                        aria-label={`Remove ${title}`}
                        className="h-9 w-9 sm:h-auto sm:w-auto inline-flex items-center justify-center p-1.5 sm:p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    )}
                  </div>

                  {logo?.dataUrl ? (
                    <div className="h-20 bg-white border border-slate-200 rounded flex items-center justify-center p-2">
                      <img
                        src={logo.dataUrl}
                        alt={title}
                        className="max-h-16 max-w-full object-contain"
                      />
                    </div>
                  ) : (
                    <label className="h-24 sm:h-20 border-2 border-dashed border-slate-300 hover:border-sky-400 rounded bg-white flex flex-col items-center justify-center gap-1 cursor-pointer text-slate-500 hover:text-sky-600 transition-colors">
                      <ImagePlus className="w-5 h-5 sm:w-4 sm:h-4" />
                      <span className="text-xs sm:text-[11px] font-medium">Upload {title}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadLogo(slot, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Optional caption under logo..."
                      value={logo?.caption ?? ''}
                      disabled={!logo?.dataUrl}
                      onChange={(e) => handleUpdateLogoCaption(slot, e.target.value)}
                      className="flex-1 min-w-0 h-9 sm:h-7 px-2 text-xs sm:text-[11px] border border-slate-200 rounded bg-white disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    {logo?.dataUrl && (
                      <label className="h-9 sm:h-7 px-3 sm:px-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-[10px] font-semibold text-slate-700 inline-flex items-center cursor-pointer">
                        Replace
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadLogo(slot, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Project Metadata & Signatories */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2">
              Project &amp; Document Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Project Name
                </span>
                <input
                  type="text"
                  placeholder={project.projectName}
                  value={details.projectName ?? project.projectName}
                  onChange={(e) => update({ projectName: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>

              {!isSafetyMode && (
                <label className="sm:col-span-2 block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {isSiteSurveyMode
                      ? 'Default Survey Report Title Override (Optional)'
                      : 'Activity Report Title Override (Optional)'}
                  </span>
                  <input
                    type="text"
                    placeholder={`Default: ${defaultReportTitle}`}
                    value={details.documentTitle ?? ''}
                    onChange={(e) => update({ documentTitle: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                  />
                  <span className="mt-1 block text-[10px] text-slate-400">
                    {isSiteSurveyMode
                      ? 'Applies to Site Survey reports unless overridden on an individual survey.'
                      : 'Specialized reports (Daily Logs, Materials, Inspections, and Overall Status) always keep their dedicated headings.'}
                  </span>
                </label>
              )}

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Client / Owner
                </span>
                <input
                  type="text"
                  placeholder={isSafetyMode ? 'Leave blank to omit' : 'e.g. TowerCo / Telecom Client'}
                  value={details.clientName ?? ''}
                  onChange={(e) => update({ clientName: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Contractor
                </span>
                <input
                  type="text"
                  placeholder={isSafetyMode ? 'Leave blank to omit' : project.contractor}
                  value={details.contractor ?? project.contractor}
                  onChange={(e) => update({ contractor: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Location / Site
                </span>
                <input
                  type="text"
                  placeholder={isSafetyMode ? 'Leave blank to omit' : project.location}
                  value={details.projectLocation ?? project.location}
                  onChange={(e) => update({ projectLocation: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>

              {!isSafetyMode && (
                <>
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Reference / Drawing No.
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. ZT-120-01 / MAST-2"
                      value={details.referenceNo ?? ''}
                      onChange={(e) => update({ referenceNo: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Revision
                    </span>
                    <input
                      type="text"
                      placeholder="Rev 0"
                      value={details.revision ?? ''}
                      onChange={(e) => update({ revision: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                    />
                  </label>
                </>
              )}

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isSafetyMode ? 'Default Report Date' : 'Report Date'}
                </span>
                <input
                  type="date"
                  value={details.reportDate ?? todayLocalIso()}
                  onChange={(e) => update({ reportDate: e.target.value })}
                  className="w-full h-8 px-2 border border-slate-300 rounded bg-white"
                />
              </label>

              {isSafetyMode && (
                <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                  Report Title override, Document No., Revision, and Remarks are set individually on each HIRAC, SHES, Toolbox Meeting, or Incident report. Leave any field blank to omit it on print.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2">
              {isSafetyMode ? 'Default Report Signatories' : 'Signatories & Report Notes'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prepared By
                </span>
                <input
                  type="text"
                  placeholder={isSafetyMode ? 'Leave blank to omit' : project.preparedBy}
                  value={details.preparedBy ?? project.preparedBy}
                  onChange={(e) => update({ preparedBy: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Designation / License
                </span>
                <input
                  type="text"
                  placeholder={
                    isSafetyMode
                      ? 'e.g. Safety Officer (DOLE Accredited)'
                      : 'e.g. Site Civil Engineer'
                  }
                  value={details.preparedTitle ?? ''}
                  onChange={(e) => update({ preparedTitle: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <div className="sm:col-span-2 pb-1">
                <SignatureUploadControl
                  label="Prepared By Signature"
                  value={details.preparedSignatureUrl}
                  emptyHint="No signature — line remains blank"
                  defaultSignerName={details.preparedBy ?? project.preparedBy}
                  onChange={(nextUrl) =>
                    update({ preparedSignatureUrl: nextUrl })
                  }
                />
              </div>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Checked / Reviewed By
                </span>
                <input
                  type="text"
                  placeholder="Name / Engr."
                  value={details.checkedBy ?? ''}
                  onChange={(e) => update({ checkedBy: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Checker Title
                </span>
                <input
                  type="text"
                  placeholder="e.g. QA/QC Engineer"
                  value={details.checkedTitle ?? ''}
                  onChange={(e) => update({ checkedTitle: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <div className="sm:col-span-2 pb-1">
                <SignatureUploadControl
                  label="Checked / Reviewed By Signature"
                  value={details.checkedSignatureUrl}
                  emptyHint="No signature — line remains blank"
                  defaultSignerName={details.checkedBy}
                  onChange={(nextUrl) =>
                    update({ checkedSignatureUrl: nextUrl })
                  }
                />
              </div>

              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Approved By
                </span>
                <input
                  type="text"
                  placeholder="Project Manager / Client Rep"
                  value={details.approvedBy ?? ''}
                  onChange={(e) => update({ approvedBy: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Approver Title
                </span>
                <input
                  type="text"
                  placeholder="e.g. Project Director"
                  value={details.approvedTitle ?? ''}
                  onChange={(e) => update({ approvedTitle: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <div className="sm:col-span-2 pb-1">
                <SignatureUploadControl
                  label="Approved By Signature"
                  value={details.approvedSignatureUrl}
                  emptyHint="No signature — line remains blank"
                  defaultSignerName={details.approvedBy}
                  onChange={(nextUrl) =>
                    update({ approvedSignatureUrl: nextUrl })
                  }
                />
              </div>

              <label className="sm:col-span-2 block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Safety Officer {isSafetyMode ? '(Optional Separate Signatory)' : ''}
                </span>
                <input
                  type="text"
                  placeholder={
                    isSafetyMode
                      ? 'Leave blank unless different from Prepared By'
                      : DEFAULT_SAFETY_OFFICER_NAME
                  }
                  value={
                    details.safetyOfficerBy ??
                    (isSafetyMode ? '' : DEFAULT_SAFETY_OFFICER_NAME)
                  }
                  onChange={(e) => update({ safetyOfficerBy: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <div className="sm:col-span-2 pb-1 space-y-1">
                <SignatureUploadControl
                  label="Safety Officer Signature"
                  value={details.safetyOfficerSignatureUrl}
                  emptyHint="No signature — line remains blank"
                  defaultSignerName={
                    details.safetyOfficerBy ??
                    (isSafetyMode ? '' : DEFAULT_SAFETY_OFFICER_NAME)
                  }
                  onChange={(nextUrl) =>
                    update({ safetyOfficerSignatureUrl: nextUrl })
                  }
                />
                <p className="text-[10px] text-slate-400">
                  {isSafetyMode
                    ? 'Applies across all safety reports unless overridden on a report. Automatically hidden if the name matches Prepared By.'
                    : 'Included on Daily Logs by default. Toggle Safety Officer on or off per report under Print → Signatories.'}
                </p>
              </div>

              {!isSafetyMode && (
                <>
                  {!isSiteSurveyMode && (
                    <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[10.5px] text-slate-500">
                      Inspection-specific <span className="font-semibold text-slate-700">Inspected By</span> &amp;{' '}
                      <span className="font-semibold text-slate-700">Verified By</span> signatures can be uploaded directly inside the Foundation &amp; Vertical Mast Inspection tabs.
                    </div>
                  )}

                  <label className="sm:col-span-2 block">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {isSiteSurveyMode
                        ? 'General Notes / Survey Remarks'
                        : 'General Notes / Civil Remarks'}
                    </span>
                    <textarea
                      rows={2}
                      placeholder={
                        isSiteSurveyMode
                          ? 'Optional default remarks printed at the footer unless overridden per survey report.'
                          : 'e.g. All civil works and anchor installations per approved foundation drawings.'
                      }
                      value={details.notes ?? ''}
                      onChange={(e) => update({ notes: e.target.value })}
                      className="w-full p-2 text-xs border border-slate-300 rounded bg-white"
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        </div>

        {!isSafetyMode && !isSiteSurveyMode && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Client Report Template Defaults (DSR, Pour Card &amp; Rebar Inspection)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Auto-fills site coordinates, tower details, and Sub-Contractor / GEDI / PGPC representative signoffs across Client DSR, Foundation Pour Card, and Rebar Work Control reports.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Region
                </span>
                <input
                  type="text"
                  placeholder="e.g. Region V / Albay"
                  value={details.region ?? ''}
                  onChange={(e) => update({ region: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Site Type
                </span>
                <input
                  type="text"
                  placeholder="Greenfield"
                  value={details.siteType ?? ''}
                  onChange={(e) => update({ siteType: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              {project.projectType !== 'general_construction' && (
                <>
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tower Type
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. 60m Guyed Mast"
                      value={details.towerType ?? ''}
                      onChange={(e) => update({ towerType: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tower Height
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. 60 m"
                      value={details.towerHeight ?? ''}
                      onChange={(e) => update({ towerHeight: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                    />
                  </label>
                </>
              )}
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Latitude
                </span>
                <input
                  type="text"
                  placeholder="e.g. 13.0954"
                  value={details.latitude ?? ''}
                  onChange={(e) => update({ latitude: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Longitude
                </span>
                <input
                  type="text"
                  placeholder="e.g. 123.9182"
                  value={details.longitude ?? ''}
                  onChange={(e) => update({ longitude: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prepared Mobile
                </span>
                <input
                  type="text"
                  placeholder="e.g. +63 917 ..."
                  value={details.preparedMobile ?? ''}
                  onChange={(e) => update({ preparedMobile: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-700">
                  Submitted By (Sub-Contractor)
                </div>
                <input
                  type="text"
                  placeholder="Representative Name"
                  value={details.subContractorRep ?? ''}
                  onChange={(e) => update({ subContractorRep: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  placeholder="Position (e.g. Site Engineer)"
                  value={details.subContractorPosition ?? ''}
                  onChange={(e) => update({ subContractorPosition: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <SignatureUploadControl
                  label="Sub-Contractor Signature"
                  value={details.subContractorSignatureUrl}
                  emptyHint="Optional default signature"
                  defaultSignerName={details.subContractorRep || details.preparedBy}
                  onChange={(nextUrl) =>
                    update({ subContractorSignatureUrl: nextUrl })
                  }
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-700">
                  Checked By (GEDI Representative)
                </div>
                <input
                  type="text"
                  placeholder="GEDI Rep Name"
                  value={details.gediRep ?? ''}
                  onChange={(e) => update({ gediRep: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  placeholder="Position"
                  value={details.gediPosition ?? ''}
                  onChange={(e) => update({ gediPosition: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <SignatureUploadControl
                  label="GEDI Signature"
                  value={details.gediSignatureUrl}
                  emptyHint="Optional default signature"
                  defaultSignerName={details.gediRep}
                  onChange={(nextUrl) => update({ gediSignatureUrl: nextUrl })}
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-700">
                  Verified &amp; Accepted (PGPC Rep)
                </div>
                <input
                  type="text"
                  placeholder="PGPC Rep Name"
                  value={details.pgpcRep ?? ''}
                  onChange={(e) => update({ pgpcRep: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  placeholder="Position"
                  value={details.pgpcPosition ?? ''}
                  onChange={(e) => update({ pgpcPosition: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded bg-white"
                />
                <SignatureUploadControl
                  label="PGPC Signature"
                  value={details.pgpcSignatureUrl}
                  emptyHint="Optional default signature"
                  defaultSignerName={details.pgpcRep}
                  onChange={(nextUrl) => update({ pgpcSignatureUrl: nextUrl })}
                />
              </div>
            </div>
          </div>
        )}

        {/* Public Client Presentation & Curated R2 Showcase Gallery */}
        {showPresentationEditor && projectRecord && resolvedClientSettings && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Public Presentation &amp; Curated R2 Showcase Gallery
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Customize the narrative, technical specifications, hero cover, and Cloudflare R2 gallery displayed on this project&apos;s public presentation page. Changes sync automatically.
                </p>
              </div>
              {resolvedClientSettings.enabled && resolvedClientSettings.slug && (
                <button
                  type="button"
                  onClick={() =>
                    navigateTo(
                      `/p/${encodeURIComponent(resolvedClientSettings.slug || projectRecord.id)}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-900 hover:text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Preview Presentation</span>
                </button>
              )}
            </div>

            <ProjectPresentationEditor
              projectId={projectRecord.id}
              projectName={
                details.projectName?.trim() ||
                project.projectName?.trim() ||
                'Untitled Project'
              }
              coverPhotoUrl={resolvedClientSettings.coverPhotoUrl ?? ''}
              portfolioSummary={resolvedClientSettings.portfolioSummary ?? ''}
              showcaseGallery={resolvedClientSettings.showcaseGallery ?? []}
              presentation={resolvedClientSettings.presentation ?? {}}
              onChange={(patch) =>
                updateProjectClientSettings(projectRecord.id, patch)
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

