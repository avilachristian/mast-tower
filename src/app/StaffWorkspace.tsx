import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Download,
  LogOut,
  Package,
  Printer,
  RefreshCw,
  Trash2,
  Truck,
  Users,
  WifiOff,
} from 'lucide-react';
import { requestJson, ApiError } from '@/shared/api/client';
import type {
  StaffWorkspaceDto,
  StaffCommand,
  StaffCommandType,
} from '@/shared/api/access';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useUiStore } from '@/shared/state/uiStore';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  MANPOWER_POSITIONS,
  computeCivilWorksPayrollPreview,
  computeHaulerPayrollPreview,
} from '@/entities/project/manpowerPayroll';
import {
  PayrollPrintModal,
  type PayrollSheetData,
} from '@/widgets/manpower/PayrollPrintModal';
import {
  downloadCivilWorksPayrollCsv,
  downloadHaulerPayrollCsv,
} from '@/entities/project/payrollCsvExport';
import type {
  ManpowerMember,
  HaulingLogEntry,
  CentralMaterialItem,
  HaulerPayoutRecord,
  CivilWorksPayrollSnapshot,
  HaulerPayrollSnapshot,
  PayrollPeriodType,
} from '@/entities/project/types';

type Submit = (
  type: StaffCommandType,
  payload: Record<string, unknown>
) => Promise<boolean>;

const INPUT_CLASS =
  'w-full min-h-10 sm:min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400';

const BTN_SECONDARY_CLASS =
  'inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

const BTN_PRIMARY_CLASS =
  'inline-flex items-center justify-center gap-1.5 min-h-10 sm:min-h-9 rounded-lg border border-sky-600 bg-sky-600 hover:bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-2xs';

const BTN_TABLE_CLASS =
  'inline-flex items-center justify-center gap-1 min-h-8 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors';

function Field({
  label,
  name,
  value,
  type = 'text',
  required = true,
  min,
  placeholder,
  className = '',
}: {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  min?: number;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="block text-[11px] font-semibold text-slate-600">
        {label}
      </span>
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        placeholder={placeholder}
        min={min ?? (type === 'number' ? 0 : undefined)}
        step={type === 'number' ? 'any' : undefined}
        className={`${INPUT_CLASS} ${type === 'number' ? 'tabular-nums' : ''}`}
      />
    </label>
  );
}

function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.currentTarget));
  return data as Record<string, string>;
}

