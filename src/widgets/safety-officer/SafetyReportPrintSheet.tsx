import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  buildHiracSubtitle,
  buildIncidentSubtitle,
  buildShesSubtitle,
  buildTbmSubtitle,
  computeHiracRiskScore,
  computeHiracSummary,
  computePpeCompliancePct,
  computeShesSummary,
  formatPpeCompliancePct,
  getValidHiracRows,
  getValidIncidentActions,
  getValidIncidentPersons,
  getValidShesHazardRows,
  getValidShesPpeRows,
  getValidShesToolboxRows,
  getValidShesWairRows,
  resolveSafetyReportPrintDetails,
} from '@/entities/project/safetyReports';
import type {
  HiracReportEntry,
  HiracRiskLevel,
  MastProjectState,
  SafetyIncidentWairEntry,
  SafetyReportPhotoItem,
  ShesReportEntry,
  ToolboxMeetingReportEntry,
} from '@/entities/project/types';
import {
  ReportLetterhead,
  ReportSignoffFooter,
} from '@/widgets/report/ReportLetterhead';
import {
  applySignoffOverridesToDetails,
  useReportSignoffOverrides,
} from '@/widgets/report/ReportSignoffOverrideContext';

export type SafetyPrintReportTarget =
  | { kind: 'hirac'; report: HiracReportEntry }
  | { kind: 'shes'; report: ShesReportEntry }
  | { kind: 'tbm'; report: ToolboxMeetingReportEntry }
  | { kind: 'incident'; report: SafetyIncidentWairEntry };

const RISK_BADGE_CLASSES: Record<HiracRiskLevel, string> = {
  Low: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  Medium: 'bg-amber-50 text-amber-800 border-amber-300',
  High: 'bg-orange-50 text-orange-800 border-orange-300',
  Extreme: 'bg-rose-50 text-rose-800 border-rose-300',
};

interface MetaPairItem {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}

function renderPairedMetaRows(items: MetaPairItem[]) {
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const left = items[i];
    const right = items[i + 1];
    rows.push(
      <tr key={`${left.label}-${i}`}>
        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
          {left.label}
        </td>
        <td
          colSpan={right ? 1 : 3}
          className={`border border-slate-300 px-2.5 py-1.5 ${left.valueClassName ?? ''}`}
        >
          {left.value}
        </td>
        {right && (
          <>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
              {right.label}
            </td>
            <td
              className={`border border-slate-300 px-2.5 py-1.5 ${right.valueClassName ?? ''}`}
            >
              {right.value}
            </td>
          </>
        )}
      </tr>
    );
  }
  return rows;
}

