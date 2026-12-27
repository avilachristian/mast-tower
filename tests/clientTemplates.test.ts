import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ALL_POUR_CARD_ITEMS,
  DSR_HSSE_ITEMS,
  REBAR_WORK_CONTROL_PHOTO_SLOTS,
  resolveDailySiteReportModel,
  resolveFoundationPourCardModel,
  resolveFoundationRebarWorkControlModel,
} from '../src/entities/project/clientTemplates';
import { createCleanBaselineProject } from '../src/entities/project/mast2Baseline';
import {
  collectInlineImageRefs,
  replaceInlineImageUrlsInState,
} from '../src/shared/lib/inlineImageRefs';
import { collectAllProjectPhotos } from '../src/shared/storage/photoGalleryUtils';
import { DailySiteReportSheet } from '../src/widgets/daily-logs/DailySiteReportSheet';
import { FoundationPourCardSheet } from '../src/widgets/inspection/FoundationPourCardSheet';
import { FoundationRebarInspectionSheet } from '../src/widgets/inspection/FoundationRebarInspectionSheet';
import { applyRepresentativeSignoffOverrides } from '../src/widgets/report/ReportSignoffOverrideContext';

describe('Client Report Templates (DSR, Pour Card, Rebar Work Control)', () => {
  it('resolves and renders 1-page Daily Site Report (DSR) with 25 rows, 6 photo slots, and 8 HSSE checks', () => {
    const base = createCleanBaselineProject();
    const project = {
      ...base,
      reportDetails: {
        ...base.reportDetails,
        siteType: 'Greenfield',
        towerType: '60m Guyed Mast',
        latitude: '13.0954',
        longitude: '123.9182',
        preparedMobile: '+63 917 555 0101',
        preparedBy: 'Engr. Christian Avila',
        preparedTitle: 'Project Engineer',
      },
    };
    const log = {
      id: 'dl-1',
      dayNumber: 1,
      date: '2026-11-20',
      weather: 'Sunny' as const,
      activitiesSummary: 'Excavation of PF-0',
      activities: [
        {
          id: 'act-1',
          foundationId: 'PF-0',
          description: 'Excavation & Lean Concreting',
          status: 'Completed' as const,
          planDate: '2026-11-19',
          actualDate: '2026-11-20',
          pctComplete: 100,
          delayDays: 1,
        },
      ],
      foundationsWorked: ['PF-0'],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
      documentationItems: [
        {
          id: 'doc-1',
          photoDataUrl: 'https://cdn.example.com/site1.jpg',
          photoName: 'site1.jpg',
          description: 'PF-0 Concrete Pour',
        },
      ],
      dsrData: {
        hsseItems: {
          hsse_docs: { status: 'OK' as const, remark: 'Signed toolbox log' },
          near_miss_incident: { status: 'Not OK' as const, remark: 'Minor slip reported' },
        },
        comments: 'All concrete cylinders sampled properly.',
      },
    };

    const model = resolveDailySiteReportModel(project, log);
    expect(model.activities).toHaveLength(25);
    expect(model.activities[0].activity).toContain('[PF-0] Excavation & Lean Concreting');
    expect(model.activities[0].percentageComplete).toBe('100%');
    expect(model.activities[0].delay).toBe('1');
    expect(model.photos).toHaveLength(6);
    expect(model.photos[0]?.photoDataUrl).toBe('https://cdn.example.com/site1.jpg');
    expect(model.photos[1]).toBeNull();
    expect(model.hsseRows).toHaveLength(DSR_HSSE_ITEMS.length);
    expect(model.hsseRows[0].status).toBe('OK');

    const html = renderToStaticMarkup(
      createElement(DailySiteReportSheet, { project, log })
    );
    expect(html).toContain('Daily Site Report (DSR)');
    expect(html).toContain('Greenfield');
    expect(html).toContain('13.0954');
    expect(html).toContain('60m Guyed Mast');
    expect(html).toContain('PF-0 Concrete Pour');
    expect(html).toContain('ATTACH PHOTO HERE');
    expect(html).toContain('Signed toolbox log');
    expect(html).toContain('All concrete cylinders sampled properly.');
    expect(html).toContain('+63 917 555 0101');
  });

  it('resolves and renders Foundation Checklist & Pour Card (18 QHSE items and 3 representatives)', () => {
    const base = createCleanBaselineProject();
    const project = {
      ...base,
      reportDetails: {
        ...base.reportDetails,
        region: 'Region V - Bicol',
        latitude: '13.0954',
        longitude: '123.9182',
        subContractorRep: 'Engr. Juan Dela Cruz',
        gediRep: 'Engr. Wei Zhang',
        pgpcRep: 'Engr. Maria Santos',
      },
    };
    const foundation = {
      ...project.foundations[0],
      pourDate: '2026-11-22',
      actualCementBagsUsed: 96,
      pourCard: {
        items: {
          pc_foundation_sizes: {
            status: 'OK' as const,
            correctiveAction: '3.2m x 3.2m verified',
            dateCleared: '2026-11-22',
          },
          pc_cement_bags: { status: 'OK' as const },
        },
      },
    };

    const model = resolveFoundationPourCardModel(project, foundation);
    expect(
      model.stage1Items.length + model.concretingItems.length
    ).toBe(ALL_POUR_CARD_ITEMS.length);
    expect(ALL_POUR_CARD_ITEMS).toHaveLength(18);
    expect(
      model.concretingItems.find((i) => i.key === 'pc_cement_bags')?.correctiveAction
    ).toBe('96 bags');
    expect(model.submittedBy.name).toBe('Engr. Juan Dela Cruz');
    expect(model.checkedBy.name).toBe('Engr. Wei Zhang');
    expect(model.verifiedBy.name).toBe('Engr. Maria Santos');

    const html = renderToStaticMarkup(
      createElement(FoundationPourCardSheet, { project, foundation })
    );
    expect(html).toContain('Foundation Checklist &amp; Pour Card (Tower Footing)');
    expect(html).toContain('1st Stage Inspection - Before Raft / Footing concreting');
    expect(html).toContain('Concreting Raft/Footing');
    expect(html).toContain('Region V - Bicol');
    expect(html).toContain('SUB-CONTRACTOR-REPRESENTATIVE');
    expect(html).toContain('GEDI-REPRESENTATIVE');
    expect(html).toContain('PGPC-REPRESENTATIVE');
    expect(html).toContain('3.2m x 3.2m verified');
  });

  it('resolves and renders 3-page Rebar Work Control Record and collects inline R2 images & gallery photos', () => {
    const base = createCleanBaselineProject();
    const inlinePhoto = 'data:image/png;base64,AAA111';
    const inlineSlump = 'data:image/png;base64,SLUMP222';
    const inlineSig = 'data:image/png;base64,SIG333';

    const foundation = {
      ...base.foundations[0],
      pourCard: {
        slumpPhotoDataUrl: inlineSlump,
        slumpPhotoName: 'slump.png',
        submittedBy: { name: 'Sub Rep', signatureUrl: inlineSig },
      },
      rebarWorkControl: {
        lineAndGrade: 'Verified within 2mm',
        chairBar: 'P',
        formWorks: 'P',
        anchorBolt: 'P',
        settingPlate: 'P',
        comments: 'Ready for concrete pour.',
        photos: {
          reinfSetting1: {
            photoDataUrl: inlinePhoto,
            photoName: 'reinf-setting-1.png',
          },
        },
      },
    };
    const project = {
      ...base,
      foundations: [foundation, ...base.foundations.slice(1)],
    };

    const rebarModel = resolveFoundationRebarWorkControlModel(project, foundation);
    expect(Object.keys(rebarModel.photos)).toHaveLength(
      REBAR_WORK_CONTROL_PHOTO_SLOTS.length
    );
    expect(rebarModel.lineAndGrade).toBe('Verified within 2mm');

    const html = renderToStaticMarkup(
      createElement(FoundationRebarInspectionSheet, { project, foundation })
    );
    expect(html).toContain(
      'Foundation Rebar Inspection and Anchor Rod Installation Report'
    );
    expect(html).toContain('Work Control Record');
    expect(html).toContain('Marking Legend :');
    expect(html).toContain('Reinforcement Setting (Foundation )');
    expect(html).toContain('Formwork Setting');
    expect(html).toContain('Straightness of the foundation');
    expect(html).toContain('Concrete Cover Foundation');
    expect(html).toContain('Setting of Anchor Bolts/Rod');
    expect(html).toContain('Ready for concrete pour.');

    // Inline image collector picks up Pour Card slump + sig + Rebar photos for R2 upload
    const refs = collectInlineImageRefs(project);
    expect(refs.some((r) => r.getValue() === inlinePhoto)).toBe(true);
    expect(refs.some((r) => r.getValue() === inlineSlump)).toBe(true);
    expect(refs.some((r) => r.getValue() === inlineSig)).toBe(true);

    const { nextState, replacedCount } = replaceInlineImageUrlsInState(
      project,
      new Map([[inlinePhoto, 'https://r2.example.com/reinf1.png']])
    );
    expect(replacedCount).toBe(1);
    expect(nextState.foundations[0].rebarWorkControl?.photos?.reinfSetting1?.photoDataUrl).toBe(
      'https://r2.example.com/reinf1.png'
    );

    const gallery = collectAllProjectPhotos(project);
    expect(gallery.some((g) => g.id === `rebar-${foundation.id}-reinfSetting1`)).toBe(true);
    expect(gallery.some((g) => g.id === `pour-${foundation.id}-slump`)).toBe(true);
  });

  it('supports DSR actualDate, custom towerHeight, ordered selectedPhotoIds, Pour Card projectName/clearedSignatureUrl, and Signatories overrides', () => {
    const base = createCleanBaselineProject();
    const project = {
      ...base,
      reportDetails: {
        ...base.reportDetails,
        towerHeight: '80 m Custom',
      },
    };
    const log = {
      id: 'dl-2',
      dayNumber: 2,
      date: '2026-11-21',
      weather: 'Sunny' as const,
      activitiesSummary: '',
      activities: [
        {
          id: 'a1',
          description: 'Anchor bolt setting',
          status: 'Completed' as const,
          planDate: '2026-11-20',
          actualDate: '2026-11-23',
          pctComplete: 100,
          delayDays: 3,
        },
      ],
      foundationsWorked: [],
      workers: [],
      totalWorkers: 0,
      totalManHours: 0,
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
      documentationItems: [
        {
          id: 'p1',
          photoDataUrl: 'https://cdn.example.com/p1.jpg',
          description: 'First photo',
        },
        {
          id: 'p2',
          photoDataUrl: 'https://cdn.example.com/p2.jpg',
          description: 'Second photo',
        },
      ],
      dsrData: {
        selectedPhotoIds: ['p2'],
      },
    };

    const dsr = resolveDailySiteReportModel(project, log);
    expect(dsr.towerHeight).toBe('80 m Custom');
    expect(dsr.activities[0].actualDate).toBe('2026-11-23');
    expect(dsr.photos[0]?.id).toBe('p2');
    expect(dsr.photos[1]).toBeNull();

    const foundation = {
      ...base.foundations[0],
      pourCard: {
        projectName: 'Override Site Project',
        items: {
          pc_foundation_sizes: {
            status: 'OK' as const,
            dateCleared: '2026-11-24',
            clearedSignatureUrl: 'https://cdn.example.com/cleared-sig.png',
          },
        },
      },
    };
    const pour = applyRepresentativeSignoffOverrides(
      resolveFoundationPourCardModel(project, foundation),
      {
        checked: { name: 'Override GEDI', title: 'QA Lead', signatureUrl: null },
      }
    );
    expect(pour.projectName).toBe('Override Site Project');
    expect(pour.stage1Items[0].clearedSignatureUrl).toBe(
      'https://cdn.example.com/cleared-sig.png'
    );
    expect(pour.checkedBy.name).toBe('Override GEDI');
    expect(pour.checkedBy.position).toBe('QA Lead');
    expect(pour.checkedBy.signatureUrl).toBe('');
  });
});
