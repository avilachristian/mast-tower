import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildClientShowcaseDto } from '../src/entities/project/clientProjection';
import { resolveFoundationSpec } from '../src/entities/project/foundationSpecs';
import { validateFoundationChecklistToggle } from '../src/entities/project/foundationValidation';
import { computeHaulerPayrollPreview } from '../src/entities/project/manpowerPayroll';
import { createCleanBaselineProject } from '../src/entities/project/mast2Baseline';
import { createInitialVerticalMastState } from '../src/entities/project/verticalMastBaseline';
import { generateHaulerPayrollCsv } from '../src/entities/project/payrollCsvExport';
import {
  computeShesSummary,
  createEmptyShesReport,
  getValidShesWairRows,
} from '../src/entities/project/safetyReports';
import {
  createCleanSiteSurveyProject,
  resolveSiteSurveyPrintDetails,
} from '../src/entities/project/siteSurvey';
import { validateTowerSectionUpdate } from '../src/entities/project/verticalMastValidation';
import { attemptAutoBundleRecovery } from '../src/shared/pwa/bundleRecovery';

describe('Audit Regression Fixes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('attributes post-period payday payouts to the parent hauler payroll snapshot period without clamping negative netBalanceAfterPhp', () => {
    const logs = [
      {
        id: 'log-1',
        date: '2026-11-10',
        haulerName: 'Juan',
        material: 'cement' as const,
        tripNumber: 1 as const,
        horsesUsed: 1,
        tripsCount: 1,
        quantity: 10,
        unitLabel: 'bags',
        kgPerUnit: 40,
        totalKg: 400,
        equivalentCuM: 0.4,
        destinationFoundationId: 'PF-0',
        weather: 'Sunny' as const,
        remarks: '',
      },
    ];
    const payouts = [
      {
        id: 'pay-1',
        date: '2026-11-20',
        haulerName: 'Juan',
        amountPhp: 2500,
        kind: 'payout' as const,
        payrollSnapshotId: 'snap-w1',
      },
    ];
    const snapshots = [
      {
        id: 'snap-w1',
        periodType: 'weekly' as const,
        startDate: '2026-11-09',
        endDate: '2026-11-15',
        title: 'Week Nov 9-15',
        items: [],
        totalHauledKg: 400,
        totalCredits: 4,
        totalEarnedPhp: 2000,
        totalPayoutPhp: 2000,
        creditBlockKg: 100,
        ratePerBlockPhp: 500,
        status: 'paid' as const,
        createdAt: '2026-11-15T12:00:00Z',
      },
    ];
    const preview = computeHaulerPayrollPreview(
      logs,
      payouts,
      [],
      '2026-11-09',
      '2026-11-15',
      'weekly',
      { creditBlockKg: 100, ratePerBlockPhp: 500 },
      {},
      snapshots
    );
    expect(preview.rows).toHaveLength(1);
    expect(preview.rows[0].alreadyPaidInRangePhp).toBe(2500);
    expect(preview.rows[0].overallBalanceDuePhp).toBe(-500);
    expect(preview.rows[0].netBalanceAfterPhp).toBe(-500);
  });

  it('neutralizes CSV formula injection in generateHaulerPayrollCsv', () => {
    const project = createCleanBaselineProject();
    const csv = generateHaulerPayrollCsv(project, {
      id: 'snap-csv',
      periodType: 'weekly',
      startDate: '2026-11-09',
      endDate: '2026-11-15',
      title: 'Formula Export',
      items: [
        {
          haulerName: '+EVIL',
          activeDays: 1,
          tripsCompleted: 1,
          hauledKg: 100,
          priorExcessKg: 0,
          creditsEarned: 1,
          endingExcessKg: 0,
          grossEarnedPhp: 500,
          alreadyPaidInRangePhp: 0,
          deductionPhp: 50,
          deductionNote: '=CMD("calc")',
          payoutReleasedPhp: 450,
          netBalanceAfterPhp: 0,
        },
      ],
      totalHauledKg: 100,
      totalCredits: 1,
      totalEarnedPhp: 500,
      totalPayoutPhp: 450,
      creditBlockKg: 100,
      ratePerBlockPhp: 500,
      status: 'generated',
      createdAt: '2026-11-15T00:00:00Z',
    });
    expect(csv).toContain("'+EVIL");
    expect(csv).toContain("'=CMD(\"\"calc\"\")");
  });

  it('clamps out-of-range goodCount and preserves dateTime/DOLE WAIR rows in safetyReports', () => {
    const shes = createEmptyShesReport({ index: 1 });
    shes.ppeInspections = [
      {
        id: 'ppe-1',
        ppeType: 'Hard Hat',
        totalInspected: 5,
        goodCount: 99,
        damagedCount: 0,
        actionTaken: '',
      },
    ];
    const sum = computeShesSummary(shes);
    expect(sum.totalPpeInspected).toBe(5);
    expect(sum.totalPpeGood).toBe(5);

    const wairRows = getValidShesWairRows([
      {
        id: 'w-1',
        incidentNo: 'NIL',
        dateTime: '2026-11-12 08:30',
        involvedPerson: '',
        natureOfInjury: '',
        classification: 'First Aid',
        rootCause: '',
        doleErsStatus: 'Filed with DOLE',
      },
    ]);
    expect(wairRows).toHaveLength(1);
  });

  it('resolves site survey signoffDefaults with preparedBy/checkedBy/approvedBy keys and ignores empty signature base', () => {
    const project = createCleanSiteSurveyProject({ projectName: 'Survey Demo' });
    project.reportDetails = {
      ...project.reportDetails,
      preparedBy: '',
      preparedSignatureUrl: 'data:image/png;base64,BAD',
    };
    const report = project.siteSurveyData!.reports[0];
    report.preparedBy = 'Engr. Test';
    const resolved = resolveSiteSurveyPrintDetails(project, report);
    expect(resolved.signoffDefaults.preparedBy).toBe('Engr. Test');
    expect(resolved.signoffDefaults.preparedSignatureUrl || undefined).toBeUndefined();
  });

  it('strips report-only highlight subfields and checker/approver/notes when client showReports is false', () => {
    const state = createCleanBaselineProject();
    state.reportDetails = {
      ...state.reportDetails,
      checkedBy: 'Engr. Checker',
      approvedBy: 'Engr. Approver',
      notes: 'Internal note',
    };
    state.dailyLogs = [
      {
        id: 'dl-1',
        dayNumber: 1,
        date: '2026-11-10',
        weather: 'Sunny',
        foundationsWorked: ['PF-0'],
        workers: [{ role: 'Foreman', count: 1, names: 'A', hours: 8 }],
        totalWorkers: 1,
        totalManHours: 8,
        cementUsedBags: 1,
        sandUsedBags: 1,
        gravelUsedBags: 1,
        materialsOnSite: [
          {
            id: 'm1',
            name: 'Cement',
            unit: 'bags',
            onSiteQty: 10,
            deliveredQty: 0,
            usedTodayQty: 1,
            remainingQty: 9,
            remarks: '',
          },
        ],
        activitiesSummary: 'Excavation',
        issuesOrDelays: '',
      },
    ];
    const dto = buildClientShowcaseDto({
      id: 'p1',
      createdAt: '2026-11-10T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
      syncStatus: 'synced',
      clientSettings: {
        enabled: true,
        featured: false,
        slug: 'p1',
        phaseMode: 'both',
        showPhotos: false,
        showReports: false,
        show3DModel: true,
      },
      state,
    });
    expect(dto.reportDetails?.checkedBy).toBeUndefined();
    expect(dto.reportDetails?.approvedBy).toBeUndefined();
    expect(dto.reportDetails?.notes).toBeUndefined();
    expect(
      dto.highlights.every((h) => h.workers === undefined && h.materials === undefined)
    ).toBe(true);
  });

  it('rejects unknown foundation checklist keys and partial vertical mast jumps', () => {
    const project = createCleanBaselineProject();
    const res = validateFoundationChecklistToggle(
      project.foundations[0],
      'nonexistentKey' as never
    );
    expect(res).not.toBeNull();
    expect(res?.title).toContain('Unsupported');
    expect(res?.message).toContain('not part of the');

    const vmRes = validateTowerSectionUpdate(
      createInitialVerticalMastState(),
      'S05',
      'plumbed_verified'
    );
    expect(vmRes).not.toBeNull();
  });

  it('scales foundation lean concrete bags when only lean thickness changes', () => {
    const defaultVol = resolveFoundationSpec('principal');
    const thickerLeanVol = resolveFoundationSpec('principal', {
      leanThicknessM: 0.2,
    });
    expect(thickerLeanVol.leanConcreteCuM).toBeGreaterThan(
      defaultVol.leanConcreteCuM
    );
    expect(thickerLeanVol.cementBags).toBeGreaterThan(defaultVol.cementBags);
  });

  it('skips bundle reload recovery when navigator is offline', async () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    expect(await attemptAutoBundleRecovery()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
