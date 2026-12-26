import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  computeSiteSurveySummary,
  countSiteSurveyProjectMetrics,
  createCleanSiteSurveyProject,
  createEmptySiteSurveyReport,
  createEmptySurveyHazard,
  DEFAULT_SITE_SURVEY_TITLE,
  extractInheritedMastReportDetails,
  getValidSurveyHazards,
  getValidSurveySituationItems,
  resolveSiteSurveyPrintDetails,
} from './siteSurvey';
import type { MastProjectState, SavedProjectRecord } from './types';

function makeMastProjectRecord(
  id: string,
  overrides?: Partial<MastProjectState>
): SavedProjectRecord {
  const state: MastProjectState = {
    projectType: 'foundation',
    projectName: 'Mast 2 Tower Site',
    location: 'Mt. Labo Ridge',
    preparedBy: 'Engr. Juan Dela Cruz',
    contractor: 'GSL Builders Corp.',
    towerHeightM: 120,
    lastUpdated: '2026-04-10',
    reportDetails: {
      projectName: 'Mast 2 Tower Site',
      projectLocation: 'Mt. Labo Ridge',
      clientName: 'PGPC Energy',
      contractor: 'GSL Builders Corp.',
      preparedBy: 'Engr. Juan Dela Cruz',
      preparedTitle: 'Lead Civil Engineer',
      preparedSignatureUrl: '/api/images/projects/p1/signature/prep.png',
      checkedBy: 'Engr. Maria Santos',
      checkedTitle: 'QA/QC Manager',
      checkedSignatureUrl: '/api/images/projects/p1/signature/check.png',
      approvedBy: 'Engr. Roberto Reyes',
      approvedTitle: 'Project Director',
      approvedSignatureUrl: '/api/images/projects/p1/signature/approve.png',
      logoHeightPx: 64,
      logos: {
        left: { dataUrl: '/api/images/projects/p1/logo/left.png', caption: 'GSL' },
        center: { dataUrl: '/api/images/projects/p1/logo/center.png', caption: 'PGPC' },
        right: { dataUrl: '/api/images/projects/p1/logo/right.png', caption: 'GEDI' },
      },
      referenceNo: 'MAST-2-REF',
      revision: 'Rev 2',
      notes: 'Mast 2 internal notes',
    },
    foundations: [],
    haulingLogs: [],
    dailyLogs: [],
    inventory: [],
    ...overrides,
  };
  return {
    id,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-10T00:00:00.000Z',
    state,
  };
}

test('extractInheritedMastReportDetails copies logos and signatories from active Mast Tower project without site fields', () => {
  const mast = makeMastProjectRecord('mast-1');
  const inherited = extractInheritedMastReportDetails([mast], 'mast-1');

  assert.equal(inherited.sourceProjectName, 'Mast 2 Tower Site');
  assert.equal(inherited.preparedBy, 'Engr. Juan Dela Cruz');
  assert.equal(inherited.preparedTitle, 'Lead Civil Engineer');
  assert.equal(inherited.preparedSignatureUrl, '/api/images/projects/p1/signature/prep.png');
  assert.equal(inherited.checkedBy, 'Engr. Maria Santos');
  assert.equal(inherited.approvedBy, 'Engr. Roberto Reyes');
  assert.equal(inherited.contractor, 'GSL Builders Corp.');
  assert.equal(inherited.clientName, 'PGPC Energy');
  assert.equal(inherited.logoHeightPx, 64);
  assert.equal(inherited.logos?.left?.dataUrl, '/api/images/projects/p1/logo/left.png');
  assert.equal(inherited.logos?.center?.dataUrl, '/api/images/projects/p1/logo/center.png');
});

test('extractInheritedMastReportDetails falls back to latest Mast Tower project when active project is safety_officer', () => {
  const mast = makeMastProjectRecord('mast-1');
  const safety: SavedProjectRecord = {
    id: 'safety-1',
    createdAt: '2026-04-11T00:00:00.000Z',
    updatedAt: '2026-04-11T00:00:00.000Z',
    state: {
      projectType: 'safety_officer',
      projectName: 'OSH Site',
      location: 'Camp A',
      preparedBy: 'Safety Officer Only',
      contractor: 'Safety Corp',
      towerHeightM: 0,
      lastUpdated: '2026-04-11',
      foundations: [],
      haulingLogs: [],
      dailyLogs: [],
      inventory: [],
    },
  };

  const inherited = extractInheritedMastReportDetails([safety, mast], 'safety-1');
  assert.equal(inherited.preparedBy, 'Engr. Juan Dela Cruz');
  assert.equal(inherited.preparedSignatureUrl, '/api/images/projects/p1/signature/prep.png');
});

