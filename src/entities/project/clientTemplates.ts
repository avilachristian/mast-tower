import { FOUNDATION_SPECS, resolveFoundationSpec } from './mast2Baseline';
import { getDailyLogActivityRows } from './calculations';
import { resolveDailyDocumentationScope } from './documentationPhotoLink';
import type {
  ClientRepresentativeSignoff,
  DailyActivityLogEntry,
  DailyLogDocumentationItem,
  DsrHsseCheckItemEntry,
  FoundationPourCardData,
  FoundationRebarWorkControlData,
  FoundationRecord,
  MastProjectState,
  PourCardChecklistItemEntry,
  RebarPhotoSlotEntry,
  RebarWorkControlPhotoSlotKey,
} from './types';

export interface DsrHsseDefinition {
  key: string;
  number: number;
  description: string;
}

export const DSR_HSSE_ITEMS: readonly DsrHsseDefinition[] = [
  {
    key: 'hsse_docs',
    number: 1,
    description:
      'HSSE Docs (Toolbox, Logsheet, & Emergency contacts) & Mandatory Sign-Off',
  },
  {
    key: 'unsafe_excavation',
    number: 2,
    description:
      'Un-Safe Excavation (no slope,excess soil, poor shoring & moving soil)',
  },
  {
    key: 'no_underage_workers',
    number: 3,
    description: 'No underage workers (below 18) on site',
  },
  {
    key: 'signs_and_barriers',
    number: 4,
    description: 'All signs and barriers correct and in place, at all times.',
  },
  {
    key: 'ppe_groundworks',
    number: 5,
    description: 'All workers using the correct PPE on groundworks',
  },
  {
    key: 'ppe_working_at_height',
    number: 6,
    description: 'All workers using the correct PPE on working at height',
  },
  {
    key: 'other_issues',
    number: 7,
    description:
      'Any other issues (padlock, fire extinguisher,no rest platform, no earthing, no climbing ladder, settlement, etc)',
  },
  {
    key: 'near_miss_incident',
    number: 8,
    description:
      'Any incident including "NEAR MISS" has occurred. No matter how small to be reported',
  },
] as const;

export interface PourCardChecklistDefinition {
  key: string;
  stage: 'stage1' | 'concreting';
  description: string;
}

export const POUR_CARD_STAGE1_ITEMS: readonly PourCardChecklistDefinition[] = [
  { key: 'pc_foundation_sizes', stage: 'stage1', description: 'Confirm foundation sizes' },
  {
    key: 'pc_rebar_cert',
    stage: 'stage1',
    description: 'Check re-bar certification and re-bar test reports',
  },
  {
    key: 'pc_aggregate_clean',
    stage: 'stage1',
    description: 'Confirm aggregate free from organic impurities',
  },
  {
    key: 'pc_lean_concrete',
    stage: 'stage1',
    description:
      'Confirm thickness of Lean/Blinding Concrete and indicate concrete strength required as per tower foundation design drawing',
  },
  {
    key: 'pc_rebar_installed',
    stage: 'stage1',
    description: 'Confirm Re-bar installed as per tower foundation design drawing',
  },
  {
    key: 'pc_cement_make',
    stage: 'stage1',
    description: 'Cement-Make / Grade / Date of manufacturing',
  },
  {
    key: 'pc_column_alignment',
    stage: 'stage1',
    description: 'Check alignment of columns as per drawing',
  },
  {
    key: 'pc_shuttering',
    stage: 'stage1',
    description: 'Check shuttering/formworks placement.',
  },
] as const;

