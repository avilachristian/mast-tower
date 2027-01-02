export type ProjectType =
  | 'foundation'
  | 'vertical_mast'
  | 'lidar'
  | 'general_construction'
  | 'safety_officer'
  | 'site_survey';

export type ProjectModuleKey =
  | 'project_status'
  | 'work_packages'
  | 'gantt_schedule'
  | 'qa_inspection'
  | 'inventory_materials'
  | 'hauling'
  | 'daily_logs'
  | 'manpower'
  | 'safety_osh'
  | 'site_survey'
  | 'files'
  | 'reports_hub';

export type ConstructionStarterTemplate = 'building' | 'custom';

export type ScopePackId =
  | 'building_core'
  | 'drainage_stormwater'
  | 'road_access_paving'
  | 'earthworks_site_prep'
  | 'mep_utilities';

export type WorkPackageStatus =
  | 'not_started'
  | 'mobilization_prep'
  | 'in_progress'
  | 'inspection_pending'
  | 'punchlist_rectification'
  | 'completed';

export interface WorkPackageChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ConstructionWorkPackage {
  id: string;
  code: string;
  name: string;
  zoneOrLocation: string;
  scopePackTag: string;
  unit: string;
  plannedQty: number;
  completedQty: number;
  progressMode: 'status' | 'quantity';
  weightPct: number;
  status: WorkPackageStatus;
  checklist: WorkPackageChecklistItem[];
  startDate?: string;
  targetDate?: string;
  completedDate?: string;
  dependsOn?: string[];
  notes: string;
  photos?: WeeklyReportDocumentationItem[];
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
}

export interface GeneralConstructionState {
  template: ConstructionStarterTemplate;
  scopeSummary?: string;
  appliedScopePacks: string[];
  workPackages: ConstructionWorkPackage[];
  defaultMaterials?: Array<{ name: string; unit: string }>;
}

export type FoundationType = 'principal' | 'anchor_a' | 'anchor_b' | 'anchor_c';

export type SectorId = 'CENTER' | 'I' | 'II' | 'III';

export type FoundationStatus =
  | 'not_started'
  | 'excavated'
  | 'excavation_inspected'
  | 'lean_concrete'
  | 'rebar_and_anchor'
  | 'formwork'
  | 'concreted'
  | 'curing'
  | 'completed';

export interface FoundationStageChecklist {
  excavationVerified: boolean;
  excavationInspectionDone?: boolean;
  leanConcretePoured: boolean;
  rebarCageInstalled: boolean;
  anchorHardwareAligned: boolean;
  formworkBraced: boolean;
  concretePoured: boolean;
  curingStarted?: boolean;
  curingAndBackfillDone: boolean;
}

export interface FoundationSpec {
  type: FoundationType;
  label: string;
  lengthM: number;
  widthM: number;
  thicknessM: number;
  overburdenDepthM: number; // soil depth above concrete top
  leanThicknessM: number;
  structuralConcreteCuM: number;
  leanConcreteCuM: number;
  cementBags: number; // incl lean + extra
  sandCuM: number;
  sandBags: number;
  gravelCuM: number;
  gravelBags: number;
  rebarM02Count: number;
  rebarM02CutM: number;
  rebarM26Count: number;
  rebarM26CutM: number;
  anchorSummary: string;
  guyElevationsM: number[];
}

export type BuiltInFoundationInspectionItemKey =
  | 'excavation_size_depth'
  | 'lean_concrete_50mm'
  | 'concrete_covers_50mm'
  | 'bars_spacing_200mm'
  | 'rebar_lap_length'
  | 'anchor_rod_alignment';

export type FoundationInspectionItemKey =
  | BuiltInFoundationInspectionItemKey
  | (string & {});

export type FoundationInspectionStatus =
  | 'Pending'
  | 'Passed'
  | 'For Rectification'
  | 'N/A';

export interface FoundationInspectionEntry {
  status: FoundationInspectionStatus;
  description?: string;
  planMeasurement?: string;
  actualMeasurement?: string;
  remarks: string;
  photoDataUrl?: string;
  photoName?: string;
}

export interface CustomFoundationInspectionItem {
  key: string;
  description: string;
  planMeasurement: string;
}

export interface FoundationInspectionMeta {
  inspectionDate?: string; // YYYY-MM-DD
  inspectorName?: string;
  inspectorSignatureUrl?: string;
  contractorRep?: string;
  verifiedSignatureUrl?: string;
  overallStatus?: FoundationInspectionStatus;
  generalNotes?: string;
}

export type FoundationManualMaterialKey =
  | 'cement'
  | 'sand'
  | 'gravel'
  | 'main_rebar'
  | 'chair_bar'
  | 'phenolic';

export interface FoundationManualMaterialEntry {
  onSite: number;
  remarks: string;
}

export interface FoundationCustomSpecs {
  lengthM?: number;
  widthM?: number;
  thicknessM?: number;
  overburdenDepthM?: number;
  leanThicknessM?: number;
  concreteCoverMm?: number;
  rebarM02Count?: number;
  rebarM26Count?: number;
  cementBags?: number;
  sandBags?: number;
  gravelBags?: number;
  phenolicBoards?: number;
  size?: string;
  foundationVolume?: string;
  leanConcreteVolume?: string;
  excavationDepth?: string;
  cover?: string;
  mainRebar?: string;
  chairBar?: string;
  towerAccessories?: string;
}

export interface ClientRepresentativeSignoff {
  name?: string;
  position?: string;
  signatureUrl?: string;
  date?: string;
}

export interface PourCardChecklistItemEntry {
  status?: 'OK' | 'NOK' | '';
  correctiveAction?: string;
  dateCleared?: string;
  clearedSignatureUrl?: string;
}

export interface FoundationPourCardData {
  projectName?: string;
  date?: string;
  region?: string;
  siteAddress?: string;
  contractor?: string;
  towerType?: string;
  latitude?: string;
  longitude?: string;
  items?: Record<string, PourCardChecklistItemEntry>;
  slumpPhotoDataUrl?: string;
  slumpPhotoName?: string;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
}

export interface FoundationRebarMatrixRow {
  topBar?: string;
  bottomBar?: string;
  stirrups?: string;
}

export interface RebarPhotoSlotEntry {
  photoDataUrl?: string;
  photoName?: string;
}

export type RebarWorkControlPhotoSlotKey =
  | 'reinfSetting1'
  | 'reinfSetting2'
  | 'formworkSetting'
  | 'foundationStraightness'
  | 'concreteCover1'
  | 'concreteCover2'
  | 'anchorSetting1'
  | 'anchorSetting2';

export interface FoundationRebarWorkControlData {
  date?: string;
  structure?: string;
  lineAndGrade?: string;
  excavationDepth?: string;
  grade?: string;
  tieWire?: string;
  diameter?: FoundationRebarMatrixRow;
  installation?: FoundationRebarMatrixRow;
  quantity?: FoundationRebarMatrixRow;
  spacing?: FoundationRebarMatrixRow;
  chairBar?: string;
  formWorks?: string;
  anchorBolt?: string;
  settingPlate?: string;
  remarks?: string;
  comments?: string;
  photos?: Partial<Record<RebarWorkControlPhotoSlotKey, RebarPhotoSlotEntry>>;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
}