test('createCleanSiteSurveyProject creates an independent site_survey project keeping Mast Tower logos & preparedBy/signature', () => {
  const mast = makeMastProjectRecord('mast-1');
  const inherited = extractInheritedMastReportDetails([mast], 'mast-1');

  const surveyProj = createCleanSiteSurveyProject({
    projectName: 'Proposed Site B — East Ridge Survey',
    location: 'Brgy. San Isidro, Camarines Norte',
    inherited,
  });

  assert.equal(surveyProj.projectType, 'site_survey');
  assert.equal(surveyProj.projectName, 'Proposed Site B — East Ridge Survey');
  assert.equal(surveyProj.location, 'Brgy. San Isidro, Camarines Norte');
  assert.equal(surveyProj.foundations.length, 0);
  assert.equal(surveyProj.reportDetails?.preparedBy, 'Engr. Juan Dela Cruz');
  assert.equal(
    surveyProj.reportDetails?.preparedSignatureUrl,
    '/api/images/projects/p1/signature/prep.png'
  );
  assert.equal(
    surveyProj.reportDetails?.logos?.left?.dataUrl,
    '/api/images/projects/p1/logo/left.png'
  );
  // Site-specific fields from Mast 2 must NOT leak into the new Site Survey project
  assert.equal(surveyProj.reportDetails?.referenceNo, '');
  assert.equal(surveyProj.reportDetails?.revision, '');
  assert.equal(surveyProj.reportDetails?.notes, '');
  assert.equal(surveyProj.siteSurveyData?.reports.length, 1);

  // Mutating surveyProj logos must not mutate source mast project
  if (surveyProj.reportDetails?.logos?.left) {
    surveyProj.reportDetails.logos.left.caption = 'MODIFIED';
  }
  assert.equal(mast.state.reportDetails?.logos?.left?.caption, 'GSL');
});

test('resolveSiteSurveyPrintDetails follows Project Info by default, supports per-report overrides, and omits blank optional fields', () => {
  const mast = makeMastProjectRecord('mast-1');
  const inherited = extractInheritedMastReportDetails([mast], 'mast-1');
  const surveyProj = createCleanSiteSurveyProject({
    projectName: 'Site Alpha Investigation',
    location: 'Albay Foothills',
    inherited,
  });
  const report = createEmptySiteSurveyReport();

  const resolvedDefault = resolveSiteSurveyPrintDetails(surveyProj, report);
  assert.equal(resolvedDefault.title, DEFAULT_SITE_SURVEY_TITLE);
  assert.equal(resolvedDefault.reportDetails.preparedBy, 'Engr. Juan Dela Cruz');
  assert.equal(
    resolvedDefault.reportDetails.preparedSignatureUrl,
    '/api/images/projects/p1/signature/prep.png'
  );
  assert.equal(resolvedDefault.reportDetails.referenceNo, '');
  assert.equal(resolvedDefault.reportDetails.revision, '');
  assert.equal(resolvedDefault.reportDetails.notes, '');

  // Per-report title & preparedBy override clears mismatched signature
  const overridden = resolveSiteSurveyPrintDetails(surveyProj, {
    ...report,
    customTitle: 'PRE-MOBILIZATION SITE INVESTIGATION',
    reportNo: 'SSR-2026-009',
    revision: 'Rev 1',
    preparedBy: 'Engr. Different Surveyor',
    conclusionRemarks: 'Proceed with slope stabilization first.',
  });
  assert.equal(overridden.title, 'PRE-MOBILIZATION SITE INVESTIGATION');
  assert.equal(overridden.reportDetails.referenceNo, 'SSR-2026-009');
  assert.equal(overridden.reportDetails.revision, 'Rev 1');
  assert.equal(overridden.reportDetails.preparedBy, 'Engr. Different Surveyor');
  assert.equal(overridden.reportDetails.preparedSignatureUrl, undefined);
  assert.equal(
    overridden.reportDetails.notes,
    'Proceed with slope stabilization first.'
  );
});

test('computeSiteSurveySummary & valid row filters ignore empty rows and accurately bucket severities', () => {
  const report = createEmptySiteSurveyReport();
  // Default situation items are initially empty (no condition/observations/action)
  assert.equal(getValidSurveySituationItems(report.situationItems).length, 0);

  report.situationItems[0].condition = 'Challenging';
  report.situationItems[0].observations = 'Steep 25 deg ridge slope';
  report.hazards = [
    createEmptySurveyHazard({
      hazardTitle: 'Loose embankment edge',
      severity: 'Critical',
      photoDataUrl: 'data:image/jpeg;base64,abc',
      remarks: 'Requires immediate barricading',
    }),
    createEmptySurveyHazard({
      hazardTitle: 'Overhead 13.8kV line',
      severity: 'High',
      remarks: 'Keep 5m clearance',
    }),
    createEmptySurveyHazard({
      hazardTitle: '',
      mitigationControl: '',
      remarks: '',
    }),
  ];

  assert.equal(getValidSurveyHazards(report.hazards).length, 2);
  const summary = computeSiteSurveySummary(report);
  assert.equal(summary.situationAssessedCount, 1);
  assert.equal(summary.hazardTotal, 2);
  assert.equal(summary.criticalHazards, 1);
  assert.equal(summary.highHazards, 1);
  assert.equal(summary.hazardsWithPhotos, 1);

  const projMetrics = countSiteSurveyProjectMetrics({
    siteSurveyData: { reports: [report] },
  });
  assert.equal(projMetrics.reportCount, 1);
  assert.equal(projMetrics.totalHazards, 2);
  assert.equal(projMetrics.highOrCriticalHazards, 2);
});
