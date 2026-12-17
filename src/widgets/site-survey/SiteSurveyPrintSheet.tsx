import { formatDateWithWeekday } from '@/entities/project/calculations';
import {
  computeSiteSurveySummary,
  DEFAULT_SITE_SURVEY_KICKER,
  getValidSurveyHazards,
  getValidSurveyPhotos,
  getValidSurveyRecommendations,
  getValidSurveySituationItems,
  resolveSiteSurveyPrintDetails,
} from '@/entities/project/siteSurvey';
import type {
  MastProjectState,
  SiteSurveyConditionRating,
  SiteSurveyHazardSeverity,
  SiteSurveyRecommendationPriority,
  SiteSurveyReportEntry,
  SiteSurveySuitabilityVerdict,
} from '@/entities/project/types';
import {
  ReportLetterhead,
  ReportSignoffFooter,
} from '@/widgets/report/ReportLetterhead';

function conditionBadgeClass(condition: SiteSurveyConditionRating): string {
  switch (condition) {
    case 'Good':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300';
    case 'Fair':
      return 'bg-sky-50 text-sky-800 border-sky-300';
    case 'Challenging':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Critical':
      return 'bg-rose-50 text-rose-800 border-rose-300';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300';
  }
}

function severityBadgeClass(severity: SiteSurveyHazardSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'bg-rose-100 text-rose-900 border-rose-400';
    case 'High':
      return 'bg-orange-100 text-orange-900 border-orange-400';
    case 'Medium':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    default:
      return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  }
}