export const POUR_CARD_CONCRETING_ITEMS: readonly PourCardChecklistDefinition[] = [
  { key: 'pc_clean_water', stage: 'concreting', description: 'Clean water used for concrete' },
  {
    key: 'pc_mix_proportion',
    stage: 'concreting',
    description: 'Confirm mix proportion (mention grade)',
  },
  {
    key: 'pc_water_cement_ratio',
    stage: 'concreting',
    description: 'Confirm water/cement ratio',
  },
  {
    key: 'pc_admixtures',
    stage: 'concreting',
    description: 'Confirm admixtures/accelerator & curing time',
  },
  {
    key: 'pc_slump_test',
    stage: 'concreting',
    description: 'Slump Test completed (photo required)',
  },
  {
    key: 'pc_cement_bags',
    stage: 'concreting',
    description: 'Cement used (no.of bags)',
  },
  { key: 'pc_vibrator', stage: 'concreting', description: 'Vibrator used.' },
  {
    key: 'pc_cylinders',
    stage: 'concreting',
    description: 'Concrete cube/cylinder for test. 3 x each footing for 7,14 & 28 days',
  },
  {
    key: 'pc_concrete_strength',
    stage: 'concreting',
    description: 'Indicate Concrete Strength use per tower foundation design drawing',
  },
  {
    key: 'pc_safety_procedures',
    stage: 'concreting',
    description: 'All safety procedures are followed',
  },
] as const;

export const ALL_POUR_CARD_ITEMS: readonly PourCardChecklistDefinition[] = [
  ...POUR_CARD_STAGE1_ITEMS,
  ...POUR_CARD_CONCRETING_ITEMS,
];

export interface RebarPhotoSlotDefinition {
  key: RebarWorkControlPhotoSlotKey;
  label: string;
  page: 1 | 2;
}

export const REBAR_WORK_CONTROL_PHOTO_SLOTS: readonly RebarPhotoSlotDefinition[] = [
  { key: 'reinfSetting1', label: 'Reinforcement Setting (Foundation )', page: 1 },
  { key: 'reinfSetting2', label: 'Reinforcement Setting (Foundation )', page: 1 },
  { key: 'formworkSetting', label: 'Formwork Setting', page: 2 },
  {
    key: 'foundationStraightness',
    label: 'Straightness of the foundation',
    page: 2,
  },
  { key: 'concreteCover1', label: 'Concrete Cover Foundation', page: 2 },
  { key: 'concreteCover2', label: 'Concrete Cover Foundation', page: 2 },
  { key: 'anchorSetting1', label: 'Setting of Anchor Bolts/Rod', page: 2 },
  { key: 'anchorSetting2', label: 'Setting of Anchor Bolts/Rod', page: 2 },
] as const;

export interface ResolvedDsrActivityRow {
  rowNumber: number;
  activity: string;
  planDate: string;
  actualDate: string;
  percentageComplete: string;
  delay: string;
}

export interface ResolvedDailySiteReportModel {
  projectName: string;
  siteAddress: string;
  latitude: string;
  longitude: string;
  date: string;
  weather: string;
  siteType: string;
  towerType: string;
  towerHeight: string;
  activities: ResolvedDsrActivityRow[];
  photos: Array<DailyLogDocumentationItem | null>;
  hsseRows: Array<DsrHsseDefinition & Required<DsrHsseCheckItemEntry>>;
  comments: string;
  preparedByName: string;
  preparedByPosition: string;
  preparedByMobile: string;
  preparedByDate: string;
  preparedBySignatureUrl?: string;
}

function defaultPctForStatus(status: string): number {
  if (status === 'Completed') return 100;
  if (status === 'Ongoing') return 50;
  return 0;
}