export interface FoundationRecord {
  id: string; // e.g., 'PF-0', 'I-C1', 'I-B1', 'I-A1', 'I-B2'
  code: string;
  name: string;
  type: FoundationType;
  sector: SectorId;
  radiusM: number;
  angleDeg: number; // Plan orientation angle in degrees (0 = East, 90 = North, 270 = South)
  xM: number;
  zM: number;
  status: FoundationStatus;
  checklist: FoundationStageChecklist;
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
  manualMaterials?: Partial<
    Record<FoundationManualMaterialKey, FoundationManualMaterialEntry>
  >;
  customSpecs?: FoundationCustomSpecs;
  pourDate?: string;
  completedDate?: string;
  /** Recorded completion dates (YYYY-MM-DD) per construction checklist stage for historical diagram date tracing. */
  stageDates?: Partial<Record<keyof FoundationStageChecklist, string>>;
  actualCementBagsUsed: number;
  actualSandBagsUsed: number;
  actualGravelBagsUsed: number;
  notes: string;
  /** Client Template 2: Foundation Checklist & Pour Card (Tower Footing). */
  pourCard?: FoundationPourCardData;
  /** Client Template 3: Foundation Rebar Inspection & Anchor Rod Installation Report (Work Control Record). */
  rebarWorkControl?: FoundationRebarWorkControlData;
}

export type HaulingMaterialCategory =
  | 'cement'
  | 'sand'
  | 'gravel'
  | 'main_bar_a'
  | 'chair_bar_a'
  | 'main_bar_b'
  | 'chair_bar_b'
  | 'main_bar_c'
  | 'chair_bar_c'
  | 'rebar_20mm'
  | 'anchor_rod'
  | 'phenolic_board'
  | 'tower_section'
  | 'tower_accessory'
  | 'other';

export interface HaulingLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  haulerName: string;
  tripNumber?: number; // 1 for Trip 1, 2 for Trip 2
  tripGroupId?: string; // Groups multiple material items hauled together in one trip
  materialId?: string; // Links to CentralMaterialItem.id
  itemLabel?: string; // Display name e.g. 'Cement', 'Chair Bar A', 'Main Bar A'
  horsesUsed: number;
  tripsCount: number;
  material: HaulingMaterialCategory;
  unitLabel: string; // 'bags', 'sacks', 'pcs', 'sets', 'sec'
  quantity: number; // number of bags/sacks/pcs/sets/sec
  kgPerUnit: number; // e.g. 40 kg/bag for cement/sand/gravel sacks
  totalKg: number;
  equivalentCuM: number; // 0 for non-bulk items; quantity / 36 for sand/gravel
  effectiveCreditBlockKg?: number;
  effectiveRatePerBlockPhp?: number;
  destinationFoundationId: string; // 'STOCKPILE' or FoundationRecord.id
  weather: string;
  remarks: string;
}

export interface CentralMaterialItem {
  id: string;
  name: string;
  category: 'foundation' | 'vertical_mast' | 'lidar' | 'shared';
  unit: string; // 'bags', 'pcs', 'sec', 'sets', 'kg'
  haulingMaterialKey: HaulingMaterialCategory;
  purchaseUnit?: string; // e.g. 'cu.m' for sand & gravel
  unitsPerPurchaseUnit?: number; // e.g. 36 bags per cu.m
  defaultKgPerUnit?: number; // optional default weight hint per unit (editable per trip)
  targetQty: number; // total quantity needed on site
  stockYardTotalQty: number; // editable purchased/received quantity at stock yard
  onSiteOpeningQty?: number; // optional manual on-site opening/direct adjustment
  remarks?: string;
}

export type HaulerLedgerEntryKind = 'payout' | 'deduction';

export interface HaulerPayoutRecord {
  id: string;
  date: string; // YYYY-MM-DD
  haulerName: string;
  amountPhp: number;
  kind?: HaulerLedgerEntryKind; // defaults to 'payout' for backward compatibility
  notes?: string;
  payrollSnapshotId?: string;
}

export type ManpowerCategory = 'civil_works' | 'hauler';

export interface ManpowerMember {
  id: string;
  name: string;
  category: ManpowerCategory;
  position: WorkerRole;
  dailyRatePhp: number; // Applied for civil_works; 0 for individual haulers (₱1,100 per 120 kg)
  active: boolean;
  notes?: string;
  /** Optional assigned/custom employee ID badge number (e.g. GSL-001). */
  employeeIdNo?: string;
  /** Portrait photo URL (/api/images/... or compressed JPEG data URL) printed on ID card. */
  photoDataUrl?: string;
  /** YYYY-MM-DD issue date printed on card. */
  idIssuedDate?: string;
  /** YYYY-MM-DD validity/expiration date printed on card front/back. */
  idExpirationDate?: string;
  /** Blood type printed on card back (e.g. O+, A+). */
  bloodType?: string;
  /** Emergency contact name printed on card back. */
  emergencyContactName?: string;
  /** Emergency contact phone number printed on card back. */
  emergencyContactPhone?: string;
  /** Residential / home address printed on card back. */
  address?: string;
  /** Optional worker-specific note shown on card back. */
  customBackNotes?: string;
}

export type IdCardSizePreset =
  | 'cr80_landscape'
  | 'cr80_portrait'
  | 'badge_b8'
  | 'lanyard_70x100'
  | 'custom';

export type IdCardPrintLayout =
  | 'duplex_long_edge'
  | 'duplex_short_edge'
  | 'fold_side_by_side'
  | 'direct_card';

export interface ManpowerIdCardConfig {
  idPrefix?: string;
  companyName?: string;
  companyTagline?: string;
  companyLogoSlot?: 'left' | 'center' | 'right' | 'custom';
  customLogoUrl?: string;
  accentColor?: string;
  defaultIssuedDate?: string;
  defaultExpirationDate?: string;
  backHeaderTitle?: string;
  backBriefDetails?: string;
  backHotline?: string;
  backAuthorizedBy?: string;
  backAuthorizedTitle?: string;
  backAuthorizedSignatureUrl?: string;
  showEmergencyContact?: boolean;
  showBloodType?: boolean;
  showAddress?: boolean;
  showProjectName?: boolean;
  defaultSizePreset?: IdCardSizePreset;
  customWidthMm?: number;
  customHeightMm?: number;
  defaultPrintLayout?: IdCardPrintLayout;
  roundedCorners?: boolean;
}

export interface PublicWorkerIdVerificationDto {
  valid: boolean;
  status: 'valid' | 'expired' | 'inactive' | 'not_found';
  statusReason: string;
  employeeIdNo: string;
  name: string;
  position: WorkerRole | string;
  category: ManpowerCategory;
  active: boolean;
  issuedDate?: string;
  expirationDate?: string;
  projectName: string;
  projectLocation: string;
  companyName: string;
  companyTagline?: string;
  hasPhoto: boolean;
  photoUrl?: string;
  hasLogo: boolean;
  logoUrl?: string;
  verifiedAt: string;
}

export interface CivilWorksAttendanceRecord {
  date: string; // YYYY-MM-DD
  presentMemberIds: string[];
  dailyRatesPhp?: Record<string, number>;
  notes?: string;
}

export type PayrollPeriodType = 'daily' | 'weekly' | 'monthly' | 'overall';

export interface CivilWorksPayrollLineItem {
  memberId: string;
  name: string;
  position: WorkerRole;
  dailyRatePhp: number;
  daysPresent: number;
  datesPresent: string[];
  grossPayPhp: number;
  deductionPhp?: number;
  netPayPhp?: number;
}

