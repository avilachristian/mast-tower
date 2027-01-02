import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Cloud,
  CloudFog,
  CloudRain,
  CloudLightning,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  collectSharedWeeklyActivitiesForDailyDate,
  ensureSharedActivityId,
  hasActivityContent,
  resolveDailyActivityDate,
  resolveDailyActivityScope,
} from '@/entities/project/activityLink';
import {
  collectSharedWeeklyPhotosForDailyDate,
  ensureSharedPhotoId,
  hasDocumentationContent,
  resolveDailyDocDate,
  resolveDailyDocumentationScope,
} from '@/entities/project/documentationPhotoLink';
import {
  getDailyLogActivityRows,
  getDailyLogDelayRows,
  getDailyLogEquipmentRows,
  getDailyLogVisitorRows,
  getWeekdayName,
  sortDailyLogsNewestFirst,
} from '@/entities/project/calculations';
import { ProjectPhotoPickerModal } from '@/widgets/client-closeout/ProjectPhotoPickerModal';
import { getLidarLocationOptions } from '@/entities/project/lidarCalculations';
import { DEFAULT_SAFETY_OFFICER_NAME } from '@/entities/project/materialConstants';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { DailyLogBatchPrintModal } from './DailyLogBatchPrintModal';
import { DailyLogsHistoryFeed } from './sections/DailyLogsHistoryFeed';
import { DailyLogActivitiesSection } from './sections/DailyLogActivitiesSection';
import { DailyLogDocumentationSection } from './sections/DailyLogDocumentationSection';
import { DailyLogDsrSection } from './sections/DailyLogDsrSection';
import { DailyLogManpowerSection } from './sections/DailyLogManpowerSection';
import type {
  DailyActivityLogEntry,
  DailyLogActivityItem,
  DailyLogActivityStatus,
  DailyLogDelayItem,
  DailyLogDocumentationItem,
  DailyLogEquipmentItem,
  DailyLogVisitorItem,
  DailyLogWeather,
  DailySiteReportData,
  FoundationRecord,
  MastProjectState,
  WorkerAttendanceEntry,
  WorkerRole,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import {
  MANPOWER_POSITIONS,
  buildDailyLogManpowerFromAttendance,
  getPresentCivilWorksMembersForDate,
} from '@/entities/project/manpowerPayroll';
import {
  useFeedbackStore
} from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import {
  DailyLogRowEditorModal,
  type DailyLogModalTarget,
} from './DailyLogRowEditorModal';

const ROLES: WorkerRole[] = MANPOWER_POSITIONS;

const WEATHER_OPTIONS: {
  value: DailyLogWeather;
  label: string;
  Icon: typeof Sun;
}[] = [
  { value: 'Sunny', label: 'Sunny', Icon: Sun },
  { value: 'Cloudy', label: 'Cloudy', Icon: Cloud },
  { value: 'Light Rain', label: 'Light Rain', Icon: CloudRain },
  { value: 'Heavy Rain', label: 'Heavy Rain', Icon: CloudLightning },
  { value: 'Foggy / Windy', label: 'Foggy / Windy', Icon: CloudFog },
];

const ACTIVITY_STATUS_OPTIONS: DailyLogActivityStatus[] = [
  'Ongoing',
  'Completed',
  'Pending',
  'Delayed',
];

function createEmptyActivity(
  foundationId = '',
  defaultDate?: string
): DailyLogActivityItem {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    shareScope: 'shared',
    date: defaultDate,
    description: '',
    foundationId,
    status: 'Ongoing',
    remarks: '',
  };
}

function createEmptyEquipment(): DailyLogEquipmentItem {
  return {
    id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    qty: 1,
    status: 'Operational',
    remarks: '',
  };
}

function createEmptyDelay(): DailyLogDelayItem {
  return {
    id: `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    impact: '',
    remarks: '',
  };
}

function createEmptyVisitor(): DailyLogVisitorItem {
  return {
    id: `vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    roleOrCompany: '',
    purpose: '',
    remarks: '',
  };
}

function createEmptyDocumentation(defaultDate?: string): DailyLogDocumentationItem {
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    shareScope: 'shared',
    date: defaultDate,
    description: '',
    remarks: '',
  };
}