export function resolveDailySiteReportModel(
  project: MastProjectState,
  log: DailyActivityLogEntry
): ResolvedDailySiteReportModel {
  const rd = project.reportDetails;
  const dsr = log.dsrData;
  const rawActivities = getDailyLogActivityRows(log);

  const activities: ResolvedDsrActivityRow[] = Array.from(
    { length: 25 },
    (_, idx) => {
      const row = rawActivities[idx];
      if (!row) {
        return {
          rowNumber: idx + 1,
          activity: '',
          planDate: '',
          actualDate: '',
          percentageComplete: '',
          delay: '0',
        };
      }
      const pct =
        typeof row.pctComplete === 'number' && Number.isFinite(row.pctComplete)
          ? Math.max(0, Math.min(100, row.pctComplete))
          : defaultPctForStatus(row.status);
      const delay =
        typeof row.delayDays === 'number' && Number.isFinite(row.delayDays)
          ? Math.max(0, row.delayDays)
          : 0;
      const prefix = row.foundationId?.trim() ? `[${row.foundationId.trim()}] ` : '';
      return {
        rowNumber: idx + 1,
        activity: `${prefix}${row.description}`.trim(),
        planDate: row.planDate?.trim() || '',
        actualDate: row.actualDate?.trim() || log.date || '',
        percentageComplete: `${pct}%`,
        delay: String(delay),
      };
    }
  );

  const allPhotos = (log.documentationItems ?? []).filter(
    (d) =>
      resolveDailyDocumentationScope(d) !== 'weekly_only' &&
      Boolean(d.photoDataUrl)
  );
  const selectedPhotos =
    dsr?.selectedPhotoIds && dsr.selectedPhotoIds.length > 0
      ? dsr.selectedPhotoIds
          .map((id) => allPhotos.find((p) => p.id === id))
          .filter((p): p is DailyLogDocumentationItem => Boolean(p))
      : allPhotos;
  const photos: Array<DailyLogDocumentationItem | null> = Array.from(
    { length: 6 },
    (_, idx) => selectedPhotos[idx] ?? null
  );

  const hsseMap = dsr?.hsseItems ?? {};
  const hsseRows = DSR_HSSE_ITEMS.map((def) => {
    const saved = hsseMap[def.key];
    return {
      ...def,
      status: (saved?.status ?? '') as 'OK' | 'Not OK' | '',
      remark: saved?.remark ?? '',
    };
  });

  const commentFallbackParts = [
    dsr?.comments?.trim(),
    !dsr?.comments?.trim() ? log.issuesOrDelays?.trim() : '',
    !dsr?.comments?.trim() && (log.delayItems?.length ?? 0) > 0
      ? log.delayItems!.map((d) => d.description).filter(Boolean).join('; ')
      : '',
  ].filter(Boolean);

  return {
    projectName:
      log.projectName?.trim() ||
      rd?.projectName?.trim() ||
      project.projectName ||
      '',
    siteAddress:
      log.location?.trim() ||
      rd?.projectLocation?.trim() ||
      project.location ||
      '',
    latitude: dsr?.latitude?.trim() || rd?.latitude?.trim() || '',
    longitude: dsr?.longitude?.trim() || rd?.longitude?.trim() || '',
    date: log.date,
    weather: log.weather,
    siteType: dsr?.siteType?.trim() || rd?.siteType?.trim() || 'Greenfield',
    towerType:
      dsr?.towerType?.trim() ||
      rd?.towerType?.trim() ||
      (project.towerHeightM ? `${project.towerHeightM}m Guyed Mast` : ''),
    towerHeight:
      dsr?.towerHeight?.trim() ||
      rd?.towerHeight?.trim() ||
      (project.towerHeightM ? `${project.towerHeightM} m` : ''),
    activities,
    photos,
    hsseRows,
    comments: commentFallbackParts[0] ?? '',
    preparedByName:
      log.preparedBy?.trim() ||
      rd?.preparedBy?.trim() ||
      project.preparedBy ||
      '',
    preparedByPosition:
      dsr?.preparedPosition?.trim() ||
      rd?.preparedTitle?.trim() ||
      'Project Engineer',
    preparedByMobile: dsr?.preparedMobile?.trim() || rd?.preparedMobile?.trim() || '',
    preparedByDate: log.date,
    preparedBySignatureUrl: rd?.preparedSignatureUrl?.trim() || undefined,
  };
}

export function mergeRepresentativeSignoff(
  perRecord: ClientRepresentativeSignoff | undefined,
  fallbackName?: string,
  fallbackPosition?: string,
  fallbackSig?: string,
  fallbackDate?: string
): Required<ClientRepresentativeSignoff> {
  return {
    name: perRecord?.name?.trim() ?? fallbackName?.trim() ?? '',
    position: perRecord?.position?.trim() ?? fallbackPosition?.trim() ?? '',
    signatureUrl: perRecord?.signatureUrl?.trim() ?? fallbackSig?.trim() ?? '',
    date: perRecord?.date?.trim() ?? fallbackDate?.trim() ?? '',
  };
}