function Section({
  title,
  subtitle,
  actions,
  className = '',
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {actions}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

export function StaffWorkspace() {
  const user = useAuthStore((s) => s.user)!;
  const logout = useAuthStore((s) => s.logout);
  const check = useAuthStore((s) => s.checkSession);
  const adminUiStyle = useUiStore((s) => s.adminUiStyle);
  const setAdminUiStyle = useUiStore((s) => s.setAdminUiStyle);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectId, setProjectId] = useState('');
  const [workspace, setWorkspace] = useState<StaffWorkspaceDto | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [tab, setTab] = useState('manpower_payroll');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState<StaffCommand | null>(null);

  useEffect(() => {
    let live = true;
    setProjectsLoading(true);
    void requestJson<{ projects: { id: string; name: string }[] }>(
      '/api/admin/staff/projects'
    )
      .then((r) => {
        if (live) {
          setProjects(r.projects);
          setProjectId(r.projects[0]?.id ?? '');
        }
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : 'Unable to load projects.');
      })
      .finally(() => {
        if (live) setProjectsLoading(false);
      });

    const tick = window.setInterval(() => void check(), 30000);
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      live = false;
      clearInterval(tick);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [check]);

  useEffect(() => {
    let live = true;
    setWorkspace(null);
    setPending(null);
    if (!projectId) {
      setWorkspaceLoading(false);
      return;
    }
    setWorkspaceLoading(true);
    void requestJson<{ workspace: StaffWorkspaceDto }>(
      `/api/admin/staff/projects/${encodeURIComponent(projectId)}/workspace`
    )
      .then((r) => {
        if (live) {
          setWorkspace(r.workspace);
          setTab((prev) =>
            r.workspace.permissions.includes(prev as StaffWorkspaceDto['permissions'][number])
              ? prev
              : (r.workspace.permissions[0] ?? '')
          );
        }
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : 'Unable to load workspace.');
      })
      .finally(() => {
        if (live) setWorkspaceLoading(false);
      });
    return () => {
      live = false;
    };
  }, [projectId]);

  async function refresh() {
    if (!projectId) return;
    setError('');
    setWorkspaceLoading(true);
    try {
      const r = await requestJson<{ workspace: StaffWorkspaceDto }>(
        `/api/admin/staff/projects/${encodeURIComponent(projectId)}/workspace`
      );
      setWorkspace(r.workspace);
      setMessage('Latest project records loaded.');
      pushToast({
        tone: 'info',
        title: 'Project Refreshed',
        message: 'Latest data loaded from server.',
      });
    } catch (e) {
      handleError(e);
    } finally {
      setWorkspaceLoading(false);
    }
  }

  function handleError(e: unknown) {
    const msg = e instanceof Error ? e.message : 'Unable to save.';
    setError(msg);
    if (
      e instanceof ApiError &&
      (e.status === 401 || e.status === 403 || e.status === 404)
    ) {
      setWorkspace(null);
      void check();
    }
  }

  async function send(command: StaffCommand): Promise<boolean> {
    setBusy(true);
    setError('');
    setMessage('Saving changes...');
    try {
      const r = await requestJson<{ workspace: StaffWorkspaceDto }>(
        `/api/admin/staff/projects/${encodeURIComponent(projectId)}/commands`,
        { method: 'POST', body: JSON.stringify(command) }
      );
      setWorkspace(r.workspace);
      setPending(null);
      setMessage('Saved to project.');
      pushToast({
        tone: 'success',
        title: 'Changes Saved',
        message: 'Project records updated.',
      });
      return true;
    } catch (e) {
      handleError(e);
      setMessage('Changes have not been confirmed as saved.');
      if (e instanceof ApiError && e.status < 500 && e.status !== 408) setPending(null);
      else setPending(command);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const submit: Submit = async (type, payload) => {
    if (!workspace || busy || !online || pending) return false;
    return send({
      operationId: crypto.randomUUID(),
      expectedVersion: workspace.version,
      type,
      payload,
    });
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-zone Top Navigation Header matching AdminWorkspace */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark & Staff Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 whitespace-nowrap truncate">
                Mast Tower · Field Staff Portal
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                <span>{user.displayName}</span>
                <span aria-hidden="true">·</span>
                <span>Staff Access</span>
              </div>
            </div>
          </div>

          {/* Zone 2: Assigned Project & Module Tabs */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <span className="whitespace-nowrap">Project:</span>
              <select
                aria-label="Assigned project"
                value={projectId}
                disabled={busy || Boolean(pending) || projectsLoading}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setError('');
                  setMessage('');
                }}
                className="min-h-10 sm:min-h-9 min-w-[180px] max-w-[260px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            {workspace && workspace.permissions.length > 0 && (
              <nav
                aria-label="Staff modules"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
              >
                {workspace.permissions.map((p) => {
                  const active = tab === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTab(p)}
                      className={`inline-flex items-center gap-1.5 min-h-9 sm:min-h-8 px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p === 'manpower_payroll' ? (
                        <Users className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {p === 'manpower_payroll'
                          ? 'Manpower & Payroll'
                          : 'Hauling & Inventory'}
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Zone 3: Theme Switcher, Refresh & Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Workspace style"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                aria-pressed={adminUiStyle === 'classic'}
                onClick={() => setAdminUiStyle('classic')}
                className={`min-h-9 sm:min-h-8 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  adminUiStyle === 'classic'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                aria-pressed={adminUiStyle === 'swiss'}
                onClick={() => setAdminUiStyle('swiss')}
                className={`min-h-9 sm:min-h-8 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  adminUiStyle === 'swiss'
                    ? 'bg-sky-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Layout A
              </button>
            </div>

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={!projectId || busy || !online || workspaceLoading}
              className={BTN_SECONDARY_CLASS}
              title="Refresh project records"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${workspaceLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className={BTN_SECONDARY_CLASS}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {!online && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
          >
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You are offline. Reconnect to load project records or save changes.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {pending && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>
              The connection was interrupted. Retry the same request to confirm whether your change was saved.
            </span>
            <button
              type="button"
              disabled={busy || !online}
              onClick={() => void send(pending)}
              className={BTN_PRIMARY_CLASS}
            >
              Retry save
            </button>
          </div>
        )}

        {message && !error && (
          <div role="status" className="text-xs text-slate-500 px-1 print:hidden">
            {message}
          </div>
        )}

        {projectsLoading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5 shadow-2xs">
            <div className="w-6 h-6 rounded-full border-2 border-sky-600 border-t-transparent animate-spin mx-auto" />
            <div className="text-xs font-semibold text-slate-600">
              Loading assigned projects...
            </div>
          </div>
        ) : !projects.length ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 shadow-2xs">
            <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-sm font-bold text-slate-900">No Assigned Projects</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Ask the Site Engineer to assign a project to your account to record manpower, payroll, or hauling entries.
            </p>
          </div>
        ) : workspaceLoading && !workspace ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5 shadow-2xs">
            <div className="w-6 h-6 rounded-full border-2 border-sky-600 border-t-transparent animate-spin mx-auto" />
            <div className="text-xs font-semibold text-slate-600">
              Loading project workspace...
            </div>
          </div>
        ) : workspace ? (
          <>
            {/* Project Summary Bar */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {workspace.context.reportDetails?.projectName?.trim() ||
                    workspace.context.projectName}
                </h1>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>{workspace.context.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>Contractor: {workspace.context.contractor}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Updated {workspace.context.lastUpdated}
                  </span>
                </div>
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {workspace.permissions.includes('manpower_payroll') && (
                  <span>
                    {(workspace.manpowerRoster ?? []).filter((m) => m.active).length} Active Personnel
                  </span>
                )}
                {workspace.permissions.includes('manpower_payroll') &&
                  workspace.permissions.includes('hauling_inventory') && (
                    <span aria-hidden="true" className="mx-2">
                      ·
                    </span>
                  )}
                {workspace.permissions.includes('hauling_inventory') && (
                  <span>{workspace.haulingLogs.length} Hauling Entries</span>
                )}
              </div>
            </div>

            <fieldset
              disabled={busy || !online || Boolean(pending)}
              key={projectId}
              className="space-y-5 min-w-0 disabled:opacity-75"
            >
              {tab === 'manpower_payroll' &&
                workspace.permissions.includes('manpower_payroll') && (
                  <Manpower workspace={workspace} submit={submit} />
                )}
              {tab === 'hauling_inventory' &&
                workspace.permissions.includes('hauling_inventory') && (
                  <Hauling workspace={workspace} submit={submit} />
                )}
            </fieldset>
          </>
        ) : null}
      </main>
    </div>
  );
}

function Manpower({
  workspace: w,
  submit,
}: {
  workspace: StaffWorkspaceDto;
  submit: Submit;
}) {
  const [editing, setEditing] = useState<ManpowerMember | null>(null);
  const [day, setDay] = useState(todayLocalIso());
  const [start, setStart] = useState(todayLocalIso());
  const [end, setEnd] = useState(todayLocalIso());
  const [kind, setKind] = useState<'civil' | 'hauler'>('civil');
  const [sheet, setSheet] = useState<PayrollSheetData | null>(null);
  const [payout, setPayout] = useState<HaulerPayoutRecord | null>(null);
  const [deductions, setDeductions] = useState<Record<string, number>>({});
  const [payouts, setPayouts] = useState<Record<string, number>>({});
  const [periodType, setPeriodType] = useState<PayrollPeriodType>('daily');

  const roster = w.manpowerRoster ?? [];
  const attendance = w.civilAttendance ?? [];
  const present = attendance.find((a) => a.date === day)?.presentMemberIds ?? [];
  const isRangeInverted = Boolean(start && end && start > end);

  const civil = isRangeInverted
    ? {
        rows: [],
        totalDaysWorked: 0,
        totalAmountPhp: 0,
        totalGrossPayPhp: 0,
        totalDeductionPhp: 0,
        totalNetPayPhp: 0,
      }
    : computeCivilWorksPayrollPreview(roster, attendance, start, end, deductions);

  const hauler = isRangeInverted
    ? {
        rows: [],
        totalHauledKg: 0,
        totalCredits: 0,
        totalEarnedPhp: 0,
        totalDeductionPhp: 0,
        rateConfig: w.haulingRateConfig,
      }
    : computeHaulerPayrollPreview(
        w.haulingLogs,
        w.haulerPayouts,
        roster,
        start,
        end,
        periodType,
        w.haulingRateConfig,
        deductions,
        w.haulerPayrollHistory
      );

  const reportProject = {
    ...w.context,
    haulingRateConfig: w.haulingRateConfig,
    civilAttendance: w.civilAttendance,
  };

  async function saveMember(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const v = values(e);
    if (
      await submit('member.save', {
        ...(editing ? { id: editing.id } : {}),
        name: v.name,
        category: v.category,
        position: v.position,
        dailyRatePhp: Number(v.dailyRatePhp),
        active: v.active === 'true',
        notes: v.notes,
      })
    ) {
      setEditing(null);
      form.reset();
    }
  }

  function preview() {
    if (isRangeInverted) return;
    const base = {
      id: 'preview',
      createdAt: new Date().toISOString(),
      periodType,
      startDate: start,
      endDate: end,
      title: `${kind === 'civil' ? 'Civil works' : 'Hauler'} payroll ${start} – ${end}`,
      status: 'generated' as const,
    };
    if (kind === 'civil') {
      setSheet({
        kind: 'civil',
        snapshot: {
          ...base,
          items: civil.rows,
          totalDaysWorked: civil.totalDaysWorked,
          totalAmountPhp: civil.totalAmountPhp,
          totalGrossPayPhp: civil.totalGrossPayPhp,
          totalDeductionPhp: civil.totalDeductionPhp,
          totalNetPayPhp: civil.totalNetPayPhp,
        },
      });
    } else {
      const items = hauler.rows.map((r) => {
        const payoutPhp = payouts[r.haulerName] ?? r.payoutReleasedPhp;
        return {
          ...r,
          payoutReleasedPhp: payoutPhp,
          netBalanceAfterPhp:
            Math.round(
              (r.overallBalanceDuePhp - payoutPhp - (r.deductionPhp ?? 0)) * 100
            ) / 100,
        };
      });
      setSheet({
        kind: 'hauler',
        snapshot: {
          ...base,
          items,
          totalHauledKg: hauler.totalHauledKg,
          totalCredits: hauler.totalCredits,
          totalEarnedPhp: hauler.totalEarnedPhp,
          totalDeductionPhp: hauler.totalDeductionPhp,
          totalPayoutPhp: items.reduce((a, r) => a + r.payoutReleasedPhp, 0),
          ...hauler.rateConfig,
        },
      });
    }
  }

  function exportPayroll(data: PayrollSheetData) {
    if (data.kind === 'civil') {
      downloadCivilWorksPayrollCsv(reportProject, data.snapshot);
    } else {
      downloadHaulerPayrollCsv(reportProject, data.snapshot);
    }
  }

  const civilWorkers = roster.filter(
    (m) => m.category === 'civil_works' && (m.active || present.includes(m.id))
  );
  const allPayrolls = [
    ...(w.civilPayrollHistory ?? []).map((snapshot) => ({
      kind: 'civil' as const,
      snapshot,
    })),
    ...(w.haulerPayrollHistory ?? []).map((snapshot) => ({
      kind: 'hauler' as const,
      snapshot,
    })),
  ];

  const handleTogglePayrollStatus = async (data: PayrollSheetData) => {
    const nextStatus = data.snapshot.status === 'paid' ? 'generated' : 'paid';
    const confirmed = await useFeedbackStore.getState().requestConfirm({
      tone: nextStatus === 'paid' ? 'info' : 'warning',
      title: nextStatus === 'paid' ? 'Mark Payroll as Paid?' : 'Revert Payroll to Generated?',
      message: `Mark "${data.snapshot.title}" (${data.snapshot.startDate} – ${data.snapshot.endDate}) as ${nextStatus}?`,
      detail:
        data.kind === 'hauler'
          ? nextStatus === 'paid'
            ? 'Linked hauler payout and deduction records will be created automatically.'
            : 'Linked hauler payout and deduction records for this payroll will be removed.'
          : undefined,
      confirmLabel: nextStatus === 'paid' ? 'Mark Paid' : 'Mark Generated',
    });
    if (!confirmed) return;

    await submit('payroll.status', {
      kind: data.kind,
      id: data.snapshot.id,
      status: nextStatus,
      paidDate: todayLocalIso(),
    });
  };

  return (
    <div className="space-y-5">
      {/* Worker & Hauler Roster */}
      <Section
        title="Worker & Hauler Roster"
        subtitle={`${roster.length} personnel registered · ${roster.filter((m) => m.active).length} active`}
      >
        {roster.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No workers added yet. Add your first civil worker or hauler below.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Position</th>
                  <th className="py-2.5 px-3 text-right">Daily Rate</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {roster.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {m.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{m.position}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                      ₱{m.dailyRatePhp.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-xs font-semibold ${
                          m.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {m.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right print:hidden">
                      <button
                        type="button"
                        onClick={() => setEditing(m)}
                        className={BTN_TABLE_CLASS}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
            {editing ? 'Edit Worker' : 'Add Worker'}
          </h3>
          <form
            key={editing?.id ?? 'new'}
            onSubmit={(e) => void saveMember(e)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <Field label="Name" name="name" value={editing?.name} />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Category
              </span>
              <select
                name="category"
                defaultValue={editing?.category ?? 'civil_works'}
                className={INPUT_CLASS}
              >
                <option value="civil_works">Civil works</option>
                <option value="hauler">Hauler</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Position
              </span>
              <select
                name="position"
                defaultValue={editing?.position ?? 'Laborer'}
                className={INPUT_CLASS}
              >
                {MANPOWER_POSITIONS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <Field
              label="Daily rate (PHP)"
              name="dailyRatePhp"
              type="number"
              value={editing?.dailyRatePhp ?? 0}
            />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Status
              </span>
              <select
                name="active"
                defaultValue={String(editing?.active ?? true)}
                className={INPUT_CLASS}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
            <Field
              label="Notes"
              name="notes"
              value={editing?.notes}
              required={false}
            />
            <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-2 pt-1">
              <button type="submit" className={BTN_PRIMARY_CLASS}>
                Save worker
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className={BTN_SECONDARY_CLASS}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </div>
      </Section>

      {/* Civil Works Attendance */}
      <Section
        title="Civil Works Attendance"
        subtitle={`${present.length} of ${civilWorkers.length} workers present on ${day}`}
        actions={
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span>Date</span>
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="min-h-10 sm:min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none tabular-nums"
            />
          </label>
        }
      >
        {civilWorkers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No civil works personnel in roster. Add civil works staff above to record daily attendance.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {civilWorkers.map((m) => {
              const checked = present.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    checked
                      ? 'border-sky-500 bg-sky-50 text-slate-900'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      void submit('attendance.save', {
                        date: day,
                        presentMemberIds: checked
                          ? present.filter((id) => id !== m.id)
                          : [...present, m.id],
                        notes:
                          attendance.find((a) => a.date === day)?.notes ?? '',
                      })
                    }
                    className="w-4 h-4 rounded accent-sky-600 cursor-pointer shrink-0"
                  />
                  <span className="truncate flex-1">{m.name}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {m.position}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </Section>

      {/* Prepare Payroll */}
      <Section
        title="Prepare Payroll"
        subtitle="Compute period earnings, adjust deductions/payouts, and generate saved payroll sheets"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              Period type
            </span>
            <select
              value={periodType}
              onChange={(e) => setPeriodType(e.target.value as PayrollPeriodType)}
              className={INPUT_CLASS}
            >
              {['daily', 'weekly', 'monthly', 'overall'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              Payroll
            </span>
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as 'civil' | 'hauler');
                setDeductions({});
                setPayouts({});
              }}
              className={INPUT_CLASS}
            >
              <option value="civil">Civil works</option>
              <option value="hauler">Haulers</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              From
            </span>
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              To
            </span>
            <input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>

        {isRangeInverted && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Start date ({start}) is after end date ({end}). Swap dates to compute payroll accurately.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setStart(end);
                setEnd(start);
              }}
              className={BTN_TABLE_CLASS}
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Swap Dates</span>
            </button>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3 text-right">Gross Earned</th>
                <th className="py-2.5 px-3 text-right">Deduction (PHP)</th>
                {kind === 'hauler' && (
                  <th className="py-2.5 px-3 text-right">Payout (PHP)</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {kind === 'civil' ? (
                civil.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-5 px-3 text-center text-slate-500"
                    >
                      {isRangeInverted
                        ? 'Adjust date range above to preview civil works payroll.'
                        : 'No civil works attendance recorded in this date range.'}
                    </td>
                  </tr>
                ) : (
                  civil.rows.map((r) => (
                    <tr key={r.memberId} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {r.name}{' '}
                        <span className="text-slate-400 tabular-nums">
                          · {r.daysPresent} days
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                        ₱{r.grossPayPhp.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          aria-label={`Deduction for ${r.name}`}
                          type="number"
                          min="0"
                          step="any"
                          value={deductions[r.memberId] ?? 0}
                          onChange={(e) =>
                            setDeductions({
                              ...deductions,
                              [r.memberId]: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-28 min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))
                )
              ) : hauler.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-5 px-3 text-center text-slate-500"
                  >
                    {isRangeInverted
                      ? 'Adjust date range above to preview hauler payroll.'
                      : 'No hauler records in this date range.'}
                  </td>
                </tr>
              ) : (
                hauler.rows.map((r) => (
                  <tr key={r.haulerName} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {r.haulerName}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                      ₱{r.grossEarnedPhp.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        aria-label={`Deduction for ${r.haulerName}`}
                        type="number"
                        min="0"
                        step="any"
                        value={deductions[r.haulerName] ?? 0}
                        onChange={(e) =>
                          setDeductions({
                            ...deductions,
                            [r.haulerName]: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-28 min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        aria-label={`Payout for ${r.haulerName}`}
                        type="number"
                        min="0"
                        step="any"
                        value={payouts[r.haulerName] ?? r.payoutReleasedPhp}
                        onChange={(e) =>
                          setPayouts({
                            ...payouts,
                            [r.haulerName]: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-28 min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <form
          onSubmit={(e) => {
            const form = e.currentTarget;
            const v = values(e);
            if (isRangeInverted) return;
            void submit('payroll.create', {
              kind,
              startDate: start,
              endDate: end,
              periodType,
              title: v.title,
              notes: v.notes,
              deductions,
              payouts,
            }).then((ok) => {
              if (ok) {
                setDeductions({});
                setPayouts({});
                form.reset();
              }
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end pt-1"
        >
          <Field label="Payroll title" name="title" value="Payroll" />
          <Field
            label="Notes"
            name="notes"
            required={false}
            className="lg:col-span-2"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isRangeInverted}
              className={BTN_PRIMARY_CLASS}
            >
              Save payroll
            </button>
            <button
              type="button"
              disabled={isRangeInverted}
              onClick={preview}
              className={BTN_SECONDARY_CLASS}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Preview / print payroll</span>
            </button>
          </div>
        </form>
      </Section>

      {/* Payroll History */}
      <Section
        title="Payroll History"
        subtitle="Marking a hauler payroll paid creates its linked payout and deduction records automatically"
      >
        {allPayrolls.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No saved payrolls yet. Prepare and save a payroll above.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3">Payroll</th>
                  <th className="py-2.5 px-3">Period</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {allPayrolls.map((data) => {
                  const amount =
                    data.kind === 'civil'
                      ? (data.snapshot as CivilWorksPayrollSnapshot)
                          .totalAmountPhp
                      : (data.snapshot as HaulerPayrollSnapshot).totalPayoutPhp;
                  const isPaid = data.snapshot.status === 'paid';
                  return (
                    <tr key={data.snapshot.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {data.snapshot.title}
                        </div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {data.kind} · {data.snapshot.periodType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-700">
                        {data.snapshot.startDate} – {data.snapshot.endDate}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                        ₱{amount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`font-semibold capitalize ${
                            isPaid ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {data.snapshot.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSheet(data)}
                            className={BTN_TABLE_CLASS}
                          >
                            Print
                          </button>
                          <button
                            type="button"
                            onClick={() => exportPayroll(data)}
                            className={BTN_TABLE_CLASS}
                          >
                            CSV
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleTogglePayrollStatus(data)}
                            className={BTN_TABLE_CLASS}
                          >
                            {isPaid ? 'Mark generated' : 'Mark paid'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Hauler Payouts & Deductions */}
      <Section
        title="Hauler Payouts & Deductions"
        subtitle="Record standalone advances, deductions, or review payroll-linked payouts"
      >
        <form
          key={payout?.id ?? 'new'}
          onSubmit={(e) => {
            const form = e.currentTarget;
            const v = values(e);
            void submit('payout.save', {
              ...(payout ? { id: payout.id } : {}),
              date: v.date,
              haulerName: v.haulerName,
              amountPhp: Number(v.amountPhp),
              kind: v.kind,
              notes: v.notes,
            }).then((ok) => {
              if (ok) {
                setPayout(null);
                form.reset();
              }
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <Field
            label="Date"
            name="date"
            type="date"
            value={payout?.date ?? todayLocalIso()}
          />
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              Hauler
            </span>
            <select
              name="haulerName"
              defaultValue={payout?.haulerName ?? ''}
              required
              className={INPUT_CLASS}
            >
              {!payout?.haulerName && (
                <option value="" disabled>
                  Select hauler...
                </option>
              )}
              {payout?.haulerName && !w.haulerNames.includes(payout.haulerName) && (
                <option value={payout.haulerName}>
                  {payout.haulerName} (Inactive)
                </option>
              )}
              {w.haulerNames.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-semibold text-slate-600">
              Type
            </span>
            <select
              name="kind"
              defaultValue={payout?.kind ?? 'payout'}
              className={INPUT_CLASS}
            >
              <option value="payout">Payout</option>
              <option value="deduction">Deduction</option>
            </select>
          </label>
          <Field
            label="Amount (PHP)"
            name="amountPhp"
            type="number"
            min={0.01}
            value={payout?.amountPhp}
          />
          <Field
            label="Notes"
            name="notes"
            value={payout?.notes}
            required={false}
          />
          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" className={BTN_PRIMARY_CLASS}>
              Save entry
            </button>
            {payout && (
              <button
                type="button"
                onClick={() => setPayout(null)}
                className={BTN_SECONDARY_CLASS}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {(w.haulerPayouts ?? []).length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Hauler</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 px-3">Notes</th>
                  <th className="py-2 px-3 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(w.haulerPayouts ?? []).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 tabular-nums text-slate-700">
                      {p.date}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900">
                      {p.haulerName}
                    </td>
                    <td className="py-2 px-3 capitalize text-slate-600">
                      {p.kind ?? 'payout'}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                      ₱{p.amountPhp.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-slate-500">
                      {p.notes || '—'}
                    </td>
                    <td className="py-2 px-3 text-right print:hidden">
                      {p.payrollSnapshotId ? (
                        <span className="text-[11px] text-slate-400">
                          Linked payroll
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPayout(p)}
                          className={BTN_TABLE_CLASS}
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {sheet && (
        <PayrollPrintModal
          project={reportProject}
          data={sheet}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

function csv(name: string, rows: unknown[][]) {
  const content = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? '')
              .replace(/"/g, '""')
              .replace(/^([=+@-])/, '\t$1') +
            '"'
        )
        .join(',')
    )
    .join('\r\n');
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function Hauling({
  workspace: w,
  submit,
}: {
  workspace: StaffWorkspaceDto;
  submit: Submit;
}) {
  const [trip, setTrip] = useState<HaulingLogEntry | null>(null);
  const [material, setMaterial] = useState<CentralMaterialItem | null>(null);
  const materials = w.centralMaterials ?? [];
  const inventorySummary = w.inventorySummary ?? [];

  return (
    <div className="space-y-5">
      {/* Hauling Log */}
      <Section
        title="Hauling Log"
        subtitle={`${w.haulingLogs.length} recorded deliveries · Rate: ₱${w.haulingRateConfig.ratePerBlockPhp.toLocaleString()} per ${w.haulingRateConfig.creditBlockKg.toLocaleString()} kg`}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                csv('hauling-report.csv', [
                  ['Project', w.context.projectName],
                  [
                    'Date',
                    'Hauler',
                    'Material',
                    'Quantity',
                    'Unit',
                    'Weight (kg)',
                    'Destination',
                    'Remarks',
                  ],
                  ...w.haulingLogs.map((l) => [
                    l.date,
                    l.haulerName,
                    l.itemLabel,
                    l.quantity,
                    l.unitLabel,
                    l.totalKg,
                    l.destinationFoundationId,
                    l.remarks,
                  ]),
                ])
              }
              className={BTN_SECONDARY_CLASS}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Export hauling CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className={BTN_SECONDARY_CLASS}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Print hauling &amp; inventory</span>
            </button>
          </>
        }
      >
        {w.haulingLogs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No hauling trips logged yet. Record the first delivery below.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Hauler</th>
                  <th className="py-2.5 px-3">Material</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Weight</th>
                  <th className="py-2.5 px-3">Destination</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {w.haulingLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 tabular-nums text-slate-700">
                      {l.date}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {l.haulerName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {l.itemLabel ?? l.material}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-900">
                      {l.quantity} {l.unitLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {l.totalKg} kg
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {l.destinationFoundationId}
                    </td>
                    <td className="py-2.5 px-3 text-right print:hidden">
                      <button
                        type="button"
                        onClick={() => setTrip(l)}
                        className={BTN_TABLE_CLASS}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 print:hidden">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            {trip ? 'Edit Hauling Entry' : 'Add Hauling Entry'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5 mb-3">
            Each entry records one material in a trip. Use the same trip number for materials delivered together.
          </p>
          <form
            key={trip?.id ?? 'new'}
            onSubmit={(e) => {
              const form = e.currentTarget;
              const v = values(e);
              void submit('hauling.save', {
                ...(trip
                  ? {
                      id: trip.id,
                      ...(trip.tripGroupId
                        ? { tripGroupId: trip.tripGroupId }
                        : {}),
                    }
                  : {}),
                date: v.date,
                haulerName: v.haulerName,
                materialId: v.materialId,
                tripNumber: Number(v.tripNumber),
                horsesUsed: Number(v.horsesUsed),
                tripsCount: Number(v.tripsCount),
                quantity: Number(v.quantity),
                kgPerUnit: Number(v.kgPerUnit),
                destinationFoundationId: v.destinationFoundationId,
                weather: v.weather,
                remarks: v.remarks,
              }).then((ok) => {
                if (ok) {
                  setTrip(null);
                  form.reset();
                }
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <Field
              label="Date"
              name="date"
              type="date"
              value={trip?.date ?? todayLocalIso()}
            />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Hauler
              </span>
              <select
                name="haulerName"
                defaultValue={trip?.haulerName ?? ''}
                required
                className={INPUT_CLASS}
              >
                {!trip?.haulerName && (
                  <option value="" disabled>
                    Select hauler...
                  </option>
                )}
                {trip?.haulerName && !w.haulerNames.includes(trip.haulerName) && (
                  <option value={trip.haulerName}>
                    {trip.haulerName} (Inactive)
                  </option>
                )}
                {w.haulerNames.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Material
              </span>
              <select
                name="materialId"
                defaultValue={trip?.materialId ?? ''}
                required
                className={INPUT_CLASS}
              >
                {!trip?.materialId && (
                  <option value="" disabled>
                    Select material...
                  </option>
                )}
                {trip?.materialId && !materials.some((m) => m.id === trip.materialId) && (
                  <option value={trip.materialId}>
                    {trip.itemLabel ?? trip.materialId} (Removed)
                  </option>
                )}
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.unit})
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Trip number"
              name="tripNumber"
              type="number"
              min={1}
              value={trip?.tripNumber ?? 1}
            />
            <Field
              label="Horses"
              name="horsesUsed"
              type="number"
              min={1}
              value={trip?.horsesUsed ?? 1}
            />
            <Field
              label="Trips"
              name="tripsCount"
              type="number"
              min={0}
              value={trip?.tripsCount ?? 1}
            />
            <Field
              label="Quantity"
              name="quantity"
              type="number"
              min={0.001}
              value={trip?.quantity}
            />
            <Field
              label="Weight per unit (kg)"
              name="kgPerUnit"
              type="number"
              min={0.001}
              value={trip?.kgPerUnit ?? 40}
            />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Destination
              </span>
              <select
                name="destinationFoundationId"
                defaultValue={trip?.destinationFoundationId ?? 'STOCKPILE'}
                className={INPUT_CLASS}
              >
                <option value="STOCKPILE">Stockpile</option>
                {w.destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Weather"
              name="weather"
              value={trip?.weather}
              required={false}
            />
            <Field
              label="Remarks"
              name="remarks"
              value={trip?.remarks}
              required={false}
              className="lg:col-span-2"
            />
            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2 pt-1">
              <button type="submit" className={BTN_PRIMARY_CLASS}>
                Save hauling entry
              </button>
              {trip && (
                <button
                  type="button"
                  onClick={() => setTrip(null)}
                  className={BTN_SECONDARY_CLASS}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </div>
      </Section>

      {/* Material Inventory */}
      <Section
        title="Material Inventory"
        subtitle={`${inventorySummary.length} tracked materials across Stock Yard & Site`}
        actions={
          <button
            type="button"
            onClick={() =>
              csv('inventory-report.csv', [
                ['Project', w.context.projectName],
                [
                  'Material',
                  'Unit',
                  'Yard stock',
                  'Hauled',
                  'Yard remaining',
                  'Used onsite',
                  'Onsite remaining',
                ],
                ...inventorySummary.map((r) => [
                  r.item.name,
                  r.item.unit,
                  r.stockYardTotalQty,
                  r.hauledQty,
                  r.stockYardRemainingQty,
                  r.usedOnSiteQty,
                  r.onSiteRemainingQty,
                ]),
              ])
            }
            className={BTN_SECONDARY_CLASS}
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export inventory CSV</span>
          </button>
        }
      >
        {inventorySummary.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            <Package className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
            No centralized materials defined yet. Add a material below.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3">Material</th>
                  <th className="py-2.5 px-3 text-right">Yard Stock</th>
                  <th className="py-2.5 px-3 text-right">Hauled</th>
                  <th className="py-2.5 px-3 text-right">Yard Remaining</th>
                  <th className="py-2.5 px-3 text-right">Used Onsite</th>
                  <th className="py-2.5 px-3 text-right">Onsite Remaining</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {inventorySummary.map((r) => (
                  <tr key={r.item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {r.item.name}{' '}
                      <span className="font-normal text-slate-400">
                        ({r.item.unit})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {r.stockYardTotalQty}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {r.hauledQty}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-900">
                      {r.stockYardRemainingQty}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {r.usedOnSiteQty}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {r.onSiteRemainingQty}
                    </td>
                    <td className="py-2.5 px-3 text-right print:hidden">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMaterial(r.item)}
                          className={BTN_TABLE_CLASS}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void useFeedbackStore
                              .getState()
                              .requestConfirm({
                                tone: 'danger',
                                title: 'Delete Material Item?',
                                message: `Remove "${r.item.name}" from Material Inventory?`,
                                confirmLabel: 'Delete Material',
                              })
                              .then((ok) => {
                                if (!ok) return;
                                void submit('material.delete', {
                                  id: r.item.id,
                                }).then((saved) => {
                                  if (saved && material?.id === r.item.id) {
                                    setMaterial(null);
                                  }
                                });
                              });
                          }}
                          className="inline-flex items-center justify-center gap-1 min-h-8 rounded-md border border-rose-200 bg-white hover:bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 print:hidden">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
            {material ? 'Edit Material' : 'Add Material'}
          </h3>
          <form
            key={material?.id ?? 'new'}
            onSubmit={(e) => {
              const form = e.currentTarget;
              const v = values(e);
              void submit('material.save', {
                ...(material ?? {}),
                name: v.name,
                category: v.category,
                unit: v.unit,
                haulingMaterialKey: v.haulingMaterialKey,
                targetQty: Number(v.targetQty),
                stockYardTotalQty: Number(v.stockYardTotalQty),
                onSiteOpeningQty: Number(v.onSiteOpeningQty),
                defaultKgPerUnit: Number(v.defaultKgPerUnit),
                remarks: v.remarks,
              }).then((ok) => {
                if (ok) {
                  setMaterial(null);
                  form.reset();
                }
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <Field label="Name" name="name" value={material?.name} />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Category
              </span>
              <select
                name="category"
                defaultValue={material?.category ?? 'shared'}
                className={INPUT_CLASS}
              >
                <option value="foundation">Foundation</option>
                <option value="vertical_mast">Vertical mast</option>
                <option value="shared">Shared</option>
              </select>
            </label>
            <Field label="Unit" name="unit" value={material?.unit ?? 'pcs'} />
            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Material type
              </span>
              <select
                name="haulingMaterialKey"
                defaultValue={material?.haulingMaterialKey ?? 'other'}
                className={INPUT_CLASS}
              >
                {[
                  'cement',
                  'sand',
                  'gravel',
                  'main_bar_a',
                  'chair_bar_a',
                  'main_bar_b',
                  'chair_bar_b',
                  'main_bar_c',
                  'chair_bar_c',
                  'rebar_20mm',
                  'anchor_rod',
                  'phenolic_board',
                  'tower_section',
                  'tower_accessory',
                  'other',
                ].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <Field
              label="Target quantity"
              name="targetQty"
              type="number"
              value={material?.targetQty ?? 0}
            />
            <Field
              label="Yard stock received"
              name="stockYardTotalQty"
              type="number"
              value={material?.stockYardTotalQty ?? 0}
            />
            <Field
              label="Onsite opening quantity"
              name="onSiteOpeningQty"
              type="number"
              value={material?.onSiteOpeningQty ?? 0}
            />
            <Field
              label="Default kg per unit"
              name="defaultKgPerUnit"
              type="number"
              value={material?.defaultKgPerUnit ?? 40}
            />
            <Field
              label="Remarks"
              name="remarks"
              value={material?.remarks}
              required={false}
              className="sm:col-span-2 lg:col-span-4"
            />
            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2 pt-1">
              <button type="submit" className={BTN_PRIMARY_CLASS}>
                Save material
              </button>
              {material && (
                <button
                  type="button"
                  onClick={() => setMaterial(null)}
                  className={BTN_SECONDARY_CLASS}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </div>
      </Section>

      {/* Hauling Rates */}
      <Section
        title="Hauling Rates"
        subtitle="Configure completed weight block and rate per credit block for hauler payroll"
        className="print:hidden"
      >
        <form
          key={JSON.stringify(w.haulingRateConfig)}
          onSubmit={(e) => {
            const v = values(e);
            void submit('rates.save', {
              creditBlockKg: Number(v.creditBlockKg),
              ratePerBlockPhp: Number(v.ratePerBlockPhp),
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end max-w-2xl"
        >
          <Field
            label="Credit block (kg)"
            name="creditBlockKg"
            type="number"
            min={0.01}
            value={w.haulingRateConfig.creditBlockKg}
          />
          <Field
            label="Rate per block (PHP)"
            name="ratePerBlockPhp"
            type="number"
            min={0}
            value={w.haulingRateConfig.ratePerBlockPhp}
          />
          <div>
            <button type="submit" className={BTN_PRIMARY_CLASS}>
              Save rates
            </button>
          </div>
        </form>
      </Section>
    </div>
  );
}
