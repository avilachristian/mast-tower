import type {
  DocumentationPhotoScope,
  MastProjectState,
} from '@/entities/project/types';
import {
  ensureSharedPhotoId,
  resolveDailyDocDate,
  resolveDailyDocumentationScope,
  resolveWeeklyDocumentationScope,
} from '@/entities/project/documentationPhotoLink';

export type PhotoSourceKind =
  | 'daily_log'
  | 'weekly_report'
  | 'foundation_inspection'
  | 'vertical_mast_inspection'
  | 'lidar_inspection'
  | 'client_closeout'
  | 'safety_report'
  | 'site_survey';

export interface GalleryPhotoItem {
  id: string;
  source: PhotoSourceKind;
  linkedSources?: PhotoSourceKind[];
  shareScope?: DocumentationPhotoScope;
  sharedPhotoId?: string;
  sourceDriveFileId?: string;
  location?: string;
  sourceLabel: string;
  photoDataUrl: string;
  photoName?: string;
  description: string;
  remarks?: string;
  date?: string;
  dayNumber?: number;
  foundationId?: string;
  logId?: string;
  isCloudUploaded: boolean;
  isStagedOffline: boolean;
  sizeBytes: number;
  sizeFormatted: string;
}

export interface PhotoGalleryStats {
  totalCount: number;
  stagedOfflineCount: number;
  cloudUploadedCount: number;
  stagedSizeBytes: number;
  cloudSizeBytes: number;
  totalSizeBytes: number;
  stagedSizeFormatted: string;
  cloudSizeFormatted: string;
  totalSizeFormatted: string;
}

export function isPhotoCloudUploaded(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/api/images/') ||
    url.startsWith('/api/uploads/') ||
    url.startsWith('/uploads/')
  );
}

export function isPhotoStagedOffline(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('data:image/');
}