export interface CivilWorksPayrollSnapshot {
  id: string;
  createdAt: string; // ISO timestamp
  periodType: PayrollPeriodType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  title: string;
  items: CivilWorksPayrollLineItem[];
  totalDaysWorked: number;
  totalAmountPhp: number;
  totalGrossPayPhp?: number;
  totalDeductionPhp?: number;
  totalNetPayPhp?: number;
  status: 'generated' | 'paid';
  paidDate?: string;
  notes?: string;
}

export interface HaulerPayrollLineItem {
  haulerName: string;
  memberId?: string;
  activeDays: number;
  tripsCompleted: number;
  hauledKg: number;
  priorExcessKg: number;
  creditsEarned: number;
  endingExcessKg: number;
  grossEarnedPhp: number;
  alreadyPaidInRangePhp: number;
  deductionPhp?: number;
  deductionNote?: string;
  payoutReleasedPhp: number;
  netBalanceAfterPhp: number;
}

export interface HaulerPayrollSnapshot {
  id: string;
  createdAt: string; // ISO timestamp
  periodType: PayrollPeriodType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  title: string;
  items: HaulerPayrollLineItem[];
  totalHauledKg: number;
  totalCredits: number;
  totalEarnedPhp: number;
  totalDeductionPhp?: number;
  totalPayoutPhp: number;
  creditBlockKg?: number;
  ratePerBlockPhp?: number;
  status: 'generated' | 'paid';
  paidDate?: string;
  notes?: string;
}

export interface HaulingRateConfig {
  creditBlockKg: number;
  ratePerBlockPhp: number;
}

export type WorkerRole =
  | 'Site Engineer'
  | 'Foreman'
  | 'Safety Officer'
  | 'First Aider'
  | 'Skilled'
  | 'Mason'
  | 'Steelman'
  | 'Carpenter'
  | 'Laborer'
  | 'Horse Hauler'
  | 'Operator';

export interface WorkerAttendanceEntry {
  role: WorkerRole;
  count: number;
  names: string;
  hours: number;
}

export type DailyLogWeather =
  | 'Sunny'
  | 'Cloudy'
  | 'Light Rain'
  | 'Heavy Rain'
  | 'Foggy / Windy';

export type DailyLogActivityStatus =
  | 'Pending'
  | 'Ongoing'
  | 'Completed'
  | 'Delayed';

export interface DailyLogActivityItem {
  id: string;
  description: string;
  foundationId?: string;
  status: DailyLogActivityStatus;
  remarks?: string;
  /** Client DSR Template: planned schedule date (YYYY-MM-DD or display text). */
  planDate?: string;
  /** Client DSR Template: actual execution date (defaults to Daily Log date). */
  actualDate?: string;
  /** Client DSR Template: 0–100 percentage complete. */
  pctComplete?: number;
  /** Client DSR Template: delay in days (defaults to 0). */
  delayDays?: number;
  /** Stable cross-link ID pairing a Daily Log activity with a Weekly Report per-day activity. */
  sharedActivityId?: string;
  /** Visibility scope: 'shared' (default, syncs both ways), 'daily_only' (excluded from Weekly), 'weekly_only' (hidden from Daily display/print). */
  shareScope?: DocumentationPhotoScope;
  /** Optional explicit activity date override (YYYY-MM-DD); falls back to parent Daily Log date. */
  date?: string;
}

export interface DsrHsseCheckItemEntry {
  status?: 'OK' | 'Not OK' | '';
  remark?: string;
}

export interface DailySiteReportData {
  siteType?: string;
  towerType?: string;
  towerHeight?: string;
  latitude?: string;
  longitude?: string;
  hsseItems?: Record<string, DsrHsseCheckItemEntry>;
  comments?: string;
  preparedMobile?: string;
  preparedPosition?: string;
  selectedPhotoIds?: string[];
}

export interface DailyLogMaterialItem {
  id: string;
  name: string;
  unit: string;
  onSiteQty: number;
  deliveredQty?: number;
  usedTodayQty: number;
  remainingQty?: number;
  remarks?: string;
}

export type DocumentationPhotoScope = 'shared' | 'daily_only' | 'weekly_only';

export interface DailyLogDocumentationItem {
  id: string;
  /** Shared identity linking this Daily Log photo with matching Weekly Report photo(s) to reuse one R2 image reference. */
  sharedPhotoId?: string;
  /** Controls visibility/sharing: 'shared' (Daily + Weekly), 'daily_only' (Daily Logs only), or 'weekly_only'. */
  shareScope?: DocumentationPhotoScope;
  /** Optional explicit logged date (YYYY-MM-DD); defaults to the parent daily log's date. */
  date?: string;
  /** Optional site/foundation location tag (shared with Weekly Report documentation). */
  location?: string;
  /** Optional Google Drive file ID when imported from Drive and cached to R2. */
  sourceDriveFileId?: string;
  photoDataUrl?: string;
  photoName?: string;
  description: string;
  remarks?: string;
}

export interface DailyLogEquipmentItem {
  id: string;
  name: string;
  qty: number;
  status: string;
  remarks?: string;
}

export interface DailyLogDelayItem {
  id: string;
  description: string;
  impact: string;
  remarks?: string;
}

export interface DailyLogVisitorItem {
  id: string;
  name: string;
  roleOrCompany: string;
  purpose: string;
  remarks?: string;
}

export interface DailyLogSafetyItem {
  id: string;
  timeOrActivity: string;
  hazardOrFinding: string;
  actionTaken: string;
  status: string;
}

export interface DailyActivityLogEntry {
  id: string;
  date: string;
  dayNumber: number;
  projectName?: string;
  location?: string;
  preparedBy?: string;
  weather: DailyLogWeather;
  weatherNotes?: string;
  activitiesSummary: string;
  activities?: DailyLogActivityItem[];
  foundationsWorked: string[]; // Foundation IDs
  workers: WorkerAttendanceEntry[];
  totalWorkers: number;
  totalManHours: number;
  materialsOnSite?: DailyLogMaterialItem[];
  cementUsedBags: number;
  sandUsedBags: number;
  gravelUsedBags: number;
  equipmentItems?: DailyLogEquipmentItem[];
  delayItems?: DailyLogDelayItem[];
  visitorItems?: DailyLogVisitorItem[];
  safetyOfficer?: string;
  safetyLogs?: DailyLogSafetyItem[];
  documentationItems?: DailyLogDocumentationItem[];
  equipmentOnSite?: string;
  safetyAndVisitors?: string;
  nextDayPlan?: string;
  issuesOrDelays: string;
  /** Client Template 1: Daily Site Report (DSR) extensions. */
  dsrData?: DailySiteReportData;
}

export type EquipmentToolCategory =
  | 'heavy_equipment'
  | 'power_tools'
  | 'hand_tools'
  | 'survey_testing'
  | 'rigging_safety'
  | 'other';

export type EquipmentToolStatus =
  | 'operational'
  | 'needs_repair'
  | 'damaged'
  | 'missing'
  | 'returned';

export interface CompanyEquipmentItem {
  id: string;
  name: string;
  category: EquipmentToolCategory;
  serialNo?: string;
  unit: string;
  quantity: number;
  status: EquipmentToolStatus;
  location?: string;
  custodian?: string;
  lastCheckedDate?: string;
  remarks?: string;
  updatedAt: string;
}

export type ProjectFileCategory =
  | 'plans'
  | 'reports'
  | 'references'
  | 'permits'
  | 'site_images'
  | 'other';

