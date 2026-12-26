import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { requestJson } from '@/shared/api/client';
import type {
  AccessUser,
  AuditEntry,
  SafetyOfficerSecretStatus,
  StaffPermission,
} from '@/shared/api/access';
import './access.css';

type AccountAuditPanelKind = 'accounts' | 'audit';
type AccountAuditContextValue = {
  openAccounts: () => void;
  openAudit: () => void;
};

const AccountAuditContext = createContext<AccountAuditContextValue | null>(null);

export function AccountAuditTriggers({
  placement = 'toolbar',
}: {
  placement?: 'toolbar' | 'sidebar';
}) {
  const context = useContext(AccountAuditContext);
  if (!context) return null;

  return (
    <div className={`access-owner-tools access-owner-tools--${placement} print:hidden`}>
      <button type="button" onClick={context.openAccounts}>
        Team accounts
      </button>
      <button type="button" onClick={context.openAudit}>
        Audit history
      </button>
    </div>
  );
}

function parseAuditDiff(
  raw: string
): Record<string, { old: unknown; new: unknown }> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const EMPTY_AUDIT_FILTERS = {
  projectId: '',
  userId: '',
  domain: '',
  from: '',
  to: '',
};

export function AccountAuditPanel({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<AccountAuditPanelKind | null>(null),
    [users, setUsers] = useState<AccessUser[]>([]),
    [projects, setProjects] = useState<{ id: string; name: string }[]>([]),
    [safetyStatus, setSafetyStatus] =
      useState<SafetyOfficerSecretStatus | null>(null),
    [editing, setEditing] = useState<AccessUser | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const [entries, setEntries] = useState<AuditEntry[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [filters, setFilters] = useState(EMPTY_AUDIT_FILTERS),
    [appliedFilters, setAppliedFilters] = useState(EMPTY_AUDIT_FILTERS);
  const auditReqRef = useRef(0);
  async function loadUsers() {
    const r = await requestJson<{
      users: AccessUser[];
      projects: { id: string; name: string }[];
      safetyOfficerStatus?: SafetyOfficerSecretStatus;
    }>('/api/admin/users');
    setUsers(r.users);
    setProjects(r.projects);
    setSafetyStatus(r.safetyOfficerStatus ?? null);
  }
  async function loadAudit(
    next?: string,
    filterOverride?: typeof EMPTY_AUDIT_FILTERS
  ) {
    const activeFilters = filterOverride ?? appliedFilters;
    const reqId = ++auditReqRef.current;
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(activeFilters))
        if (v)
          params.set(
            k,
            k === 'to'
              ? v + 'T23:59:59.999Z'
              : k === 'from'
                ? v + 'T00:00:00.000Z'
                : v
          );
      if (next) params.set('cursor', next);
      const r = await requestJson<{
        entries: AuditEntry[];
        nextCursor: string | null;
      }>('/api/admin/audit?' + params);
      if (reqId !== auditReqRef.current) return;
      setEntries((old) => (next ? [...old, ...r.entries] : r.entries));
      setCursor(r.nextCursor);
    } catch (e) {
      if (reqId !== auditReqRef.current) return;
      setError(
        e instanceof Error ? e.message : 'Unable to load audit history.'
      );
    } finally {
      if (reqId === auditReqRef.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (open) void loadUsers().catch((e) => setError(e.message));
  }, [open]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fd = new FormData(form),
      permissions = fd.getAll('permissions') as StaffPermission[],
      projectIds = fd.getAll('projectIds') as string[];
    const payload = {
      displayName: fd.get('displayName'),
      permissions,
      projectIds,
      ...(editing
        ? { isActive: fd.get('isActive') === 'on' }
        : { username: fd.get('username'), password: fd.get('password') }),
    };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await requestJson(
        '/api/admin/users' +
          (editing ? '/' + encodeURIComponent(editing.id) : ''),
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) }
      );
      setEditing(null);
      form.reset();
      await loadUsers();
      setNotice('Account saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save account.');
    } finally {
      setBusy(false);
    }
  }
  const closeModal = () => {
    setOpen(null);
    setEditing(null);
    setError('');
    setNotice('');
    setCursor(null);
  };
  const contextValue: AccountAuditContextValue = {
    openAccounts: () => {
      setOpen('accounts');
      setEditing(null);
      setError('');
      setNotice('');
    },
    openAudit: () => {
      setOpen('audit');
      setEditing(null);
      setError('');
      setNotice('');
      setCursor(null);
      setAppliedFilters(filters);
      void loadAudit(undefined, filters);
    },
  };

  return (
    <AccountAuditContext.Provider value={contextValue}>
      {children}
      {open && (
        <div
          className="access-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={open === 'accounts' ? 'Team accounts' : 'Audit history'}
        >
          <div className={`access-dialog access-page ${open === 'accounts' ? 'access-accounts-dialog' : ''}`}>
            <header>
              <h1>{open === 'accounts' ? 'Team accounts' : 'Audit history'}</h1>
              <button onClick={closeModal}>Close</button>
            </header>
            {error && (
              <p className="access-error" role="alert">
                {error}
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            {open === 'accounts' ? (
              <>
                {safetyStatus && (
                  <div
                    role="status"
                    className={`mb-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                      safetyStatus.configured && !safetyStatus.usernameCollision
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                        : 'border-amber-200 bg-amber-50/90 text-amber-950'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        Safety Officer Account Secrets
                      </span>
                      <span
                        className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold ${
                          safetyStatus.configured &&
                          !safetyStatus.usernameCollision
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {safetyStatus.usernameCollision
                          ? 'Username Conflict'
                          : safetyStatus.configured
                            ? 'Active on Worker'
                            : 'Secrets Not Detected'}
                      </span>
                    </div>
                    {safetyStatus.usernameCollision ? (
                      <p className="mt-1 text-[11px] leading-relaxed">
                        <code>SAFETY_OFFICER_USERNAME</code> matches an existing
                        Site Engineer or Admin Staff username. Change it to a
                        unique username in Worker Secrets so the Safety Officer
                        account can sign in.
                      </p>
                    ) : safetyStatus.configured ? (
                      <p className="mt-1 text-[11px] leading-relaxed">
                        <code>SAFETY_OFFICER_USERNAME</code> and{' '}
                        <code>SAFETY_OFFICER_PASSWORD</code> are bound on this
                        Worker and ready for sign-in
                        {safetyStatus.schemaMode === 'compat'
                          ? ' (running automatically in zero-migration compatibility mode).'
                          : '.'}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] leading-relaxed">
                        Missing on this Worker:{' '}
                        {!safetyStatus.hasUsername && (
                          <code>SAFETY_OFFICER_USERNAME</code>
                        )}
                        {!safetyStatus.hasUsername &&
                          !safetyStatus.hasPassword &&
                          ' and '}
                        {!safetyStatus.hasPassword && (
                          <code>SAFETY_OFFICER_PASSWORD</code>
                        )}
                        . In Cloudflare, add them under{' '}
                        <strong>
                          Workers &amp; Pages → mast-tower → Settings →
                          Variables and Secrets
                        </strong>{' '}
                        (not under a separate Pages project).
                      </p>
                    )}
                  </div>
                )}
                <div className="access-scroll access-account-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Access</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td>
                            {u.displayName}
                            <br />
                            {u.username}
                          </td>
                          <td>
                            {u.role === 'super_admin'
                              ? 'Site Engineer'
                              : u.role === 'safety_officer'
                                ? 'Safety Officer'
                                : 'Admin Staff'}
                          </td>
                          <td>
                            {u.role === 'safety_officer' ? (
                              <span>
                                Safety Officer / OSH reports (managed via server
                                secrets)
                              </span>
                            ) : (
                              <>
                                {u.permissions.join(', ')}
                                <br />
                                {u.projectIds
                                  .map(
                                    (id) =>
                                      projects.find((p) => p.id === id)?.name ??
                                      id
                                  )
                                  .join(', ')}
                              </>
                            )}
                          </td>
                          <td>{u.isActive ? 'Active' : 'Inactive'}</td>
                          <td>
                            {u.role === 'staff' && (
                              <button onClick={() => setEditing(u)}>
                                Edit account
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <h2>
                  {editing
                    ? 'Edit ' + editing.username
                    : 'Create staff account'}
                </h2>
                <form className="access-account-form" onSubmit={(e) => void save(e)} key={editing?.id ?? 'new'}>
                  <fieldset disabled={busy}>
                    {!editing && (
                      <div className="access-account-credentials">
                        <label>
                          Username
                          <input
                            name="username"
                            required
                            minLength={3}
                            maxLength={64}
                            autoComplete="off"
                          />
                        </label>
                        <label>
                          Initial password
                          <input
                            name="password"
                            type="password"
                            required
                            minLength={8}
                            maxLength={200}
                            autoComplete="new-password"
                          />
                        </label>
                      </div>
                    )}
                    <label>
                      Display name
                      <input
                        name="displayName"
                        required
                        defaultValue={editing?.displayName}
                      />
                    </label>
                    <div className="access-account-options">
                      <div>
                        <h3>Modules</h3>
                        <div className="access-account-checks">
                          {(['manpower_payroll', 'hauling_inventory'] as const).map(
                            (p) => (
                        <label key={p}>
                          <input
                            type="checkbox"
                            name="permissions"
                            value={p}
                            defaultChecked={
                              editing ? editing.permissions.includes(p) : true
                            }
                          />
                          {p === 'manpower_payroll'
                            ? 'Manpower & payroll'
                            : 'Hauling & inventory'}
                        </label>
                            )
                          )}
                        </div>
                      </div>
                      <div>
                        <h3>Assigned projects</h3>
                        <div className="access-account-checks">
                          {projects.map((p) => (
                      <label key={p.id}>
                        <input
                          type="checkbox"
                          name="projectIds"
                          value={p.id}
                          defaultChecked={editing?.projectIds.includes(p.id)}
                        />
                        {p.name}
                      </label>
                          ))}
                        </div>
                      </div>
                    </div>
                    {editing && (
                      <label>
                        <input
                          type="checkbox"
                          name="isActive"
                          defaultChecked={editing.isActive}
                        />
                        Active account
                      </label>
                    )}
                    <div className="access-toolbar">
                      <button type="submit">Save account</button>
                      {editing && (
                        <button type="button" onClick={() => setEditing(null)}>
                          Cancel edit
                        </button>
                      )}
                    </div>
                  </fieldset>
                </form>
                {editing && (
                  <form
                    key={editing.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const fd = new FormData(form);
                      setError('');
                      setNotice('');
                      setBusy(true);
                      void requestJson(
                        '/api/admin/users/' +
                          encodeURIComponent(editing.id) +
                          '/reset-password',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            password: fd.get('password'),
                          }),
                        }
                      )
                        .then(() => {
                          form.reset();
                          setEditing(null);
                          setNotice(
                            'Password reset. Existing staff sessions have been revoked.'
                          );
                        })
                        .catch((e) => setError(e.message))
                        .finally(() => setBusy(false));
                    }}
                  >
                    <label>
                      New password
                      <input
                        type="password"
                        name="password"
                        required
                        minLength={8}
                        maxLength={200}
                        autoComplete="new-password"
                      />
                    </label>
                    <button type="submit" disabled={busy}>
                      Reset password & revoke sessions
                    </button>
                  </form>
                )}
              </>
            ) : (
              <>
                <p>
                  History records changes accepted by the server. Offline owner
                  edits are attributed to the account uploading them at sync
                  time.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCursor(null);
                    setAppliedFilters(filters);
                    void loadAudit(undefined, filters);
                  }}
                >
                  <label>
                    Project
                    <select
                      value={filters.projectId}
                      onChange={(e) =>
                        setFilters({ ...filters, projectId: e.target.value })
                      }
                    >
                      <option value="">All projects (including deleted)</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Person
                    <select
                      value={filters.userId}
                      onChange={(e) =>
                        setFilters({ ...filters, userId: e.target.value })
                      }
                    >
                      <option value="">Everyone</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Module
                    <select
                      value={filters.domain}
                      onChange={(e) =>
                        setFilters({ ...filters, domain: e.target.value })
                      }
                    >
                      <option value="">All modules</option>
                      {[
                        'manpower_payroll',
                        'hauling_inventory',
                        'project',
                        'account',
                      ].map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    From (UTC)
                    <input
                      type="date"
                      value={filters.from}
                      onChange={(e) =>
                        setFilters({ ...filters, from: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    To (UTC)
                    <input
                      type="date"
                      value={filters.to}
                      onChange={(e) =>
                        setFilters({ ...filters, to: e.target.value })
                      }
                    />
                  </label>
                  <button type="submit" disabled={busy}>
                    Filter history
                  </button>
                </form>
                {!entries.length && <p>No history entries found.</p>}
                {entries.map((entry) => (
                  <article className="access-card" key={entry.id}>
                    <strong>{entry.summary}</strong>
                    <p>
                      {entry.display_name} ({entry.username}) ·{' '}
                      {new Date(entry.created_at).toLocaleString()} ·{' '}
                      {entry.domain}
                    </p>
                    <details>
                      <summary>View changed fields</summary>
                      <div className="access-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Field</th>
                              <th>Before</th>
                              <th>After</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(parseAuditDiff(entry.diff_json)).map(
                              ([field, v]) => (
                                <tr key={field}>
                                  <td>{field}</td>
                                  <td>
                                    <pre>{JSON.stringify(v?.old, null, 2)}</pre>
                                  </td>
                                  <td>
                                    <pre>{JSON.stringify(v?.new, null, 2)}</pre>
                                  </td>
                                </tr>
                              )
                            )}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  </article>
                ))}
                {cursor && (
                  <button
                    disabled={busy}
                    onClick={() => void loadAudit(cursor)}
                  >
                    Load more
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </AccountAuditContext.Provider>
  );
}