function SafetyPhotoAppendixTable({
  photos,
  visible,
}: {
  photos: SafetyReportPhotoItem[];
  visible: boolean;
}) {
  if (!visible) return null;
  const validPhotos = photos.filter(
    (p) => Boolean(p.photoDataUrl) || p.caption.trim().length > 0
  );
  if (validPhotos.length === 0) return null;

  return (
    <section className="mt-4 break-inside-avoid-page">
      <div className="bg-slate-900 text-white px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider">
        Photo Documentation Appendix ({validPhotos.length})
      </div>
      <div className="border border-t-0 border-slate-900 p-2.5 grid grid-cols-2 gap-3">
        {validPhotos.map((item, idx) => (
          <div
            key={item.id}
            className="border border-slate-300 rounded overflow-hidden break-inside-avoid flex flex-col"
          >
            {item.photoDataUrl ? (
              <div className="bg-slate-50 border-b border-slate-200 flex items-center justify-center h-44 overflow-hidden">
                <img
                  src={item.photoDataUrl}
                  alt={item.caption || `Safety Photo ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="bg-slate-50 border-b border-slate-200 flex items-center justify-center h-24 text-[10px] text-slate-400 italic">
                No photo uploaded
              </div>
            )}
            <div className="p-2 text-[10px] space-y-0.5 bg-white">
              <div className="font-bold text-slate-900">
                Photo #{idx + 1}: {item.caption.trim() || 'Safety Observation'}
              </div>
              {(item.location?.trim() || item.date?.trim()) && (
                <div className="text-slate-500">
                  {[
                    item.location?.trim() ? `Area: ${item.location.trim()}` : '',
                    item.date?.trim()
                      ? `Date: ${formatDateWithWeekday(item.date.trim())}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {item.remarks?.trim() && (
                <div className="text-slate-600">{item.remarks.trim()}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SafetyReportPrintSheet({
  project,
  target,
  includePhotosOverride,
}: {
  project: MastProjectState;
  target: SafetyPrintReportTarget;
  includePhotosOverride?: boolean;
}) {
  const signoffOverrides = useReportSignoffOverrides();
  const baseResolved = resolveSafetyReportPrintDetails(project, target);
  const resolvedDetails =
    applySignoffOverridesToDetails(
      baseResolved.reportDetails,
      signoffOverrides,
      baseResolved.resolvedPreparedBy
    ) ?? baseResolved.reportDetails;
  const resolved = {
    ...baseResolved,
    reportDetails: resolvedDetails,
    resolvedPreparedBy:
      signoffOverrides?.prepared?.name !== undefined
        ? signoffOverrides.prepared.name.trim()
        : baseResolved.resolvedPreparedBy,
  };

  if (target.kind === 'hirac') {
    const report = target.report;
    const summary = computeHiracSummary(report.rows);
    const showResidual = report.showResidualRiskOnPrint !== false;
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const validRows = getValidHiracRows(report.rows);
    const subtitle = buildHiracSubtitle(report);

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug">
        <ReportLetterhead
          details={resolved.reportDetails}
          kicker="Occupational Safety & Health (DOLE RA 11058 / CSHP)"
          defaultTitle={resolved.resolvedTitle}
          allowDocumentTitleOverride={false}
          subtitle={subtitle}
          fallbackProjectName=""
          fallbackLocation=""
          fallbackContractor=""
          fallbackDate=""
        />

        {/* Summary KPI Bar */}
        <div className="grid grid-cols-5 border border-slate-900 divide-x divide-slate-900 text-center mb-3 tabular-nums">
          <div className="p-2">
            <div className="text-[9px] font-bold uppercase text-slate-500">
              Total Hazards
            </div>
            <div className="text-sm font-bold text-slate-900">
              {summary.totalHazards}
            </div>
          </div>
          <div className="p-2 bg-rose-50/70">
            <div className="text-[9px] font-bold uppercase text-rose-700">
              Extreme (16–25)
            </div>
            <div className="text-sm font-bold text-rose-800">
              {summary.extremeCount}
            </div>
          </div>
          <div className="p-2 bg-orange-50/70">
            <div className="text-[9px] font-bold uppercase text-orange-700">
              High (10–15)
            </div>
            <div className="text-sm font-bold text-orange-800">
              {summary.highCount}
            </div>
          </div>
          <div className="p-2 bg-amber-50/70">
            <div className="text-[9px] font-bold uppercase text-amber-700">
              Medium (5–9)
            </div>
            <div className="text-sm font-bold text-amber-800">
              {summary.mediumCount}
            </div>
          </div>
          <div className="p-2 bg-emerald-50/70">
            <div className="text-[9px] font-bold uppercase text-emerald-700">
              Low (1–4)
            </div>
            <div className="text-sm font-bold text-emerald-800">
              {summary.lowCount}
            </div>
          </div>
        </div>

        {/* HIRAC Main Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-900 text-white uppercase tracking-wider text-[9px]">
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-1.5 py-1.5 w-7 text-center"
                >
                  #
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[13%]"
                >
                  Work Activity / Process
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[15%]"
                >
                  Hazard Identification
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[13%]"
                >
                  Possible Effects / Risk
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[12%]"
                >
                  Existing Controls
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-700 px-1.5 py-1 text-center"
                >
                  Initial Risk
                </th>
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[18%]"
                >
                  Additional Control Measures (Hierarchy)
                </th>
                {showResidual && (
                  <th
                    colSpan={3}
                    className="border border-slate-700 px-1.5 py-1 text-center"
                  >
                    Residual Risk
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="border border-slate-700 px-2 py-1.5 text-left w-[10%]"
                >
                  PIC / Target / Status
                </th>
              </tr>
              <tr className="bg-slate-800 text-slate-100 text-[8.5px]">
                <th className="border border-slate-700 px-1 py-1 text-center w-6">
                  L
                </th>
                <th className="border border-slate-700 px-1 py-1 text-center w-6">
                  S
                </th>
                <th className="border border-slate-700 px-1.5 py-1 text-center w-14">
                  Rating
                </th>
                {showResidual && (
                  <>
                    <th className="border border-slate-700 px-1 py-1 text-center w-6">
                      L
                    </th>
                    <th className="border border-slate-700 px-1 py-1 text-center w-6">
                      S
                    </th>
                    <th className="border border-slate-700 px-1.5 py-1 text-center w-14">
                      Rating
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {validRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showResidual ? 13 : 10}
                    className="border border-slate-300 px-3 py-6 text-center text-slate-500 italic"
                  >
                    No hazards logged in this HIRAC register yet.
                  </td>
                </tr>
              ) : (
                validRows.map((row, idx) => {
                  const initial = computeHiracRiskScore(
                    row.likelihood,
                    row.severity
                  );
                  const residual = computeHiracRiskScore(
                    row.residualLikelihood,
                    row.residualSeverity
                  );
                  return (
                    <tr key={row.id} className="align-top break-inside-avoid">
                      <td className="border border-slate-300 px-1.5 py-1.5 text-center font-semibold tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-900">
                        {row.workActivity}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <span className="inline-block text-[8.5px] font-bold uppercase px-1 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 mb-0.5">
                          {row.hazardCategory}
                        </span>
                        <div>{row.hazardDescription}</div>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                        {row.possibleEffects || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                        {row.existingControls || '—'}
                      </td>
                      <td className="border border-slate-300 px-1 py-1.5 text-center font-mono tabular-nums">
                        {row.likelihood}
                      </td>
                      <td className="border border-slate-300 px-1 py-1.5 text-center font-mono tabular-nums">
                        {row.severity}
                      </td>
                      <td className="border border-slate-300 px-1 py-1.5 text-center tabular-nums">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-bold ${RISK_BADGE_CLASSES[initial.level]}`}
                        >
                          {initial.score} ({initial.level})
                        </span>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <span className="inline-block text-[8.5px] font-bold uppercase px-1 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 mb-0.5">
                          {row.controlHierarchy}
                        </span>
                        <div>{row.proposedControls || '—'}</div>
                      </td>
                      {showResidual && (
                        <>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-mono tabular-nums">
                            {row.residualLikelihood}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-mono tabular-nums">
                            {row.residualSeverity}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center tabular-nums">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-bold ${RISK_BADGE_CLASSES[residual.level]}`}
                            >
                              {residual.score} ({residual.level})
                            </span>
                          </td>
                        </>
                      )}
                      <td className="border border-slate-300 px-2 py-1.5 space-y-0.5">
                        <div className="font-semibold text-slate-800">
                          {row.personInCharge || '—'}
                        </div>
                        {row.targetDate && (
                          <div className="text-[9px] text-slate-500">
                            Target: {row.targetDate}
                          </div>
                        )}
                        <div className="text-[9px] font-bold uppercase text-slate-700">
                          Status: {row.status}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 5x5 Risk Rating Legend */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-600 border border-slate-200 bg-slate-50 px-3 py-1.5 rounded">
          <span className="font-bold text-slate-800">
            Risk Matrix Legend (L × S):
          </span>
          <span>
            <strong className="text-emerald-700">1–4 Low</strong> (Acceptable /
            Routine Control)
          </span>
          <span>
            <strong className="text-amber-700">5–9 Medium</strong> (Monitor
            &amp; Admin/PPE Control)
          </span>
          <span>
            <strong className="text-orange-700">10–15 High</strong> (Engineering
            Controls &amp; PTW Required)
          </span>
          <span>
            <strong className="text-rose-700">16–25 Extreme</strong> (Stop Work
            Until Eliminated / Controlled)
          </span>
        </div>

        <SafetyPhotoAppendixTable
          photos={report.photos ?? []}
          visible={showPhotos}
        />

        <ReportSignoffFooter
          details={resolved.reportDetails}
          fallbackPreparedBy=""
          fallbackDate=""
          includeSafetyOfficer={resolved.includeSafetyOfficerByDefault}
        />
      </div>
    );
  }

  if (target.kind === 'shes') {
    const report = target.report;
    const summary = computeShesSummary(report);
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const subtitle = buildShesSubtitle(report, formatDateWithWeekday);
    const validTbmRows = getValidShesToolboxRows(report.toolboxMeetings);
    const validPpeRows = getValidShesPpeRows(report.ppeInspections);
    const validHazardRows = getValidShesHazardRows(report.ehsHazards);
    const validWairRows = getValidShesWairRows(report.wairSummary);

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
        <ReportLetterhead
          details={resolved.reportDetails}
          kicker={`DOLE OSH Compliance · ${report.reportingPeriodType} SHES Submittal`}
          defaultTitle={resolved.resolvedTitle}
          allowDocumentTitleOverride={false}
          subtitle={subtitle}
          fallbackProjectName=""
          fallbackLocation=""
          fallbackContractor=""
          fallbackDate=""
        />

        {/* Section A: General Safety Statistics & Man-hours */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Section A — Manpower, Safe Man-Hours &amp; Incident Statistics
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10.5px] tabular-nums">
            <tbody>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-[22%]">
                  Total Site Manpower
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-bold w-[11%] text-right">
                  {report.manpowerCount}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-[22%]">
                  Man-Hours (This Period)
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-bold w-[11%] text-right">
                  {report.manHoursPeriod.toLocaleString()}
                </td>
                <td className="border border-slate-300 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-900 w-[23%]">
                  Safe Man-Hours w/o LTI
                </td>
                <td className="border border-slate-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-800 w-[11%] text-right">
                  {report.cumulativeSafeManHours.toLocaleString()}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                  Lost Time Injuries (LTI)
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-right">
                  {report.ltiCount}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                  First Aid / Medical Cases
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-right">
                  {report.firstAidCount} / {report.medicalTreatmentCount}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                  Near Miss / Property Damage
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-right">
                  {report.nearMissCount} / {report.propertyDamageCount}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Section B: Toolbox Meeting Summary Table */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span>Section B — Toolbox Meeting (TBM) Summary</span>
            <span className="tabular-nums">
              {summary.totalTbmSessions} Sessions · {summary.totalTbmAttendees}{' '}
              Total Attendees
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left w-24">
                  Date
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-16">
                  Time
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-32">
                  Trade / Crew
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Safety Topic Discussed
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-20">
                  Attendees
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-32">
                  Conducted By
                </th>
              </tr>
            </thead>
            <tbody>
              {validTbmRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-slate-300 px-2 py-3 text-center text-slate-400 italic"
                  >
                    No toolbox meetings logged for this reporting period.
                  </td>
                </tr>
              ) : (
                validTbmRows.map((row) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.date || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.time || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.tradeOrCrew || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">
                      {row.topic || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold tabular-nums">
                      {row.attendeesCount}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.conductedBy || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Section C: PPE Inspection Table */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span>
              Section C — Personal Protective Equipment (PPE) Inspection
            </span>
            <span className="tabular-nums">
              {summary.overallPpeCompliancePct !== null
                ? `Overall Compliance: ${formatPpeCompliancePct(summary.overallPpeCompliancePct)}`
                : 'No Inspections Recorded'}
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px] tabular-nums">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  PPE Type
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">
                  Inspected
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-20">
                  Good
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">
                  Damaged
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">
                  Compliance
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Action Taken / Remarks
                </th>
              </tr>
            </thead>
            <tbody>
              {validPpeRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-slate-300 px-2 py-3 text-center text-slate-400 italic"
                  >
                    No PPE inspections recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                validPpeRows.map((row) => {
                  const pct = computePpeCompliancePct(
                    row.totalInspected,
                    row.goodCount
                  );
                  return (
                    <tr key={row.id}>
                      <td className="border border-slate-300 px-2 py-1.5 font-medium">
                        {row.ppeType || '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right">
                        {row.totalInspected}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right text-emerald-700 font-semibold">
                        {row.goodCount}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right text-rose-700 font-semibold">
                        {row.damagedCount}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">
                        {formatPpeCompliancePct(pct)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                        {row.actionTaken || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>

        {/* Section D: EHS Hazards & Corrective Actions */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span>
              Section D — EHS Hazards, Unsafe Acts &amp; Site Inspection Log
            </span>
            <span className="tabular-nums">
              Open: {summary.openHazardsCount} · Closed:{' '}
              {summary.closedHazardsCount}
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-1.5 py-1.5 text-center w-7">
                  #
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                  Area / Location
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Hazard / Observation
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                  Risk
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Corrective Action
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                  Responsible
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {validHazardRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="border border-slate-300 px-2 py-3 text-center text-slate-500 italic"
                  >
                    No open or newly logged EHS hazards during this reporting
                    period.
                  </td>
                </tr>
              ) : (
                validHazardRows.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">
                      {row.areaLocation || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      <span className="text-[8.5px] font-bold uppercase text-slate-500 mr-1">
                        [{row.category}]
                      </span>
                      {row.observation || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-bold ${RISK_BADGE_CLASSES[row.riskLevel]}`}
                      >
                        {row.riskLevel}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.correctiveAction || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.personResponsible || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      {row.status}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Section E: DOLE WAIR Summary */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Section E — DOLE Work Accident / Illness Report (WAIR) Summary
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left w-20">
                  Incident ID
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                  Date &amp; Time
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Injured / Involved Person
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Nature of Injury / Illness
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                  Classification
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Root Cause
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                  DOLE ERS
                </th>
              </tr>
            </thead>
            <tbody>
              {validWairRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className={`border border-slate-300 px-2 py-3 text-center font-semibold ${
                      summary.totalIncidentsCount > 0
                        ? 'text-amber-800 bg-amber-50'
                        : 'text-emerald-700'
                    }`}
                  >
                    {summary.totalIncidentsCount > 0
                      ? `Section A reports ${summary.totalIncidentsCount} incident/injury/illness case(s) — itemized WAIR rows pending entry`
                      : 'NIL — Zero Work-Related Accidents or Occupational Illnesses'}
                  </td>
                </tr>
              ) : (
                validWairRows.map((row) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold">
                      {row.incidentNo || 'NIL'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.dateTime || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.involvedPerson || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.natureOfInjury || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                      {row.classification}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.rootCause || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                      {row.doleErsStatus}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <SafetyPhotoAppendixTable
          photos={report.photos ?? []}
          visible={showPhotos}
        />

        <ReportSignoffFooter
          details={resolved.reportDetails}
          fallbackPreparedBy=""
          fallbackDate=""
          includeSafetyOfficer={resolved.includeSafetyOfficerByDefault}
        />
      </div>
    );
  }

  if (target.kind === 'tbm') {
    const report = target.report;
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const subtitle = buildTbmSubtitle(report, formatDateWithWeekday);
    const tbmMetaItems: MetaPairItem[] = [
      ...(report.tbmNo.trim()
        ? [
            {
              label: 'TBM Record No.',
              value: report.tbmNo.trim(),
              valueClassName: 'font-bold',
            },
          ]
        : []),
      ...(report.tradeOrCrew.trim()
        ? [{ label: 'Trade / Crew', value: report.tradeOrCrew.trim() }]
        : []),
      ...(resolved.resolvedPreparedBy
        ? [
            {
              label: 'Conducted By',
              value: resolved.resolvedPreparedBy,
              valueClassName: 'font-semibold',
            },
          ]
        : []),
      ...(report.location.trim()
        ? [{ label: 'Meeting Location', value: report.location.trim() }]
        : []),
    ];
    const hasTopic = Boolean(report.topic.trim());
    const validReminders = report.safetyReminders
      .map((s) => s.trim())
      .filter(Boolean);
    const validAttendees = report.attendees.filter((a) => a.name.trim());
    const defaultContractor = resolved.reportDetails.contractor?.trim() || '';

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
        <ReportLetterhead
          details={resolved.reportDetails}
          kicker="Pre-Shift OSH Briefing · Toolbox Talk Record"
          defaultTitle={resolved.resolvedTitle}
          allowDocumentTitleOverride={false}
          subtitle={subtitle}
          fallbackProjectName=""
          fallbackLocation=""
          fallbackContractor=""
          fallbackDate=""
        />

        {(tbmMetaItems.length > 0 || hasTopic) && (
          <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
            <tbody>
              {renderPairedMetaRows(tbmMetaItems)}
              {hasTopic && (
                <tr>
                  <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
                    Main Safety Topic
                  </td>
                  <td
                    colSpan={3}
                    className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-900"
                  >
                    {report.topic.trim()}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {validReminders.length > 0 && (
          <section className="break-inside-avoid">
            <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              Key Safety Reminders &amp; Hazard Controls Discussed
            </div>
            <div className="border border-t-0 border-slate-900 p-3">
              <ol className="list-decimal list-inside space-y-1 text-[10.5px]">
                {validReminders.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ol>
            </div>
          </section>
        )}

        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex justify-between">
            <span>Attendance &amp; PPE Verification Sheet</span>
            <span className="tabular-nums">
              {validAttendees.length} Attendees
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">
                  #
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Full Name
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Designation / Role
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Company / Subcontractor
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-24">
                  PPE Verified
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">
                  Signature / Remarks
                </th>
              </tr>
            </thead>
            <tbody>
              {validAttendees.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-slate-300 px-3 py-4 text-center text-slate-400 italic"
                  >
                    No attendees recorded.
                  </td>
                </tr>
              ) : (
                validAttendees.map((att, idx) => (
                  <tr key={att.id}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                      {att.name}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {att.designation || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {att.company.trim() || defaultContractor || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      {att.ppeVerified ? 'YES' : 'NO'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {att.remarks || ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <SafetyPhotoAppendixTable
          photos={report.photos ?? []}
          visible={showPhotos}
        />

        <ReportSignoffFooter
          details={resolved.reportDetails}
          fallbackPreparedBy=""
          fallbackDate=""
          includeSafetyOfficer={resolved.includeSafetyOfficerByDefault}
        />
      </div>
    );
  }

  // Incident / WAIR / Site Safety Inspection / PTW
  const report = target.report;
  const showPhotos =
    includePhotosOverride ?? report.showPhotosOnPrint !== false;
  const subtitle = buildIncidentSubtitle(report);
  const formattedDateTime = [
    report.date.trim() ? formatDateWithWeekday(report.date.trim()) : '',
    report.time.trim()
      ? report.date.trim()
        ? `at ${report.time.trim()}`
        : report.time.trim()
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const incidentMetaItems: MetaPairItem[] = [
    ...(report.reportNo.trim()
      ? [
          {
            label: 'Report No.',
            value: report.reportNo.trim(),
            valueClassName: 'font-bold',
          },
        ]
      : []),
    {
      label: 'Severity / Risk',
      value: (
        <span
          className={`inline-block px-2 py-0.5 rounded border text-[9.5px] font-bold ${RISK_BADGE_CLASSES[report.severity]}`}
        >
          {report.severity}
        </span>
      ),
    },
    ...(formattedDateTime
      ? [{ label: 'Date & Time', value: formattedDateTime }]
      : []),
    ...(report.recordType === 'Incident / WAIR' ||
    report.doleErsStatus !== 'Not Applicable'
      ? [
          {
            label: 'DOLE ERS Status',
            value: report.doleErsStatus,
            valueClassName: 'font-semibold',
          },
        ]
      : []),
    ...(report.location.trim()
      ? [{ label: 'Exact Location', value: report.location.trim() }]
      : []),
    ...(resolved.resolvedPreparedBy
      ? [{ label: 'Reported By', value: resolved.resolvedPreparedBy }]
      : []),
  ];
  const validPersons = getValidIncidentPersons(report.involvedPersons);
  const validActions = getValidIncidentActions(report.correctiveActions);

  return (
    <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
      <ReportLetterhead
        details={resolved.reportDetails}
        kicker={`Occupational Safety & Health · ${report.recordType}`}
        defaultTitle={resolved.resolvedTitle}
        allowDocumentTitleOverride={false}
        subtitle={subtitle}
        fallbackProjectName=""
        fallbackLocation=""
        fallbackContractor=""
        fallbackDate=""
      />

      <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
        <tbody>
          {renderPairedMetaRows(incidentMetaItems)}
          {report.description.trim() && (
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top w-36">
                Description / Findings
              </td>
              <td
                colSpan={3}
                className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line"
              >
                {report.description.trim()}
              </td>
            </tr>
          )}
          {report.rootCause.trim() && (
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top w-36">
                Root Cause Analysis
              </td>
              <td
                colSpan={3}
                className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line"
              >
                {report.rootCause.trim()}
              </td>
            </tr>
          )}
          {report.immediateAction.trim() && (
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top w-36">
                Immediate Containment
              </td>
              <td
                colSpan={3}
                className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line"
              >
                {report.immediateAction.trim()}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {validPersons.length > 0 && (
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Involved Personnel / Witnesses
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Name
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Role / Trade
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Injury / Involvement
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Medical / First Aid Action
                </th>
              </tr>
            </thead>
            <tbody>
              {validPersons.map((p) => (
                <tr key={p.id}>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                    {p.name || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {p.role || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {p.injuryOrInvolvement || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {p.medicalAction || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {validActions.length > 0 && (
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Corrective &amp; Preventive Action Plan (CAPA)
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">
                  #
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">
                  Corrective / Preventive Action
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-36">
                  Person Responsible
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-24">
                  Target Date
                </th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-20">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {validActions.map((c, idx) => (
                <tr key={c.id}>
                  <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {c.action || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {c.responsible || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {c.targetDate || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                    {c.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <SafetyPhotoAppendixTable
        photos={report.photos ?? []}
        visible={showPhotos}
      />

      <ReportSignoffFooter
        details={resolved.reportDetails}
        fallbackPreparedBy=""
        fallbackDate=""
        includeSafetyOfficer={resolved.includeSafetyOfficerByDefault}
      />
    </div>
  );
}