export interface ResolvedFoundationPourCardModel {
  projectName: string;
  region: string;
  siteAddress: string;
  contractor: string;
  towerType: string;
  date: string;
  latitude: string;
  longitude: string;
  stage1Items: Array<PourCardChecklistDefinition & PourCardChecklistItemEntry>;
  concretingItems: Array<PourCardChecklistDefinition & PourCardChecklistItemEntry>;
  slumpPhotoDataUrl?: string;
  slumpPhotoName?: string;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
  verifiedBy: Required<ClientRepresentativeSignoff>;
}

export function resolveFoundationPourCardModel(
  project: MastProjectState,
  foundation: FoundationRecord
): ResolvedFoundationPourCardModel {
  const rd = project.reportDetails;
  const pc: FoundationPourCardData = foundation.pourCard ?? {};
  const spec = resolveFoundationSpec(foundation.type, foundation.customSpecs);
  const itemsMap = pc.items ?? {};
  const date =
    pc.date?.trim() ||
    foundation.pourDate?.trim() ||
    foundation.inspectionMeta?.inspectionDate?.trim() ||
    project.lastUpdated ||
    '';

  const mapItem = (def: PourCardChecklistDefinition) => {
    const entry = itemsMap[def.key] ?? {};
    let correctiveAction = entry.correctiveAction ?? '';
    if (!correctiveAction && def.key === 'pc_cement_bags') {
      const bags =
        foundation.actualCementBagsUsed > 0
          ? foundation.actualCementBagsUsed
          : spec.cementBags;
      if (bags > 0 && entry.status === 'OK') {
        correctiveAction = `${bags} bags`;
      }
    }
    return {
      ...def,
      status: (entry.status ?? '') as 'OK' | 'NOK' | '',
      correctiveAction,
      dateCleared: entry.dateCleared ?? '',
      clearedSignatureUrl: entry.clearedSignatureUrl,
    };
  };

  return {
    projectName:
      pc.projectName?.trim() || rd?.projectName?.trim() || project.projectName || '',
    region: pc.region?.trim() || rd?.region?.trim() || '',
    siteAddress:
      pc.siteAddress?.trim() ||
      rd?.projectLocation?.trim() ||
      project.location ||
      '',
    contractor:
      pc.contractor?.trim() || rd?.contractor?.trim() || project.contractor || '',
    towerType:
      pc.towerType?.trim() ||
      rd?.towerType?.trim() ||
      (project.towerHeightM ? `${project.towerHeightM}m Guyed Mast` : ''),
    date,
    latitude: pc.latitude?.trim() || rd?.latitude?.trim() || '',
    longitude: pc.longitude?.trim() || rd?.longitude?.trim() || '',
    stage1Items: POUR_CARD_STAGE1_ITEMS.map(mapItem),
    concretingItems: POUR_CARD_CONCRETING_ITEMS.map(mapItem),
    slumpPhotoDataUrl: pc.slumpPhotoDataUrl,
    slumpPhotoName: pc.slumpPhotoName,
    submittedBy: mergeRepresentativeSignoff(
      pc.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      date
    ),
    checkedBy: mergeRepresentativeSignoff(
      pc.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
    verifiedBy: mergeRepresentativeSignoff(
      pc.verifiedBy,
      rd?.pgpcRep || rd?.approvedBy,
      rd?.pgpcPosition || rd?.approvedTitle,
      rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl,
      ''
    ),
  };
}

export interface ResolvedRebarWorkControlModel {
  date: string;
  structure: string;
  lineAndGrade: string;
  excavationDepth: string;
  grade: string;
  tieWire: string;
  diameter: { topBar: string; bottomBar: string; stirrups: string };
  installation: { topBar: string; bottomBar: string; stirrups: string };
  quantity: { topBar: string; bottomBar: string; stirrups: string };
  spacing: { topBar: string; bottomBar: string; stirrups: string };
  chairBar: string;
  formWorks: string;
  anchorBolt: string;
  settingPlate: string;
  remarks: string;
  comments: string;
  photos: Record<RebarWorkControlPhotoSlotKey, RebarPhotoSlotEntry>;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
  verifiedBy: Required<ClientRepresentativeSignoff>;
}

export function resolveFoundationRebarWorkControlModel(
  project: MastProjectState,
  foundation: FoundationRecord
): ResolvedRebarWorkControlModel {
  const rd = project.reportDetails;
  const rw: FoundationRebarWorkControlData = foundation.rebarWorkControl ?? {};
  const spec = resolveFoundationSpec(foundation.type, foundation.customSpecs);
  const specTitle = FOUNDATION_SPECS[foundation.type]?.label || '';
  const date =
    rw.date?.trim() ||
    foundation.inspectionMeta?.inspectionDate?.trim() ||
    project.lastUpdated ||
    '';

  const defaultDepth =
    foundation.customSpecs?.excavationDepth?.trim() ||
    `${spec.totalExcavationDepthM.toFixed(2)} m`;
  const defaultTopBottomDiameter = 'Ø20 mm';

  const photos = {} as Record<RebarWorkControlPhotoSlotKey, RebarPhotoSlotEntry>;
  for (const slot of REBAR_WORK_CONTROL_PHOTO_SLOTS) {
    photos[slot.key] = rw.photos?.[slot.key] ?? {};
  }

  return {
    date,
    structure:
      rw.structure?.trim() ||
      (specTitle ? `${foundation.id} (${specTitle})` : foundation.id),
    lineAndGrade: rw.lineAndGrade?.trim() || 'Checked / Aligned',
    excavationDepth: rw.excavationDepth?.trim() || defaultDepth,
    grade: rw.grade?.trim() || 'Grade 40 / 60 (ASTM A615)',
    tieWire: rw.tieWire?.trim() || '#16 GI Tie Wire',
    diameter: {
      topBar: rw.diameter?.topBar?.trim() || defaultTopBottomDiameter,
      bottomBar: rw.diameter?.bottomBar?.trim() || defaultTopBottomDiameter,
      stirrups: rw.diameter?.stirrups?.trim() || 'Ø12 / Ø20 mm Chair',
    },
    installation: {
      topBar: rw.installation?.topBar?.trim() || '',
      bottomBar: rw.installation?.bottomBar?.trim() || '',
      stirrups: rw.installation?.stirrups?.trim() || '',
    },
    quantity: {
      topBar: rw.quantity?.topBar?.trim() || `${spec.rebarM02Count} pcs`,
      bottomBar: rw.quantity?.bottomBar?.trim() || `${spec.rebarM02Count} pcs`,
      stirrups: rw.quantity?.stirrups?.trim() || `${spec.rebarM26Count} pcs`,
    },
    spacing: {
      topBar: rw.spacing?.topBar?.trim() || '200 mm O.C.',
      bottomBar: rw.spacing?.bottomBar?.trim() || '200 mm O.C.',
      stirrups: rw.spacing?.stirrups?.trim() || 'As per plan',
    },
    chairBar: rw.chairBar?.trim() || '',
    formWorks: rw.formWorks?.trim() || '',
    anchorBolt: rw.anchorBolt?.trim() || '',
    settingPlate: rw.settingPlate?.trim() || '',
    remarks: rw.remarks?.trim() || foundation.notes?.trim() || '',
    comments:
      rw.comments?.trim() ||
      foundation.inspectionMeta?.generalNotes?.trim() ||
      '',
    photos,
    submittedBy: mergeRepresentativeSignoff(
      rw.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      date
    ),
    checkedBy: mergeRepresentativeSignoff(
      rw.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
    verifiedBy: mergeRepresentativeSignoff(
      rw.verifiedBy,
      rd?.pgpcRep || rd?.approvedBy,
      rd?.pgpcPosition || rd?.approvedTitle,
      rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl,
      ''
    ),
  };
}