export function DailyLogsView({
  project: projectProp,
  foundations,
}: {
  project?: MastProjectState;
  foundations: FoundationRecord[];
}) {
  const storeProject = useProjectStore((s) => s.project);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const addDailyLog = useProjectStore((s) => s.addDailyLog);
  const updateDailyLog = useProjectStore((s) => s.updateDailyLog);
  const showAlert = useFeedbackStore((s) => s.showAlert);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const project = projectProp ?? storeProject;
  const isVerticalMast = project.projectType === 'vertical_mast';
  const isLidarProject = project.projectType === 'lidar';
  const verticalMastSections = project.verticalMast?.sections ?? [];
  const verticalMastGuyLayers = project.verticalMast?.guyLayers ?? [];
  const lidarLocations = useMemo(
    () => (isLidarProject ? getLidarLocationOptions(project) : []),
    [isLidarProject, project]
  );

  const [activeTab, setActiveTab] = useState<'form' | 'history'>('form');
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [batchPrintOpen, setBatchPrintOpen] = useState(false);

  const sortedDailyLogs = useMemo(
    () => sortDailyLogsNewestFirst(project.dailyLogs),
    [project.dailyLogs]
  );

  const latestLog = sortedDailyLogs[0] ?? null;

  const nextDayNum = useMemo(
    () => (latestLog ? latestLog.dayNumber + 1 : 1),
    [latestLog]
  );

  // Form state
  const [projectName, setProjectName] = useState(project.projectName);
  const [location, setLocation] = useState(project.location);
  const [preparedBy, setPreparedBy] = useState(project.preparedBy);
  const [metaTouched, setMetaTouched] = useState(false);
  const [date, setDate] = useState(todayLocalIso());
  const [dayNumber, setDayNumber] = useState(nextDayNum);
  const [dayNumberTouched, setDayNumberTouched] = useState(false);
  const [workersTouched, setWorkersTouched] = useState(false);
  const [weather, setWeather] = useState<DailyLogWeather>('Sunny');
  const [weatherNotes, setWeatherNotes] = useState('');
  const [selectedFoundations, setSelectedFoundations] = useState<string[]>([]);
  const defaultSafetyOfficer =
    project.reportDetails?.safetyOfficerBy !== undefined
      ? project.reportDetails.safetyOfficerBy.trim()
      : DEFAULT_SAFETY_OFFICER_NAME;
  const [workers, setWorkers] = useState<WorkerAttendanceEntry[]>(() =>
    buildDailyLogManpowerFromAttendance(project, todayLocalIso(), {
      preparedBy: project.preparedBy,
      safetyOfficer: defaultSafetyOfficer,
    })
  );
  const [activities, setActivities] = useState<DailyLogActivityItem[]>(() => {
    const initialWeeklyActs = collectSharedWeeklyActivitiesForDailyDate(
      project.weeklyReports,
      todayLocalIso()
    );
    return initialWeeklyActs.length > 0
      ? initialWeeklyActs
      : [createEmptyActivity('', todayLocalIso())];
  });
  const [removedSharedActivityIds, setRemovedSharedActivityIds] = useState<string[]>([]);
  const [equipmentItems, setEquipmentItems] = useState<DailyLogEquipmentItem[]>([
    createEmptyEquipment(),
  ]);
  const [delayItems, setDelayItems] = useState<DailyLogDelayItem[]>([
    createEmptyDelay(),
  ]);
  const [visitorItems, setVisitorItems] = useState<DailyLogVisitorItem[]>([
    createEmptyVisitor(),
  ]);
  const [documentationItems, setDocumentationItems] = useState<DailyLogDocumentationItem[]>(() => {
    const initialWeekly = collectSharedWeeklyPhotosForDailyDate(
      project.weeklyReports,
      todayLocalIso()
    );
    return initialWeekly.length > 0
      ? initialWeekly
      : [createEmptyDocumentation(todayLocalIso())];
  });
  const [removedSharedPhotoIds, setRemovedSharedPhotoIds] = useState<string[]>([]);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const [activitiesSummary, setActivitiesSummary] = useState('');
  const [activitiesSummaryEdited, setActivitiesSummaryEdited] = useState(false);
  const [dsrData, setDsrData] = useState<DailySiteReportData>({});

  const manpowerSeedProject = useMemo(
    () => ({
      projectType: project.projectType,
      preparedBy: project.preparedBy,
      reportDetails: project.reportDetails,
      manpowerRoster: project.manpowerRoster,
      haulerRoster: project.haulerRoster,
      haulingLogs: project.haulingLogs,
      civilAttendance: project.civilAttendance,
    }),
    [
      project.projectType,
      project.preparedBy,
      project.reportDetails,
      project.manpowerRoster,
      project.haulerRoster,
      project.haulingLogs,
      project.civilAttendance,
    ]
  );

  const presentAttendanceOnDate = useMemo(
    () => getPresentCivilWorksMembersForDate(manpowerSeedProject, date),
    [manpowerSeedProject, date]
  );

  useEffect(() => {
    if (editingLogId || metaTouched) return;
    setProjectName(project.projectName);
    setLocation(project.location);
    setPreparedBy(project.preparedBy);
  }, [
    editingLogId,
    metaTouched,
    project.projectName,
    project.location,
    project.preparedBy,
  ]);

  useEffect(() => {
    if (editingLogId || dayNumberTouched) return;
    setDayNumber(nextDayNum);
  }, [editingLogId, dayNumberTouched, nextDayNum]);

  useEffect(() => {
    if (editingLogId || workersTouched) return;
    setWorkers(
      buildDailyLogManpowerFromAttendance(manpowerSeedProject, date, {
        preparedBy,
        safetyOfficer: defaultSafetyOfficer,
      })
    );
  }, [
    editingLogId,
    workersTouched,
    manpowerSeedProject,
    date,
    preparedBy,
    defaultSafetyOfficer,
  ]);

  useEffect(() => {
    if (editingLogId) return;
    setSelectedFoundations([]);
  }, [editingLogId, isVerticalMast]);

  // Clear editingLogId & reset form if the edited daily log is deleted externally
  useEffect(() => {
    if (!editingLogId) return;
    if (!project.dailyLogs.some((l) => l.id === editingLogId)) {
      resetFormForNewEntry();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingLogId, project.dailyLogs]);

  const totalPreviewWorkers = workers.reduce(
    (sum, w) => sum + Math.max(0, w.count),
    0
  );

  const resetFormForNewEntry = (overrideDayNumber?: number) => {
    const todayIso = todayLocalIso();
    setEditingLogId(null);
    setDayNumberTouched(false);
    setMetaTouched(false);
    setActivitiesSummaryEdited(false);
    setProjectName(project.projectName);
    setLocation(project.location);
    setPreparedBy(project.preparedBy);
    setDate(todayIso);
    setDayNumber(overrideDayNumber ?? nextDayNum);
    setWeather('Sunny');
    setWeatherNotes('');
    setSelectedFoundations([]);
    setWorkersTouched(false);
    setWorkers(
      buildDailyLogManpowerFromAttendance(manpowerSeedProject, todayIso, {
        preparedBy: project.preparedBy,
        safetyOfficer: defaultSafetyOfficer,
      })
    );
    const initialWeeklyActs = collectSharedWeeklyActivitiesForDailyDate(
      project.weeklyReports,
      todayIso
    );
    setActivities(
      initialWeeklyActs.length > 0
        ? initialWeeklyActs
        : [createEmptyActivity('', todayIso)]
    );
    setRemovedSharedActivityIds([]);
    setEquipmentItems([createEmptyEquipment()]);
    setDelayItems([createEmptyDelay()]);
    setVisitorItems([createEmptyVisitor()]);
    const initialWeekly = collectSharedWeeklyPhotosForDailyDate(
      project.weeklyReports,
      todayIso
    );
    setDocumentationItems(
      initialWeekly.length > 0
        ? initialWeekly
        : [createEmptyDocumentation(todayIso)]
    );
    setRemovedSharedPhotoIds([]);
    setActivitiesSummary('');
    setDsrData({});
  };

  const handleLoadLogForEdit = (log: DailyActivityLogEntry) => {
    setEditingLogId(log.id);
    setDayNumberTouched(true);
    setMetaTouched(true);
    setProjectName(log.projectName ?? project.projectName);
    setLocation(log.location ?? project.location);
    setPreparedBy(log.preparedBy ?? project.preparedBy);
    setDate(log.date);
    setDayNumber(log.dayNumber);
    setWeather(log.weather);
    setWeatherNotes(log.weatherNotes ?? '');
    setSelectedFoundations([...log.foundationsWorked]);
    setWorkersTouched(true);
    setWorkers(log.workers.map((w) => ({ ...w })));
    const resolvedActs = getDailyLogActivityRows(log, { includeWeeklyOnly: true });
    setActivities(
      resolvedActs.length > 0
        ? resolvedActs.map((a) => ({
            ...a,
            shareScope: resolveDailyActivityScope(a),
            date: resolveDailyActivityDate(a, log.date),
          }))
        : [createEmptyActivity('', log.date)]
    );
    setRemovedSharedActivityIds([]);
    const resolvedEq = getDailyLogEquipmentRows(log);
    setEquipmentItems(
      resolvedEq.length > 0
        ? resolvedEq.map((eq) => ({ ...eq }))
        : [createEmptyEquipment()]
    );
    const resolvedDelays = getDailyLogDelayRows(log);
    setDelayItems(
      resolvedDelays.length > 0
        ? resolvedDelays.map((d) => ({ ...d }))
        : [createEmptyDelay()]
    );
    const resolvedVisitors = getDailyLogVisitorRows(log);
    setVisitorItems(
      resolvedVisitors.length > 0
        ? resolvedVisitors.map((v) => ({ ...v }))
        : [createEmptyVisitor()]
    );
    const resolvedDocs = log.documentationItems ?? [];
    setDocumentationItems(
      resolvedDocs.length > 0
        ? resolvedDocs.map((doc) => ({
            ...doc,
            shareScope: resolveDailyDocumentationScope(doc),
            date: resolveDailyDocDate(doc, log.date),
          }))
        : [createEmptyDocumentation(log.date)]
    );
    setRemovedSharedPhotoIds([]);
    setActivitiesSummary(log.activitiesSummary);
    setActivitiesSummaryEdited(false);
    setDsrData(log.dsrData ? structuredClone(log.dsrData) : {});
    setActiveTab('form');
  };

  const pendingEditDailyLogId = useUiStore((s) => s.pendingEditDailyLogId);
  const setPendingEditDailyLogId = useUiStore((s) => s.setPendingEditDailyLogId);

  useEffect(() => {
    if (!pendingEditDailyLogId) return;
    const match = project.dailyLogs.find((l) => l.id === pendingEditDailyLogId);
    setPendingEditDailyLogId(null);
    if (match) {
      handleLoadLogForEdit(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingEditDailyLogId]);

  const handleCopyPreviousCrewAndEquipment = () => {
    const latest = latestLog;
    if (!latest) return;
    if (latest.workers.length > 0) {
      setWorkersTouched(true);
      setWorkers(latest.workers.map((w) => ({ ...w })));
    }
    const prevEq = getDailyLogEquipmentRows(latest);
    if (prevEq.length > 0) {
      setEquipmentItems(prevEq.map((eq) => ({ ...eq })));
    }
  };

  const toggleFoundation = (id: string) => {
    setSelectedFoundations((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Manpower helpers
  const updateWorkerRow = (idx: number, patch: Partial<WorkerAttendanceEntry>) => {
    setWorkersTouched(true);
    setWorkers((prev) => prev.map((w, i) => (i === idx ? { ...w, ...patch } : w)));
  };

  const addWorkerRow = () => {
    setWorkersTouched(true);
    setWorkers((prev) => [
      ...prev,
      { role: isVerticalMast ? 'Skilled' : 'Carpenter', count: 1, names: '', hours: 8 },
    ]);
  };

  const removeWorkerRow = (idx: number) => {
    setWorkersTouched(true);
    setWorkers((prev) => prev.filter((_, i) => i !== idx));
  };

  // Activity helpers
  const updateActivityRow = (idx: number, patch: Partial<DailyLogActivityItem>) => {
    setActivities((prev) =>
      prev.map((a, i) => (i === idx ? { ...a, ...patch } : a))
    );
  };

  const addActivityRow = () => {
    setActivities((prev) => [
      ...prev,
      createEmptyActivity(selectedFoundations[0] ?? '', date),
    ]);
  };

  const removeActivityRow = async (idx: number) => {
    const targetAct = activities[idx];
    if (!targetAct) return;

    const scope = resolveDailyActivityScope(targetAct);
    const sharedId = targetAct.sharedActivityId;
    const isLinkedInWeekly =
      Boolean(sharedId) &&
      scope === 'shared' &&
      hasActivityContent(targetAct) &&
      (project.weeklyReports ?? []).some((r) =>
        (r.activities ?? []).some((w) => w.sharedActivityId === sharedId)
      );

    if (isLinkedInWeekly && sharedId) {
      const ok = await requestConfirm({
        tone: 'danger',
        title: 'Delete Shared Activity?',
        message:
          'This activity is linked with a Weekly Progress Report. Deleting it will remove it from both Daily Logs and Weekly Reports. To keep it in the Weekly Report only, switch its visibility to "Weekly" instead.',
        confirmLabel: 'Delete from Both',
      });
      if (!ok) return;
      setRemovedSharedActivityIds((prev) =>
        prev.includes(sharedId) ? prev : [...prev, sharedId]
      );
    }

    setActivities((prev) => prev.filter((_, i) => i !== idx));
  };

  // Equipment helpers
  const updateEquipmentRow = (idx: number, patch: Partial<DailyLogEquipmentItem>) => {
    setEquipmentItems((prev) =>
      prev.map((eq, i) => (i === idx ? { ...eq, ...patch } : eq))
    );
  };

  const addEquipmentRow = () => {
    setEquipmentItems((prev) => [...prev, createEmptyEquipment()]);
  };

  const removeEquipmentRow = (idx: number) => {
    setEquipmentItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Delay helpers
  const updateDelayRow = (idx: number, patch: Partial<DailyLogDelayItem>) => {
    setDelayItems((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, ...patch } : d))
    );
  };

  const addDelayRow = () => {
    setDelayItems((prev) => [...prev, createEmptyDelay()]);
  };

  const removeDelayRow = (idx: number) => {
    setDelayItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Visitor helpers
  const updateVisitorRow = (idx: number, patch: Partial<DailyLogVisitorItem>) => {
    setVisitorItems((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, ...patch } : v))
    );
  };

  const addVisitorRow = () => {
    setVisitorItems((prev) => [...prev, createEmptyVisitor()]);
  };

  const removeVisitorRow = (idx: number) => {
    setVisitorItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Documentation helpers
  const updateDocumentationRow = (
    idx: number,
    patch: Partial<DailyLogDocumentationItem>
  ) => {
    setDocumentationItems((prev) =>
      prev.map((doc, i) => (i === idx ? { ...doc, ...patch } : doc))
    );
  };

  const addDocumentationRow = () => {
    setDocumentationItems((prev) => [...prev, createEmptyDocumentation(date)]);
  };

  const removeDocumentationRow = async (idx: number) => {
    const targetDoc = documentationItems[idx];
    if (!targetDoc) return;

    const scope = resolveDailyDocumentationScope(targetDoc);
    const sharedId = targetDoc.sharedPhotoId;
    const isLinkedInWeekly =
      Boolean(sharedId) &&
      scope === 'shared' &&
      hasDocumentationContent(targetDoc) &&
      (project.weeklyReports ?? []).some((r) =>
        (r.documentationItems ?? []).some((w) => w.sharedPhotoId === sharedId)
      );

    if (isLinkedInWeekly && sharedId) {
      const ok = await requestConfirm({
        tone: 'danger',
        title: 'Delete Shared Photo?',
        message:
          'This photo is linked with a Weekly Progress Report. Deleting it will remove it from both Daily Logs and Weekly Reports. To keep it in the Weekly Report only, switch its visibility to "Weekly Only" instead.',
        confirmLabel: 'Delete from Both',
      });
      if (!ok) return;
      setRemovedSharedPhotoIds((prev) =>
        prev.includes(sharedId) ? prev : [...prev, sharedId]
      );
    }

    setDocumentationItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadDocPhoto = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetDocId = documentationItems[idx]?.id;
    const capturedProjectId = activeProjectId;
    try {
      const uploaded = await uploadOrStageProjectImage({
        file,
        projectId: capturedProjectId,
        category: 'daily_log',
      });
      if (
        uploaded &&
        targetDocId &&
        useProjectStore.getState().activeProjectId === capturedProjectId
      ) {
        setDocumentationItems((prev) =>
          prev.map((doc) =>
            doc.id === targetDocId
              ? {
                  ...doc,
                  photoDataUrl: uploaded.url,
                  photoName: uploaded.name,
                }
              : doc
          )
        );
      }
    } catch (err) {
      void showAlert({
        tone: 'danger',
        title: 'Photo Upload Failed',
        message: err instanceof Error ? err.message : 'Failed to load photo.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const [modalTarget, setModalTarget] = useState<DailyLogModalTarget | null>(null);

  const openAddModal = (kind: DailyLogModalTarget['kind']) => {
    switch (kind) {
      case 'worker':
        setModalTarget({
          kind: 'worker',
          index: null,
          item: {
            role: isVerticalMast ? 'Skilled' : 'Carpenter',
            count: 1,
            names: '',
            hours: 8,
          },
        });
        break;
      case 'activity':
        setModalTarget({
          kind: 'activity',
          index: null,
          item: createEmptyActivity(selectedFoundations[0] ?? '', date),
        });
        break;
      case 'equipment':
        setModalTarget({
          kind: 'equipment',
          index: null,
          item: createEmptyEquipment(),
        });
        break;
      case 'delay':
        setModalTarget({
          kind: 'delay',
          index: null,
          item: createEmptyDelay(),
        });
        break;
      case 'visitor':
        setModalTarget({
          kind: 'visitor',
          index: null,
          item: createEmptyVisitor(),
        });
        break;
      case 'documentation':
        setModalTarget({
          kind: 'documentation',
          index: null,
          item: createEmptyDocumentation(date),
        });
        break;
    }
  };

  const handleSaveModalTarget = (saved: DailyLogModalTarget) => {
    switch (saved.kind) {
      case 'worker':
        setWorkersTouched(true);
        if (saved.index === null) {
          setWorkers((prev) => [...prev, saved.item]);
        } else {
          setWorkers((prev) =>
            prev.map((w, i) => (i === saved.index ? saved.item : w))
          );
        }
        break;
      case 'activity':
        if (saved.index === null) {
          setActivities((prev) => [...prev, saved.item]);
        } else {
          setActivities((prev) =>
            prev.map((a, i) => (i === saved.index ? saved.item : a))
          );
        }
        break;
      case 'equipment':
        if (saved.index === null) {
          setEquipmentItems((prev) => [...prev, saved.item]);
        } else {
          setEquipmentItems((prev) =>
            prev.map((eq, i) => (i === saved.index ? saved.item : eq))
          );
        }
        break;
      case 'delay':
        if (saved.index === null) {
          setDelayItems((prev) => [...prev, saved.item]);
        } else {
          setDelayItems((prev) =>
            prev.map((d, i) => (i === saved.index ? saved.item : d))
          );
        }
        break;
      case 'visitor':
        if (saved.index === null) {
          setVisitorItems((prev) => [...prev, saved.item]);
        } else {
          setVisitorItems((prev) =>
            prev.map((v, i) => (i === saved.index ? saved.item : v))
          );
        }
        break;
      case 'documentation':
        if (saved.index === null) {
          setDocumentationItems((prev) => [...prev, saved.item]);
        } else {
          setDocumentationItems((prev) =>
            prev.map((doc, i) => (i === saved.index ? saved.item : doc))
          );
        }
        break;
    }
    setModalTarget(null);
  };

  const handleDeleteModalTarget = (target: DailyLogModalTarget) => {
    if (target.index === null) return;
    const idx = target.index;
    switch (target.kind) {
      case 'worker':
        removeWorkerRow(idx);
        break;
      case 'activity':
        removeActivityRow(idx);
        break;
      case 'equipment':
        removeEquipmentRow(idx);
        break;
      case 'delay':
        removeDelayRow(idx);
        break;
      case 'visitor':
        removeVisitorRow(idx);
        break;
      case 'documentation':
        removeDocumentationRow(idx);
        break;
    }
    setModalTarget(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const cleanActivities = activities
      .map((a) => ({
        ...a,
        sharedActivityId: ensureSharedActivityId(a, 'sact'),
        shareScope: resolveDailyActivityScope(a),
        date: resolveDailyActivityDate(a, date),
        description: a.description.trim(),
        remarks: a.remarks?.trim() || '',
      }))
      .filter((a) => a.description.length > 0);

    const autoSummary =
      cleanActivities
        .map(
          (a) =>
            `${a.foundationId ? `[${a.foundationId}] ` : ''}${a.description} (${a.status})`
        )
        .join('; ') || 'Site monitoring & routine daily check.';

    const derivedSummary =
      activitiesSummaryEdited && activitiesSummary.trim()
        ? activitiesSummary.trim()
        : cleanActivities.length > 0
          ? autoSummary
          : activitiesSummary.trim() || autoSummary;

    const cleanEquipments = equipmentItems
      .map((eq) => ({
        ...eq,
        name: eq.name.trim(),
        status: eq.status.trim() || 'Operational',
        remarks: eq.remarks?.trim() || '',
      }))
      .filter((eq) => eq.name.length > 0);

    const cleanDelays = delayItems
      .map((d) => ({
        ...d,
        description: d.description.trim(),
        impact: d.impact.trim(),
        remarks: d.remarks?.trim() || '',
      }))
      .filter((d) => d.description.length > 0);

    const cleanVisitors = visitorItems
      .map((v) => ({
        ...v,
        name: v.name.trim(),
        roleOrCompany: v.roleOrCompany.trim(),
        purpose: v.purpose.trim(),
        remarks: v.remarks?.trim() || '',
      }))
      .filter((v) => v.name.length > 0);

    const cleanDocumentation = documentationItems
      .filter((doc) => hasDocumentationContent(doc))
      .map((doc) => ({
        ...doc,
        sharedPhotoId: ensureSharedPhotoId(doc, 'sdoc'),
        shareScope: resolveDailyDocumentationScope(doc),
        date: resolveDailyDocDate(doc, date),
        location: doc.location?.trim() || undefined,
        description: doc.description.trim(),
        remarks: doc.remarks?.trim() || '',
      }));

    const activeWorkers = workers.filter((w) => w.count > 0);

    const trimmedProject = projectName.trim() || project.projectName;
    const trimmedLocation = location.trim() || project.location;
    const trimmedPreparedBy = preparedBy.trim() || project.preparedBy;

    const payload: Omit<DailyActivityLogEntry, 'id' | 'totalWorkers' | 'totalManHours'> = {
      projectName: trimmedProject,
      location: trimmedLocation,
      preparedBy: trimmedPreparedBy,
      date,
      dayNumber,
      weather,
      weatherNotes: weatherNotes.trim(),
      activitiesSummary: derivedSummary,
      activities: cleanActivities,
      foundationsWorked: selectedFoundations,
      workers: activeWorkers,
      materialsOnSite: [],
      cementUsedBags: 0,
      sandUsedBags: 0,
      gravelUsedBags: 0,
      equipmentItems: cleanEquipments,
      delayItems: cleanDelays,
      visitorItems: cleanVisitors,
      safetyOfficer: undefined,
      safetyLogs: [],
      documentationItems: cleanDocumentation,
      equipmentOnSite: cleanEquipments.map((eq) => `${eq.qty}x ${eq.name}`).join(', '),
      safetyAndVisitors: cleanVisitors.map((v) => v.name).join(', '),
      nextDayPlan: '',
      issuesOrDelays:
        cleanDelays.map((d) => d.description).join('; ') || 'None.',
      dsrData:
        dsrData.selectedPhotoIds && dsrData.selectedPhotoIds.length > 0
          ? {
              ...dsrData,
              selectedPhotoIds: dsrData.selectedPhotoIds.filter((id) =>
                cleanDocumentation.some((d) => d.id === id && Boolean(d.photoDataUrl))
              ),
            }
          : dsrData,
    };

    if (editingLogId) {
      updateDailyLog(editingLogId, payload, {
        removedSharedPhotoIds,
        removedSharedActivityIds,
      });
      const nextNumAfterEdit =
        latestLog && editingLogId === latestLog.id
          ? Math.max(1, dayNumber + 1)
          : nextDayNum;
      resetFormForNewEntry(nextNumAfterEdit);
    } else {
      addDailyLog(payload, {
        removedSharedPhotoIds,
        removedSharedActivityIds,
      });
      resetFormForNewEntry(dayNumber + 1);
    }
    setActiveTab('history');
  };

  return (
    <div className="p-3 sm:p-4 max-w-5xl w-full mx-auto space-y-3">
      {/* Unified Panel Tab Switcher (Desktop, Tablet & Mobile) */}
      <div className="sticky top-[3.75rem] z-20 flex items-center justify-between gap-2 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('form')}
          className={`flex-1 min-h-10 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'form'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          {editingLogId ? `Edit Daily Log #${dayNumber}` : '+ Daily Log Input'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex-1 min-h-10 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'history'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Saved Logs ({project.dailyLogs.length})
        </button>
      </div>

      {activeTab === 'form' ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden"
        >
          {/* Form Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50/80">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-sky-600" />
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                {editingLogId ? 'Edit Daily Site Log' : 'New Daily Site Log'}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              {project.dailyLogs.length > 0 && !editingLogId && (
                <button
                  type="button"
                  onClick={handleCopyPreviousCrewAndEquipment}
                  title="Copy Last Crew & Equipment"
                  className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-2.5 sm:px-2 py-2 sm:py-1 rounded-lg sm:rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs sm:text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-sky-600" />
                  <span className="sm:hidden">Copy Previous</span>
                  <span className="hidden sm:inline">Copy Last Crew &amp; Equipment</span>
                </button>
              )}
              {editingLogId && (
                <button
                  type="button"
                  onClick={() => resetFormForNewEntry()}
                  className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-2.5 sm:px-2 py-2 sm:py-1 rounded-lg sm:rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs sm:text-[11px] font-semibold text-slate-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  Cancel Edit
                </button>
              )}
            </div>
          </div>

          <div className="p-3 sm:p-4 space-y-4">
            {/* 1. Project Name & Log Header Info */}
            <section className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1. Project &amp; Log Info
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
                <label className="sm:col-span-7 block">
                  <span className="font-semibold text-slate-700">Project Name</span>
                  <input
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => {
                      setMetaTouched(true);
                      setProjectName(e.target.value);
                    }}
                    placeholder="e.g. Guyed Mast Tower – Mast 2"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 sm:py-1.5 font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-slate-700 flex items-center justify-between gap-1">
                    <span>Date</span>
                    {getWeekdayName(date) && (
                      <span className="text-[11px] font-bold text-sky-700">
                        {getWeekdayName(date)}
                      </span>
                    )}
                  </span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setDate(nextDate);
                      if (!editingLogId) {
                        setActivities((prev) => {
                          const updatedPrev = prev.map((a) =>
                            !a.description.trim() && !(a.remarks ?? '').trim()
                              ? { ...a, date: nextDate }
                              : a
                          );
                          const nonEmpty = updatedPrev.filter((a) =>
                            hasActivityContent(a)
                          );
                          const existingSharedIds = new Set(
                            nonEmpty
                              .map((a) => a.sharedActivityId)
                              .filter((id): id is string => Boolean(id))
                          );
                          for (const rid of removedSharedActivityIds) {
                            existingSharedIds.add(rid);
                          }
                          const linkedActsForNewDate =
                            collectSharedWeeklyActivitiesForDailyDate(
                              project.weeklyReports,
                              nextDate,
                              existingSharedIds
                            );
                          const mergedActs = [...nonEmpty, ...linkedActsForNewDate];
                          return mergedActs.length > 0
                            ? mergedActs
                            : [createEmptyActivity(selectedFoundations[0] ?? '', nextDate)];
                        });
                        setDocumentationItems((prev) => {
                          const updatedPrev = prev.map((d) =>
                            !d.photoDataUrl && !d.description.trim()
                              ? { ...d, date: nextDate }
                              : d
                          );
                          const nonEmpty = updatedPrev.filter((d) =>
                            hasDocumentationContent(d)
                          );
                          const removedSet = new Set(removedSharedPhotoIds);
                          const linkedForNewDate =
                            collectSharedWeeklyPhotosForDailyDate(
                              project.weeklyReports,
                              nextDate,
                              nonEmpty
                            ).filter(
                              (d) =>
                                !d.sharedPhotoId ||
                                !removedSet.has(d.sharedPhotoId)
                            );
                          const merged = [...nonEmpty, ...linkedForNewDate];
                          return merged.length > 0
                            ? merged
                            : [createEmptyDocumentation(nextDate)];
                        });
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 sm:py-1.5 text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="sm:col-span-2 block">
                  <span className="font-semibold text-slate-700">Day #</span>
                  <input
                    type="number"
                    min={1}
                    value={dayNumber}
                    onChange={(e) => {
                      setDayNumberTouched(true);
                      setDayNumber(Math.max(1, Number(e.target.value) || 1));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 sm:py-1.5 text-center font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Site Location</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => {
                      setMetaTouched(true);
                      setLocation(e.target.value);
                    }}
                    placeholder="e.g. Mt. Labo, Camarines Norte"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 sm:py-1.5 text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Prepared By / Lead</span>
                  <input
                    type="text"
                    value={preparedBy}
                    onChange={(e) => {
                      setMetaTouched(true);
                      setPreparedBy(e.target.value);
                    }}
                    placeholder="Site Engineer / Foreman"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 sm:py-1.5 text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>
            </section>

            {/* 2. Weather */}
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Weather Condition
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {WEATHER_OPTIONS.map(({ value, label, Icon }) => {
                  const active = weather === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setWeather(value)}
                      className={`flex items-center justify-center gap-1.5 min-h-10 sm:min-h-0 px-2 py-2 rounded-lg border text-xs sm:text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={weatherNotes}
                onChange={(e) => setWeatherNotes(e.target.value)}
                placeholder="Optional weather notes (e.g. Clear AM, dense fog/drizzle afternoon)"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 sm:py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </section>

            <DailyLogManpowerSection
              workers={workers}
              roles={ROLES}
              totalWorkers={totalPreviewWorkers}
              date={date}
              presentAttendanceCount={presentAttendanceOnDate.length}
              onSyncAttendance={() => {
                setWorkersTouched(false);
                setWorkers(
                  buildDailyLogManpowerFromAttendance(
                    manpowerSeedProject,
                    date,
                    { preparedBy, safetyOfficer: defaultSafetyOfficer }
                  )
                );
              }}
              onAddWorkerRow={addWorkerRow}
              onOpenAddModal={() => openAddModal('worker')}
              onOpenEditModal={(w, idx) =>
                setModalTarget({ kind: 'worker', index: idx, item: { ...w } })
              }
              onRemoveWorkerRow={removeWorkerRow}
              onUpdateWorkerRow={updateWorkerRow}
            />

            <DailyLogActivitiesSection
              isVerticalMast={isVerticalMast}
              isLidarProject={isLidarProject}
              logDate={date}
              weeklyReports={project.weeklyReports}
              activities={activities}
              activitiesSummary={activitiesSummary}
              onActivitiesSummaryChange={setActivitiesSummary}
              selectedFoundations={selectedFoundations}
              onToggleFoundation={toggleFoundation}
              foundations={foundations}
              lidarLocations={lidarLocations}
              verticalMastSections={verticalMastSections}
              verticalMastGuyLayers={verticalMastGuyLayers}
              customLocations={project.customActivityLocations}
              activityStatuses={ACTIVITY_STATUS_OPTIONS}
              onAddActivityRow={addActivityRow}
              onOpenAddModal={() => openAddModal('activity')}
              onOpenEditModal={(act, idx) =>
                setModalTarget({ kind: 'activity', index: idx, item: { ...act } })
              }
              onRemoveActivityRow={(idx) => void removeActivityRow(idx)}
              onUpdateActivityRow={updateActivityRow}
            />

            {/* 5. Equipments (Table Format) */}
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <Wrench className="w-3.5 h-3.5 text-sky-600" />
                  5. Equipments
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addEquipmentRow}
                    className="hidden md:inline text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    + Add Equipment
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddModal('equipment')}
                    className="md:hidden inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Equipment
                  </button>
                </div>
              </div>

              {/* Mobile Compact Cards */}
              <div className="md:hidden space-y-2">
                {equipmentItems.map((eq, idx) => (
                  <div
                    key={eq.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {eq.name.trim() || (
                            <span className="text-slate-400 italic font-normal">
                              Unnamed equipment
                            </span>
                          )}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-700">
                          {eq.qty}x
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-[10px] font-semibold text-slate-700">
                          {eq.status || 'Operational'}
                        </span>
                      </div>
                      {eq.remarks && (
                        <div className="text-[11px] text-slate-500 truncate">
                          {eq.remarks}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setModalTarget({ kind: 'equipment', index: idx, item: { ...eq } })
                        }
                        aria-label="Edit equipment"
                        title="Edit Equipment"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEquipmentRow(idx)}
                        aria-label="Remove equipment"
                        title="Remove Equipment"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Equipment / Tool</th>
                      <th className="px-2 py-1.5 font-semibold w-16 text-center">Qty</th>
                      <th className="px-2 py-1.5 font-semibold w-28">Status</th>
                      <th className="px-2 py-1.5 font-semibold">Remarks</th>
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {equipmentItems.map((eq, idx) => (
                      <tr key={eq.id}>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={eq.name}
                            onChange={(e) =>
                              updateEquipmentRow(idx, { name: e.target.value })
                            }
                            placeholder="e.g. Concrete Mixer"
                            className="w-full min-w-[115px] rounded border border-slate-300 px-1.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min={0}
                            value={eq.qty}
                            onChange={(e) =>
                              updateEquipmentRow(idx, {
                                qty: Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold text-center text-slate-900 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={eq.status}
                            onChange={(e) =>
                              updateEquipmentRow(idx, { status: e.target.value })
                            }
                            placeholder="Operational"
                            className="w-full min-w-[85px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={eq.remarks ?? ''}
                            onChange={(e) =>
                              updateEquipmentRow(idx, { remarks: e.target.value })
                            }
                            placeholder="Remarks"
                            className="w-full min-w-[80px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="pr-1.5 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => removeEquipmentRow(idx)}
                            aria-label="Remove equipment"
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 6. Delays (Table Format) */}
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  6. Delays / Issues
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addDelayRow}
                    className="hidden md:inline text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    + Add Delay
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddModal('delay')}
                    className="md:hidden inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Delay
                  </button>
                </div>
              </div>

              {/* Mobile Compact Cards */}
              <div className="md:hidden space-y-2">
                {delayItems.map((d, idx) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-900">
                        {d.description.trim() || (
                          <span className="text-slate-400 italic font-normal">
                            No delay recorded (tap Edit to enter)
                          </span>
                        )}
                      </div>
                      {(d.impact || d.remarks) && (
                        <div className="text-[11px] text-slate-600">
                          {d.impact && (
                            <span className="font-medium text-amber-800">
                              Impact: {d.impact}
                            </span>
                          )}
                          {d.impact && d.remarks && ' · '}
                          {d.remarks && <span>{d.remarks}</span>}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setModalTarget({ kind: 'delay', index: idx, item: { ...d } })
                        }
                        aria-label="Edit delay"
                        title="Edit Delay"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDelayRow(idx)}
                        aria-label="Remove delay"
                        title="Remove Delay"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Delay / Issue Description</th>
                      <th className="px-2 py-1.5 font-semibold w-28">Impact</th>
                      <th className="px-2 py-1.5 font-semibold">Action / Remarks</th>
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {delayItems.map((d, idx) => (
                      <tr key={d.id}>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={d.description}
                            onChange={(e) =>
                              updateDelayRow(idx, { description: e.target.value })
                            }
                            placeholder="e.g. Heavy fog & slippery haul trail"
                            className="w-full min-w-[130px] rounded border border-slate-300 px-1.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={d.impact}
                            onChange={(e) =>
                              updateDelayRow(idx, { impact: e.target.value })
                            }
                            placeholder="e.g. Hauling slowed"
                            className="w-full min-w-[85px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={d.remarks ?? ''}
                            onChange={(e) =>
                              updateDelayRow(idx, { remarks: e.target.value })
                            }
                            placeholder="Action taken"
                            className="w-full min-w-[85px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="pr-1.5 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => removeDelayRow(idx)}
                            aria-label="Remove delay"
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 7. Visitors (Table Format) */}
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                  7. Visitors
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={addVisitorRow}
                    className="hidden md:inline text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    + Add Visitor
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddModal('visitor')}
                    className="md:hidden inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Visitor
                  </button>
                </div>
              </div>

              {/* Mobile Compact Cards */}
              <div className="md:hidden space-y-2">
                {visitorItems.map((v, idx) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-bold text-slate-900">
                        {v.name.trim() || (
                          <span className="text-slate-400 italic font-normal">
                            No visitor entered (tap Edit)
                          </span>
                        )}
                      </div>
                      {(v.roleOrCompany || v.purpose) && (
                        <div className="text-[11px] text-slate-600">
                          {[v.roleOrCompany, v.purpose].filter(Boolean).join(' · ')}
                        </div>
                      )}
                      {v.remarks && (
                        <div className="text-[11px] text-slate-500">{v.remarks}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setModalTarget({ kind: 'visitor', index: idx, item: { ...v } })
                        }
                        aria-label="Edit visitor"
                        title="Edit Visitor"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeVisitorRow(idx)}
                        aria-label="Remove visitor"
                        title="Remove Visitor"
                        className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Visitor Name</th>
                      <th className="px-2 py-1.5 font-semibold">Company / Role</th>
                      <th className="px-2 py-1.5 font-semibold">Purpose</th>
                      <th className="px-2 py-1.5 font-semibold">Remarks</th>
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitorItems.map((v, idx) => (
                      <tr key={v.id}>
                        <td className="px-1.5 py-1">
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) =>
                              updateVisitorRow(idx, { name: e.target.value })
                            }
                            placeholder="Name"
                            className="w-full min-w-[95px] rounded border border-slate-300 px-1.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={v.roleOrCompany}
                            onChange={(e) =>
                              updateVisitorRow(idx, { roleOrCompany: e.target.value })
                            }
                            placeholder="Company / Role"
                            className="w-full min-w-[90px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={v.purpose}
                            onChange={(e) =>
                              updateVisitorRow(idx, { purpose: e.target.value })
                            }
                            placeholder="Inspection / Visit"
                            className="w-full min-w-[90px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="text"
                            value={v.remarks ?? ''}
                            onChange={(e) =>
                              updateVisitorRow(idx, { remarks: e.target.value })
                            }
                            placeholder="Notes"
                            className="w-full min-w-[75px] rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                          />
                        </td>
                        <td className="pr-1.5 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => removeVisitorRow(idx)}
                            aria-label="Remove visitor"
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <DailyLogDsrSection
              dsrData={dsrData}
              onChange={setDsrData}
              documentationItems={documentationItems}
              defaultSiteType={project.reportDetails?.siteType || 'Greenfield'}
              defaultTowerType={
                project.reportDetails?.towerType ||
                (project.towerHeightM ? `${project.towerHeightM}m Guyed Mast` : '')
              }
              defaultTowerHeight={
                project.reportDetails?.towerHeight ||
                (project.towerHeightM ? `${project.towerHeightM} m` : '')
              }
              defaultLatitude={project.reportDetails?.latitude || ''}
              defaultLongitude={project.reportDetails?.longitude || ''}
              defaultPreparedMobile={project.reportDetails?.preparedMobile || ''}
              defaultPreparedPosition={
                project.reportDetails?.preparedTitle || 'Project Engineer'
              }
            />

            <DailyLogDocumentationSection
              documentationItems={documentationItems}
              logDate={date}
              weeklyReports={project.weeklyReports}
              onAddRow={addDocumentationRow}
              onMobileAdd={() => openAddModal('documentation')}
              onOpenPicker={() => setPhotoPickerOpen(true)}
              onOpenModal={(doc, idx) =>
                setModalTarget({
                  kind: 'documentation',
                  index: idx,
                  item: { ...doc },
                })
              }
              onRemoveRow={(idx) => void removeDocumentationRow(idx)}
              onUpdateRow={updateDocumentationRow}
              onUploadPhoto={handleUploadDocPhoto}
            />

            <button
              type="submit"
              className="w-full min-h-12 md:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl md:rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm md:text-xs font-bold py-3 md:py-2.5 px-4 transition cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {editingLogId ? 'Update Daily Log' : 'Save Daily Log'}
            </button>
          </div>
        </form>
      ) : (
        <DailyLogsHistoryFeed
          project={project}
          sortedDailyLogs={sortedDailyLogs}
          onLoadLogForEdit={handleLoadLogForEdit}
          onBatchPrint={() => setBatchPrintOpen(true)}
        />
      )}

      <DailyLogRowEditorModal
        target={modalTarget}
        logDate={date}
        weeklyReports={project.weeklyReports}
        isVerticalMast={isVerticalMast}
        isLidarProject={isLidarProject}
        roles={ROLES}
        activityStatuses={ACTIVITY_STATUS_OPTIONS}
        foundations={foundations}
        lidarLocations={lidarLocations}
        verticalMastSections={verticalMastSections}
        verticalMastGuyLayers={verticalMastGuyLayers}
        onClose={() => setModalTarget(null)}
        onSave={handleSaveModalTarget}
        onDelete={handleDeleteModalTarget}
      />

      {batchPrintOpen && (
        <DailyLogBatchPrintModal
          project={project}
          onClose={() => setBatchPrintOpen(false)}
        />
      )}

      <ProjectPhotoPickerModal
        open={photoPickerOpen}
        project={project}
        title={`Link Photo to Daily Log (${date})`}
        contextKind="daily_log"
        targetDate={date}
        onClose={() => setPhotoPickerOpen(false)}
        onSelect={(picked) => {
          const newDoc: DailyLogDocumentationItem = {
            id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sharedPhotoId: picked.sharedPhotoId,
            shareScope: 'shared',
            date: picked.date || date,
            location: picked.location,
            sourceDriveFileId: picked.sourceDriveFileId,
            photoDataUrl: picked.photoDataUrl,
            photoName: picked.photoName,
            description: picked.description || '',
            remarks: picked.remarks || '',
          };
          setDocumentationItems((prev) => {
            const nonEmpty = prev.filter((d) => hasDocumentationContent(d));
            const existingIdx = nonEmpty.findIndex(
              (d) =>
                (newDoc.sharedPhotoId &&
                  d.sharedPhotoId === newDoc.sharedPhotoId) ||
                (d.photoDataUrl && d.photoDataUrl === newDoc.photoDataUrl)
            );
            if (existingIdx >= 0) {
              return nonEmpty.map((d, i) =>
                i === existingIdx ? { ...d, ...newDoc, id: d.id } : d
              );
            }
            return [...nonEmpty, newDoc];
          });
        }}
      />
    </div>
  );
}
