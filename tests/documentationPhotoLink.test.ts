import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCleanBaselineProject } from '@/entities/project/mast2Baseline';
import {
  collectSharedDailyPhotosForWeeklyRange,
  collectSharedWeeklyPhotosForDailyDate,
  findCachedR2UrlForDriveFile,
  isDriveProjectImageFile,
  resolveDriveFilePhotoDate,
  syncDailyLogPhotosToWeeklyReports,
  syncWeeklyReportPhotosToDailyLogs,
} from '@/entities/project/documentationPhotoLink';
import {
  collectWeeklyEntriesFromDailyLogs,
  createDefaultWeeklyReportDraft,
} from '@/entities/project/weeklyReport';
import { buildClientShowcaseDto } from '@/entities/project/clientProjection';
import { formatDailyLogPlainText } from '@/entities/project/calculations';
import { resolveDailySiteReportModel } from '@/entities/project/clientTemplates';
import { searchProject } from '@/shared/search/globalProjectSearch';
import {
  collectAllProjectPhotos,
  computePhotoGalleryStats,
} from '@/shared/storage/photoGalleryUtils';
import { useProjectStore } from '@/shared/state/projectStore';
import { apiClient } from '@/shared/api/client';
import { evaluateR2Quota } from '@/shared/storage/r2Quota';
import {
  importDriveImageToR2,
  uploadInlineImagesInProjectState,
} from '@/shared/lib/imageUpload';
import { extractMediaKeysFromProjectState } from '../worker/r2Service';
import { applyScopedStatePatch } from '../worker/scopedProjectState';