function priorityBadgeClass(priority: SiteSurveyRecommendationPriority): string {
  switch (priority) {
    case 'Urgent':
      return 'bg-rose-100 text-rose-900 border-rose-400';
    case 'High':
      return 'bg-orange-100 text-orange-900 border-orange-400';
    case 'Medium':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

function verdictBannerClass(verdict: SiteSurveySuitabilityVerdict): string {
  switch (verdict) {
    case 'Suitable':
      return 'bg-emerald-50 border-emerald-400 text-emerald-950';
    case 'Suitable with Mitigations':
      return 'bg-amber-50 border-amber-400 text-amber-950';
    case 'Further Investigation Required':
      return 'bg-sky-50 border-sky-400 text-sky-950';
    case 'Not Recommended':
      return 'bg-rose-50 border-rose-400 text-rose-950';
    default:
      return 'bg-slate-50 border-slate-300 text-slate-900';
  }
}

export function SiteSurveyPrintSheet({
  project,
  report,
  includePhotosOverride,
}: {
  project: MastProjectState;
  report: SiteSurveyReportEntry;
  includePhotosOverride?: boolean;
}) {
  const resolved = resolveSiteSurveyPrintDetails(project, report);
  const summary = computeSiteSurveySummary(report);
  const situationItems = getValidSurveySituationItems(report.situationItems);
  const hazards = getValidSurveyHazards(report.hazards);
  const recommendations = getValidSurveyRecommendations(report.recommendations);
  const sitePhotos = getValidSurveyPhotos(report.photos);
  const includePhotos =
    includePhotosOverride !== undefined
      ? includePhotosOverride
      : report.showPhotosOnPrint !== false;

  const particulars: Array<{ label: string; value: string }> = [
    ...(report.surveyDate.trim()
      ? [{ label: 'Survey Date', value: formatDateWithWeekday(report.surveyDate) }]
      : []),
    ...(report.surveyPurpose.trim()
      ? [{ label: 'Survey Purpose / Scope', value: report.surveyPurpose.trim() }]
      : []),
    ...(report.weatherConditions.trim()
      ? [{ label: 'Weather Conditions', value: report.weatherConditions.trim() }]
      : []),
    ...(report.coordinates.trim()
      ? [{ label: 'GPS Coordinates', value: report.coordinates.trim() }]
      : []),
    ...(report.elevationM.trim()
      ? [{ label: 'Elevation', value: report.elevationM.trim() }]
      : []),
    ...(report.suitabilityVerdict
      ? [{ label: 'Site Suitability Verdict', value: report.suitabilityVerdict }]
      : []),
    ...(report.accessSummary.trim()
      ? [{ label: 'Access & Route Summary', value: report.accessSummary.trim() }]
      : []),
    ...(report.surveyTeam.trim()
      ? [{ label: 'Survey Team / Attendees', value: report.surveyTeam.trim() }]
      : []),
  ];

  let sectionNo = 0;
  const nextSection = () => {
    sectionNo += 1;
    return sectionNo;
  };

  return (
    <div className="p-5 sm:p-7 print:p-0 text-slate-900 bg-white space-y-4 text-[11px] leading-snug">
      <ReportLetterhead
        details={resolved.reportDetails}
        kicker={DEFAULT_SITE_SURVEY_KICKER}
        defaultTitle={resolved.title}
        subtitle={resolved.subtitle}
        fallbackProjectName={project.projectName}
        fallbackLocation={project.location}
        fallbackContractor={project.contractor}
        fallbackDate={report.surveyDate || project.lastUpdated}
      />

      {/* Section 1: Survey Particulars & Executive Summary */}
      {(particulars.length > 0 || report.executiveSummary.trim()) && (
        <section className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
            {nextSection()}. Site Investigation Particulars &amp; Overview
          </div>

          {particulars.length > 0 && (
            <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
              <tbody>
                {Array.from({ length: Math.ceil(particulars.length / 2) }).map(
                  (_, rowIdx) => {
                    const left = particulars[rowIdx * 2];
                    const right = particulars[rowIdx * 2 + 1];
                    return (
                      <tr key={left.label} className="border-b border-slate-300 last:border-b-0">
                        <th className="w-[18%] bg-slate-100 border-r border-slate-300 px-2 py-1.5 text-left font-bold text-slate-700 uppercase text-[9.5px]">
                          {left.label}
                        </th>
                        <td
                          className={`${
                            right ? 'w-[32%] border-r border-slate-300' : ''
                          } px-2.5 py-1.5 font-medium text-slate-900`}
                          colSpan={right ? 1 : 3}
                        >
                          {left.value}
                        </td>
                        {right && (
                          <>
                            <th className="w-[18%] bg-slate-100 border-r border-slate-300 px-2 py-1.5 text-left font-bold text-slate-700 uppercase text-[9.5px]">
                              {right.label}
                            </th>
                            <td className="w-[32%] px-2.5 py-1.5 font-medium text-slate-900">
                              {right.value}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          )}

          {report.executiveSummary.trim() && (
            <div className="border border-slate-300 bg-slate-50/60 px-3 py-2">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                Executive Summary
              </div>
              <p className="text-[11px] text-slate-800 whitespace-pre-line">
                {report.executiveSummary.trim()}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Section 2: Site Situation Assessment */}
      {situationItems.length > 0 && (
        <section className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
            {nextSection()}. Site Situation Assessment
          </div>
          <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[9.5px] uppercase tracking-wider">
                <th className="border border-slate-700 px-2 py-1.5 w-8 text-center">#</th>
                <th className="border border-slate-700 px-2 py-1.5 w-[22%] text-left">
                  Assessment Category
                </th>
                <th className="border border-slate-700 px-2 py-1.5 w-[13%] text-center">
                  Condition
                </th>
                <th className="border border-slate-700 px-2 py-1.5 text-left">
                  Site Observations &amp; Findings
                </th>
                <th className="border border-slate-700 px-2 py-1.5 w-[28%] text-left">
                  Preparation / Action Needed
                </th>
              </tr>
            </thead>
            <tbody>
              {situationItems.map((item, idx) => (
                <tr
                  key={item.id}
                  className="border-b border-slate-300 break-inside-avoid align-top"
                >
                  <td className="border-r border-slate-300 px-2 py-1.5 text-center font-semibold text-slate-600 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-1.5 font-bold text-slate-900">
                    {item.category || 'General Site Condition'}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-1.5 text-center">
                    {item.condition ? (
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[9.5px] font-bold uppercase border ${conditionBadgeClass(
                          item.condition
                        )}`}
                      >
                        {item.condition}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-1.5 text-slate-800 whitespace-pre-line">
                    {item.observations.trim() || '—'}
                  </td>
                  <td className="px-2 py-1.5 text-slate-800 whitespace-pre-line">
                    {item.actionRequired.trim() || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Section 3: Hazard Identification & Assessment */}
      {hazards.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
              {nextSection()}. Site Hazard Assessment
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-bold tabular-nums">
              <span className="text-slate-600">Total: {summary.hazardTotal}</span>
              {summary.criticalHazards > 0 && (
                <span className="px-1.5 py-0.5 border border-rose-400 bg-rose-100 text-rose-900">
                  Critical: {summary.criticalHazards}
                </span>
              )}
              {summary.highHazards > 0 && (
                <span className="px-1.5 py-0.5 border border-orange-400 bg-orange-100 text-orange-900">
                  High: {summary.highHazards}
                </span>
              )}
              {summary.mediumHazards > 0 && (
                <span className="px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-900">
                  Medium: {summary.mediumHazards}
                </span>
              )}
              {summary.lowHazards > 0 && (
                <span className="px-1.5 py-0.5 border border-emerald-300 bg-emerald-50 text-emerald-800">
                  Low: {summary.lowHazards}
                </span>
              )}
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[9.5px] uppercase tracking-wider">
                <th className="border border-slate-700 px-2 py-1.5 w-8 text-center">#</th>
                <th className="border border-slate-700 px-2 py-1.5 w-[28%] text-left">
                  Identified Hazard &amp; Location
                </th>
                <th className="border border-slate-700 px-2 py-1.5 w-[11%] text-center">
                  Severity
                </th>
                <th className="border border-slate-700 px-2 py-1.5 text-left">
                  Mitigation &amp; Remarks
                </th>
                <th className="border border-slate-700 px-2 py-1.5 w-[24%] text-center">
                  Photo Documentation
                </th>
              </tr>
            </thead>
            <tbody>
              {hazards.map((hazard, idx) => (
                <tr
                  key={hazard.id}
                  className="border-b border-slate-300 break-inside-avoid align-top"
                >
                  <td className="border-r border-slate-300 px-2 py-2 text-center font-semibold text-slate-600 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-2 space-y-1">
                    <div className="font-bold text-slate-900 whitespace-pre-line">
                      {hazard.hazardTitle.trim() || 'Identified Site Hazard'}
                    </div>
                    <div className="text-[9.5px] text-slate-600 font-medium">
                      Category: {hazard.category}
                    </div>
                    {hazard.locationArea.trim() && (
                      <div className="text-[9.5px] text-slate-600">
                        <span className="font-semibold text-slate-700">Area:</span>{' '}
                        {hazard.locationArea.trim()}
                      </div>
                    )}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-2 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 text-[9.5px] font-bold uppercase border ${severityBadgeClass(
                        hazard.severity
                      )}`}
                    >
                      {hazard.severity}
                    </span>
                  </td>
                  <td className="border-r border-slate-300 px-2 py-2 space-y-1.5">
                    {hazard.mitigationControl.trim() && (
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                          Control / Mitigation
                        </span>
                        <span className="text-slate-800 whitespace-pre-line">
                          {hazard.mitigationControl.trim()}
                        </span>
                      </div>
                    )}
                    {hazard.remarks.trim() && (
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                          Remarks
                        </span>
                        <span className="text-slate-800 whitespace-pre-line">
                          {hazard.remarks.trim()}
                        </span>
                      </div>
                    )}
                    {!hazard.mitigationControl.trim() && !hazard.remarks.trim() && (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center">
                    {hazard.photoDataUrl ? (
                      <div className="space-y-1">
                        <img
                          src={hazard.photoDataUrl}
                          alt={hazard.hazardTitle || `Hazard ${idx + 1}`}
                          className="max-w-full max-h-36 w-auto h-auto object-contain border border-slate-300 mx-auto block"
                        />
                        {hazard.photoName && (
                          <div className="text-[8.5px] text-slate-500 truncate">
                            {hazard.photoName}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[9.5px] text-slate-400 italic">No photo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Section 4: Suitability Verdict, Recommendations & Pre-Mobilization Notes */}
      {(report.suitabilityVerdict ||
        recommendations.length > 0 ||
        report.preMobilizationNotes.trim()) && (
        <section className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
            {nextSection()}. Site Suitability, Recommendations &amp; Pre-Mobilization Notes
          </div>

          {report.suitabilityVerdict && (
            <div
              className={`border px-3 py-2 flex flex-wrap items-center justify-between gap-2 break-inside-avoid ${verdictBannerClass(
                report.suitabilityVerdict
              )}`}
            >
              <span className="text-[9.5px] font-bold uppercase tracking-wider">
                Overall Site Suitability Verdict
              </span>
              <span className="text-xs font-bold uppercase tracking-wide">
                {report.suitabilityVerdict}
              </span>
            </div>
          )}

          {recommendations.length > 0 && (
            <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
              <thead>
                <tr className="bg-slate-900 text-white text-[9.5px] uppercase tracking-wider">
                  <th className="border border-slate-700 px-2 py-1.5 w-8 text-center">#</th>
                  <th className="border border-slate-700 px-2 py-1.5 text-left">
                    Recommended Action / Pre-Work Item
                  </th>
                  <th className="border border-slate-700 px-2 py-1.5 w-[12%] text-center">
                    Priority
                  </th>
                  <th className="border border-slate-700 px-2 py-1.5 w-[20%] text-left">
                    Responsible Party
                  </th>
                  <th className="border border-slate-700 px-2 py-1.5 w-[18%] text-left">
                    Target Timeline
                  </th>
                </tr>
              </thead>
              <tbody>
                {recommendations.map((rec, idx) => (
                  <tr
                    key={rec.id}
                    className="border-b border-slate-300 break-inside-avoid align-top"
                  >
                    <td className="border-r border-slate-300 px-2 py-1.5 text-center font-semibold text-slate-600 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border-r border-slate-300 px-2 py-1.5 text-slate-900 whitespace-pre-line">
                      {rec.action.trim()}
                    </td>
                    <td className="border-r border-slate-300 px-2 py-1.5 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[9.5px] font-bold uppercase border ${priorityBadgeClass(
                          rec.priority
                        )}`}
                      >
                        {rec.priority}
                      </span>
                    </td>
                    <td className="border-r border-slate-300 px-2 py-1.5 text-slate-800">
                      {rec.responsibleParty.trim() || '—'}
                    </td>
                    <td className="px-2 py-1.5 text-slate-800">
                      {rec.targetTimeline.trim() || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report.preMobilizationNotes.trim() && (
            <div className="border border-slate-300 bg-slate-50/60 px-3 py-2 break-inside-avoid">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">
                Pre-Mobilization Requirements &amp; Logistics Notes
              </div>
              <p className="text-[11px] text-slate-800 whitespace-pre-line">
                {report.preMobilizationNotes.trim()}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Section 5: Site Sketch & Photo Documentation Appendix */}
      {includePhotos && (report.siteSketchDataUrl || sitePhotos.length > 0) && (
        <section className="space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
            {nextSection()}. Site Sketch &amp; Photo Documentation
          </div>

          {report.siteSketchDataUrl && (
            <div className="border border-slate-900 p-2 break-inside-avoid">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Site Layout Sketch / Location Map
              </div>
              <div className="w-full bg-slate-50/50 border border-slate-200 p-1.5 flex items-center justify-center">
                <img
                  src={report.siteSketchDataUrl}
                  alt={report.siteSketchCaption || 'Site Layout Sketch'}
                  className="max-w-full max-h-80 w-auto h-auto object-contain block"
                />
              </div>
              {report.siteSketchCaption?.trim() && (
                <div className="mt-1.5 text-[10px] text-slate-700 font-medium">
                  {report.siteSketchCaption.trim()}
                </div>
              )}
            </div>
          )}

          {sitePhotos.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {sitePhotos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className="border border-slate-300 p-2 break-inside-avoid flex flex-col gap-1.5"
                >
                  {photo.photoDataUrl && (
                    <div className="w-full h-48 bg-slate-50/50 border border-slate-200 p-1 flex items-center justify-center">
                      <img
                        src={photo.photoDataUrl}
                        alt={photo.caption || `Site Photo ${idx + 1}`}
                        className="max-w-full max-h-full w-auto h-auto object-contain block"
                      />
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900 text-[10.5px]">
                      Photo {idx + 1}
                      {photo.caption.trim() ? ` — ${photo.caption.trim()}` : ''}
                    </div>
                    {(photo.areaViewpoint?.trim() || photo.date?.trim()) && (
                      <div className="text-[9.5px] text-slate-500">
                        {[
                          photo.areaViewpoint?.trim(),
                          photo.date?.trim()
                            ? formatDateWithWeekday(photo.date.trim())
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    {photo.remarks?.trim() && (
                      <div className="text-[10px] text-slate-700 whitespace-pre-line">
                        {photo.remarks.trim()}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ReportSignoffFooter
        details={resolved.reportDetails}
        fallbackPreparedBy={project.preparedBy}
        fallbackDate={report.surveyDate || project.lastUpdated}
        includeSafetyOfficer={false}
      />
    </div>
  );
}