export type ProjectFileSource = 'google_drive_upload' | 'google_drive_link';

export interface ProjectFileItem {
  id: string;
  name: string;
  category: ProjectFileCategory;
  source: ProjectFileSource;
  driveFileId?: string;
  driveFolderId?: string;
  webViewLink: string;
  previewUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedBy?: string;
  uploadedAt: string;
  takenAt?: string;
  notes?: string;
}

export interface SiteEquipmentItem {
  id: string;
  category: 'Tools & Equipment' | 'PPE' | 'Barracks & Warehouse' | 'Consumables';
  name: string;
  unit: string;
  requiredQty: number | null;
  onHandQty: number;
  deliveredQty: number;
  remarks: string;
}

export interface ReportLogoItem {
  dataUrl: string;
  caption?: string;
}

export interface ReportDetailsSpec {
  projectName?: string;
  projectLocation?: string;
  clientName?: string;
  contractor?: string;
  documentTitle?: string;
  referenceNo?: string;
  revision?: string;
  reportDate?: string;
  preparedBy?: string;
  preparedTitle?: string;
  preparedSignatureUrl?: string;
  checkedBy?: string;
  checkedTitle?: string;
  checkedSignatureUrl?: string;
  approvedBy?: string;
  approvedTitle?: string;
  approvedSignatureUrl?: string;
  safetyOfficerBy?: string;
  safetyOfficerSignatureUrl?: string;
  /** Shared Client Template metadata defaults (DSR & Foundation Pour Card). */
  region?: string;
  siteType?: string;
  towerType?: string;
  towerHeight?: string;
  latitude?: string;
  longitude?: string;
  preparedMobile?: string;
  subContractorRep?: string;
  subContractorPosition?: string;
  subContractorSignatureUrl?: string;
  gediRep?: string;
  gediPosition?: string;
  gediSignatureUrl?: string;
  pgpcRep?: string;
  pgpcPosition?: string;
  pgpcSignatureUrl?: string;
  logoHeightPx?: number;
  logos?: {
    left?: ReportLogoItem;
    center?: ReportLogoItem;
    right?: ReportLogoItem;
  };
  notes?: string;
}

export type TowerSectionKind =
  | 'bottom'
  | 'platform'
  | 'guy_attach'
  | 'standard'
  | 'top';

export type TowerSectionStatus =
  | 'not_started'
  | 'pre_assembled'
  | 'hoisted'
  | 'bolted_torqued'
  | 'plumbed_verified';

export interface TowerSectionChecklist {
  stagedAndVerified: boolean;
  hoistedInPosition: boolean;
  flangeBolted: boolean;
  guyPlatesOrFixturesReady: boolean;
  plumbedAndInspected: boolean;
}

export interface TowerSectionRecord {
  id: string; // 'S01' .. 'S41'
  sectionNo: number; // 1 .. 41
  label: string;
  kind: TowerSectionKind;
  elevationFromM: number;
  elevationToM: number;
  legSpec: string;
  boltSpec: string;
  guyLayerIds: string[];
  guyElevationsM: number[];
  hasPlatform?: boolean;
  hasLightningRod?: boolean;
  status: TowerSectionStatus;
  checklist: TowerSectionChecklist;
  installedDate?: string;
  verifiedDate?: string;
  /** Recorded completion dates (YYYY-MM-DD) per tower section checklist step for historical diagram date tracing. */
  stageDates?: Partial<Record<keyof TowerSectionChecklist, string>>;
  verticalityMm?: string;
  notes: string;
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
}

export type GuyLayerStatus =
  | 'not_started'
  | 'strands_pulled'
  | 'anchored'
  | 'tensioned_verified';

export interface GuySectorProgress {
  pulled: boolean;
  terminated: boolean;
  tensioned: boolean;
  pulledDate?: string;
  terminatedDate?: string;
  tensionedDate?: string;
  tensionKn?: string;
  remarks?: string;
}

export interface GuyLayerRecord {
  id: string; // 'L01' .. 'L16'
  layerNo: number; // 1 .. 16
  elevationM: number;
  sectionId: string; // 'S03' .. 'S39'
  anchorRingType: Exclude<FoundationType, 'principal'>;
  anchorRingLabel: string;
  anchorRadiusM: number; // 18 | 36 | 54 | 72
  anchorIds: Record<Exclude<SectorId, 'CENTER'>, string>;
  cableSpec: string;
  status: GuyLayerStatus;
  sectors: Record<Exclude<SectorId, 'CENTER'>, GuySectorProgress>;
  installedDate?: string;
  verifiedDate?: string;
  notes: string;
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
}

export interface VerticalMastState {
  sections: TowerSectionRecord[];
  guyLayers: GuyLayerRecord[];
  platformStatus: 'not_started' | 'installed' | 'verified';
  lightningRodStatus: 'not_started' | 'installed' | 'verified';
}

export type AnchorGuyStage =
  | 'pending'
  | 'pulled'
  | 'guy_1'
  | 'guy_2'
  | 'guy_3'
  | 'guy_4'
  | 'all_tensioned';

export interface AnchorGuyNodeState {
  stage: AnchorGuyStage;
  pulledCount: number;
  anchoredCount: number;
  tensionedCount: number;
  totalGuys: number;
  summaryLabel: string;
}

export type WeeklyReportActivityStatus = DailyLogActivityStatus;

export interface WeeklyReportActivityItem {
  id: string;
  /** Target or execution date in YYYY-MM-DD format for per-day grouping. */
  date?: string;
  location?: string;
  description: string;
  status: WeeklyReportActivityStatus;
  remarks?: string;
  /** Stable cross-link ID pairing a Weekly Report per-day activity with a Daily Log activity. */
  sharedActivityId?: string;
  /** Visibility scope: 'shared' (default), 'weekly_only' (kept in Weekly Report only), 'daily_only' (pushed to matching Daily Log only). */
  shareScope?: DocumentationPhotoScope;
}

export type WeeklyReportDelayCategory =
  | 'Weather'
  | 'Materials'
  | 'Manpower'
  | 'Equipment'
  | 'Site Access / Logistics'
  | 'Permit / Client / ROW'
  | 'Technical / Design'
  | 'Safety / Other';

export interface WeeklyReportDelayItem {
  id: string;
  /** Optional date when the delay occurred (YYYY-MM-DD). */
  date?: string;
  /** Affected foundation pad, mast section, or Site Wide. */
  location?: string;
  /** High-level cause category for management reporting. */
  category?: WeeklyReportDelayCategory;
  /** Description of what delayed project implementation. */
  description: string;
  /** Schedule, productivity, or milestone impact. */
  impact?: string;
  /** Mitigation / recovery action taken or management support needed. */
  mitigation?: string;
}

export interface WeeklyReportDocumentationItem {
  id: string;
  /** Shared identity linking this Weekly Report photo with matching Daily Log photo(s) to reuse one R2 image reference. */
  sharedPhotoId?: string;
  /** Controls visibility/sharing: 'shared' (Daily + Weekly), 'weekly_only' (Weekly Reports only), or 'daily_only'. */
  shareScope?: DocumentationPhotoScope;
  /** Optional Google Drive file ID when imported from Drive and cached to R2. */
  sourceDriveFileId?: string;
  photoDataUrl?: string;
  photoName?: string;
  date?: string; // YYYY-MM-DD
  location?: string;
  description: string;
  remarks?: string;
}

