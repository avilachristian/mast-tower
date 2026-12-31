import { Hono } from 'hono';
import type { AdminSessionUser, Env, ProjectRow, AdminUserRow } from './types';
import {
  ensureSeededSafetyOfficerUser,
  getSafetyOfficerConfigStatus,
  hashPassword,
  isSafetyOfficerRow,
  sessionDto,
  sha256Hex,
} from './auth';
import { auditStatement, diffRecords, projectChanges } from './audit';
import {
  applyCommand,
  CommandError,
  exact,
  object,
  parseCommand,
  str,
  workspaceDto,
} from './staffDomain';
import {
  applyScopedStatePatch,
  buildRedactedProjectState,
} from './scopedProjectState';
import {
  ALL_STAFF_PERMISSIONS,
  canAccess,
  canUploadProjectMedia,
  expandEffectivePermissions,
  type StaffPermission,
} from '../src/shared/api/access';
import {
  MAX_GOOGLE_DRIVE_UPLOAD_BYTES,
  normalizeIsoDate,
  PROJECT_FILE_CATEGORY_ORDER,
} from '../src/entities/project/projectFiles';
import type {
  MastProjectState,
  ProjectFileCategory,
  ProjectFileItem,
} from '../src/entities/project/types';
import type { D1PreparedStatement } from './cloudflareTypes';
import {
  ensureProjectCategoryDriveFolder,
  fetchGoogleDriveFileStream,
  getGoogleDriveAccessToken,
  GoogleDriveConfigError,
  moveGoogleDriveFileToFolder,
  trashGoogleDriveFile,
  uploadFileToGoogleDrive,
} from './googleDriveService';
import {
  R2UploadRejectedError,
  uploadImageToR2,
  type MediaCategory,
} from './r2Service';