export function estimatePhotoSizeBytes(url?: string): number {
  if (!url) return 0;
  if (url.startsWith('data:image/')) {
    const commaIndex = url.indexOf(',');
    if (commaIndex === -1) return url.length;
    const base64Str = url.slice(commaIndex + 1);
    const padding = base64Str.endsWith('==') ? 2 : base64Str.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((base64Str.length * 3) / 4) - padding);
  }
  // Standard average for compressed WebP/JPEG in Cloudflare R2
  return 350 * 1024;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function collectAllProjectPhotos(project: MastProjectState): GalleryPhotoItem[] {
  const photos: GalleryPhotoItem[] = [];

  // 1. Daily Activity Logs Documentation Photos
  const dailyBySharedId = new Map<string, GalleryPhotoItem>();
  const dailyByUrlAndDate = new Map<string, GalleryPhotoItem>();
  for (const log of project.dailyLogs ?? []) {
    for (let i = 0; i < (log.documentationItems ?? []).length; i++) {
      const doc = log.documentationItems![i];
      if (!doc.photoDataUrl) continue;
      const scope = resolveDailyDocumentationScope(doc);
      if (scope === 'weekly_only') continue;

      const isCloud = isPhotoCloudUploaded(doc.photoDataUrl);
      const isStaged = isPhotoStagedOffline(doc.photoDataUrl);
      const bytes = estimatePhotoSizeBytes(doc.photoDataUrl);
      const docDate = resolveDailyDocDate(doc, log.date);
      const effectiveSharedId = ensureSharedPhotoId(doc, 'sdoc');

      const item: GalleryPhotoItem = {
        id: doc.id || `daily-log-${log.id}-doc-${i}`,
        source: 'daily_log',
        linkedSources: ['daily_log'],
        shareScope: scope,
        sharedPhotoId: effectiveSharedId,
        sourceDriveFileId: doc.sourceDriveFileId,
        location: doc.location || undefined,
        sourceLabel: `Day ${log.dayNumber} (${docDate})`,
        photoDataUrl: doc.photoDataUrl,
        photoName: doc.photoName,
        description: doc.description || `Site documentation for Day ${log.dayNumber}`,
        remarks: doc.remarks,
        date: docDate,
        dayNumber: log.dayNumber,
        foundationId: doc.location || log.foundationsWorked[0] || undefined,
        logId: log.id,
        isCloudUploaded: isCloud,
        isStagedOffline: isStaged,
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      };
      photos.push(item);
      dailyBySharedId.set(effectiveSharedId, item);
      dailyByUrlAndDate.set(`${doc.photoDataUrl}::${docDate}`, item);
    }
  }

  // 2. Foundation Inspection Photos (Checklist + Pour Card Slump + Rebar Work Control)
  for (const f of project.foundations ?? []) {
    if (f.inspectionChecklist) {
      for (const [key, entry] of Object.entries(f.inspectionChecklist)) {
        if (!entry?.photoDataUrl) continue;

        const isCloud = isPhotoCloudUploaded(entry.photoDataUrl);
        const isStaged = isPhotoStagedOffline(entry.photoDataUrl);
        const bytes = estimatePhotoSizeBytes(entry.photoDataUrl);

        photos.push({
          id: `insp-${f.id}-${key}`,
          source: 'foundation_inspection',
          sourceLabel: `${f.name} (${f.code})`,
          photoDataUrl: entry.photoDataUrl,
          photoName: entry.photoName,
          description: entry.description || `Inspection: ${key}`,
          remarks: entry.remarks,
          date: f.pourDate || f.completedDate,
          foundationId: f.id,
          isCloudUploaded: isCloud,
          isStagedOffline: isStaged,
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
    }
    if (f.pourCard?.slumpPhotoDataUrl) {
      const url = f.pourCard.slumpPhotoDataUrl;
      const bytes = estimatePhotoSizeBytes(url);
      photos.push({
        id: `pour-${f.id}-slump`,
        source: 'foundation_inspection',
        sourceLabel: `${f.name} (${f.code})`,
        photoDataUrl: url,
        photoName: f.pourCard.slumpPhotoName,
        description: `Pour Card: Slump Test (${f.id})`,
        date: f.pourCard.date || f.pourDate || f.completedDate,
        foundationId: f.id,
        isCloudUploaded: isPhotoCloudUploaded(url),
        isStagedOffline: isPhotoStagedOffline(url),
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      });
    }
    if (f.rebarWorkControl?.photos) {
      for (const [slotKey, entry] of Object.entries(f.rebarWorkControl.photos)) {
        if (!entry?.photoDataUrl) continue;
        const url = entry.photoDataUrl;
        const bytes = estimatePhotoSizeBytes(url);
        photos.push({
          id: `rebar-${f.id}-${slotKey}`,
          source: 'foundation_inspection',
          sourceLabel: `${f.name} (${f.code})`,
          photoDataUrl: url,
          photoName: entry.photoName,
          description: `Rebar Work Control: ${slotKey} (${f.id})`,
          date: f.rebarWorkControl.date || f.pourDate || f.completedDate,
          foundationId: f.id,
          isCloudUploaded: isPhotoCloudUploaded(url),
          isStagedOffline: isPhotoStagedOffline(url),
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
    }
  }

  // 3. Vertical Mast Section Inspection Photos
  if (project.verticalMast?.sections) {
    for (const sec of project.verticalMast.sections) {
      if (!sec.inspectionChecklist) continue;
      for (const [key, entry] of Object.entries(sec.inspectionChecklist)) {
        if (!entry?.photoDataUrl) continue;

        const isCloud = isPhotoCloudUploaded(entry.photoDataUrl);
        const isStaged = isPhotoStagedOffline(entry.photoDataUrl);
        const bytes = estimatePhotoSizeBytes(entry.photoDataUrl);

        photos.push({
          id: `sec-insp-${sec.id}-${key}`,
          source: 'vertical_mast_inspection',
          sourceLabel: `Section ${sec.label}`,
          photoDataUrl: entry.photoDataUrl,
          photoName: entry.photoName,
          description: entry.description || `Section Inspection: ${key}`,
          remarks: entry.remarks,
          date: sec.verifiedDate || sec.installedDate,
          isCloudUploaded: isCloud,
          isStagedOffline: isStaged,
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
    }
  }

  // 3b. Vertical Mast Guy-Layer Inspection Photos
  if (project.verticalMast?.guyLayers) {
    for (const layer of project.verticalMast.guyLayers) {
      if (!layer.inspectionChecklist) continue;
      for (const [key, entry] of Object.entries(layer.inspectionChecklist)) {
        if (!entry?.photoDataUrl) continue;

        const isCloud = isPhotoCloudUploaded(entry.photoDataUrl);
        const isStaged = isPhotoStagedOffline(entry.photoDataUrl);
        const bytes = estimatePhotoSizeBytes(entry.photoDataUrl);

        photos.push({
          id: `guy-insp-${layer.id}-${key}`,
          source: 'vertical_mast_inspection',
          sourceLabel: `Guy Layer ${layer.id} (${layer.elevationM}m)`,
          photoDataUrl: entry.photoDataUrl,
          photoName: entry.photoName,
          description: entry.description || `Guy Layer Inspection: ${key}`,
          remarks: entry.remarks,
          date: layer.verifiedDate || layer.installedDate,
          isCloudUploaded: isCloud,
          isStagedOffline: isStaged,
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
    }
  }

  // 3c. PV LiDAR Footings & Subsystems Photos
  if (project.lidar) {
    for (const footing of project.lidar.footings) {
      for (let i = 0; i < (footing.photos ?? []).length; i++) {
        const doc = footing.photos![i];
        if (!doc.photoDataUrl) continue;
        const bytes = estimatePhotoSizeBytes(doc.photoDataUrl);
        photos.push({
          id: doc.id || `lidar-foot-${footing.id}-${i}`,
          source: 'lidar_inspection',
          sourceLabel: `LiDAR ${footing.id}`,
          photoDataUrl: doc.photoDataUrl,
          photoName: doc.photoName,
          description: doc.description || `${footing.name} activity photo`,
          remarks: doc.remarks,
          date: doc.date || footing.completedDate || footing.pourDate,
          foundationId: footing.id,
          isCloudUploaded: isPhotoCloudUploaded(doc.photoDataUrl),
          isStagedOffline: isPhotoStagedOffline(doc.photoDataUrl),
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
      if (footing.inspectionChecklist) {
        for (const [key, entry] of Object.entries(footing.inspectionChecklist)) {
          if (!entry?.photoDataUrl) continue;
          const bytes = estimatePhotoSizeBytes(entry.photoDataUrl);
          photos.push({
            id: `lidar-foot-insp-${footing.id}-${key}`,
            source: 'lidar_inspection',
            sourceLabel: `LiDAR ${footing.id}`,
            photoDataUrl: entry.photoDataUrl,
            photoName: entry.photoName,
            description: entry.description || `LiDAR Footing Inspection: ${key}`,
            remarks: entry.remarks,
            date: footing.completedDate || footing.pourDate,
            foundationId: footing.id,
            isCloudUploaded: isPhotoCloudUploaded(entry.photoDataUrl),
            isStagedOffline: isPhotoStagedOffline(entry.photoDataUrl),
            sizeBytes: bytes,
            sizeFormatted: formatBytes(bytes),
          });
        }
      }
    }

    for (const sub of project.lidar.subsystems) {
      for (let i = 0; i < (sub.photos ?? []).length; i++) {
        const doc = sub.photos![i];
        if (!doc.photoDataUrl) continue;
        const bytes = estimatePhotoSizeBytes(doc.photoDataUrl);
        photos.push({
          id: doc.id || `lidar-sub-${sub.id}-${i}`,
          source: 'lidar_inspection',
          sourceLabel: `LiDAR ${sub.id}`,
          photoDataUrl: doc.photoDataUrl,
          photoName: doc.photoName,
          description: doc.description || `${sub.name} activity photo`,
          remarks: doc.remarks,
          date: doc.date || sub.verifiedDate || sub.installedDate,
          foundationId: sub.id,
          isCloudUploaded: isPhotoCloudUploaded(doc.photoDataUrl),
          isStagedOffline: isPhotoStagedOffline(doc.photoDataUrl),
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
      if (sub.inspectionChecklist) {
        for (const [key, entry] of Object.entries(sub.inspectionChecklist)) {
          if (!entry?.photoDataUrl) continue;
          const bytes = estimatePhotoSizeBytes(entry.photoDataUrl);
          photos.push({
            id: `lidar-sub-insp-${sub.id}-${key}`,
            source: 'lidar_inspection',
            sourceLabel: `LiDAR ${sub.id}`,
            photoDataUrl: entry.photoDataUrl,
            photoName: entry.photoName,
            description: entry.description || `LiDAR System Inspection: ${key}`,
            remarks: entry.remarks,
            date: sub.verifiedDate || sub.installedDate,
            foundationId: sub.id,
            isCloudUploaded: isPhotoCloudUploaded(entry.photoDataUrl),
            isStagedOffline: isPhotoStagedOffline(entry.photoDataUrl),
            sizeBytes: bytes,
            sizeFormatted: formatBytes(bytes),
          });
        }
      }
    }
  }

  // 4. Weekly Progress Report Documentation Photos (deduplicated when linked with Daily Logs)
  for (const report of project.weeklyReports ?? []) {
    for (let i = 0; i < (report.documentationItems ?? []).length; i++) {
      const doc = report.documentationItems[i];
      if (!doc.photoDataUrl) continue;
      const scope = resolveWeeklyDocumentationScope(doc);
      if (scope === 'daily_only') continue;

      const docDate = doc.date || report.weekEndDate;
      const effectiveSharedId = ensureSharedPhotoId(doc, 'sdoc');
      const linkedDaily =
        dailyBySharedId.get(effectiveSharedId) ??
        (doc.sharedPhotoId ? dailyBySharedId.get(doc.sharedPhotoId) : undefined) ??
        dailyByUrlAndDate.get(`${doc.photoDataUrl}::${docDate}`);

      if (linkedDaily) {
        const prevSources = linkedDaily.linkedSources ?? [linkedDaily.source];
        if (!prevSources.includes('weekly_report')) {
          linkedDaily.linkedSources = [...prevSources, 'weekly_report'];
        }
        linkedDaily.shareScope = 'shared';
        if (!linkedDaily.sourceLabel.includes(`Week ${report.weekNumber}`)) {
          linkedDaily.sourceLabel = `${linkedDaily.sourceLabel} · Week ${report.weekNumber}`;
        }
        if (!linkedDaily.location && doc.location) {
          linkedDaily.location = doc.location;
          linkedDaily.foundationId = doc.location;
        }
        continue;
      }

      const isCloud = isPhotoCloudUploaded(doc.photoDataUrl);
      const isStaged = isPhotoStagedOffline(doc.photoDataUrl);
      const bytes = estimatePhotoSizeBytes(doc.photoDataUrl);

      photos.push({
        id: doc.id || `weekly-${report.id}-doc-${i}`,
        source: 'weekly_report',
        linkedSources: ['weekly_report'],
        shareScope: scope,
        sharedPhotoId: effectiveSharedId,
        sourceDriveFileId: doc.sourceDriveFileId,
        location: doc.location || undefined,
        sourceLabel: `Week ${report.weekNumber} (${report.weekStartDate} – ${report.weekEndDate})`,
        photoDataUrl: doc.photoDataUrl,
        photoName: doc.photoName,
        description: doc.description || `Weekly documentation for Week ${report.weekNumber}`,
        remarks: doc.remarks,
        date: docDate,
        foundationId: doc.location || undefined,
        isCloudUploaded: isCloud,
        isStagedOffline: isStaged,
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      });
    }
  }

  // 5. Safety Officer Report Photos
  const safetyGroups: Array<{
    label: string;
    reports: Array<{ id: string; title?: string; photos?: Array<{ id: string; photoDataUrl?: string; photoName?: string; caption?: string; remarks?: string; takenAt?: string }> }> | undefined;
  }> = [
    { label: 'HIRAC', reports: project.safetyData?.hiracReports },
    { label: 'SHES', reports: project.safetyData?.shesReports },
    { label: 'Toolbox', reports: project.safetyData?.toolboxReports },
    { label: 'Incident', reports: project.safetyData?.incidentReports },
  ];
  for (const grp of safetyGroups) {
    for (const rpt of grp.reports ?? []) {
      for (let i = 0; i < (rpt.photos ?? []).length; i++) {
        const photo = rpt.photos![i];
        if (!photo.photoDataUrl) continue;
        const isCloud = isPhotoCloudUploaded(photo.photoDataUrl);
        const isStaged = isPhotoStagedOffline(photo.photoDataUrl);
        const bytes = estimatePhotoSizeBytes(photo.photoDataUrl);
        photos.push({
          id: photo.id || `safety-${grp.label}-${rpt.id}-${i}`,
          source: 'safety_report',
          sourceLabel: `${grp.label}: ${rpt.title || rpt.id}`,
          photoDataUrl: photo.photoDataUrl,
          photoName: photo.photoName,
          description: photo.caption || `${grp.label} Safety Photo`,
          remarks: photo.remarks,
          date: photo.takenAt,
          isCloudUploaded: isCloud,
          isStagedOffline: isStaged,
          sizeBytes: bytes,
          sizeFormatted: formatBytes(bytes),
        });
      }
    }
  }

  // 6. Site Survey Photos & Sketch
  for (const rpt of project.siteSurveyData?.reports ?? []) {
    if (rpt.siteSketchDataUrl) {
      const isCloud = isPhotoCloudUploaded(rpt.siteSketchDataUrl);
      const isStaged = isPhotoStagedOffline(rpt.siteSketchDataUrl);
      const bytes = estimatePhotoSizeBytes(rpt.siteSketchDataUrl);
      photos.push({
        id: `survey-sketch-${rpt.id}`,
        source: 'site_survey',
        sourceLabel: `Site Survey ${rpt.reportNo || rpt.id}`,
        photoDataUrl: rpt.siteSketchDataUrl,
        photoName: rpt.siteSketchName,
        description: rpt.siteSketchCaption || 'Site Layout Sketch',
        date: rpt.surveyDate,
        isCloudUploaded: isCloud,
        isStagedOffline: isStaged,
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      });
    }
    for (let i = 0; i < (rpt.hazards ?? []).length; i++) {
      const hz = rpt.hazards[i];
      if (!hz.photoDataUrl) continue;
      const isCloud = isPhotoCloudUploaded(hz.photoDataUrl);
      const isStaged = isPhotoStagedOffline(hz.photoDataUrl);
      const bytes = estimatePhotoSizeBytes(hz.photoDataUrl);
      photos.push({
        id: hz.id || `survey-hz-${rpt.id}-${i}`,
        source: 'site_survey',
        sourceLabel: `Survey Hazard (${rpt.reportNo || rpt.id})`,
        photoDataUrl: hz.photoDataUrl,
        photoName: hz.photoName,
        description: hz.hazardTitle || 'Survey Hazard Photo',
        remarks: hz.remarks,
        date: rpt.surveyDate,
        isCloudUploaded: isCloud,
        isStagedOffline: isStaged,
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      });
    }
    for (let i = 0; i < (rpt.photos ?? []).length; i++) {
      const photo = rpt.photos[i];
      if (!photo.photoDataUrl) continue;
      const isCloud = isPhotoCloudUploaded(photo.photoDataUrl);
      const isStaged = isPhotoStagedOffline(photo.photoDataUrl);
      const bytes = estimatePhotoSizeBytes(photo.photoDataUrl);
      photos.push({
        id: photo.id || `survey-photo-${rpt.id}-${i}`,
        source: 'site_survey',
        sourceLabel: `Site Survey (${rpt.reportNo || rpt.id})`,
        photoDataUrl: photo.photoDataUrl,
        photoName: photo.photoName,
        description: photo.caption || 'Site Survey Photo',
        remarks: photo.remarks || photo.areaViewpoint,
        date: photo.date || rpt.surveyDate,
        isCloudUploaded: isCloud,
        isStagedOffline: isStaged,
        sizeBytes: bytes,
        sizeFormatted: formatBytes(bytes),
      });
    }
  }

  // 7. Client Closeout Reports Photos
  const pushCloseoutPhoto = (
    id: string,
    sourceLabel: string,
    description: string,
    url?: string,
    photoName?: string,
    remarks?: string,
    date?: string
  ) => {
    if (!url) return;
    const bytes = estimatePhotoSizeBytes(url);
    photos.push({
      id,
      source: 'client_closeout',
      sourceLabel,
      photoDataUrl: url,
      photoName,
      description,
      remarks,
      date,
      isCloudUploaded: isPhotoCloudUploaded(url),
      isStagedOffline: isPhotoStagedOffline(url),
      sizeBytes: bytes,
      sizeFormatted: formatBytes(bytes),
    });
  };

  const cc = project.clientCloseout;
  if (cc?.selfCheck?.stages) {
    for (const [stageKey, stage] of Object.entries(cc.selfCheck.stages)) {
      (stage?.photos ?? []).forEach((entry, idx) => {
        pushCloseoutPhoto(
          `closeout-self-${stageKey}-${idx + 1}`,
          `Self-Check ${stageKey}`,
          entry?.photoName || `Self-Check ${stageKey} Photo #${idx + 1}`,
          entry?.photoDataUrl,
          entry?.photoName
        );
      });
    }
  }
  (cc?.punchlist?.items ?? []).forEach((item, idx) => {
    pushCloseoutPhoto(
      `closeout-punch-${item.id || idx}-before`,
      `Punchlist #${idx + 1} Before`,
      item.beforeComment || `Defect Photo #${idx + 1}`,
      item.beforePhotoDataUrl,
      item.beforePhotoName
    );
    pushCloseoutPhoto(
      `closeout-punch-${item.id || idx}-after`,
      `Punchlist #${idx + 1} After`,
      item.afterComment || `Rectified Photo #${idx + 1}`,
      item.afterPhotoDataUrl,
      item.afterPhotoName
    );
  });
  for (const [slotKey, entry] of Object.entries(
    cc?.completionReport?.annexPhotos ?? {}
  )) {
    pushCloseoutPhoto(
      `closeout-annex-${slotKey}`,
      'Completion Report Annex 1',
      `Annex ${slotKey}`,
      entry?.photoDataUrl,
      entry?.photoName,
      undefined,
      cc?.completionReport?.date
    );
  }
  for (const [slotKey, entry] of Object.entries(
    cc?.completionCertificate?.photos ?? {}
  )) {
    pushCloseoutPhoto(
      `closeout-cert-${slotKey}`,
      'Completion Certificate',
      cc?.completionCertificate?.photoLabels?.[
        slotKey as keyof NonNullable<typeof cc.completionCertificate>['photoLabels']
      ] || `Certificate (${slotKey})`,
      entry?.photoDataUrl,
      entry?.photoName,
      undefined,
      cc?.completionCertificate?.dateIssued
    );
  }

  return photos;
}

export function computePhotoGalleryStats(photos: GalleryPhotoItem[]): PhotoGalleryStats {
  let stagedCount = 0;
  let cloudCount = 0;
  let stagedBytes = 0;
  let cloudBytes = 0;
  const seenUrls = new Set<string>();

  for (const p of photos) {
    const isDuplicateUrl = p.photoDataUrl ? seenUrls.has(p.photoDataUrl) : false;
    if (p.photoDataUrl) seenUrls.add(p.photoDataUrl);

    if (p.isStagedOffline) {
      stagedCount++;
      if (!isDuplicateUrl) stagedBytes += p.sizeBytes;
    } else if (p.isCloudUploaded) {
      cloudCount++;
      if (!isDuplicateUrl) cloudBytes += p.sizeBytes;
    } else {
      // Unrecognized scheme, treat as local
      stagedCount++;
      if (!isDuplicateUrl) stagedBytes += p.sizeBytes;
    }
  }

  const totalBytes = stagedBytes + cloudBytes;

  return {
    totalCount: photos.length,
    stagedOfflineCount: stagedCount,
    cloudUploadedCount: cloudCount,
    stagedSizeBytes: stagedBytes,
    cloudSizeBytes: cloudBytes,
    totalSizeBytes: totalBytes,
    stagedSizeFormatted: formatBytes(stagedBytes),
    cloudSizeFormatted: formatBytes(cloudBytes),
    totalSizeFormatted: formatBytes(totalBytes),
  };
}