export interface WeeklyReportCentralMaterialPoolItem {
  id: string;
  materialName: string;
  unit?: string;
  estimatedRequiredQty?: number;
  stockyardQty: number;
  /** Total on-site quantity available in the central sitewide pool to allocate across foundations. */
  siteQty: number;
  remarks?: string;
  /** Optional phase scope metadata retained across inventory/hauling sync (never printed on Weekly PDF). */
  category?: 'foundation' | 'vertical_mast' | 'lidar' | 'shared';
  /** Optional hauling category hint for weight & CSV reporting. */
  haulingMaterialKey?: HaulingMaterialCategory;
  /** Optional default kg per unit when logging horse hauling trips. */
  defaultKgPerUnit?: number;
  /** Optional bulk purchase unit label (e.g. "cu.m"). */
  purchaseUnit?: string;
  /** Optional units per purchase unit (e.g. 36 bags per cu.m). */
  unitsPerPurchaseUnit?: number;
}

export interface ProjectMaterialsTracking {
  /** Authoritative sitewide Central Material Source (Stockyard, On-Site Pool, Allocated/Free). */
  centralPool: WeeklyReportCentralMaterialPoolItem[];
  /** Per-foundation and general/sitewide material allocations & delivery progress. */
  foundationItems: WeeklyReportMaterialDeliveryItem[];
  /** Optional project-wide materials notes. */
  notes?: string;
  /** Tracks which WeeklyReport ID initially seeded this unified store (for idempotent migration). */
  seededFromWeeklyReportId?: string;
  updatedAt?: string;
}

export interface WeeklyReportMaterialDeliveryItem {
  id: string;
  /** Optional foundation pad ID (e.g. "PF-0", "I-A1"). Omitted/empty means General / Site Wide. */
  foundationId?: string;
  /** Optional link to a WeeklyReportCentralMaterialPoolItem.id for live central-pool allocation. */
  sourceMaterialId?: string;
  materialName: string;
  unit?: string;
  estimatedRequiredQty: number;
  stockyardQty: number;
  siteQty: number;
  remarks?: string;
}

export interface WeeklyReportLogHaulingItem {
  id: string;
  /** Source clearing area or foundation pad where logs were felled (e.g. "PF-0", "Access Trail"). Empty means Site Wide. */
  location?: string;
  /** Log species, size, or batch description (e.g. "Hardwood Logs", "Assorted Felled Logs"). */
  logDescription: string;
  /** Unit of measurement (e.g. "logs", "pcs", "cu.m", "bd.ft"). Defaults to "logs". */
  unit?: string;
  /** Total felled logs on site requiring hauling to the stockyard. */
  felledSiteQty: number;
  /** Cumulative felled logs already hauled from site to the stockyard. */
  hauledToStockyardQty: number;
  remarks?: string;
}

/** Day of week index matching JS Date.prototype.getDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat. */
export type WeekStartDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface WeeklyReportLookaheadDay {
  id: string;
  /** Target date in YYYY-MM-DD format. */
  date: string;
  /** Ordered list of planned activity descriptions for this day. */
  activities: string[];
}

export interface WeeklyProgressReportEntry {
  id: string;
  weekNumber: number;
  title?: string;
  /** Weekday that starts this reporting week (defaults to 1 = Monday). */
  weekStartDay?: WeekStartDay;
  weekStartDate: string; // YYYY-MM-DD
  weekEndDate: string; // YYYY-MM-DD
  /** When true, allows extending the Mon–Sat work week through Sunday (and includes Sunday daily logs). */
  extendToSunday?: boolean;
  preparedBy?: string;
  summaryNotes?: string;
  nextWeekPlan?: string;
  /** Per-day planned activities for Next Week Plan / Lookahead. */
  nextWeekPlanDays?: WeeklyReportLookaheadDay[];
  activities: WeeklyReportActivityItem[];
  /** Implementation delays, constraints, and bottlenecks recorded for the reporting week. */
  delayItems?: WeeklyReportDelayItem[];
  /** Central sitewide material source (e.g. Cement, Sand, Gravel, Rebars) that foundations draw on-site quantities from. */
  centralMaterialPool?: WeeklyReportCentralMaterialPoolItem[];
  materialDeliveryItems?: WeeklyReportMaterialDeliveryItem[];
  /** General notes or remarks for weekly material deliveries (printed on PDF when material progress is enabled). */
  materialDeliveryNotes?: string;
  /** Controls whether Material Delivery Progress is included in PDF / Print output (defaults to true). */
  showMaterialDeliveryOnPrint?: boolean;
  /** Felled logs on site tracked for hauling to the stockyard. */
  logHaulingItems?: WeeklyReportLogHaulingItem[];
  /** General notes or remarks for weekly log hauling progress. */
  logHaulingNotes?: string;
  /** Controls whether Log Hauling Progress is included in PDF / Print output (defaults to true when entries exist). */
  showLogHaulingOnPrint?: boolean;
  /** Controls whether the Individual Status of Each Foundation table is included in PDF / Print output (defaults to true). */
  showIndividualFoundationStatusOnPrint?: boolean;
  /** Optional explicit date (YYYY-MM-DD) used for date-traced site diagrams; defaults to weekEndDate. */
  diagramAsOfDate?: string;
  /** When true, prints live current progress instead of tracing diagrams back to the report cutoff date. */
  disableDiagramDateTrace?: boolean;
  documentationItems: WeeklyReportDocumentationItem[];
  createdAt: string;
  updatedAt: string;
}

export type HiracRiskLevel = 'Low' | 'Medium' | 'High' | 'Extreme';

export type HiracHazardCategory =
  | 'Physical'
  | 'Working at Heights'
  | 'Electrical'
  | 'Mechanical'
  | 'Chemical'
  | 'Ergonomic'
  | 'Fire / Hot Works'
  | 'Environmental'
  | 'Biological';

export type HiracControlHierarchy =
  | 'Elimination'
  | 'Substitution'
  | 'Engineering'
  | 'Administrative'
  | 'PPE'
  | 'Combined';

export type SafetyActionStatus = 'Open' | 'Ongoing' | 'Closed';

export interface SafetyReportPhotoItem {
  id: string;
  caption: string;
  location?: string;
  date?: string;
  remarks?: string;
  photoDataUrl?: string;
  photoName?: string;
}

export interface HiracHazardRow {
  id: string;
  workActivity: string;
  hazardCategory: HiracHazardCategory;
  hazardDescription: string;
  possibleEffects: string;
  existingControls: string;
  likelihood: 1 | 2 | 3 | 4 | 5;
  severity: 1 | 2 | 3 | 4 | 5;
  controlHierarchy: HiracControlHierarchy;
  proposedControls: string;
  residualLikelihood: 1 | 2 | 3 | 4 | 5;
  residualSeverity: 1 | 2 | 3 | 4 | 5;
  personInCharge: string;
  targetDate: string;
  status: SafetyActionStatus;
}