type Persist = (
  env: Env,
  row: ProjectRow,
  next: MastProjectState,
  now: string
) => D1PreparedStatement;
export function accessRoutes(
  persist: Persist,
  invalidate: (url: string, row: ProjectRow, env: Env) => Promise<void>,
  linkMedia?: (
    env: Env,
    projectId: string,
    next: MastProjectState
  ) => Promise<void>
) {
  const app = new Hono<{
    Bindings: Env;
    Variables: { adminUser?: AdminSessionUser };
  }>();
  app.onError((err, c) =>
    err instanceof SyntaxError
      ? c.json({ error: 'Invalid JSON request.', code: 'INVALID_REQUEST' }, 400)
      : err instanceof CommandError
        ? c.json(
            {
              error: err.message,
              code: err.status === 409 ? 'VERSION_CONFLICT' : 'INVALID_REQUEST',
            },
            err.status
          )
        : c.json(
            {
              error: 'The request could not be saved. Please retry.',
              code: 'SAVE_FAILED',
            },
            500
          )
  );
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  });
  app.use('/users*', async (c, next) => {
    if (c.get('adminUser')?.role !== 'super_admin')
      return c.json({ error: 'Site Engineer access required.' }, 403);
    await next();
  });
  app.use('/audit*', async (c, next) => {
    if (c.get('adminUser')?.role !== 'super_admin')
      return c.json({ error: 'Site Engineer access required.' }, 403);
    await next();
  });
  app.get('/users', async (c) => {
    const config = getSafetyOfficerConfigStatus(c.env);
    if (config.configured) {
      await ensureSeededSafetyOfficerUser(c.env).catch(() => undefined);
    }
    const rows = await c.env.DB.prepare(
      'SELECT * FROM admin_users ORDER BY created_at'
    ).all<AdminUserRow>();
    const users = await Promise.all(
      rows.results.map((r) => sessionDto(c.env, r))
    );
    const configuredUsername =
      c.env.SAFETY_OFFICER_USERNAME?.trim().toLowerCase() ?? '';
    const safetyRow = configuredUsername
      ? rows.results.find(
          (r) =>
            isSafetyOfficerRow(r) &&
            r.username.toLowerCase() === configuredUsername
        )
      : rows.results.find((r) => isSafetyOfficerRow(r) && r.is_active === 1);
    const collidingRow = configuredUsername
      ? rows.results.find(
          (r) =>
            r.username.toLowerCase() === configuredUsername &&
            !isSafetyOfficerRow(r)
        )
      : undefined;
    const safetyOfficerStatus = {
      configured: config.configured,
      hasUsername: config.hasUsername,
      hasPassword: config.hasPassword,
      provisioned: Boolean(safetyRow),
      schemaMode: !safetyRow
        ? ('unprovisioned' as const)
        : safetyRow.role === 'safety_officer'
          ? ('native' as const)
          : ('compat' as const),
      usernameCollision: Boolean(collidingRow),
    };
    const projects = await c.env.DB.prepare(
      'SELECT id, name FROM projects ORDER BY name'
    ).all<{ id: string; name: string }>();
    return c.json({ users, projects: projects.results, safetyOfficerStatus });
  });
  function permissions(v: unknown): StaffPermission[] {
    if (
      !Array.isArray(v) ||
      v.some((x) => !ALL_STAFF_PERMISSIONS.includes(x as StaffPermission))
    )
      throw new CommandError('Invalid permissions.');
    return [...new Set(v)] as StaffPermission[];
  }
  async function assignments(env: Env, v: unknown): Promise<string[]> {
    if (
      !Array.isArray(v) ||
      v.some((x) => typeof x !== 'string') ||
      v.length > 1000
    )
      throw new CommandError('Invalid project assignments.');
    const ids = [...new Set(v)] as string[];
    for (const id of ids)
      if (
        !(await env.DB.prepare('SELECT id FROM projects WHERE id = ?')
          .bind(id)
          .first())
      )
        throw new CommandError('Unknown project assignment.');
    return ids;
  }
  const accountAudit = (
    env: Env,
    actor: AdminSessionUser,
    id: string,
    before: unknown,
    after: unknown,
    action: string
  ) =>
    auditStatement(
      env,
      actor,
      null,
      [
        {
          domain: 'account',
          entity: 'user_account',
          entityId: id,
          action,
          diff: diffRecords(before, after),
        },
      ],
      crypto.randomUUID(),
      null,
      null
    );
  app.post('/users', async (c) => {
    const body = object(await c.req.json());
    exact(body, [
      'username',
      'displayName',
      'password',
      'permissions',
      'projectIds',
    ]);
    const username = str(body.username, 64).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,63}$/.test(username))
      throw new CommandError(
        'Username must contain 3–64 letters, numbers, dots, dashes or underscores.'
      );
    const displayName = str(body.displayName);
    if (
      typeof body.password !== 'string' ||
      body.password.length < 8 ||
      body.password.length > 200
    )
      throw new CommandError('Use a password of 8 to 200 characters.');
    const password = body.password;
    if (
      await c.env.DB.prepare(
        'SELECT id FROM admin_users WHERE LOWER(username) = ?'
      )
        .bind(username)
        .first()
    )
      throw new CommandError('Username already exists.', 409);
    const perms = permissions(body.permissions),
      projectIds = await assignments(c.env, body.projectIds),
      id = crypto.randomUUID(),
      now = new Date().toISOString(),
      actor = c.get('adminUser')!;
    const user = {
      id,
      username,
      displayName,
      role: 'staff',
      permissions: perms,
      projectIds,
      isActive: true,
    };
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO admin_users (id,username,display_name,password_hash,created_at,updated_at,role,permissions_json,is_active,created_by) VALUES (?,?,?,?,?,?,'staff',?,1,?)"
      ).bind(
        id,
        username,
        displayName,
        await hashPassword(password),
        now,
        now,
        JSON.stringify(perms),
        actor.id
      ),
      accountAudit(c.env, actor, id, null, user, 'CREATE'),
      ...projectIds.map((pid) =>
        c.env.DB.prepare(
          'INSERT INTO admin_user_projects(user_id,project_id) VALUES (?,?)'
        ).bind(id, pid)
      ),
    ]);
    return c.json({ user }, 201);
  });
  app.patch('/users/:id', async (c) => {
    const id = c.req.param('id'),
      row = await c.env.DB.prepare('SELECT * FROM admin_users WHERE id = ?')
        .bind(id)
        .first<AdminUserRow>();
    if (!row) throw new CommandError('Account not found.', 404);
    if (row.role === 'super_admin')
      throw new CommandError('The Site Engineer account is protected.', 403);
    if (isSafetyOfficerRow(row))
      throw new CommandError(
        'The Safety Officer account is managed via server secrets.',
        403
      );
    const body = object(await c.req.json());
    exact(body, ['displayName', 'permissions', 'projectIds', 'isActive']);
    const before = await sessionDto(c.env, row),
      displayName =
        body.displayName === undefined
          ? row.display_name
          : str(body.displayName),
      perms =
        body.permissions === undefined
          ? before.permissions
          : permissions(body.permissions),
      projectIds =
        body.projectIds === undefined
          ? before.projectIds
          : await assignments(c.env, body.projectIds);
    if (body.isActive !== undefined && typeof body.isActive !== 'boolean')
      throw new CommandError('Invalid account status.');
    const active = body.isActive ?? before.isActive;
    const after = {
      ...before,
      displayName,
      permissions: perms,
      projectIds,
      isActive: active,
    };
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE admin_users SET display_name = ?, permissions_json = ?, is_active = ?, updated_at = ? WHERE id = ? AND role = ?'
      ).bind(
        displayName,
        JSON.stringify(perms),
        active ? 1 : 0,
        new Date().toISOString(),
        id,
        'staff'
      ),
      accountAudit(c.env, c.get('adminUser')!, id, before, after, 'UPDATE'),
      c.env.DB.prepare(
        'DELETE FROM admin_user_projects WHERE user_id = ?'
      ).bind(id),
      ...projectIds.map((pid) =>
        c.env.DB.prepare(
          'INSERT INTO admin_user_projects(user_id,project_id) VALUES (?,?)'
        ).bind(id, pid)
      ),
      ...(!active
        ? [
            c.env.DB.prepare(
              'DELETE FROM admin_sessions WHERE user_id = ?'
            ).bind(id),
          ]
        : []),
    ]);
    return c.json({ user: after });
  });
  app.post('/users/:id/reset-password', async (c) => {
    const id = c.req.param('id'),
      row = await c.env.DB.prepare('SELECT * FROM admin_users WHERE id = ?')
        .bind(id)
        .first<AdminUserRow>();
    if (!row) throw new CommandError('Account not found.', 404);
    if (row.role === 'super_admin')
      throw new CommandError('The Site Engineer account is protected.', 403);
    if (isSafetyOfficerRow(row))
      throw new CommandError(
        'The Safety Officer account password is managed via server secrets.',
        403
      );
    const body = object(await c.req.json());
    exact(body, ['password']);
    if (
      typeof body.password !== 'string' ||
      body.password.length < 8 ||
      body.password.length > 200
    )
      throw new CommandError('Use a password of 8 to 200 characters.');
    const password = body.password;
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?'
      ).bind(await hashPassword(password), new Date().toISOString(), id),
      accountAudit(
        c.env,
        c.get('adminUser')!,
        id,
        { reset: false },
        { reset: true },
        'PASSWORD_RESET'
      ),
      c.env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(id),
    ]);
    return c.json({ ok: true });
  });
  app.delete('/users/:id', async (c) => {
    const id = c.req.param('id'),
      row = await c.env.DB.prepare('SELECT * FROM admin_users WHERE id = ?')
        .bind(id)
        .first<AdminUserRow>();
    if (!row) throw new CommandError('Account not found.', 404);
    if (row.role === 'super_admin')
      throw new CommandError('The Site Engineer account is protected.', 403);
    if (isSafetyOfficerRow(row))
      throw new CommandError(
        'The Safety Officer account is managed via server secrets.',
        403
      );
    const before = await sessionDto(c.env, row);
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM admin_user_projects WHERE user_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM admin_users WHERE id = ? AND role = ?').bind(
        id,
        'staff'
      ),
      accountAudit(c.env, c.get('adminUser')!, id, before, null, 'DELETE'),
    ]);
    return c.json({ ok: true });
  });
  app.use('/staff/*', async (c, next) => {
    if (c.get('adminUser')?.role === 'safety_officer') {
      return c.json({ error: 'Staff workspace access required.' }, 403);
    }
    await next();
  });
  app.get('/staff/projects', async (c) => {
    const user = c.get('adminUser')!;
    const projects = await c.env.DB.prepare(
      'SELECT p.id, p.name, p.slug, p.project_type AS projectType, p.version, p.created_at AS createdAt, p.updated_at AS updatedAt FROM projects p JOIN admin_user_projects a ON a.project_id = p.id WHERE a.user_id = ? ORDER BY p.updated_at DESC, p.name'
    )
      .bind(user.id)
      .all();
    return c.json({ projects: projects.results });
  });
  async function assigned(env: Env, user: AdminSessionUser, id: string) {
    if (user.role !== 'super_admin' && !user.projectIds.includes(id))
      throw new CommandError('Project not found.', 404);
    const row = await env.DB.prepare('SELECT * FROM projects WHERE id = ?')
      .bind(id)
      .first<ProjectRow>();
    if (!row) throw new CommandError('Project not found.', 404);
    return row;
  }
  app.get('/staff/projects/:id/state', async (c) => {
    const user = c.get('adminUser')!;
    const row = await assigned(c.env, user, c.req.param('id'));
    const fullState = JSON.parse(row.state_json) as MastProjectState;
    const redactedState = buildRedactedProjectState(fullState, user);
    let clientSettings: unknown = undefined;
    try {
      clientSettings = JSON.parse(row.client_settings_json);
    } catch {
      clientSettings = undefined;
    }
    return c.json({
      project: {
        id: row.id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        version: row.version,
        syncStatus: 'synced' as const,
        ...(clientSettings ? { clientSettings } : {}),
        state: redactedState,
      },
      permissions: user.permissions,
      expandedPermissions: Array.from(
        expandEffectivePermissions(user.permissions)
      ),
    });
  });
  app.put('/staff/projects/:id/scoped-save', async (c) => {
    const user = c.get('adminUser')!;
    const row = await assigned(c.env, user, c.req.param('id'));
    const body = object(await c.req.json());
    exact(body, ['expectedVersion', 'patch']);
    const expectedVersion = Number(body.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      throw new CommandError('Invalid expectedVersion.');
    }
    const patch = object(body.patch);
    if (expectedVersion !== row.version) {
      const latestFull = JSON.parse(row.state_json) as MastProjectState;
      return c.json(
        {
          error:
            'This project was updated on another device. Reload the latest copy before saving.',
          code: 'VERSION_CONFLICT',
          latestProject: {
            id: row.id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            version: row.version,
            syncStatus: 'synced' as const,
            state: buildRedactedProjectState(latestFull, user),
          },
        },
        409
      );
    }
    const prevState = JSON.parse(row.state_json) as MastProjectState;
    const nextState = applyScopedStatePatch(prevState, patch, user);
    const now = new Date().toISOString();
    const nextVersion = row.version + 1;
    const opId = `scoped-${crypto.randomUUID()}`;
    const results = await c.env.DB.batch([
      persist(c.env, row, nextState, now),
      auditStatement(
        c.env,
        user,
        row.id,
        projectChanges(prevState, nextState),
        opId,
        row.version,
        nextVersion
      ),
    ]);
    if (results[0].meta.changes !== 1) {
      throw new CommandError(
        'Project changed concurrently. Refresh and retry.',
        409
      );
    }
    if (linkMedia) {
      await linkMedia(c.env, row.id, nextState).catch(() => undefined);
    }
    await invalidate(c.req.url, row, c.env);
    return c.json({
      project: {
        id: row.id,
        createdAt: row.created_at,
        updatedAt: now,
        version: nextVersion,
        syncStatus: 'synced' as const,
        state: buildRedactedProjectState(nextState, user),
      },
      version: nextVersion,
    });
  });
  app.post('/staff/projects/:id/images/upload', async (c) => {
    const user = c.get('adminUser')!;
    if (!canUploadProjectMedia(user)) {
      throw new CommandError('Media upload is not permitted for this account.', 403);
    }
    const row = await assigned(c.env, user, c.req.param('id'));
    try {
      const formData = await c.req.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return c.json(
          { error: 'Image file field is required.', code: 'MISSING_FILE' },
          400
        );
      }
      const categoryRaw = String(formData.get('category') || 'daily_log');
      const category: MediaCategory =
        categoryRaw === 'inspection' ||
        categoryRaw === 'daily_log' ||
        categoryRaw === 'weekly_report' ||
        categoryRaw === 'logo' ||
        categoryRaw === 'signature' ||
        categoryRaw === 'manpower'
          ? categoryRaw
          : 'daily_log';
      const uploadedFile = file as File;
      const bytes = await uploadedFile.arrayBuffer();
      const result = await uploadImageToR2(c.env, {
        projectId: row.id,
        category,
        contentType: uploadedFile.type || 'image/jpeg',
        originalName: uploadedFile.name,
        bytes,
      });
      return c.json(result, 201);
    } catch (err) {
      if (err instanceof R2UploadRejectedError) {
        return c.json(
          { error: err.message, code: err.code, storage: err.storage },
          err.statusCode
        );
      }
      return c.json(
        {
          error:
            err instanceof Error ? err.message : 'Failed to upload image.',
          code: 'UPLOAD_FAILED',
        },
        500
      );
    }
  });
  app.post('/staff/projects/:id/files/upload', async (c) => {
    const user = c.get('adminUser')!;
    if (!canAccess(user, 'files')) {
      throw new CommandError('Project Files access required.', 403);
    }
    const row = await assigned(c.env, user, c.req.param('id'));
    const fullState = JSON.parse(row.state_json) as MastProjectState;
    try {
      const contentLength = Number(c.req.header('Content-Length') || 0);
      if (contentLength > MAX_GOOGLE_DRIVE_UPLOAD_BYTES + 2 * 1024 * 1024) {
        return c.json(
          {
            error:
              'File exceeds the 25 MB direct upload limit. Upload large files in Google Drive and paste the link here.',
            code: 'PAYLOAD_TOO_LARGE',
          },
          413
        );
      }
      const formData = await c.req.formData();
      const fileField = formData.get('file');
      if (!fileField || typeof fileField === 'string') {
        return c.json(
          { error: 'File field is required.', code: 'MISSING_FILE' },
          400
        );
      }
      const uploadedFile = fileField as File;
      if (uploadedFile.size > MAX_GOOGLE_DRIVE_UPLOAD_BYTES) {
        return c.json(
          {
            error: 'File exceeds the 25 MB direct upload limit.',
            code: 'PAYLOAD_TOO_LARGE',
          },
          413
        );
      }
      const categoryRaw = String(
        formData.get('category') || 'other'
      ) as ProjectFileCategory;
      const category: ProjectFileCategory = PROJECT_FILE_CATEGORY_ORDER.includes(
        categoryRaw
      )
        ? categoryRaw
        : 'other';
      const notes = String(formData.get('notes') || '').trim() || undefined;
      const takenAtRaw = String(formData.get('takenAt') || '').trim();
      const takenAt =
        category === 'site_images' ? normalizeIsoDate(takenAtRaw) : null;
      const { accessToken, integration } = await getGoogleDriveAccessToken(c.env);
      const { projectFolderId, targetFolderId } =
        await ensureProjectCategoryDriveFolder(c.env, accessToken, integration, {
          projectFolderId: fullState.googleDriveFolderId || null,
          projectName: fullState.reportDetails?.projectName || fullState.projectName,
          category,
          takenAt,
        });
      const uploaded = await uploadFileToGoogleDrive(accessToken, {
        folderId: targetFolderId,
        file: uploadedFile,
        fileName: uploadedFile.name || 'project-file',
        mimeType: uploadedFile.type || 'application/octet-stream',
      });
      const fileItem: ProjectFileItem = {
        id: `pfile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: uploaded.name,
        category,
        source: 'google_drive_upload',
        driveFileId: uploaded.driveFileId,
        driveFolderId: targetFolderId,
        webViewLink: uploaded.webViewLink,
        previewUrl: uploaded.previewUrl,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        uploadedBy: user.displayName || user.username || 'Staff',
        uploadedAt: new Date().toISOString().slice(0, 10),
        ...(takenAt ? { takenAt } : {}),
        ...(notes ? { notes } : {}),
      };
      return c.json({ file: fileItem, projectFolderId }, 201);
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to upload file.' },
        500
      );
    }
  });
  app.get('/staff/projects/:id/files/content/:driveFileId', async (c) => {
    const user = c.get('adminUser')!;
    if (!canAccess(user, 'files')) {
      throw new CommandError('Project Files access required.', 403);
    }
    const row = await assigned(c.env, user, c.req.param('id'));
    const fullState = JSON.parse(row.state_json) as MastProjectState;
    const driveFileId = c.req.param('driveFileId').trim();
    const linked = (fullState.projectFiles ?? []).some(
      (f) => f.driveFileId === driveFileId
    );
    if (!linked) {
      return c.json({ error: 'File not found in this project.' }, 404);
    }
    const { accessToken } = await getGoogleDriveAccessToken(c.env);
    return fetchGoogleDriveFileStream(
      accessToken,
      driveFileId,
      c.req.header('Range')
    );
  });
  app.patch('/staff/projects/:id/files/:driveFileId/move', async (c) => {
    const user = c.get('adminUser')!;
    if (!canAccess(user, 'files')) {
      throw new CommandError('Project Files access required.', 403);
    }
    const row = await assigned(c.env, user, c.req.param('id'));
    const fullState = JSON.parse(row.state_json) as MastProjectState;
    const driveFileId = c.req.param('driveFileId').trim();
    const linked = (fullState.projectFiles ?? []).some(
      (f) => f.driveFileId === driveFileId
    );
    if (!linked) {
      return c.json({ error: 'File not found in this project.' }, 404);
    }
    try {
      const body = (await c.req.json().catch(() => ({}))) as {
        category?: ProjectFileCategory;
        takenAt?: string;
      };
      const categoryRaw = String(body.category || 'other') as ProjectFileCategory;
      const category: ProjectFileCategory = PROJECT_FILE_CATEGORY_ORDER.includes(
        categoryRaw
      )
        ? categoryRaw
        : 'other';
      const takenAt =
        category === 'site_images' ? normalizeIsoDate(body.takenAt) : null;
      const { accessToken, integration } = await getGoogleDriveAccessToken(c.env);
      const { projectFolderId, targetFolderId } =
        await ensureProjectCategoryDriveFolder(c.env, accessToken, integration, {
          projectFolderId: fullState.googleDriveFolderId || null,
          projectName: fullState.reportDetails?.projectName || fullState.projectName,
          category,
          takenAt,
        });
      const result = await moveGoogleDriveFileToFolder(
        accessToken,
        driveFileId,
        targetFolderId
      );
      return c.json({
        moved: result.moved,
        driveFolderId: targetFolderId,
        projectFolderId,
      });
    } catch (err) {
      if (err instanceof GoogleDriveConfigError) {
        return c.json({ error: err.message, code: err.code }, err.status as 400);
      }
      return c.json({ error: 'Failed to move file in Google Drive.' }, 500);
    }
  });
  app.delete('/staff/projects/:id/files/:driveFileId', async (c) => {
    const user = c.get('adminUser')!;
    if (!canAccess(user, 'files')) {
      throw new CommandError('Project Files access required.', 403);
    }
    const row = await assigned(c.env, user, c.req.param('id'));
    const fullState = JSON.parse(row.state_json) as MastProjectState;
    const driveFileId = c.req.param('driveFileId').trim();
    const linked = (fullState.projectFiles ?? []).some(
      (f) => f.driveFileId === driveFileId
    );
    if (!linked) {
      return c.json({ error: 'File not found in this project.' }, 404);
    }
    const { accessToken } = await getGoogleDriveAccessToken(c.env);
    const deleted = await trashGoogleDriveFile(accessToken, driveFileId);
    return c.json({ deleted });
  });
  app.get('/staff/projects/:id/workspace', async (c) => {
    const user = c.get('adminUser')!;
    return c.json({
      workspace: workspaceDto(
        await assigned(c.env, user, c.req.param('id')),
        user
      ),
    });
  });
  app.post('/staff/projects/:id/commands', async (c) => {
    const user = c.get('adminUser')!,
      row = await assigned(c.env, user, c.req.param('id')),
      command = parseCommand(await c.req.json());
    // Validate current permission even for a replay, before looking up its receipt.
    const allowed =
      command.type === 'rates.save'
        ? user.permissions.includes('manpower_payroll') ||
          user.permissions.includes('hauling_inventory')
        : user.permissions.includes(
            ['hauling.save', 'material.save', 'material.delete'].includes(
              command.type
            )
              ? 'hauling_inventory'
              : 'manpower_payroll'
          );
    if (!allowed)
      throw new CommandError('This action is not permitted.', 403);
    const hash = await sha256Hex(JSON.stringify(command));
    const receipt = () =>
      c.env.DB.prepare(
        'SELECT * FROM staff_operations WHERE user_id = ? AND operation_id = ?'
      )
        .bind(user.id, command.operationId)
        .first<{
          project_id: string;
          payload_hash: string;
          result_version: number;
        }>();
    const replay = await receipt();
    if (replay) {
      if (replay.project_id !== row.id || replay.payload_hash !== hash)
        throw new CommandError(
          'Operation ID already used with a different request.',
          409
        );
      return c.json({
        workspace: workspaceDto(row, user),
        replayed: true,
        resultVersion: replay.result_version,
      });
    }
    if (command.expectedVersion !== row.version)
      throw new CommandError(
        'Project changed. Refresh and review your form before submitting again.',
        409
      );
    const next = applyCommand(
        JSON.parse(row.state_json),
        command,
        user.permissions
      ),
      now = new Date().toISOString();
    try {
      const { projectChanges } = await import('./audit');
      const results = await c.env.DB.batch([
        persist(c.env, row, next, now),
        auditStatement(
          c.env,
          user,
          row.id,
          projectChanges(JSON.parse(row.state_json), next),
          command.operationId,
          row.version,
          row.version + 1
        ),
        c.env.DB.prepare(
          'INSERT INTO staff_operations(user_id,operation_id,project_id,payload_hash,result_version,created_at) SELECT ?,?,?,?,?,? WHERE changes() > 0'
        ).bind(
          user.id,
          command.operationId,
          row.id,
          hash,
          row.version + 1,
          now
        ),
      ]);
      if (results[0].meta.changes !== 1) {
        const duplicate = await receipt();
        if (duplicate) {
          if (duplicate.payload_hash !== hash || duplicate.project_id !== row.id)
            throw new CommandError(
              'Operation ID already used with a different request.',
              409
            );
          const current = await assigned(c.env, user, row.id);
          return c.json({
            workspace: workspaceDto(current, user),
            replayed: true,
            resultVersion: duplicate.result_version,
          });
        }
        throw new CommandError(
          'Project changed. Refresh and review your form before submitting again.',
          409
        );
      }
    } catch (err) {
      if (err instanceof CommandError) throw err;
      const duplicate = await receipt();
      if (
        !duplicate ||
        duplicate.payload_hash !== hash ||
        duplicate.project_id !== row.id
      )
        throw err;
      const current = await assigned(c.env, user, row.id);
      return c.json({
        workspace: workspaceDto(current, user),
        replayed: true,
        resultVersion: duplicate.result_version,
      });
    }
    await invalidate(c.req.url, row, c.env);
    return c.json({
      workspace: workspaceDto(
        {
          ...row,
          state_json: JSON.stringify(next),
          version: row.version + 1,
          updated_at: now,
        },
        user
      ),
      resultVersion: row.version + 1,
    });
  });
  app.get('/audit', async (c) => {
    const conditions: string[] = [],
      values: (string | number)[] = [];
    for (const [query, column] of [
      ['projectId', 'project_id'],
      ['userId', 'user_id'],
      ['domain', 'domain'],
    ] as const) {
      const v = c.req.query(query);
      if (v) {
        conditions.push(`${column} = ?`);
        values.push(str(v));
      }
    }
    for (const [query, op] of [
      ['from', '>='],
      ['to', '<='],
    ] as const) {
      const v = c.req.query(query);
      if (v) {
        conditions.push(`created_at ${op} ?`);
        values.push(str(v, 40));
      }
    }
    const cursor = c.req.query('cursor');
    if (cursor) {
      let v: string[];
      try {
        v = JSON.parse(cursor);
      } catch {
        throw new CommandError('Invalid cursor.');
      }
      if (!Array.isArray(v) || v.length !== 2)
        throw new CommandError('Invalid cursor.');
      conditions.push('(created_at < ? OR (created_at = ? AND id < ?))');
      values.push(str(v[0], 40), str(v[0], 40), str(v[1]));
    }
    const rawLimit = Number(c.req.query('limit'));
    const limit = Math.min(
      100,
      Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.trunc(rawLimit) : 30)
    );
    const result = await c.env.DB.prepare(
      `SELECT * FROM audit_logs ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''} ORDER BY created_at DESC,id DESC LIMIT ?`
    )
      .bind(...values, limit + 1)
      .all<{ id: string; created_at: string }>();
    const entries = result.results.slice(0, limit),
      last = entries.at(-1);
    return c.json({
      entries,
      nextCursor:
        result.results.length > limit && last
          ? JSON.stringify([last.created_at, last.id])
          : null,
    });
  });
  app.get('/audit/:id', async (c) => {
    const entry = await c.env.DB.prepare(
      'SELECT * FROM audit_logs WHERE id = ?'
    )
      .bind(c.req.param('id'))
      .first();
    if (!entry) throw new CommandError('Audit record not found.', 404);
    return c.json({ entry });
  });
  return app;
}
