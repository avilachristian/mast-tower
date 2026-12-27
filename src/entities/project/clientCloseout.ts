import { mergeRepresentativeSignoff } from './clientTemplates';
import type {
  CertificatePhotoKey,
  ClientCloseoutReportsData,
  ClientRepresentativeSignoff,
  CompletionAnnexPhotoKey,
  CompletionChecklistEntry,
  MastProjectState,
  PatOutcome,
  PunchlistPhotoItem,
  RebarPhotoSlotEntry,
  SelfCheckStageKey,
} from './types';

export interface SelfCheckStageDef {
  key: SelfCheckStageKey;
  heading: string;
  criteriaLines: readonly string[];
  defaultSecondRepLabel: string;
}

export const SELF_CHECK_STAGES: readonly SelfCheckStageDef[] = [
  {
    key: '1.0',
    heading: '1.0 Excavation Works',
    criteriaLines: [
      'Excavation work follows the approved plans, engineering specifications, and safety standards before concrete or footing works begin.',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.1',
    heading: '1.1 Lean Concrete',
    criteriaLines: [
      'Material and required specifications in accordance with DDD;',
      'Witnessed by auditor or guaranteed by contractor.',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.2',
    heading: '1.2 Rebar Works',
    criteriaLines: [
      'Number & space, material and other configuration in accordance with DDD;',
      'Witnessed by auditor or guaranteed by contractor.',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.3',
    heading: '1.3 Setting of Anchorbolts/Anchor Rod',
    criteriaLines: [
      'Material, Length and diameter in accordance with DDD',
      'All nuts are properly fastened.',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.4',
    heading: '1.4 Foundation Concrete Pouring',
    criteriaLines: [
      'To check the following items completed in accordance with DDD.',
      'Dimension of footing and number of rebar',
      'Concrete strength (Test before tower installation)',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.5',
    heading: '1.5 Concrete Curing',
    criteriaLines: [
      'Concrete is properly kept moist, protected, and maintained for the required time so it reaches its intended strength and durability.',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
  {
    key: '1.6',
    heading: '1.6 Backfill Soil Compaction',
    criteriaLines: [
      'Compacted at least each 300mm.',
      'Satisfied the solid ratio in accordance with applicable standard',
    ],
    defaultSecondRepLabel: 'GEDI - REPRESENTATIVE',
  },
] as const;

export interface CompletionReportItemDef {
  key: string;
  number: number;
  description: string;
}

export const COMPLETION_REPORT_ITEMS: readonly CompletionReportItemDef[] = [
  { key: 'ddd_drawings', number: 1, description: 'Detailed DDD Design Drawings' },
  { key: 'rebar_mill_cert', number: 2, description: 'Rebar Mill certificate' },
  {
    key: 'cement_mfg_cert',
    number: 3,
    description: "Cement manufacturer's certificate (if any)",
  },
  { key: 'rebar_test_report', number: 4, description: 'Rebar Test Report' },
  { key: 'concrete_test_report', number: 5, description: 'Concrete Test Report' },
] as const;

export interface CompletionAnnexSlotDef {
  key: CompletionAnnexPhotoKey;
  label: string;
}

export const COMPLETION_ANNEX_SLOTS: readonly CompletionAnnexSlotDef[] = [
  { key: 'excavation', label: '01.Excavation' },
  { key: 'rebarWork', label: '02.Rebar Work' },
  { key: 'anchorBolts', label: '03.Setting of Anchor Bolts/Rod' },
  { key: 'concretePouring', label: '04.Concrete Pouring' },
  { key: 'concreteCuring', label: '05.Concrete Curing' },
  { key: 'compressiveTest', label: '06.Concrete compressive test' },
  { key: 'towerErection', label: '07.Tower Erection' },
  { key: 'siteClearing', label: '08.Site Clearing' },
] as const;

export interface CertificatePhotoSlotDef {
  key: CertificatePhotoKey;
  defaultLabel: string;
}

export const CERTIFICATE_PHOTO_SLOTS: readonly CertificatePhotoSlotDef[] = [
  { key: 'legA', defaultLabel: 'Site (Guyed Leg A View)' },
  { key: 'legB', defaultLabel: 'Site (Guyed Leg B View)' },
  { key: 'legC', defaultLabel: 'Site (Guyed Leg C View)' },
  { key: 'wholeView', defaultLabel: 'Site (Whole View)' },
] as const;

export function ensureClientCloseoutData(
  raw?: ClientCloseoutReportsData
): ClientCloseoutReportsData {
  return raw ?? {};
}

function resolveDefaultTowerType(project: MastProjectState): string {
  const rd = project.reportDetails;
  if (rd?.towerType?.trim()) return rd.towerType.trim();
  if (project.projectType === 'lidar') return 'PV LiDAR Station (2.8m Pole)';
  return project.towerHeightM ? `${project.towerHeightM}m Guyed Mast` : '';
}

function resolveDefaultTowerHeight(project: MastProjectState): string {
  const rd = project.reportDetails;
  if (rd?.towerHeight?.trim()) return rd.towerHeight.trim();
  if (project.projectType === 'lidar') return '2.8 m';
  return project.towerHeightM ? `${project.towerHeightM} m` : '';
}

export interface ResolvedSelfCheckStageModel extends SelfCheckStageDef {
  photos: Array<RebarPhotoSlotEntry | null>;
  secondRepLabel: string;
  subcon: Required<ClientRepresentativeSignoff>;
  gedi: Required<ClientRepresentativeSignoff>;
}

export interface ResolvedSelfCheckReportModel {
  projectName: string;
  region: string;
  siteAddress: string;
  towerType: string;
  stages: ResolvedSelfCheckStageModel[];
}

export function resolveSelfCheckReportModel(
  project: MastProjectState
): ResolvedSelfCheckReportModel {
  const rd = project.reportDetails;
  const sc = project.clientCloseout?.selfCheck;
  const projectName = rd?.projectName?.trim() || project.projectName || '';
  const region = sc?.region?.trim() || rd?.region?.trim() || '';
  const siteAddress =
    sc?.siteAddress?.trim() || rd?.projectLocation?.trim() || project.location || '';
  const towerType = sc?.towerType?.trim() || resolveDefaultTowerType(project);

  const stages = SELF_CHECK_STAGES.map((def) => {
    const saved = sc?.stages?.[def.key];
    const photos: Array<RebarPhotoSlotEntry | null> = Array.from(
      { length: 6 },
      (_, idx) => {
        const entry = saved?.photos?.[idx];
        return entry?.photoDataUrl ? entry : null;
      }
    );
    return {
      ...def,
      photos,
      secondRepLabel: saved?.secondRepLabel?.trim() || def.defaultSecondRepLabel,
      subcon: mergeRepresentativeSignoff(
        saved?.subcon,
        rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
        rd?.subContractorPosition || rd?.preparedTitle,
        rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
        ''
      ),
      gedi: mergeRepresentativeSignoff(
        saved?.gedi,
        rd?.gediRep || rd?.checkedBy,
        rd?.gediPosition || rd?.checkedTitle,
        rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
        ''
      ),
    };
  });

  return { projectName, region, siteAddress, towerType, stages };
}

export interface ResolvedPunchlistReportModel {
  projectName: string;
  region: string;
  siteAddress: string;
  latitude: string;
  longitude: string;
  items: PunchlistPhotoItem[];
  pages: Array<Array<PunchlistPhotoItem | null>>;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
  verifiedBy: Required<ClientRepresentativeSignoff>;
}

export function resolvePunchlistReportModel(
  project: MastProjectState
): ResolvedPunchlistReportModel {
  const rd = project.reportDetails;
  const pl = project.clientCloseout?.punchlist;
  const items = pl?.items ?? [];

  const pageCount = Math.max(1, Math.ceil(items.length / 4));
  const pages: Array<Array<PunchlistPhotoItem | null>> = [];
  for (let p = 0; p < pageCount; p += 1) {
    const chunk: Array<PunchlistPhotoItem | null> = [];
    for (let slot = 0; slot < 4; slot += 1) {
      chunk.push(items[p * 4 + slot] ?? null);
    }
    pages.push(chunk);
  }

  return {
    projectName: rd?.projectName?.trim() || project.projectName || '',
    region: pl?.region?.trim() || rd?.region?.trim() || '',
    siteAddress:
      pl?.siteAddress?.trim() || rd?.projectLocation?.trim() || project.location || '',
    latitude: pl?.latitude?.trim() || rd?.latitude?.trim() || '',
    longitude: pl?.longitude?.trim() || rd?.longitude?.trim() || '',
    items,
    pages,
    submittedBy: mergeRepresentativeSignoff(
      pl?.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      ''
    ),
    checkedBy: mergeRepresentativeSignoff(
      pl?.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
    verifiedBy: mergeRepresentativeSignoff(
      pl?.verifiedBy,
      rd?.pgpcRep || rd?.approvedBy,
      rd?.pgpcPosition || rd?.approvedTitle,
      rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl,
      ''
    ),
  };
}

export interface ResolvedCompletionReportModel {
  projectName: string;
  region: string;
  date: string;
  items: Array<CompletionReportItemDef & Required<CompletionChecklistEntry>>;
  issueRecords: string;
  annexPhotos: Array<CompletionAnnexSlotDef & { entry?: RebarPhotoSlotEntry }>;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
  verifiedBy: Required<ClientRepresentativeSignoff>;
}

export function resolveCompletionReportModel(
  project: MastProjectState
): ResolvedCompletionReportModel {
  const rd = project.reportDetails;
  const cr = project.clientCloseout?.completionReport;
  const date = cr?.date?.trim() || rd?.reportDate?.trim() || project.lastUpdated || '';

  return {
    projectName: cr?.projectName?.trim() || rd?.projectName?.trim() || project.projectName || '',
    region: cr?.region?.trim() || rd?.region?.trim() || '',
    date,
    items: COMPLETION_REPORT_ITEMS.map((def) => {
      const saved = cr?.items?.[def.key];
      return {
        ...def,
        status: saved?.status ?? '',
        remark: saved?.remark ?? '',
      };
    }),
    issueRecords: cr?.issueRecords ?? '',
    annexPhotos: COMPLETION_ANNEX_SLOTS.map((slot) => ({
      ...slot,
      entry: cr?.annexPhotos?.[slot.key],
    })),
    submittedBy: mergeRepresentativeSignoff(
      cr?.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      date
    ),
    checkedBy: mergeRepresentativeSignoff(
      cr?.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
    verifiedBy: mergeRepresentativeSignoff(
      cr?.verifiedBy,
      rd?.pgpcRep || rd?.approvedBy,
      rd?.pgpcPosition || rd?.approvedTitle,
      rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl,
      ''
    ),
  };
}

export interface ResolvedCompletionCertificateModel {
  projectName: string;
  towerType: string;
  towerHeight: string;
  dateIssued: string;
  latitude: string;
  longitude: string;
  photos: Array<{
    key: CertificatePhotoKey;
    label: string;
    entry?: RebarPhotoSlotEntry;
  }>;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
}

export function resolveCompletionCertificateModel(
  project: MastProjectState
): ResolvedCompletionCertificateModel {
  const rd = project.reportDetails;
  const cert = project.clientCloseout?.completionCertificate;
  const dateIssued =
    cert?.dateIssued?.trim() || rd?.reportDate?.trim() || project.lastUpdated || '';

  return {
    projectName:
      cert?.projectName?.trim() || rd?.projectName?.trim() || project.projectName || '',
    towerType: cert?.towerType?.trim() || resolveDefaultTowerType(project),
    towerHeight: cert?.towerHeight?.trim() || resolveDefaultTowerHeight(project),
    dateIssued,
    latitude: cert?.latitude?.trim() || rd?.latitude?.trim() || '',
    longitude: cert?.longitude?.trim() || rd?.longitude?.trim() || '',
    photos: CERTIFICATE_PHOTO_SLOTS.map((slot) => ({
      key: slot.key,
      label: cert?.photoLabels?.[slot.key]?.trim() || slot.defaultLabel,
      entry: cert?.photos?.[slot.key],
    })),
    submittedBy: mergeRepresentativeSignoff(
      cert?.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      dateIssued
    ),
    checkedBy: mergeRepresentativeSignoff(
      cert?.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
  };
}

export interface ResolvedPatReportModel {
  projectName: string;
  siteAddress: string;
  patDate: string;
  workDescription: string;
  outcome: PatOutcome;
  punchListPages: string;
  deficiencyListPages: string;
  submittedBy: Required<ClientRepresentativeSignoff>;
  checkedBy: Required<ClientRepresentativeSignoff>;
  verifiedBy: Required<ClientRepresentativeSignoff>;
}

export function resolvePatReportModel(
  project: MastProjectState
): ResolvedPatReportModel {
  const rd = project.reportDetails;
  const pat = project.clientCloseout?.pat;
  const punchlistItemCount = project.clientCloseout?.punchlist?.items?.length ?? 0;
  const suggestedPunchPages =
    punchlistItemCount > 0 ? String(Math.ceil(punchlistItemCount / 4)) : '';
  const patDate =
    pat?.patDate?.trim() || rd?.reportDate?.trim() || project.lastUpdated || '';

  return {
    projectName:
      pat?.projectName?.trim() || rd?.projectName?.trim() || project.projectName || '',
    siteAddress:
      pat?.siteAddress?.trim() || rd?.projectLocation?.trim() || project.location || '',
    patDate,
    workDescription: pat?.workDescription?.trim() || '',
    outcome: pat?.outcome ?? '',
    punchListPages: pat?.punchListPages?.trim() || (pat?.outcome === 'accepted_with_punchlist' ? suggestedPunchPages : ''),
    deficiencyListPages: pat?.deficiencyListPages?.trim() || '',
    submittedBy: mergeRepresentativeSignoff(
      pat?.submittedBy,
      rd?.subContractorRep || rd?.preparedBy || project.preparedBy,
      rd?.subContractorPosition || rd?.preparedTitle,
      rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl,
      patDate
    ),
    checkedBy: mergeRepresentativeSignoff(
      pat?.checkedBy,
      rd?.gediRep || rd?.checkedBy,
      rd?.gediPosition || rd?.checkedTitle,
      rd?.gediSignatureUrl || rd?.checkedSignatureUrl,
      ''
    ),
    verifiedBy: mergeRepresentativeSignoff(
      pat?.verifiedBy,
      rd?.pgpcRep || rd?.approvedBy,
      rd?.pgpcPosition || rd?.approvedTitle,
      rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl,
      ''
    ),
  };
}

export function computeClientCloseoutStats(project: MastProjectState) {
  const sc = resolveSelfCheckReportModel(project);
  const selfCheckPhotos = sc.stages.reduce(
    (sum, s) => sum + s.photos.filter(Boolean).length,
    0
  );
  const punchlistItems = project.clientCloseout?.punchlist?.items?.length ?? 0;
  const cr = resolveCompletionReportModel(project);
  const completionDone = cr.items.filter((i) => i.status === 'done').length;
  const completionPhotos = cr.annexPhotos.filter((a) => Boolean(a.entry?.photoDataUrl)).length;
  const cert = resolveCompletionCertificateModel(project);
  const certPhotos = cert.photos.filter((p) => Boolean(p.entry?.photoDataUrl)).length;
  const patOutcome = project.clientCloseout?.pat?.outcome ?? '';

  return {
    selfCheckPhotos,
    selfCheckCapacity: SELF_CHECK_STAGES.length * 6,
    punchlistItems,
    completionDone,
    completionTotal: COMPLETION_REPORT_ITEMS.length,
    completionPhotos,
    certPhotos,
    patOutcome,
  };
}
