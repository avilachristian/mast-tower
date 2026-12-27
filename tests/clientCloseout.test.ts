import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  COMPLETION_ANNEX_SLOTS,
  COMPLETION_REPORT_ITEMS,
  resolveCompletionCertificateModel,
  resolveCompletionReportModel,
  resolvePatReportModel,
  resolvePunchlistReportModel,
  resolveSelfCheckReportModel,
  SELF_CHECK_STAGES,
} from '../src/entities/project/clientCloseout';
import type { MastProjectState } from '../src/entities/project/types';
import { createCleanBaselineProject } from '../src/entities/project/mast2Baseline';
import {
  collectInlineImageRefs,
  replaceInlineImageUrlsInState,
} from '../src/shared/lib/inlineImageRefs';
import { collectAllProjectPhotos } from '../src/shared/storage/photoGalleryUtils';
import { CivilCompletionCertificateSheet } from '../src/widgets/client-closeout/CivilCompletionCertificateSheet';
import { CivilCompletionReportSheet } from '../src/widgets/client-closeout/CivilCompletionReportSheet';
import { PatReportSheet } from '../src/widgets/client-closeout/PatReportSheet';
import { PunchlistClearingSheet } from '../src/widgets/client-closeout/PunchlistClearingSheet';
import { SelfCheckReportSheet } from '../src/widgets/client-closeout/SelfCheckReportSheet';

describe('Client Closeout & Handover Reports', () => {
  it('resolves, renders, and collects R2 media across Self-Check, Punchlist, Completion Report, Certificate, and PAT', () => {
    const base = createCleanBaselineProject();
    const scPhoto = 'data:image/png;base64,SC111';
    const plBefore = 'data:image/png;base64,PLB222';
    const plAfter = 'data:image/png;base64,PLA333';
    const annexPhoto = 'data:image/png;base64,ANX444';
    const certPhoto = 'data:image/png;base64,CRT555';
    const sigImg = 'data:image/png;base64,SIG666';

    const project: MastProjectState = {
      ...base,
      reportDetails: {
        ...base.reportDetails,
        projectName: 'Mt. Labo 120m Site',
        region: 'Region V',
        projectLocation: 'Camarines Norte',
        latitude: '13.99',
        longitude: '122.68',
        towerType: '120m Guyed Mast',
        towerHeight: '120 m',
        subContractorRep: 'Engr. Sub',
        gediRep: 'Engr. GEDI',
        pgpcRep: 'Engr. PGPC',
      },
      clientCloseout: {
        selfCheck: {
          stages: {
            '1.0': {
              photos: [{ photoDataUrl: scPhoto, photoName: 'excav.png' }],
              subcon: { date: '2026-12-01' },
            },
            '1.6': {
              secondRepLabel: 'UDENNA REPRESENTATIVE',
            },
          },
        },
        punchlist: {
          items: [
            {
              id: 'p1',
              beforePhotoDataUrl: plBefore,
              beforeComment: 'Insufficient drainage canal',
              afterPhotoDataUrl: plAfter,
              afterComment: 'Added 2 drainage canals',
            },
          ],
          submittedBy: { signatureUrl: sigImg },
        },
        completionReport: {
          items: {
            ddd_drawings: { status: 'done' as const, remark: 'Approved Rev 2' },
          },
          issueRecords: 'Zero unresolved deviations.',
          annexPhotos: {
            concretePouring: { photoDataUrl: annexPhoto, photoName: 'pour.png' },
          },
        },
        completionCertificate: {
          dateIssued: '2026-12-15',
          photos: {
            wholeView: { photoDataUrl: certPhoto, photoName: 'whole.png' },
          },
        },
        pat: {
          patDate: '2026-12-16',
          workDescription: 'Complete 120m civil foundation works',
          outcome: 'accepted_with_punchlist' as const,
        },
      },
    };

    const selfCheck = resolveSelfCheckReportModel(project);
    expect(selfCheck.stages).toHaveLength(SELF_CHECK_STAGES.length);
    expect(selfCheck.stages[0].photos[0]?.photoDataUrl).toBe(scPhoto);
    expect(selfCheck.stages[6].secondRepLabel).toBe('UDENNA REPRESENTATIVE');

    const punchlist = resolvePunchlistReportModel(project);
    expect(punchlist.pages).toHaveLength(1);
    expect(punchlist.pages[0]).toHaveLength(4);
    expect(punchlist.pages[0][0]?.beforeComment).toBe('Insufficient drainage canal');

    const completion = resolveCompletionReportModel(project);
    expect(completion.items).toHaveLength(COMPLETION_REPORT_ITEMS.length);
    expect(completion.items[0].status).toBe('done');
    expect(completion.annexPhotos).toHaveLength(COMPLETION_ANNEX_SLOTS.length);

    const cert = resolveCompletionCertificateModel(project);
    expect(cert.towerHeight).toBe('120 m');
    expect(cert.photos).toHaveLength(4);

    const pat = resolvePatReportModel(project);
    expect(pat.outcome).toBe('accepted_with_punchlist');
    expect(pat.punchListPages).toBe('1');

    // Render all 5 printable sheets
    const selfHtml = renderToStaticMarkup(
      createElement(SelfCheckReportSheet, { project })
    );
    expect(selfHtml).toContain('SELF-CHECK REPORT');
    expect(selfHtml).toContain('1.0 Excavation Works');
    expect(selfHtml).toContain('UDENNA REPRESENTATIVE');

    const punchHtml = renderToStaticMarkup(
      createElement(PunchlistClearingSheet, { project })
    );
    expect(punchHtml).toContain('PUNCH LIST PHOTOs');
    expect(punchHtml).toContain('Insufficient drainage canal');

    const compHtml = renderToStaticMarkup(
      createElement(CivilCompletionReportSheet, { project })
    );
    expect(compHtml).toContain('Civil Work Completion Report');
    expect(compHtml).toContain('Annex 1 (Photos of completed site)');
    expect(compHtml).toContain('Zero unresolved deviations.');

    const certHtml = renderToStaticMarkup(
      createElement(CivilCompletionCertificateSheet, { project })
    );
    expect(certHtml).toContain('CIVIL WORKS COMPLETION CERTIFICATE');
    expect(certHtml).toContain('Mt. Labo 120m Site');

    const patHtml = renderToStaticMarkup(createElement(PatReportSheet, { project }));
    expect(patHtml).toContain('PRELIMINARY ACCEPTANCE TEST CIVIL WORK');
    expect(patHtml).toContain('Complete 120m civil foundation works');

    // R2 inline media & gallery checks
    const refs = collectInlineImageRefs(project);
    for (const url of [scPhoto, plBefore, plAfter, annexPhoto, certPhoto, sigImg]) {
      expect(refs.some((r) => r.getValue() === url)).toBe(true);
    }

    const { nextState, replacedCount } = replaceInlineImageUrlsInState(
      project,
      new Map([[scPhoto, 'https://r2.example.com/sc1.png']])
    );
    expect(replacedCount).toBe(1);
    expect(
      nextState.clientCloseout?.selfCheck?.stages?.['1.0']?.photos?.[0]?.photoDataUrl
    ).toBe('https://r2.example.com/sc1.png');

    const gallery = collectAllProjectPhotos(project);
    expect(gallery.some((g) => g.source === 'client_closeout')).toBe(true);
    expect(gallery.some((g) => g.id === 'closeout-self-1.0-1')).toBe(true);
    expect(gallery.some((g) => g.id === 'closeout-punch-p1-before')).toBe(true);
  });
});
