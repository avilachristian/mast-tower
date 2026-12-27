import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
  History,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import {
  ACCESS_ROLE_PRESETS,
  ALL_MODULE_PERMISSIONS,
  expandEffectivePermissions,
  MODULE_PERMISSION_META,
  type AccessUser,
  type AuditEntry,
  type ModulePermission,
  type StaffPermission,
} from '@/shared/api/access';
import { ApiError, apiClient } from '@/shared/api/client';
import { useFeedbackStore } from '@/shared/state/feedbackStore';

const MODULE_GROUPS = [
  'Construction & Field',
  'Inventory & Hauling',
  'Workforce & Docs',
] as const;

export function AccountAccessPanel() {
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const [users, setUsers] = useState<AccessUser[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Account Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AccessUser | null>(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<ModulePermission[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AccessUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

  // Audit Log
  const [showAudit, setShowAudit] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const loadUsersAndProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.listUsers();
      setUsers(res.users);
      setProjects(res.projects);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load user accounts.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsersAndProjects();
  }, [loadUsersAndProjects]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await apiClient.listAuditLogs({ limit: 35 });
      setAuditEntries(res.entries);
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof ApiError ? err.message : 'Unable to load audit logs.',
      });
    } finally {
      setAuditLoading(false);
    }
  }, [pushToast]);

  const projectNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) map.set(p.id, p.name);
    return map;
  }, [projects]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery]);

  const staffCount = useMemo(
    () => users.filter((u) => u.role === 'staff').length,
    [users]
  );
  const activeStaffCount = useMemo(
    () => users.filter((u) => u.role === 'staff' && u.isActive).length,
    [users]
  );

  const openCreateModal = () => {
    setEditingUser(null);
    setUsername('');
    setDisplayName('');
    setPassword('');
    setSelectedPermissions(['hauling', 'reports_hub']);
    setSelectedProjectIds(projects.map((p) => p.id));
    setIsActive(true);
    setFormOpen(true);
  };

  const openEditModal = (u: AccessUser) => {
    setEditingUser(u);
    setUsername(u.username);
    setDisplayName(u.displayName);
    setPassword('');
    setSelectedPermissions(Array.from(expandEffectivePermissions(u.permissions)));
    setSelectedProjectIds(u.projectIds);
    setIsActive(u.isActive);
    setFormOpen(true);
  };

  const togglePermission = (perm: ModulePermission) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const applyPreset = (perms: readonly ModulePermission[]) => {
    setSelectedPermissions([...perms]);
  };

  const toggleProjectAssignment = (pid: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPermissions.length === 0) {
      pushToast({
        tone: 'warning',
        message: 'Select at least one app module permission for this account.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const res = await apiClient.updateUser(editingUser.id, {
          displayName: displayName.trim(),
          permissions: selectedPermissions as StaffPermission[],
          projectIds: selectedProjectIds,
          isActive,
        });
        setUsers((prev) =>
          prev.map((u) => (u.id === res.user.id ? res.user : u))
        );
        pushToast({
          tone: 'success',
          message: `Updated access for "${res.user.displayName}".`,
        });
      } else {
        const res = await apiClient.createUser({
          username: username.trim().toLowerCase(),
          displayName: displayName.trim(),
          password,
          permissions: selectedPermissions as StaffPermission[],
          projectIds: selectedProjectIds,
        });
        setUsers((prev) => [...prev, res.user]);
        pushToast({
          tone: 'success',
          message: `Created account "${res.user.username}".`,
        });
      }
      setFormOpen(false);
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Unable to save user account.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (target: AccessUser) => {
    const nextActive = !target.isActive;
    const confirmed = await requestConfirm({
      tone: nextActive ? 'info' : 'warning',
      title: nextActive ? 'Reactivate Account?' : 'Suspend Account?',
      message: nextActive
        ? `Allow "${target.displayName}" (@${target.username}) to sign in again?`
        : `Suspend "${target.displayName}" (@${target.username}) and immediately sign out all active sessions?`,
      confirmLabel: nextActive ? 'Activate' : 'Suspend',
    });
    if (!confirmed) return;

    try {
      const res = await apiClient.updateUser(target.id, { isActive: nextActive });
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      pushToast({
        tone: 'success',
        message: nextActive
          ? `Reactivated "${target.username}".`
          : `Suspended "${target.username}".`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof ApiError ? err.message : 'Update failed.',
      });
    }
  };

  const handleDeleteUser = async (target: AccessUser) => {
    const confirmed = await requestConfirm({
      tone: 'danger',
      title: 'Delete Team Account?',
      message: `Permanently delete "@${target.username}" (${target.displayName})?`,
      detail: 'Past audit logs are preserved, but this account will be permanently removed.',
      confirmLabel: 'Delete Account',
    });
    if (!confirmed) return;

    try {
      await apiClient.deleteUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      pushToast({
        tone: 'success',
        message: `Deleted account "@${target.username}".`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        message: err instanceof ApiError ? err.message : 'Delete failed.',
      });
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 8) return;
    setResettingPassword(true);
    try {
      await apiClient.resetUserPassword(resetTarget.id, newPassword);
      pushToast({
        tone: 'success',
        message: `Password reset for "@${resetTarget.username}". Active sessions cleared.`,
      });
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      pushToast({
        tone: 'error',
        message:
          err instanceof ApiError ? err.message : 'Password reset failed.',
      });
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Summary */}
      <div className="border border-stone-300 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-950 flex items-center gap-2">
              <Shield className="w-4 h-4 text-neutral-700" />
              <span>Team Access Accounts &amp; Module Permissions</span>
            </h3>
            <p className="text-[11px] text-neutral-600 mt-0.5">
              Create user logins with access to individual modules (Hauling, Materials, Equipment, Payroll, Daily Logs, Inspection, Reports) or full app access across chosen projects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !showAudit;
                setShowAudit(next);
                if (next) void loadAudit();
              }}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>{showAudit ? 'Hide Audit Log' : 'Audit Trail'}</span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 min-h-9 px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-200">
          <div className="border border-stone-200 bg-[#F7F6F2] px-3 py-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Scoped Team Accounts
            </div>
            <div className="text-base font-bold text-neutral-950 tabular-nums">
              {activeStaffCount} active / {staffCount} total
            </div>
          </div>
          <div className="border border-stone-200 bg-[#F7F6F2] px-3 py-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Cloud Projects Available
            </div>
            <div className="text-base font-bold text-neutral-950 tabular-nums">
              {projects.length} synced project{projects.length === 1 ? '' : 's'}
            </div>
          </div>
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search accounts by username or name..."
              className="w-full min-h-9 pl-8 pr-3 py-1.5 border border-stone-300 bg-white text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Loading / Error */}
      {loading ? (
        <div className="border border-stone-300 bg-white p-8 flex items-center justify-center gap-2 text-xs text-neutral-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading team accounts from Cloudflare D1...</span>
        </div>
      ) : error ? (
        <div className="border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadUsersAndProjects()}
            className="px-3 py-1 border border-rose-300 bg-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="border border-stone-300 bg-white divide-y divide-stone-200">
          {filteredUsers.map((u) => {
            const expanded = Array.from(expandEffectivePermissions(u.permissions));
            const isProtected = u.role !== 'staff';
            const hasFullModules =
              u.role === 'super_admin' ||
              expanded.length === ALL_MODULE_PERMISSIONS.length;

            return (
              <div
                key={u.id}
                className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  !u.isActive ? 'bg-stone-50/80 opacity-75' : ''
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-neutral-950">
                      {u.displayName}
                    </span>
                    <span className="text-xs font-mono text-neutral-500">
                      @{u.username}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] font-mono font-bold uppercase ${
                        u.role === 'super_admin'
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : u.role === 'safety_officer'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-sky-300 bg-sky-50 text-sky-800'
                      }`}
                    >
                      {u.role === 'super_admin'
                        ? 'Owner / Full Admin'
                        : u.role === 'safety_officer'
                          ? 'Safety Officer'
                          : 'Scoped Account'}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] font-mono uppercase ${
                        u.isActive
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </div>

                  {u.role === 'super_admin' ? (
                    <p className="text-[11px] text-neutral-600">
                      Full administrative access to all projects, modules, backups, Drive integration, and account settings.
                    </p>
                  ) : u.role === 'safety_officer' ? (
                    <p className="text-[11px] text-neutral-600">
                      Managed by server secrets (`SAFETY_OFFICER_*`). Dedicated OSH Safety Workspace access.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1">
                        {hasFullModules ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-300 bg-emerald-50 text-[10px] font-semibold text-emerald-800">
                            <ShieldCheck className="w-3 h-3" />
                            All App Modules ({expanded.length})
                          </span>
                        ) : expanded.length === 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-300 bg-amber-50 text-[10px] font-semibold text-amber-800">
                            <ShieldAlert className="w-3 h-3" />
                            No modules assigned
                          </span>
                        ) : (
                          expanded.map((perm) => {
                            const meta = MODULE_PERMISSION_META.find(
                              (m) => m.id === perm
                            );
                            return (
                              <span
                                key={perm}
                                className="px-2 py-0.5 border border-stone-300 bg-[#F7F6F2] text-[10px] font-semibold text-neutral-800"
                              >
                                {meta?.label ?? perm}
                              </span>
                            );
                          })
                        )}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        <span className="font-semibold text-neutral-700">
                          Projects ({u.projectIds.length}):
                        </span>{' '}
                        {u.projectIds.length === 0
                          ? 'None assigned'
                          : u.projectIds
                              .map((pid) => projectNameById.get(pid) ?? pid)
                              .join(', ')}
                      </div>
                    </>
                  )}
                </div>

                {!isProtected && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Access</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setNewPassword('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white hover:border-neutral-950 text-xs font-semibold text-neutral-800 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset PW</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(u)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs font-semibold cursor-pointer ${
                        u.isActive
                          ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                          : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {u.isActive ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          <span>Suspend</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteUser(u)}
                      aria-label={`Delete ${u.username}`}
                      className="p-1.5 border border-stone-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-neutral-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Audit Log Panel */}
      {showAudit && (
        <div className="border border-stone-300 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-900">
              Recent Activity &amp; Access Audit Log
            </h4>
            <button
              type="button"
              onClick={() => void loadAudit()}
              disabled={auditLoading}
              className="px-2.5 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {auditLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
          {auditEntries.length === 0 ? (
            <p className="text-xs text-neutral-500">No audit entries recorded yet.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-stone-200 text-xs">
              {auditEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-neutral-900">
                      {entry.display_name}
                    </span>{' '}
                    <span className="text-neutral-500 font-mono text-[11px]">
                      (@{entry.username})
                    </span>{' '}
                    <span className="px-1.5 py-0.5 bg-stone-100 border border-stone-200 text-[10px] font-mono uppercase text-neutral-700">
                      {entry.domain} · {entry.action}
                    </span>
                    <div className="text-[11px] text-neutral-600 mt-0.5">
                      {entry.summary}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 shrink-0 tabular-nums">
                    {entry.created_at.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Account Modal */}
      {formOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingUser ? 'Edit Team Account' : 'Create Team Account'}
            className="fixed inset-0 z-50 bg-neutral-950/60 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setFormOpen(false)}
          >
            <div
              className="w-full max-w-3xl bg-white border border-stone-300 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-neutral-900" />
                  <h3 className="text-sm font-bold text-neutral-950">
                    {editingUser
                      ? `Edit Access — @${editingUser.username}`
                      : 'Create Team Access Account'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Close account modal"
                  className="p-1.5 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSubmitForm}
                className="flex-1 overflow-y-auto p-4 space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {!editingUser && (
                    <label className="space-y-1 block">
                      <span className="block text-[11px] font-bold uppercase text-neutral-600">
                        Username *
                      </span>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={64}
                        pattern="[a-zA-Z0-9][a-zA-Z0-9_.-]{2,63}"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. hauler.juan"
                        className="w-full min-h-9 px-3 py-1.5 border border-stone-300 bg-white text-neutral-900 font-mono"
                      />
                    </label>
                  )}

                  <label className="space-y-1 block">
                    <span className="block text-[11px] font-bold uppercase text-neutral-600">
                      Display Name *
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Juan Dela Cruz"
                      className="w-full min-h-9 px-3 py-1.5 border border-stone-300 bg-white text-neutral-900 font-semibold"
                    />
                  </label>

                  {!editingUser && (
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="block text-[11px] font-bold uppercase text-neutral-600">
                        Initial Password (min 8 chars) *
                      </span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        maxLength={200}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full min-h-9 px-3 py-1.5 border border-stone-300 bg-white text-neutral-900"
                      />
                    </label>
                  )}
                </div>

                {/* Quick Role Presets */}
                <div className="space-y-2 border-t border-stone-200 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                      Quick Access Presets
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPermissions([])}
                      className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-950 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCESS_ROLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.permissions)}
                        title={preset.description}
                        className="px-2.5 py-1 border border-stone-300 bg-[#F7F6F2] hover:border-neutral-950 text-[11px] font-semibold text-neutral-800 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Module Checkboxes by Group */}
                <div className="space-y-3 border-t border-stone-200 pt-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                    Allowed Modules &amp; Report Generation ({selectedPermissions.length} selected)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {MODULE_GROUPS.map((groupName) => (
                      <div
                        key={groupName}
                        className="border border-stone-200 bg-[#F7F6F2]/60 p-3 space-y-2"
                      >
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-600 border-b border-stone-200 pb-1">
                          {groupName}
                        </div>
                        <div className="space-y-2">
                          {MODULE_PERMISSION_META.filter(
                            (m) => m.group === groupName
                          ).map((mod) => {
                            const checked = selectedPermissions.includes(mod.id);
                            return (
                              <label
                                key={mod.id}
                                className="flex items-start gap-2 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePermission(mod.id)}
                                  className="mt-0.5 w-4 h-4 accent-neutral-950 shrink-0"
                                />
                                <span className="min-w-0">
                                  <span className="block text-[11.5px] font-bold text-neutral-900 leading-tight">
                                    {mod.label}
                                  </span>
                                  <span className="block text-[10.5px] text-neutral-500 leading-snug mt-0.5">
                                    {mod.description}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Assigned Projects */}
                <div className="space-y-2 border-t border-stone-200 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                      Assigned Cloud Projects ({selectedProjectIds.length}/{projects.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProjectIds(projects.map((p) => p.id))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                      >
                        <CheckSquare className="w-3 h-3" />
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProjectIds([])}
                        className="text-[11px] font-semibold text-neutral-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  {projects.length === 0 ? (
                    <div className="border border-dashed border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
                      No cloud-synced projects found yet. Sync a project to Cloudflare D1 first so accounts can be assigned to it.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto border border-stone-200 p-2 bg-[#F7F6F2]/50">
                      {projects.map((proj) => {
                        const checked = selectedProjectIds.includes(proj.id);
                        return (
                          <label
                            key={proj.id}
                            className="flex items-center gap-2 px-2 py-1.5 bg-white border border-stone-200 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleProjectAssignment(proj.id)}
                              className="w-4 h-4 accent-neutral-950"
                            />
                            <span className="text-xs font-semibold text-neutral-800 truncate">
                              {proj.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="min-h-9 px-3.5 py-1.5 border border-stone-300 bg-white text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-9 px-4 py-1.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
                  >
                    {saving
                      ? 'Saving...'
                      : editingUser
                        ? 'Save Access Changes'
                        : 'Create Account'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Reset Password Modal */}
      {resetTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reset Account Password"
            className="fixed inset-0 z-50 bg-neutral-950/60 flex items-center justify-center p-4"
            onClick={() => setResetTarget(null)}
          >
            <div
              className="w-full max-w-sm bg-white border border-stone-300 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-200 bg-[#F2F0EA] flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-950">
                  Reset Password — @{resetTarget.username}
                </h3>
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={handleResetPasswordSubmit}
                className="p-4 space-y-3 text-xs"
              >
                <label className="block space-y-1">
                  <span className="block text-[11px] font-bold uppercase text-neutral-600">
                    New Password (min 8 chars) *
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={200}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoFocus
                    className="w-full min-h-9 px-3 py-1.5 border border-stone-300 bg-white text-neutral-900"
                  />
                </label>
                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="px-3 py-1.5 border border-stone-300 bg-white font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resettingPassword || newPassword.length < 8}
                    className="px-3.5 py-1.5 bg-neutral-950 text-white font-mono uppercase tracking-wider disabled:opacity-60 cursor-pointer"
                  >
                    {resettingPassword ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
