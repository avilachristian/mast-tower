import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeHiracRiskScore,
  computeHiracSummary,
  computePpeCompliancePct,
  computeShesSummary,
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
  resolveReportDetails,
} from '@/widgets/report/ReportLetterhead';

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
  if (target.kind === 'hirac') {
    const report = target.report;
    const summary = computeHiracSummary(report.rows);
    const showResidual = report.showResidualRiskOnPrint !== false;
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const details = resolveReportDetails(project, {
      reportDate: report.assessmentDate,
      preparedBy: report.assessedBy || project.reportDetails?.safetyOfficerBy,
      safetyOfficerBy:
        report.assessedBy || project.reportDetails?.safetyOfficerBy,
    });
    const effectiveDetails = {
      ...details,
      referenceNo: report.documentNo || details.referenceNo,
      revision: report.revision || details.revision,
      checkedBy: report.reviewedBy || details.checkedBy,
      approvedBy: report.approvedBy || details.approvedBy,
      notes: report.notes?.trim() || details.notes,
    };

    const validRows = report.rows.filter(
      (r) => r.workActivity.trim().length > 0 || r.hazardDescription.trim().length > 0
    );

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug">
        <ReportLetterhead
          details={effectiveDetails}
          kicker="Occupational Safety & Health (DOLE RA 11058 / CSHP)"
          defaultTitle="HAZARD IDENTIFICATION, RISK ASSESSMENT & CONTROL (HIRAC)"
          subtitle={`Work Scope: ${report.workScope || 'Site Operations'} · Area: ${report.locationArea || project.location}`}
          fallbackProjectName={project.projectName}
          fallbackLocation={project.location}
          fallbackContractor={project.contractor}
          fallbackDate={report.assessmentDate}
        />

        {/* Summary KPI Bar */}
        <div className="grid grid-cols-5 border border-slate-900 divide-x divide-slate-900 text-center mb-3">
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
                <th rowSpan={2} className="border border-slate-700 px-1.5 py-1.5 w-7 text-center">
                  #
                </th>
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[13%]">
                  Work Activity / Process
                </th>
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[15%]">
                  Hazard Identification
                </th>
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[13%]">
                  Possible Effects / Risk
                </th>
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[12%]">
                  Existing Controls
                </th>
                <th colSpan={3} className="border border-slate-700 px-1.5 py-1 text-center">
                  Initial Risk
                </th>
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[18%]">
                  Additional Control Measures (Hierarchy)
                </th>
                {showResidual && (
                  <th colSpan={3} className="border border-slate-700 px-1.5 py-1 text-center">
                    Residual Risk
                  </th>
                )}
                <th rowSpan={2} className="border border-slate-700 px-2 py-1.5 text-left w-[10%]">
                  PIC / Target / Status
                </th>
              </tr>
              <tr className="bg-slate-800 text-slate-100 text-[8.5px]">
                <th className="border border-slate-700 px-1 py-1 text-center w-6">L</th>
                <th className="border border-slate-700 px-1 py-1 text-center w-6">S</th>
                <th className="border border-slate-700 px-1.5 py-1 text-center w-14">Rating</th>
                {showResidual && (
                  <>
                    <th className="border border-slate-700 px-1 py-1 text-center w-6">L</th>
                    <th className="border border-slate-700 px-1 py-1 text-center w-6">S</th>
                    <th className="border border-slate-700 px-1.5 py-1 text-center w-14">Rating</th>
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
                  const initial = computeHiracRiskScore(row.likelihood, row.severity);
                  const residual = computeHiracRiskScore(
                    row.residualLikelihood,
                    row.residualSeverity
                  );
                  return (
                    <tr key={row.id} className="align-top break-inside-avoid">
                      <td className="border border-slate-300 px-1.5 py-1.5 text-center font-semibold">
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
                      <td className="border border-slate-300 px-1 py-1.5 text-center font-mono">
                        {row.likelihood}
                      </td>
                      <td className="border border-slate-300 px-1 py-1.5 text-center font-mono">
                        {row.severity}
                      </td>
                      <td className="border border-slate-300 px-1 py-1.5 text-center">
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
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-mono">
                            {row.residualLikelihood}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center font-mono">
                            {row.residualSeverity}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 text-center">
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
            <strong className="text-emerald-700">1–4 Low</strong> (Acceptable / Routine Control)
          </span>
          <span>
            <strong className="text-amber-700">5–9 Medium</strong> (Monitor &amp; Admin/PPE Control)
          </span>
          <span>
            <strong className="text-orange-700">10–15 High</strong> (Engineering Controls &amp; PTW Required)
          </span>
          <span>
            <strong className="text-rose-700">16–25 Extreme</strong> (Stop Work Until Eliminated / Controlled)
          </span>
        </div>

        <SafetyPhotoAppendixTable photos={report.photos ?? []} visible={showPhotos} />

        <ReportSignoffFooter
          details={effectiveDetails}
          fallbackPreparedBy={report.assessedBy || project.preparedBy}
          fallbackDate={report.assessmentDate}
          includeSafetyOfficer
        />
      </div>
    );
  }

  if (target.kind === 'shes') {
    const report = target.report;
    const summary = computeShesSummary(report);
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const details = resolveReportDetails(project, {
      reportDate: report.periodEndDate || report.periodStartDate,
      preparedBy: report.preparedBy || project.reportDetails?.safetyOfficerBy,
      safetyOfficerBy:
        report.preparedBy || project.reportDetails?.safetyOfficerBy,
    });
    const effectiveDetails = {
      ...details,
      referenceNo: report.reportNo || details.referenceNo,
      notes: report.remarks?.trim() || details.notes,
    };

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
        <ReportLetterhead
          details={effectiveDetails}
          kicker={`DOLE OSH Compliance · ${report.reportingPeriodType} SHES Submittal`}
          defaultTitle="SAFETY, HEALTH & ENVIRONMENT SUMMARY (SHES) REPORT"
          subtitle={`Reporting Period: ${formatDateWithWeekday(report.periodStartDate)} to ${formatDateWithWeekday(report.periodEndDate)}`}
          fallbackProjectName={project.projectName}
          fallbackLocation={project.location}
          fallbackContractor={project.contractor}
          fallbackDate={report.periodEndDate}
        />

        {/* Section A: General Safety Statistics & Man-hours */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Section A — Manpower, Safe Man-Hours &amp; Incident Statistics
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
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
            <span>
              {summary.totalTbmSessions} Sessions · {summary.totalTbmAttendees}{' '}
              Total Attendees
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left w-24">Date</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-16">Time</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-32">Trade / Crew</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Safety Topic Discussed</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-20">Attendees</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-32">Conducted By</th>
              </tr>
            </thead>
            <tbody>
              {(report.toolboxMeetings ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-slate-300 px-2 py-3 text-center text-slate-400 italic">
                    No toolbox meetings logged for this reporting period.
                  </td>
                </tr>
              ) : (
                report.toolboxMeetings.map((row) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-2 py-1.5">{row.date}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.time}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.tradeOrCrew}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">{row.topic || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold">{row.attendeesCount}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.conductedBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Section C: PPE Inspection Table */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span>Section C — Personal Protective Equipment (PPE) Inspection</span>
            <span>Overall Compliance: {summary.overallPpeCompliancePct}%</span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left">PPE Type</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Inspected</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-20">Good</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Damaged</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right w-24">Compliance</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Action Taken / Remarks</th>
              </tr>
            </thead>
            <tbody>
              {(report.ppeInspections ?? []).map((row) => {
                const pct = computePpeCompliancePct(row.totalInspected, row.goodCount);
                return (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">{row.ppeType || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right">{row.totalInspected}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right text-emerald-700 font-semibold">{row.goodCount}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right text-rose-700 font-semibold">{row.damagedCount}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">{pct}%</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">{row.actionTaken || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Section D: EHS Hazards & Corrective Actions */}
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span>Section D — EHS Hazards, Unsafe Acts &amp; Site Inspection Log</span>
            <span>
              Open: {summary.openHazardsCount} · Closed: {summary.closedHazardsCount}
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-1.5 py-1.5 text-center w-7">#</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">Area / Location</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Hazard / Observation</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Risk</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Corrective Action</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">Responsible</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Status</th>
              </tr>
            </thead>
            <tbody>
              {(report.ehsHazards ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-300 px-2 py-3 text-center text-slate-500 italic">
                    No open or newly logged EHS hazards during this reporting period.
                  </td>
                </tr>
              ) : (
                report.ehsHazards.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">{row.areaLocation || '—'}</td>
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
                    <td className="border border-slate-300 px-2 py-1.5">{row.correctiveAction || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.personResponsible || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{row.status}</td>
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
                <th className="border border-slate-300 px-2 py-1.5 text-left w-20">Incident ID</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">Date &amp; Time</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Injured / Involved Person</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Nature of Injury / Illness</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">Classification</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Root Cause</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-24">DOLE ERS</th>
              </tr>
            </thead>
            <tbody>
              {(report.wairSummary ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-300 px-2 py-3 text-center text-emerald-700 font-semibold">
                    NIL — Zero Work-Related Accidents or Occupational Illnesses
                  </td>
                </tr>
              ) : (
                report.wairSummary.map((row) => (
                  <tr key={row.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold">{row.incidentNo || 'NIL'}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.dateTime || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.involvedPerson || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.natureOfInjury || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">{row.classification}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{row.rootCause || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">{row.doleErsStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <SafetyPhotoAppendixTable photos={report.photos ?? []} visible={showPhotos} />

        <ReportSignoffFooter
          details={effectiveDetails}
          fallbackPreparedBy={report.preparedBy || project.preparedBy}
          fallbackDate={report.periodEndDate}
          includeSafetyOfficer
        />
      </div>
    );
  }

  if (target.kind === 'tbm') {
    const report = target.report;
    const showPhotos =
      includePhotosOverride ?? report.showPhotosOnPrint !== false;
    const details = resolveReportDetails(project, {
      reportDate: report.date,
      preparedBy: report.conductedBy || project.reportDetails?.safetyOfficerBy,
      safetyOfficerBy:
        report.conductedBy || project.reportDetails?.safetyOfficerBy,
    });
    const effectiveDetails = {
      ...details,
      referenceNo: report.tbmNo || details.referenceNo,
      notes: report.remarks?.trim() || details.notes,
    };

    return (
      <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
        <ReportLetterhead
          details={effectiveDetails}
          kicker="Pre-Shift OSH Briefing · Toolbox Talk Record"
          defaultTitle="TOOLBOX MEETING (TBM) & SAFETY BRIEFING RECORD"
          subtitle={`${formatDateWithWeekday(report.date)} (${report.timeStart} – ${report.timeEnd}) · ${report.location}`}
          fallbackProjectName={project.projectName}
          fallbackLocation={project.location}
          fallbackContractor={project.contractor}
          fallbackDate={report.date}
        />

        <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
          <tbody>
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
                TBM Record No.
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 font-bold">
                {report.tbmNo}
              </td>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
                Trade / Crew
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5">
                {report.tradeOrCrew || '—'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                Conducted By
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                {report.conductedBy || '—'}
              </td>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                Meeting Location
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5">
                {report.location || '—'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
                Main Safety Topic
              </td>
              <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-900">
                {report.topic || '—'}
              </td>
            </tr>
          </tbody>
        </table>

        {report.safetyReminders.filter((s) => s.trim()).length > 0 && (
          <section className="break-inside-avoid">
            <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              Key Safety Reminders &amp; Hazard Controls Discussed
            </div>
            <div className="border border-t-0 border-slate-900 p-3">
              <ol className="list-decimal list-inside space-y-1 text-[10.5px]">
                {report.safetyReminders
                  .filter((s) => s.trim())
                  .map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
              </ol>
            </div>
          </section>
        )}

        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex justify-between">
            <span>Attendance &amp; PPE Verification Sheet</span>
            <span>{report.attendees.filter((a) => a.name.trim()).length} Attendees</span>
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-center w-8">#</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Full Name</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Designation / Role</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Company / Subcontractor</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center w-24">PPE Verified</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left w-28">Signature / Remarks</th>
              </tr>
            </thead>
            <tbody>
              {report.attendees.filter((a) => a.name.trim()).length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-slate-300 px-3 py-4 text-center text-slate-400 italic">
                    No attendees recorded.
                  </td>
                </tr>
              ) : (
                report.attendees
                  .filter((a) => a.name.trim())
                  .map((att, idx) => (
                    <tr key={att.id}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">{att.name}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{att.designation || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{att.company || project.contractor}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                        {att.ppeVerified ? 'YES' : 'NO'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">{att.remarks || ''}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </section>

        <SafetyPhotoAppendixTable photos={report.photos ?? []} visible={showPhotos} />

        <ReportSignoffFooter
          details={effectiveDetails}
          fallbackPreparedBy={report.conductedBy || project.preparedBy}
          fallbackDate={report.date}
          includeSafetyOfficer
        />
      </div>
    );
  }

  // Incident / WAIR / Site Safety Inspection / PTW
  const report = target.report;
  const showPhotos =
    includePhotosOverride ?? report.showPhotosOnPrint !== false;
  const details = resolveReportDetails(project, {
    reportDate: report.date,
    preparedBy: report.reportedBy || project.reportDetails?.safetyOfficerBy,
    safetyOfficerBy:
      report.reportedBy || project.reportDetails?.safetyOfficerBy,
  });
  const effectiveDetails = {
    ...details,
    referenceNo: report.reportNo || details.referenceNo,
    notes: report.remarks?.trim() || details.notes,
  };

  return (
    <div className="p-5 sm:p-6 bg-white text-slate-900 text-[11px] leading-snug space-y-4">
      <ReportLetterhead
        details={effectiveDetails}
        kicker={`Occupational Safety & Health · ${report.recordType}`}
        defaultTitle={`${report.recordType.toUpperCase()} REPORT`}
        subtitle={report.title || `${report.recordType} — ${report.location}`}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={report.date}
      />

      <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
        <tbody>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
              Report No.
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5 font-bold">
              {report.reportNo}
            </td>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold w-36">
              Severity / Risk
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5">
              <span
                className={`inline-block px-2 py-0.5 rounded border text-[9.5px] font-bold ${RISK_BADGE_CLASSES[report.severity]}`}
              >
                {report.severity}
              </span>
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
              Date &amp; Time
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5">
              {formatDateWithWeekday(report.date)} {report.time ? `at ${report.time}` : ''}
            </td>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
              DOLE ERS Status
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
              {report.doleErsStatus}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
              Exact Location
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5">
              {report.location || '—'}
            </td>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold">
              Reported By
            </td>
            <td className="border border-slate-300 px-2.5 py-1.5">
              {report.reportedBy || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top">
              Description / Findings
            </td>
            <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line">
              {report.description || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top">
              Root Cause Analysis
            </td>
            <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line">
              {report.rootCause || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold align-top">
              Immediate Containment
            </td>
            <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line">
              {report.immediateAction || '—'}
            </td>
          </tr>
        </tbody>
      </table>

      {report.involvedPersons.length > 0 && (
        <section className="break-inside-avoid">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Involved Personnel / Witnesses
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10px]">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Name</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Role / Trade</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Injury / Involvement</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Medical / First Aid Action</th>
              </tr>
            </thead>
            <tbody>
              {report.involvedPersons.map((p) => (
                <tr key={p.id}>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold">{p.name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{p.role || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{p.injuryOrInvolvement || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{p.medicalAction || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="break-inside-avoid">
        <div className="bg-slate-900 text-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
          Corrective &amp; Preventive Action Plan (CAPA)
        </div>
        <table className="w-full border-collapse border border-slate-900 text-[10px]">
          <thead>
            <tr className="bg-slate-100 text-slate-800 uppercase text-[9px]">
              <th className="border border-slate-300 px-2 py-1.5 text-center w-8">#</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Corrective / Preventive Action</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left w-36">Person Responsible</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left w-24">Target Date</th>
              <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Status</th>
            </tr>
          </thead>
          <tbody>
            {report.correctiveActions.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-300 px-3 py-3 text-center text-slate-400 italic">
                  No corrective actions logged.
                </td>
              </tr>
            ) : (
              report.correctiveActions.map((c, idx) => (
                <tr key={c.id}>
                  <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{c.action || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{c.responsible || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5">{c.targetDate || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{c.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <SafetyPhotoAppendixTable photos={report.photos ?? []} visible={showPhotos} />

      <ReportSignoffFooter
        details={effectiveDetails}
        fallbackPreparedBy={report.reportedBy || project.preparedBy}
        fallbackDate={report.date}
        includeSafetyOfficer
      />
    </div>
  );
}
