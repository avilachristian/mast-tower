import type {
  ConstructionStarterTemplate,
  MastProjectState,
  ProjectModuleKey,
  ProjectType,
} from './types';

export interface ProjectModuleDescriptor {
  key: ProjectModuleKey;
  label: string;
  shortLabel: string;
  description: string;
  group: 'Planning & Scope' | 'Operations & Logistics' | 'Compliance & Docs';
  defaultForBuilding: boolean;
  defaultForCustom: boolean;
}

export const PROJECT_MODULE_CATALOG: readonly ProjectModuleDescriptor[] = [
  {
    key: 'project_status',
    label: 'Project Status & Weekly Reports',
    shortLabel: 'Status',
    description:
      'Executive KPIs, scope breakdown, completion tracking, and weekly progress reports.',
    group: 'Planning & Scope',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'work_packages',
    label: 'Work Packages & Scope (WBS)',
    shortLabel: 'Work Packages',
    description:
      'Manage building, drainage, roadwork, or custom scope packages with checklists and quantities.',
    group: 'Planning & Scope',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'gantt_schedule',
    label: 'Gantt Chart & Schedule',
    shortLabel: 'Gantt',
    description:
      'Interactive timeline bars, start/target dates, predecessor links, and overdue tracking.',
    group: 'Planning & Scope',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'qa_inspection',
    label: 'QA/QC Inspection',
    shortLabel: 'Inspect',
    description:
      'Per-package quality checklists, tolerances, rectification remarks, and sign-offs.',
    group: 'Planning & Scope',
    defaultForBuilding: true,
    defaultForCustom: false,
  },
  {
    key: 'inventory_materials',
    label: 'Inventory & Materials',
    shortLabel: 'Inventory',
    description:
      'Track site materials, central stock pools, and company tools & equipment.',
    group: 'Operations & Logistics',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'hauling',
    label: 'Hauling Logs & Payouts',
    shortLabel: 'Hauling',
    description:
      'Record material hauling trips, weights, haulers, and hauler payroll sheets.',
    group: 'Operations & Logistics',
    defaultForBuilding: false,
    defaultForCustom: false,
  },
  {
    key: 'daily_logs',
    label: 'Daily Site Logs (DSR)',
    shortLabel: 'Daily Logs',
    description:
      'Log daily weather, workforce, activities, materials consumed, and field photos.',
    group: 'Operations & Logistics',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'manpower',
    label: 'Manpower & Payroll',
    shortLabel: 'Manpower',
    description:
      'Manage worker rosters, ID cards, QR attendance, and civil payroll.',
    group: 'Operations & Logistics',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'safety_osh',
    label: 'Safety / OSH Compliance',
    shortLabel: 'Safety',
    description:
      'HIRAC, SHES, Toolbox Meetings, Incidents, and Site Safety Inspection reports.',
    group: 'Compliance & Docs',
    defaultForBuilding: false,
    defaultForCustom: false,
  },
  {
    key: 'site_survey',
    label: 'Site Survey & Investigation',
    shortLabel: 'Survey',
    description:
      'Field investigation, access reconnaissance, soil notes, and geotechnical records.',
    group: 'Compliance & Docs',
    defaultForBuilding: false,
    defaultForCustom: false,
  },
  {
    key: 'files',
    label: 'Project Files & Site Images',
    shortLabel: 'Files',
    description:
      'Google Drive document vault with plans, permits, and date-segregated site photos.',
    group: 'Compliance & Docs',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
  {
    key: 'reports_hub',
    label: 'Reports Hub & Print Center',
    shortLabel: 'Reports',
    description:
      'Central print & submittal center for status, daily, materials, and closeout PDFs.',
    group: 'Compliance & Docs',
    defaultForBuilding: true,
    defaultForCustom: true,
  },
];

export const ALL_PROJECT_MODULE_KEYS: readonly ProjectModuleKey[] =
  PROJECT_MODULE_CATALOG.map((m) => m.key);

export function getDefaultModulesForConstructionTemplate(
  template: ConstructionStarterTemplate
): ProjectModuleKey[] {
  return PROJECT_MODULE_CATALOG.filter((m) =>
    template === 'building' ? m.defaultForBuilding : m.defaultForCustom
  ).map((m) => m.key);
}

const LEGACY_FIELD_PROJECT_MODULES: readonly ProjectModuleKey[] = [
  'project_status',
  'work_packages',
  'qa_inspection',
  'inventory_materials',
  'hauling',
  'daily_logs',
  'manpower',
  'files',
  'reports_hub',
];

export function getDefaultModulesForProjectType(
  projectType: ProjectType = 'foundation',
  constructionTemplate: ConstructionStarterTemplate = 'building'
): ProjectModuleKey[] {
  if (projectType === 'safety_officer') {
    return ['safety_osh', 'files'];
  }
  if (projectType === 'site_survey') {
    return ['site_survey', 'files'];
  }
  if (projectType === 'general_construction') {
    return getDefaultModulesForConstructionTemplate(constructionTemplate);
  }
  return [...LEGACY_FIELD_PROJECT_MODULES];
}

export function normalizeEnabledModules(
  raw: readonly ProjectModuleKey[] | undefined
): ProjectModuleKey[] {
  if (!raw || raw.length === 0) return [];
  const valid = new Set<ProjectModuleKey>(ALL_PROJECT_MODULE_KEYS);
  const seen = new Set<ProjectModuleKey>();
  const out: ProjectModuleKey[] = [];
  for (const key of raw) {
    if (valid.has(key) && !seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

export function resolveProjectEnabledModules(
  project: Pick<MastProjectState, 'projectType' | 'enabledModules' | 'generalConstruction'>
): Set<ProjectModuleKey> {
  if (Array.isArray(project.enabledModules) && project.enabledModules.length > 0) {
    return new Set(normalizeEnabledModules(project.enabledModules));
  }
  const template = project.generalConstruction?.template ?? 'building';
  return new Set(
    getDefaultModulesForProjectType(project.projectType ?? 'foundation', template)
  );
}

export function isProjectModuleEnabled(
  project: Pick<MastProjectState, 'projectType' | 'enabledModules' | 'generalConstruction'>,
  moduleKey: ProjectModuleKey
): boolean {
  return resolveProjectEnabledModules(project).has(moduleKey);
}