export interface HiracReportEntry {
  id: string;
  customTitle?: string;
  documentNo: string;
  revision: string;
  assessmentDate: string;
  workScope: string;
  locationArea: string;
  assessedBy: string;
  reviewedBy: string;
  approvedBy: string;
  safetyOfficerBy?: string;
  notes?: string;
  showResidualRiskOnPrint?: boolean;
  showPhotosOnPrint?: boolean;
  rows: HiracHazardRow[];
  photos: SafetyReportPhotoItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ShesToolboxRow {
  id: string;
  date: string;
  time: string;
  tradeOrCrew: string;
  topic: string;
  attendeesCount: number;
  conductedBy: string;
}

export interface ShesPpeRow {
  id: string;
  ppeType: string;
  totalInspected: number;
  goodCount: number;
  damagedCount: number;
  actionTaken: string;
}

export interface ShesHazardLogRow {
  id: string;
  areaLocation: string;
  observation: string;
  category: 'Unsafe Act' | 'Unsafe Condition' | 'Environmental' | 'Housekeeping';
  riskLevel: HiracRiskLevel;
  correctiveAction: string;
  personResponsible: string;
  targetDate: string;
  status: SafetyActionStatus;
}

export type DoleWairClassification =
  | 'Nil / Zero Incident'
  | 'Near Miss'
  | 'First Aid'
  | 'Medical Treatment'
  | 'Temporary Disability'
  | 'Permanent Disability'
  | 'Fatal';

export type DoleErsFilingStatus =
  | 'Not Applicable'
  | 'Pending Filing'
  | 'Filed with DOLE';

export interface ShesWairRow {
  id: string;
  incidentNo: string;
  dateTime: string;
  involvedPerson: string;
  natureOfInjury: string;
  classification: DoleWairClassification;
  rootCause: string;
  doleErsStatus: DoleErsFilingStatus;
}

export interface ShesReportEntry {
  id: string;
  customTitle?: string;
  reportNo: string;
  revision?: string;
  reportingPeriodType: 'Daily' | 'Weekly' | 'Monthly';
  periodStartDate: string;
  periodEndDate: string;
  preparedBy: string;
  reviewedBy?: string;
  approvedBy?: string;
  safetyOfficerBy?: string;
  manpowerCount: number;
  manHoursPeriod: number;
  cumulativeSafeManHours: number;
  ltiCount: number;
  nearMissCount: number;
  firstAidCount: number;
  medicalTreatmentCount: number;
  propertyDamageCount: number;
  toolboxMeetings: ShesToolboxRow[];
  ppeInspections: ShesPpeRow[];
  ehsHazards: ShesHazardLogRow[];
  wairSummary: ShesWairRow[];
  remarks?: string;
  showPhotosOnPrint?: boolean;
  photos: SafetyReportPhotoItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolboxAttendeeRow {
  id: string;
  name: string;
  designation: string;
  company: string;
  ppeVerified: boolean;
  remarks?: string;
}

export interface ToolboxMeetingReportEntry {
  id: string;
  customTitle?: string;
  tbmNo: string;
  revision?: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  location: string;
  tradeOrCrew: string;
  topic: string;
  conductedBy: string;
  reviewedBy?: string;
  approvedBy?: string;
  safetyOfficerBy?: string;
  safetyReminders: string[];
  attendees: ToolboxAttendeeRow[];
  remarks?: string;
  showPhotosOnPrint?: boolean;
  photos: SafetyReportPhotoItem[];
  createdAt: string;
  updatedAt: string;
}

export type SafetyIncidentRecordType =
  | 'Incident / WAIR'
  | 'Near Miss'
  | 'Site Safety Inspection'
  | 'Permit to Work (PTW)';

export interface SafetyInvolvedPersonRow {
  id: string;
  name: string;
  role: string;
  injuryOrInvolvement: string;
  medicalAction: string;
}

export interface SafetyCorrectiveActionRow {
  id: string;
  action: string;
  responsible: string;
  targetDate: string;
  status: SafetyActionStatus;
}

export interface SafetyIncidentWairEntry {
  id: string;
  customTitle?: string;
  reportNo: string;
  revision?: string;
  recordType: SafetyIncidentRecordType;
  date: string;
  time: string;
  location: string;
  severity: HiracRiskLevel;
  title: string;
  reportedBy: string;
  reviewedBy?: string;
  approvedBy?: string;
  safetyOfficerBy?: string;
  doleErsStatus: DoleErsFilingStatus;
  description: string;
  rootCause: string;
  immediateAction: string;
  involvedPersons: SafetyInvolvedPersonRow[];
  correctiveActions: SafetyCorrectiveActionRow[];
  remarks?: string;
  showPhotosOnPrint?: boolean;
  photos: SafetyReportPhotoItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SafetyOfficerWorkspaceData {
  hiracReports: HiracReportEntry[];
  shesReports: ShesReportEntry[];
  toolboxReports: ToolboxMeetingReportEntry[];
  incidentReports: SafetyIncidentWairEntry[];
}

export type SiteSurveyConditionRating =
  | ''
  | 'Good'
  | 'Fair'
  | 'Challenging'
  | 'Critical'
  | 'N/A';

export type SiteSurveyHazardSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type SiteSurveyHazardCategory =
  | 'Geotechnical / Slope'
  | 'Access / Traffic'
  | 'Electrical / Overhead'
  | 'Drainage / Flood'
  | 'Working at Heights'
  | 'Vegetation / Falling Objects'
  | 'Structural / Obstruction'
  | 'Environmental / Weather'
  | 'Community / Security'
  | 'Other';

export type SiteSurveySuitabilityVerdict =
  | ''
  | 'Suitable'
  | 'Suitable with Mitigations'
  | 'Further Investigation Required'
  | 'Not Recommended';

export type SiteSurveyRecommendationPriority =
  | 'Low'
  | 'Medium'
  | 'High'
  | 'Urgent';

export interface SiteSurveySituationItem {
  id: string;
  category: string;
  condition: SiteSurveyConditionRating;
  observations: string;
  actionRequired: string;
}

export interface SiteSurveyHazardItem {
  id: string;
  hazardTitle: string;
  category: SiteSurveyHazardCategory;
  severity: SiteSurveyHazardSeverity;
  locationArea: string;
  mitigationControl: string;
  photoDataUrl?: string;
  photoName?: string;
  remarks: string;
}

export interface SiteSurveyRecommendationItem {
  id: string;
  action: string;
  priority: SiteSurveyRecommendationPriority;
  responsibleParty: string;
  targetTimeline: string;
}

export interface SiteSurveyPhotoItem {
  id: string;
  caption: string;
  areaViewpoint?: string;
  date?: string;
  remarks?: string;
  photoDataUrl?: string;
  photoName?: string;
}

export interface SiteSurveyReportEntry {
  id: string;
  customTitle?: string;
  reportNo: string;
  revision: string;
  surveyDate: string;
  surveyPurpose: string;
  weatherConditions: string;
  coordinates: string;
  elevationM: string;
  accessSummary: string;
  surveyTeam: string;
  preparedBy: string;
  checkedBy?: string;
  approvedBy?: string;
  executiveSummary: string;
  situationItems: SiteSurveySituationItem[];
  hazards: SiteSurveyHazardItem[];
  suitabilityVerdict: SiteSurveySuitabilityVerdict;
  recommendations: SiteSurveyRecommendationItem[];
  preMobilizationNotes: string;
  conclusionRemarks: string;
  siteSketchDataUrl?: string;
  siteSketchName?: string;
  siteSketchCaption?: string;
  showPhotosOnPrint?: boolean;
  photos: SiteSurveyPhotoItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SiteSurveyWorkspaceData {
  reports: SiteSurveyReportEntry[];
}

export type LidarFootingRole = 'pv_footing' | 'lidar_plinth';

export type LidarLayoutVariant =
  | 'pv_8'
  | 'pv_12_single_row'
  | 'pv_12_split_two_row';

export type LidarSubsystemId =
  | 'COMPOUND-PAD'
  | 'FENCE-1800'
  | 'POLE-2800'
  | 'PV-RACK'
  | 'PV-PANELS'
  | 'LDR-UNIT';

export type LidarSubsystemStatus =
  | 'not_started'
  | 'material_staged'
  | 'erected_mounted'
  | 'wired_torqued'
  | 'verified_commissioned';

export interface LidarSubsystemChecklist {
  materialStaged: boolean;
  frameMounted: boolean;
  torquedAligned: boolean;
  wiredCommissioned: boolean;
}

export interface LidarFootingRecord {
  id: string; // 'PV-F1'..'PV-F8' | 'LDR-PAD'
  code: string;
  name: string;
  role: LidarFootingRole;
  rowLabel: string;
  colIndex: number;
  xMm: number; // local enclosure X coordinate (0..6000)
  zMm: number; // local enclosure Z coordinate (0..4000)
  widthMm: number;
  lengthMm: number;
  heightMm: number;
  anchorSpec: string;
  concreteCuM: number;
  status: FoundationStatus;
  checklist: FoundationStageChecklist;
  pourDate?: string;
  completedDate?: string;
  /** Recorded completion dates (YYYY-MM-DD) per footing checklist stage for historical diagram date tracing. */
  stageDates?: Partial<Record<keyof FoundationStageChecklist, string>>;
  notes: string;
  photos?: WeeklyReportDocumentationItem[];
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
}

export interface LidarSubsystemRecord {
  id: LidarSubsystemId;
  code: string;
  name: string;
  specSummary: string;
  dimensionsSummary: string;
  weightPct: number;
  status: LidarSubsystemStatus;
  checklist: LidarSubsystemChecklist;
  installedDate?: string;
  verifiedDate?: string;
  /** Recorded completion dates (YYYY-MM-DD) per subsystem checklist step for historical diagram date tracing. */
  stageDates?: Partial<Record<keyof LidarSubsystemChecklist, string>>;
  notes: string;
  photos?: WeeklyReportDocumentationItem[];
  inspectionChecklist?: Partial<
    Record<FoundationInspectionItemKey, FoundationInspectionEntry>
  >;
  customInspectionItems?: CustomFoundationInspectionItem[];
  removedInspectionKeys?: string[];
  inspectionMeta?: FoundationInspectionMeta;
}

export interface LidarStationState {
  layoutVariant?: LidarLayoutVariant;
  footings: LidarFootingRecord[];
  subsystems: LidarSubsystemRecord[];
}

export interface MastProjectState {
  projectType?: ProjectType;
  /** Optional per-project enabled module list (omitted on legacy projects for backward-compatible defaults). */
  enabledModules?: ProjectModuleKey[];
  projectName: string;
  location: string;
  preparedBy: string;
  contractor: string;
  towerHeightM: number;
  lastUpdated: string;
  reportDetails?: ReportDetailsSpec;
  foundations: FoundationRecord[];
  verticalMast?: VerticalMastState;
  lidar?: LidarStationState;
  generalConstruction?: GeneralConstructionState;
  haulingLogs: HaulingLogEntry[];
  /** Unified sitewide + per-foundation materials tracking (single source of truth synced with latest Weekly Report). */
  materialsTracking?: ProjectMaterialsTracking;
  /** @deprecated Legacy inventory array kept strictly for backward-compatible migration when materialsTracking is absent. */
  centralMaterials?: CentralMaterialItem[];
  haulingRateConfig?: HaulingRateConfig;
  haulerRoster?: string[];
  haulerPayouts?: HaulerPayoutRecord[];
  manpowerRoster?: ManpowerMember[];
  manpowerIdConfig?: ManpowerIdCardConfig;
  civilAttendance?: CivilWorksAttendanceRecord[];
  civilPayrollHistory?: CivilWorksPayrollSnapshot[];
  haulerPayrollHistory?: HaulerPayrollSnapshot[];
  dailyLogs: DailyActivityLogEntry[];
  weeklyReports?: WeeklyProgressReportEntry[];
  /** Project-level default start weekday for new Weekly Progress Reports (defaults to 1 = Monday). */
  weeklyReportStartDay?: WeekStartDay;
  inventory: SiteEquipmentItem[];
  /** Company-owned equipment & tools tracked for field operations. */
  equipmentTools?: CompanyEquipmentItem[];
  /** Google Drive backed project files (Plans, Reports, References, Permits). */
  projectFiles?: ProjectFileItem[];
  /** Auto-created Google Drive folder ID for this project when Drive uploads are enabled. */
  googleDriveFolderId?: string;
  /** User-saved custom location names shared across Daily Logs & Weekly Report activity selectors. */
  customActivityLocations?: string[];
  /** Safety Officer OSH reports (HIRAC, SHES, Toolbox Meetings, Incident/WAIR & Site Safety Inspections). */
  safetyData?: SafetyOfficerWorkspaceData;
  /** Independent Admin Site Survey & Investigation reports. */
  siteSurveyData?: SiteSurveyWorkspaceData;
  /** Client Closeout & Handover Reports (Self-Check, Punchlist, Completion Report, Certificate, PAT). */
  clientCloseout?: ClientCloseoutReportsData;
}

export type SelfCheckStageKey = '1.0' | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6';

export interface SelfCheckStageEntry {
  photos?: Array<RebarPhotoSlotEntry | undefined>;
  subcon?: ClientRepresentativeSignoff;
  gedi?: ClientRepresentativeSignoff;
  secondRepLabel?: string;
}

export interface SelfCheckReportData {
  region?: string;
  siteAddress?: string;
  towerType?: string;
  stages?: Partial<Record<SelfCheckStageKey, SelfCheckStageEntry>>;
}

export interface PunchlistPhotoItem {
  id: string;
  beforePhotoDataUrl?: string;
  beforePhotoName?: string;
  beforeComment?: string;
  afterPhotoDataUrl?: string;
  afterPhotoName?: string;
  afterComment?: string;
}

export interface PunchlistReportData {
  region?: string;
  siteAddress?: string;
  latitude?: string;
  longitude?: string;
  items?: PunchlistPhotoItem[];
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
}

export interface CompletionChecklistEntry {
  status?: 'done' | 'ongoing' | 'uninvolved' | '';
  remark?: string;
}

export type CompletionAnnexPhotoKey =
  | 'excavation'
  | 'rebarWork'
  | 'anchorBolts'
  | 'concretePouring'
  | 'concreteCuring'
  | 'compressiveTest'
  | 'towerErection'
  | 'siteClearing';

export interface CompletionReportData {
  projectName?: string;
  region?: string;
  date?: string;
  items?: Record<string, CompletionChecklistEntry>;
  issueRecords?: string;
  annexPhotos?: Partial<Record<CompletionAnnexPhotoKey, RebarPhotoSlotEntry>>;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
}

export type CertificatePhotoKey = 'legA' | 'legB' | 'legC' | 'wholeView';

export interface CompletionCertificateData {
  projectName?: string;
  towerType?: string;
  towerHeight?: string;
  dateIssued?: string;
  latitude?: string;
  longitude?: string;
  photos?: Partial<Record<CertificatePhotoKey, RebarPhotoSlotEntry>>;
  photoLabels?: Partial<Record<CertificatePhotoKey, string>>;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
}

export type PatOutcome =
  | 'accepted_no_defects'
  | 'accepted_with_punchlist'
  | 'rejected'
  | '';

export interface PatReportData {
  projectName?: string;
  siteAddress?: string;
  patDate?: string;
  workDescription?: string;
  outcome?: PatOutcome;
  punchListPages?: string;
  deficiencyListPages?: string;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
}

export interface ClientCloseoutReportsData {
  selfCheck?: SelfCheckReportData;
  punchlist?: PunchlistReportData;
  completionReport?: CompletionReportData;
  completionCertificate?: CompletionCertificateData;
  pat?: PatReportData;
}

export type ClientShowcasePhaseMode =
  | 'both'
  | 'foundation'
  | 'vertical_mast'
  | 'lidar'
  | 'general_construction';

export interface ShowcaseGalleryPhoto {
  id: string;
  url: string;
  caption?: string;
}

export interface ProjectPresentationSpec {
  label: string;
  value: string;
}

export interface ProjectPresentationInfo {
  /** Short editorial subtitle shown under the project title on the presentation page. */
  subtitle?: string;
  /** Narrative project overview for client & portfolio visitors. */
  overview?: string;
  /** Concise scope of works description. */
  scopeOfWork?: string;
  /** Project duration or milestone schedule (e.g. "Q3 – Q4 2026 · 68 Days"). */
  projectTimeline?: string;
  /** Elevation, terrain, or site conditions note (e.g. "1,420m ASL · Highland Ridge"). */
  siteConditions?: string;
  /** Key project deliverables or engineering milestones (bullet list). */
  highlights?: string[];
  /** Custom technical specifications (label/value pairs). */
  keySpecs?: ProjectPresentationSpec[];
  /** Optional engineering notes or execution commentary. */
  engineeringNotes?: string;
}

export interface R2MediaObjectItem {
  objectKey: string;
  url: string;
  projectId: string | null;
  projectName?: string | null;
  category: string;
  contentType: string;
  sizeBytes: number;
  originalName: string | null;
  createdAt: string;
}

export interface ClientShowcaseSettings {
  enabled: boolean;
  featured: boolean;
  slug?: string;
  welcomeNote?: string;
  phaseMode: ClientShowcasePhaseMode;
  showPhotos: boolean;
  showReports: boolean;
  /** Defaults to true when omitted for backward compatibility. */
  show3DModel?: boolean;
  /** Optional explicit display rank in the multi-project firm portfolio (lower appears first). */
  portfolioOrder?: number;
  /** Optional custom cover photo URL for the portfolio card; auto-selects latest field photo when omitted. */
  coverPhotoUrl?: string;
  /** Optional concise 1-2 sentence portfolio card excerpt. */
  portfolioSummary?: string;
  /** Curated R2 cloud images chosen by admin for the project presentation gallery. */
  showcaseGallery?: ShowcaseGalleryPhoto[];
  /** Editorial presentation details configured for the project showcase page. */
  presentation?: ProjectPresentationInfo;
}

export interface FirmPortfolioSettings {
  firmName: string;
  headline: string;
  tagline: string;
  locationLabel?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  websiteUrl?: string;
  projectOrder: string[];
  updatedAt: string;
}

export type PortfolioProjectStatus = 'completed' | 'in_progress';
export type PortfolioDisciplineCategory = 'mast' | 'lidar' | 'general_construction';

export interface PortfolioProjectCardDto {
  id: string;
  slug: string;
  projectName: string;
  location: string;
  clientName: string;
  contractor: string;
  referenceNo: string;
  projectType: ProjectType;
  phaseMode: ClientShowcasePhaseMode;
  discipline: PortfolioDisciplineCategory;
  towerHeightM: number;
  scopeSummary?: string;
  featured: boolean;
  portfolioOrder: number;
  updatedAt: string;
  lastUpdated: string;
  completionPct: number;
  status: PortfolioProjectStatus;
  foundationPct?: number;
  verticalMastPct?: number;
  lidarPct?: number;
  generalConstructionPct?: number;
  coverPhotoUrl?: string;
  summary: string;
  highlightCount: number;
  photoCount: number;
  showPhotos: boolean;
  showReports: boolean;
  show3DModel: boolean;
}

export interface PortfolioAggregateStats {
  totalProjects: number;
  completedProjects: number;
  inProgressProjects: number;
  mastProjectCount: number;
  lidarStationCount: number;
  generalConstructionCount?: number;
  totalTowerHeightM: number;
  averageCompletionPct: number;
  totalDailyLogs: number;
  totalFieldPhotos: number;
}

export interface PublicPortfolioResponseDto {
  firm: FirmPortfolioSettings;
  stats: PortfolioAggregateStats;
  projects: PortfolioProjectCardDto[];
  spotlightId: string | null;
}

export type ProjectSyncStatus = 'synced' | 'pending' | 'conflict' | 'local_only';

export interface SavedProjectRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  version?: number;
  syncStatus?: ProjectSyncStatus;
  clientSettings?: ClientShowcaseSettings;
  state: MastProjectState;
}

export interface ClientDailyHighlightDto {
  id: string;
  date: string;
  dayNumber: number;
  weather: DailyLogWeather;
  weatherNotes?: string;
  preparedBy: string;
  totalWorkers: number;
  workers?: Array<{
    role: WorkerRole;
    count: number;
  }>;
  foundationsWorked: string[];
  activitiesSummary: string;
  activities?: DailyLogActivityItem[];
  materials?: DailyLogMaterialItem[];
  safetyOfficer?: string;
  safetyLogs: DailyLogSafetyItem[];
  equipment: Array<{
    id: string;
    name: string;
    qty: number;
    status: string;
  }>;
  delays: Array<{
    id: string;
    description: string;
    impact: string;
  }>;
  photos: Array<{
    id: string;
    url: string;
    description: string;
  }>;
}

export interface FoundationResolvedDims {
  lengthM: number;
  widthM: number;
  thicknessM: number;
  overburdenDepthM: number;
  leanThicknessM: number;
}

export type ClientFoundationSummary = Pick<
  FoundationRecord,
  | 'id'
  | 'code'
  | 'name'
  | 'type'
  | 'sector'
  | 'radiusM'
  | 'angleDeg'
  | 'xM'
  | 'zM'
  | 'status'
  | 'pourDate'
  | 'completedDate'
> & {
  resolvedDims?: FoundationResolvedDims;
};

export interface PublicProjectSummary {
  id: string;
  slug: string;
  projectName: string;
  location: string;
  featured: boolean;
}

export interface ClientProjectShowcaseDto {
  id: string;
  dtoVersion?: number;
  slug: string;
  featured: boolean;
  updatedAt: string;
  lastUpdated: string;
  projectName: string;
  location: string;
  clientName: string;
  contractor: string;
  referenceNo: string;
  towerHeightM: number;
  projectType: ProjectType;
  logos?: ReportDetailsSpec['logos'];
  reportDetails?: ReportDetailsSpec;
  settings: ClientShowcaseSettings;
  foundations: ClientFoundationSummary[];
  verticalMastSummary?: VerticalMastState;
  lidarSummary?: LidarStationState;
  generalConstructionSummary?: GeneralConstructionState;
  highlights: ClientDailyHighlightDto[];
}


export type PayrollReportProject = Pick<MastProjectState, 'projectName' | 'location' | 'contractor' | 'preparedBy' | 'lastUpdated' | 'reportDetails' | 'haulingRateConfig' | 'civilAttendance'>;