describe('Bidirectional Daily Log <-> Weekly Report Photo Linking & Visibility', () => {
  beforeEach(() => {
    useProjectStore.getState().resetCleanBaseline();
  });

  it('links Daily Log shared photos to Weekly Reports and vice versa by date using one R2 reference', () => {
    const store = useProjectStore.getState();

    // 1. Create a Daily Log on 2026-12-02 with 1 shared photo and 1 daily_only photo
    store.addDailyLog({
      date: '2026-12-02',
      dayNumber: 1,
      weather: 'Sunny',
      activitiesSummary: 'Excavation at PF-0',
      foundationsWorked: ['PF-0'],
      workers: [],
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
      documentationItems: [
        {
          id: 'doc-shared-1',
          shareScope: 'shared',
          date: '2026-12-02',
          location: 'PF-0',
          photoDataUrl: '/api/images/proj-1/daily_log/shared-excavation.jpg',
          photoName: 'excavation.jpg',
          description: 'PF-0 excavation depth verified',
          remarks: '2.1m',
        },
        {
          id: 'doc-daily-only',
          shareScope: 'daily_only',
          date: '2026-12-02',
          location: 'Access Path',
          photoDataUrl: '/api/images/proj-1/daily_log/internal-note.jpg',
          photoName: 'internal.jpg',
          description: 'Daily crew briefing attendance sheet',
          remarks: 'Daily log only',
        },
      ],
    });

    // 2. New Weekly Report draft for 2026-11-30..2026-12-05 automatically pulls ONLY the shared photo
    const draft = createDefaultWeeklyReportDraft(
      useProjectStore.getState().project,
      '2026-12-02'
    );
    expect(draft.documentationItems).toHaveLength(1);
    expect(draft.documentationItems[0].photoDataUrl).toBe(
      '/api/images/proj-1/daily_log/shared-excavation.jpg'
    );
    expect(draft.documentationItems[0].shareScope).toBe('shared');
    expect(draft.documentationItems[0].sharedPhotoId).toBeTruthy();

    // Also verify collectWeeklyEntriesFromDailyLogs skips daily_only
    const imported = collectWeeklyEntriesFromDailyLogs(
      useProjectStore.getState().project.dailyLogs,
      '2026-11-30',
      '2026-12-05'
    );
    expect(imported.documentationItems).toHaveLength(1);
    expect(imported.documentationItems[0].description).toBe(
      'PF-0 excavation depth verified'
    );

    // 3. Save Weekly Report with a NEW photo dated 2026-12-02 (shared) and a weekly_only photo dated 2026-12-02
    const wkId = store.addWeeklyReport({
      ...draft,
      documentationItems: [
        ...draft.documentationItems,
        {
          id: 'wdoc-new-shared',
          shareScope: 'shared',
          date: '2026-12-02',
          location: 'I-A1',
          photoDataUrl: '/api/images/proj-1/weekly_report/rebar-cage.jpg',
          photoName: 'rebar.jpg',
          description: 'I-A1 rebar cage assembly',
          remarks: 'From weekly report',
        },
        {
          id: 'wdoc-weekly-only',
          shareScope: 'weekly_only',
          date: '2026-12-02',
          location: 'Site Wide',
          photoDataUrl: '/api/images/proj-1/weekly_report/aerial-summary.jpg',
          photoName: 'aerial.jpg',
          description: 'Weekly executive overview map',
          remarks: 'Weekly only',
        },
      ],
    });

    // Vice versa check: Daily Log for 2026-12-02 now has the shared Weekly Report photo, NOT the weekly_only one!
    const updatedDaily = useProjectStore
      .getState()
      .project.dailyLogs.find((l) => l.date === '2026-12-02')!;
    expect(updatedDaily.documentationItems).toHaveLength(3);
    expect(
      updatedDaily.documentationItems!.some(
        (d) =>
          d.photoDataUrl === '/api/images/proj-1/weekly_report/rebar-cage.jpg' &&
          d.shareScope === 'shared'
      )
    ).toBe(true);
    expect(
      updatedDaily.documentationItems!.some(
        (d) =>
          d.photoDataUrl === '/api/images/proj-1/weekly_report/aerial-summary.jpg'
      )
    ).toBe(false);

    // 4. Limit an existing shared photo to daily_only from Weekly Report -> stays in Daily Log, removed from Weekly Report
    const currentWeekly = useProjectStore
      .getState()
      .project.weeklyReports!.find((w) => w.id === wkId)!;
    store.updateWeeklyReport(wkId, {
      documentationItems: currentWeekly.documentationItems.map((d) =>
        d.photoDataUrl === '/api/images/proj-1/daily_log/shared-excavation.jpg'
          ? { ...d, shareScope: 'daily_only' }
          : d
      ),
    });

    const afterDailyOnlyWeekly = useProjectStore
      .getState()
      .project.weeklyReports!.find((w) => w.id === wkId)!;
    expect(
      afterDailyOnlyWeekly.documentationItems.some(
        (d) =>
          d.photoDataUrl === '/api/images/proj-1/daily_log/shared-excavation.jpg'
      )
    ).toBe(false);

    const afterDailyOnlyLog = useProjectStore
      .getState()
      .project.dailyLogs.find((l) => l.date === '2026-12-02')!;
    const limitedDailyDoc = afterDailyOnlyLog.documentationItems!.find(
      (d) =>
        d.photoDataUrl === '/api/images/proj-1/daily_log/shared-excavation.jpg'
    );
    expect(limitedDailyDoc?.shareScope).toBe('daily_only');

    // 5. Move a shared photo from Daily Log to weekly_only -> stays in Weekly Report as weekly_only, removed from Daily Log
    store.updateDailyLog(afterDailyOnlyLog.id, {
      documentationItems: afterDailyOnlyLog.documentationItems!.map((d) =>
        d.photoDataUrl === '/api/images/proj-1/weekly_report/rebar-cage.jpg'
          ? { ...d, shareScope: 'weekly_only' }
          : d
      ),
    });

    const finalLog = useProjectStore
      .getState()
      .project.dailyLogs.find((l) => l.id === afterDailyOnlyLog.id)!;
    expect(
      finalLog.documentationItems!.some(
        (d) => d.photoDataUrl === '/api/images/proj-1/weekly_report/rebar-cage.jpg'
      )
    ).toBe(false);

    const finalWeekly = useProjectStore
      .getState()
      .project.weeklyReports!.find((w) => w.id === wkId)!;
    const movedWeeklyDoc = finalWeekly.documentationItems.find(
      (d) => d.photoDataUrl === '/api/images/proj-1/weekly_report/rebar-cage.jpg'
    );
    expect(movedWeeklyDoc?.shareScope).toBe('weekly_only');
  });

  it('auto-links shared Weekly Report photos when a matching-date Daily Log is created afterward', () => {
    const store = useProjectStore.getState();

    store.addWeeklyReport({
      weekNumber: 1,
      title: 'Week 1 Progress Report',
      weekStartDay: 1,
      weekStartDate: '2026-12-07',
      weekEndDate: '2026-12-12',
      activities: [],
      documentationItems: [
        {
          id: 'wdoc-pre-1',
          sharedPhotoId: 'sdoc-pre-1',
          shareScope: 'shared',
          date: '2026-12-09',
          location: 'PF-0',
          photoDataUrl: '/api/images/proj-1/weekly_report/pour.jpg',
          photoName: 'pour.jpg',
          description: 'PF-0 concrete pour',
          remarks: 'Slump 95mm',
        },
      ],
    });

    // Later, create Daily Log for 2026-12-09
    store.addDailyLog({
      date: '2026-12-09',
      dayNumber: 1,
      weather: 'Sunny',
      activitiesSummary: 'Concrete pour',
      foundationsWorked: ['PF-0'],
      workers: [],
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      issuesOrDelays: '',
      documentationItems: [],
    });

    const createdLog = useProjectStore.getState().project.dailyLogs[0];
    expect(createdLog.documentationItems).toHaveLength(1);
    expect(createdLog.documentationItems![0].sharedPhotoId).toBe('sdoc-pre-1');
    expect(createdLog.documentationItems![0].photoDataUrl).toBe(
      '/api/images/proj-1/weekly_report/pour.jpg'
    );
  });

  it('uploads shared staged images to R2 only once and deduplicates Gallery & R2 key accounting', async () => {
    const project = createCleanBaselineProject();
    const stagedDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';

    project.dailyLogs = [
      {
        id: 'dl-1',
        date: '2026-12-10',
        dayNumber: 1,
        weather: 'Sunny',
        activitiesSummary: 'Test',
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
            sharedPhotoId: 'sdoc-shared-abc',
            shareScope: 'shared',
            date: '2026-12-10',
            location: 'PF-0',
            photoDataUrl: stagedDataUrl,
            photoName: 'site.jpg',
            description: 'Shared R2 test photo',
          },
        ],
      },
    ];
    project.weeklyReports = [
      {
        id: 'wk-1',
        weekNumber: 1,
        weekStartDate: '2026-12-07',
        weekEndDate: '2026-12-12',
        activities: [],
        documentationItems: [
          {
            id: 'wdoc-imp-dl-1-doc-1',
            sharedPhotoId: 'sdoc-shared-abc',
            shareScope: 'shared',
            date: '2026-12-10',
            location: 'PF-0',
            photoDataUrl: stagedDataUrl,
            photoName: 'site.jpg',
            description: 'Shared R2 test photo',
          },
        ],
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ];

    // Gallery merges the linked pair into 1 entry covering both sources and counts size once
    const galleryPhotos = collectAllProjectPhotos(project);
    expect(galleryPhotos).toHaveLength(1);
    expect(galleryPhotos[0].linkedSources).toEqual([
      'daily_log',
      'weekly_report',
    ]);
    const stats = computePhotoGalleryStats(galleryPhotos);
    expect(stats.totalCount).toBe(1);
    expect(stats.stagedOfflineCount).toBe(1);

    // Mock R2 upload and fetch(dataUrl) for Node test environment
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response(new Uint8Array([0xff, 0xd8, 0xff]))) as unknown as typeof fetch;
    const uploadSpy = vi
      .spyOn(apiClient, 'uploadImageToR2')
      .mockResolvedValue({
        objectKey: 'projects/proj-1/daily_log/single-ref.jpg',
        url: '/api/images/projects/proj-1/daily_log/single-ref.jpg',
        sizeBytes: 1024,
        storage: evaluateR2Quota(1024, 1),
      });

    try {
      const { nextState, uploadedCount } = await uploadInlineImagesInProjectState(
        'proj-1',
        project
      );
      expect(uploadedCount).toBe(1);
      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(nextState.dailyLogs[0].documentationItems![0].photoDataUrl).toBe(
        '/api/images/projects/proj-1/daily_log/single-ref.jpg'
      );
      expect(
        nextState.weeklyReports![0].documentationItems[0].photoDataUrl
      ).toBe('/api/images/projects/proj-1/daily_log/single-ref.jpg');

      const keys = extractMediaKeysFromProjectState(nextState);
      expect(Array.from(keys)).toEqual([
        'projects/proj-1/daily_log/single-ref.jpg',
      ]);
    } finally {
      uploadSpy.mockRestore();
      globalThis.fetch = origFetch;
    }
  });

  it('respects weekly_only and daily_only filtering across DSR, plain-text, client projection, and search', () => {
    const project = createCleanBaselineProject();
    project.dailyLogs = [
      {
        id: 'dl-1',
        date: '2026-12-11',
        dayNumber: 1,
        weather: 'Sunny',
        activitiesSummary: 'Work done',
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
            id: 'doc-vis',
            shareScope: 'daily_only',
            photoDataUrl: '/api/images/proj-1/daily_log/daily.jpg',
            description: 'Daily log exclusive photo',
          },
          {
            id: 'doc-hidden-weekly',
            shareScope: 'weekly_only',
            photoDataUrl: '/api/images/proj-1/weekly_report/weekly.jpg',
            description: 'Weekly exclusive photo',
          },
        ],
      },
    ];
    project.weeklyReports = [
      {
        id: 'wk-1',
        weekNumber: 1,
        weekStartDate: '2026-12-07',
        weekEndDate: '2026-12-12',
        activities: [],
        documentationItems: [
          {
            id: 'wdoc-only',
            shareScope: 'weekly_only',
            date: '2026-12-11',
            photoDataUrl: '/api/images/proj-1/weekly_report/weekly.jpg',
            description: 'Weekly exclusive photo',
          },
        ],
        createdAt: '2026-12-11T00:00:00Z',
        updatedAt: '2026-12-11T00:00:00Z',
      },
    ];

    const dsr = resolveDailySiteReportModel(project, project.dailyLogs[0]);
    expect(dsr.photos.filter(Boolean)).toHaveLength(1);
    expect(dsr.photos[0]?.description).toBe('Daily log exclusive photo');

    const text = formatDailyLogPlainText(project.dailyLogs[0], project);
    expect(text).toContain('Daily log exclusive photo');
    expect(text).not.toContain('Weekly exclusive photo');

    const showcase = buildClientShowcaseDto({
      id: 'proj-1',
      createdAt: '2026-12-11T00:00:00Z',
      updatedAt: '2026-12-11T00:00:00Z',
      syncStatus: 'synced',
      state: project,
    });
    expect(showcase.highlights[0].photos).toHaveLength(1);
    expect(showcase.highlights[0].photos[0].description).toBe(
      'Daily log exclusive photo'
    );

    const searchRes = searchProject(project, 'exclusive');
    const photoTitles = searchRes
      .filter((r) => r.category === 'photos')
      .map((r) => r.title);
    expect(photoTitles).toContain('Daily log exclusive photo');
    expect(photoTitles).toContain('Weekly exclusive photo');
  });

  it('reconciles shared photos when scoped staff accounts patch dailyLogs or weeklyReports on server', () => {
    const base = createCleanBaselineProject();
    base.weeklyReports = [
      {
        id: 'wk-1',
        weekNumber: 1,
        weekStartDate: '2026-12-14',
        weekEndDate: '2026-12-19',
        activities: [],
        documentationItems: [],
        createdAt: '2026-12-14T00:00:00Z',
        updatedAt: '2026-12-14T00:00:00Z',
      },
    ];

    const afterDailyStaffPatch = applyScopedStatePatch(
      base,
      {
        dailyLogs: [
          {
            id: 'dl-staff-1',
            date: '2026-12-15',
            dayNumber: 1,
            weather: 'Sunny',
            activitiesSummary: 'Staff work',
            foundationsWorked: ['I-A1'],
            workers: [],
            totalWorkers: 0,
            totalManHours: 0,
            cementUsedBags: 0,
            sandUsedBags: 0,
            gravelUsedBags: 0,
            issuesOrDelays: '',
            documentationItems: [
              {
                id: 'd1',
                sharedPhotoId: 'sdoc-staff-1',
                shareScope: 'shared',
                date: '2026-12-15',
                photoDataUrl: '/api/images/p/daily_log/staff.jpg',
                description: 'Staff uploaded photo',
              },
            ],
          },
        ],
      },
      { role: 'staff', permissions: ['daily_logs'] }
    );

    expect(afterDailyStaffPatch.weeklyReports![0].documentationItems).toHaveLength(
      1
    );
    expect(
      afterDailyStaffPatch.weeklyReports![0].documentationItems[0].photoDataUrl
    ).toBe('/api/images/p/daily_log/staff.jpg');
  });

  it('supports pure collection and bidirectional sync helpers directly', () => {
    const weekly = [
      {
        id: 'wk-1',
        weekNumber: 1,
        weekStartDate: '2026-12-21',
        weekEndDate: '2026-12-26',
        activities: [],
        documentationItems: [
          {
            id: 'w1',
            sharedPhotoId: 'sdoc-1',
            shareScope: 'shared' as const,
            date: '2026-12-22',
            photoDataUrl: '/api/images/p/w1.jpg',
            description: 'Shared W1',
          },
        ],
        createdAt: '2026-12-21T00:00:00Z',
        updatedAt: '2026-12-21T00:00:00Z',
      },
    ];
    const dailyCollected = collectSharedWeeklyPhotosForDailyDate(
      weekly,
      '2026-12-22'
    );
    expect(dailyCollected).toHaveLength(1);
    expect(dailyCollected[0].sharedPhotoId).toBe('sdoc-1');

    const weeklyCollected = collectSharedDailyPhotosForWeeklyRange(
      [
        {
          id: 'dl-1',
          date: '2026-12-23',
          dayNumber: 2,
          weather: 'Sunny',
          activitiesSummary: '',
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
              id: 'd2',
              sharedPhotoId: 'sdoc-2',
              shareScope: 'shared',
              photoDataUrl: '/api/images/p/d2.jpg',
              description: 'Shared D2',
            },
          ],
        },
      ],
      '2026-12-21',
      '2026-12-26'
    );
    expect(weeklyCollected).toHaveLength(1);
    expect(weeklyCollected[0].sharedPhotoId).toBe('sdoc-2');

    const removedRes = syncDailyLogPhotosToWeeklyReports(
      [
        {
          id: 'dl-1',
          date: '2026-12-22',
          dayNumber: 1,
          weather: 'Sunny',
          activitiesSummary: '',
          foundationsWorked: [],
          workers: [],
          totalWorkers: 0,
          totalManHours: 0,
          cementUsedBags: 0,
          sandUsedBags: 0,
          gravelUsedBags: 0,
          issuesOrDelays: '',
          documentationItems: [],
        },
      ],
      weekly,
      { targetLogId: 'dl-1', removedSharedPhotoIds: ['sdoc-1'] }
    );
    expect(removedRes.weeklyReports[0].documentationItems).toHaveLength(0);

    const movedDateRes = syncWeeklyReportPhotosToDailyLogs(
      [
        {
          ...weekly[0],
          documentationItems: [
            {
              ...weekly[0].documentationItems[0],
              date: '2026-12-23',
            },
          ],
        },
      ],
      [
        {
          id: 'dl-22',
          date: '2026-12-22',
          dayNumber: 1,
          weather: 'Sunny',
          activitiesSummary: '',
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
              id: 'ddoc-1',
              sharedPhotoId: 'sdoc-1',
              shareScope: 'shared',
              date: '2026-12-22',
              photoDataUrl: '/api/images/p/w1.jpg',
              description: 'Shared W1',
            },
          ],
        },
        {
          id: 'dl-23',
          date: '2026-12-23',
          dayNumber: 2,
          weather: 'Sunny',
          activitiesSummary: '',
          foundationsWorked: [],
          workers: [],
          totalWorkers: 0,
          totalManHours: 0,
          cementUsedBags: 0,
          sandUsedBags: 0,
          gravelUsedBags: 0,
          issuesOrDelays: '',
          documentationItems: [],
        },
      ]
    );
    expect(movedDateRes.dailyLogs[0].documentationItems).toHaveLength(0);
    expect(movedDateRes.dailyLogs[1].documentationItems).toHaveLength(1);
    expect(movedDateRes.dailyLogs[1].documentationItems![0].date).toBe(
      '2026-12-23'
    );
  });

  it('detects Google Drive image dates, reuses cached R2 URLs, and preserves full input details on gallery items', async () => {
    expect(
      isDriveProjectImageFile({
        driveFileId: 'drive-img-12345',
        mimeType: 'image/jpeg',
        category: 'site_images',
        name: 'IMG_20261218_143000.jpg',
      })
    ).toBe(true);
    expect(
      isDriveProjectImageFile({
        driveFileId: 'drive-pdf-12345',
        mimeType: 'application/pdf',
        category: 'plans',
        name: 'structural.pdf',
      })
    ).toBe(false);

    expect(
      resolveDriveFilePhotoDate({
        takenAt: undefined,
        uploadedAt: '2026-12-20',
        name: 'IMG_20261218_143000.jpg',
      })
    ).toBe('2026-12-18');

    const project = createCleanBaselineProject();
    project.dailyLogs = [
      {
        id: 'dl-1',
        date: '2026-12-18',
        dayNumber: 4,
        weather: 'Sunny',
        activitiesSummary: 'Excavation',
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
            id: 'doc-drv-1',
            sourceDriveFileId: 'drive-img-12345',
            photoDataUrl: '/api/images/projects/p1/daily_log/cached.jpg',
            photoName: 'IMG_20261218_143000.jpg',
            description: 'PF-0 excavation from Drive',
            remarks: 'Depth checked',
            location: 'PF-0',
          },
        ],
      },
    ];

    const cachedUrl = findCachedR2UrlForDriveFile(project, 'drive-img-12345');
    expect(cachedUrl).toBe('/api/images/projects/p1/daily_log/cached.jpg');

    const reusedResult = await importDriveImageToR2({
      driveFileId: 'drive-img-12345',
      fileName: 'IMG_20261218_143000.jpg',
      projectId: 'p1',
      existingR2Url: cachedUrl,
    });
    expect(reusedResult).toEqual({
      url: '/api/images/projects/p1/daily_log/cached.jpg',
      name: 'IMG_20261218_143000.jpg',
      uploadedToR2: true,
      reusedR2: true,
    });

    const gallery = collectAllProjectPhotos(project);
    expect(gallery).toHaveLength(1);
    expect(gallery[0].sharedPhotoId).toBe('sdoc-doc-drv-1');
    expect(gallery[0].location).toBe('PF-0');
    expect(gallery[0].remarks).toBe('Depth checked');
    expect(gallery[0].date).toBe('2026-12-18');
  });
});
