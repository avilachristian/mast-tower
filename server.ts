import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  R2Bucket,
  R2ListOptions,
  R2Object,
  R2ObjectBody,
  R2PutOptions,
} from './worker/cloudflareTypes';
import { createWorkerApp } from './worker/index';
import type { Env } from './worker/types';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function createSqliteD1(dbPath: string, migrationsDir: string): { db: D1Database; close: () => void } {
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA busy_timeout = 5000');
  sqlite.exec('PRAGMA journal_mode = WAL');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS _applied_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  if (fs.existsSync(migrationsDir)) {
    const appliedRows = sqlite
      .prepare('SELECT name FROM _applied_migrations')
      .all() as Array<{ name: string }>;
    const applied = new Set(appliedRows.map((r) => r.name));
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const pendingFiles = files.filter((file) => !applied.has(file));
    if (pendingFiles.length > 0) {
      for (const file of pendingFiles) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        sqlite.exec('BEGIN');
        try {
          sqlite.exec(sql);
          sqlite
            .prepare(
              'INSERT INTO _applied_migrations (name, applied_at) VALUES (?, ?)'
            )
            .run(file, new Date().toISOString());
          const fkViolations = sqlite.prepare('PRAGMA foreign_key_check').all();
          if (fkViolations.length > 0) {
            throw new Error(
              `Foreign key violation after migration ${file}: ${JSON.stringify(fkViolations)}`
            );
          }
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
      }
    }
  }

  type InternalStatement = D1PreparedStatement & {
    _exec: () => D1Result<Record<string, unknown>>;
  };

  const makeStatement = (sql: string, args: unknown[] = []): InternalStatement => {
    const exec = (): D1Result<Record<string, unknown>> => {
      const prepared = sqlite.prepare(sql);
      const params = args.map((v) => (v === undefined ? null : v)) as Array<
        string | number | null | Uint8Array
      >;
      if (prepared.columns().length > 0) {
        const results = prepared.all(...params) as Record<string, unknown>[];
        return { results, success: true, meta: { changes: 0 } };
      }
      const result = prepared.run(...params);
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(result.changes),
          last_row_id: Number(result.lastInsertRowid),
        },
      };
    };

    return {
      bind: (...values: unknown[]) => makeStatement(sql, values),
      all: async <T = Record<string, unknown>>() =>
        exec() as unknown as D1Result<T>,
      run: async <T = Record<string, unknown>>() =>
        exec() as unknown as D1Result<T>,
      first: async <T = Record<string, unknown>>(column?: string) => {
        const row = exec().results[0];
        if (!row) return null;
        if (column) {
          return (row[column] ?? null) as T | null;
        }
        return row as unknown as T;
      },
      _exec: exec,
    };
  };

  const db: D1Database = {
    prepare: (query: string) => makeStatement(query),
    batch: async <T = unknown>(statements: D1PreparedStatement[]) => {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((stmt) =>
          (stmt as InternalStatement)._exec()
        );
        sqlite.exec('COMMIT');
        return results as unknown as D1Result<T>[];
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  return {
    db,
    close: () => {
      try {
        sqlite.close();
      } catch {
        // ignore already closed
      }
    },
  };
}

interface StoredMeta {
  contentType?: string;
  cacheControl?: string;
  etag: string;
  uploaded: string;
  size: number;
}

function createDiskR2Bucket(rootDir: string): R2Bucket {
  fs.mkdirSync(rootDir, { recursive: true });

  const resolvedRoot = path.resolve(rootDir);
  const sanitizeKey = (key: string): string => {
    if (
      !key ||
      key.startsWith('/') ||
      key.endsWith('/') ||
      key.includes('//') ||
      key.includes('\\') ||
      key.includes('\0') ||
      key.includes(':') ||
      key.toLowerCase().endsWith('.meta.json')
    ) {
      throw new Error(`Invalid object key: ${key}`);
    }
    const segments = key.split('/');
    if (segments.some((s) => !s || s === '.' || s === '..')) {
      throw new Error(`Invalid object key: ${key}`);
    }
    const resolved = path.resolve(resolvedRoot, key);
    if (!resolved.startsWith(`${resolvedRoot}${path.sep}`)) {
      throw new Error(`Invalid object key: ${key}`);
    }
    return key;
  };

  const dataPathFor = (key: string) =>
    path.resolve(resolvedRoot, sanitizeKey(key));
  const metaPathFor = (key: string) => `${dataPathFor(key)}.meta.json`;

  const walkKeys = (dir: string, base = ''): string[] => {
    if (!fs.existsSync(dir)) return [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const keys: string[] = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = base ? `${base}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        keys.push(...walkKeys(full, rel));
      } else if (entry.isFile() && !entry.name.endsWith('.meta.json')) {
        keys.push(rel);
      }
    }
    return keys.sort();
  };

  return {
    async get(key: string): Promise<R2ObjectBody | null> {
      let filePath: string;
      try {
        filePath = dataPathFor(key);
      } catch {
        return null;
      }
      if (!fs.existsSync(filePath)) return null;
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) return null;
      const bytes = new Uint8Array(fs.readFileSync(filePath));
      let meta: StoredMeta = {
        etag: `"${bytes.byteLength}"`,
        uploaded: new Date().toISOString(),
        size: bytes.byteLength,
      };
      const metaPath = metaPathFor(key);
      if (fs.existsSync(metaPath)) {
        try {
          meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredMeta;
        } catch {
          // ignore malformed metadata
        }
      }
      return {
        key,
        size: bytes.byteLength,
        httpEtag: meta.etag,
        httpMetadata: {
          contentType: meta.contentType,
          cacheControl: meta.cacheControl,
        },
        uploaded: new Date(meta.uploaded),
        body: bytes,
        writeHttpMetadata(headers: Headers) {
          if (meta.contentType) {
            headers.set('Content-Type', meta.contentType);
          }
          if (meta.cacheControl) {
            headers.set('Cache-Control', meta.cacheControl);
          }
        },
      };
    },

    async put(
      key: string,
      value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob | null,
      options?: R2PutOptions
    ): Promise<R2Object> {
      const filePath = dataPathFor(key);
      fs.mkdirSync(path.dirname(filePath), { recursive: true });

      let bytes: Uint8Array;
      if (value === null) {
        bytes = new Uint8Array(0);
      } else if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value);
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      } else if (ArrayBuffer.isView(value)) {
        bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      } else if (typeof Blob !== 'undefined' && value instanceof Blob) {
        bytes = new Uint8Array(await value.arrayBuffer());
      } else {
        bytes = new Uint8Array(await new Response(value).arrayBuffer());
      }

      fs.writeFileSync(filePath, bytes);
      const httpMeta =
        options?.httpMetadata instanceof Headers
          ? {
              contentType: options.httpMetadata.get('Content-Type') ?? undefined,
              cacheControl: options.httpMetadata.get('Cache-Control') ?? undefined,
            }
          : options?.httpMetadata;

      const meta: StoredMeta = {
        contentType: httpMeta?.contentType,
        cacheControl: httpMeta?.cacheControl,
        etag: `"${Date.now().toString(36)}-${bytes.byteLength}"`,
        uploaded: new Date().toISOString(),
        size: bytes.byteLength,
      };
      fs.writeFileSync(metaPathFor(key), JSON.stringify(meta), 'utf8');

      return {
        key,
        size: bytes.byteLength,
        httpEtag: meta.etag,
        httpMetadata: httpMeta,
        uploaded: new Date(meta.uploaded),
      };
    },

    async delete(keys: string | string[]): Promise<void> {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) {
        try {
          const filePath = dataPathFor(key);
          const metaPath = metaPathFor(key);
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
        } catch {
          // ignore missing/invalid keys
        }
      }
    },

    async list(options?: R2ListOptions) {
      const allKeys = walkKeys(rootDir);
      const filtered = options?.prefix
        ? allKeys.filter((k) => k.startsWith(options.prefix!))
        : allKeys;
      const limit = options?.limit ?? 1000;
      const startIdx = options?.cursor ? Number.parseInt(options.cursor, 10) || 0 : 0;
      const slice = filtered.slice(startIdx, startIdx + limit);
      const objects: R2Object[] = slice.map((key) => {
        const filePath = dataPathFor(key);
        const stat = fs.statSync(filePath);
        let meta: Partial<StoredMeta> = {};
        const metaPath = metaPathFor(key);
        if (fs.existsSync(metaPath)) {
          try {
            meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredMeta;
          } catch {
            // ignore
          }
        }
        return {
          key,
          size: stat.size,
          httpEtag: meta.etag ?? `"${stat.size}"`,
          httpMetadata: {
            contentType: meta.contentType,
            cacheControl: meta.cacheControl,
          },
          uploaded: meta.uploaded ? new Date(meta.uploaded) : stat.mtime,
        };
      });
      const nextIdx = startIdx + slice.length;
      return {
        objects,
        truncated: nextIdx < filtered.length,
        cursor: nextIdx < filtered.length ? String(nextIdx) : undefined,
      };
    },
  };
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds maximum allowed size.');
  }
}

const MAX_API_BODY_BYTES = 27 * 1024 * 1024; // 27 MB (supports 25 MB Google Drive uploads + multipart overhead)

async function readRawBody(req: express.Request): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf =
      typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    total += buf.byteLength;
    if (total > MAX_API_BODY_BYTES) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

async function startServer(): Promise<void> {
  const rootDir = import.meta.dirname;
  loadEnvFile(path.join(rootDir, '.env'));
  loadEnvFile(path.join(rootDir, '.dev.vars'));

  const isProd = process.env.NODE_ENV === 'production';
  const trustProxy =
    process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';

  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(rootDir, '.data');
  fs.mkdirSync(dataDir, { recursive: true });

  const { db, close: closeDb } = createSqliteD1(
    path.join(dataDir, 'mast-tower.db'),
    path.join(rootDir, 'migrations')
  );
  const bucket = createDiskR2Bucket(path.join(dataDir, 'r2'));

  const env: Env = {
    DB: db,
    IMAGES_BUCKET: bucket,
    ADMIN_USERNAME:
      process.env.ADMIN_USERNAME || (isProd ? undefined : 'admin'),
    ADMIN_PASSWORD:
      process.env.ADMIN_PASSWORD || (isProd ? undefined : 'admin'),
    ADMIN_DISPLAY_NAME: process.env.ADMIN_DISPLAY_NAME || 'Project Admin',
    SAFETY_OFFICER_USERNAME: process.env.SAFETY_OFFICER_USERNAME,
    SAFETY_OFFICER_PASSWORD: process.env.SAFETY_OFFICER_PASSWORD,
    SAFETY_OFFICER_DISPLAY_NAME: process.env.SAFETY_OFFICER_DISPLAY_NAME,
    R2_QUOTA_BYTES: process.env.R2_QUOTA_BYTES || '10000000000',
    R2_WARN_REMAINING_BYTES: process.env.R2_WARN_REMAINING_BYTES || '1000000000',
    R2_BLOCK_REMAINING_BYTES: process.env.R2_BLOCK_REMAINING_BYTES || '100000000',
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_DRIVE_ROOT_FOLDER_ID: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID,
    GOOGLE_TOKEN_ENCRYPTION_KEY: process.env.GOOGLE_TOKEN_ENCRYPTION_KEY,
  };

  const workerApp = createWorkerApp({ edgeCache: null });
  const app = express();
  app.set('trust proxy', trustProxy);

  app.use('/api', async (req, res, next) => {
    try {
      const forwardedProto = trustProxy
        ? (req.headers['x-forwarded-proto'] as string | undefined)
            ?.split(',')[0]
            ?.trim()
        : undefined;
      const proto = forwardedProto || req.protocol || 'http';
      const forwardedHost = trustProxy
        ? (req.headers['x-forwarded-host'] as string | undefined)
            ?.split(',')[0]
            ?.trim()
        : undefined;
      const rawHost = forwardedHost || req.headers.host || 'localhost:3000';
      const host = /^[a-zA-Z0-9.:[\]-]+$/.test(rawHost)
        ? rawHost
        : 'localhost:3000';
      const url = `${proto}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (val === undefined) continue;
        const lower = key.toLowerCase();
        if (
          !trustProxy &&
          (lower === 'cf-connecting-ip' ||
            lower === 'x-forwarded-proto' ||
            lower === 'x-forwarded-host' ||
            lower === 'x-forwarded-for')
        ) {
          continue;
        }
        if (Array.isArray(val)) {
          for (const item of val) headers.append(key, item);
        } else {
          headers.set(key, val);
        }
      }
      if (!trustProxy || !headers.has('cf-connecting-ip')) {
        const peerIp = req.ip || req.socket?.remoteAddress || 'unknown';
        headers.set('cf-connecting-ip', peerIp);
      }

      let rawBody: Buffer | undefined;
      try {
        rawBody = await readRawBody(req);
      } catch (bodyErr) {
        if (bodyErr instanceof PayloadTooLargeError) {
          res.status(413).json({
            error: bodyErr.message,
            code: 'PAYLOAD_TOO_LARGE',
          });
          return;
        }
        throw bodyErr;
      }
      const webReq = new Request(url, {
        method: req.method,
        headers,
        body: rawBody ? new Uint8Array(rawBody) : undefined,
      });

      const webRes = await workerApp.fetch(webReq, env);

      res.status(webRes.status);
      const setCookies = webRes.headers.getSetCookie?.() ?? [];
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      }

      if (webRes.body) {
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.send(buf);
      } else {
        res.end();
      }
    } catch (err) {
      next(err);
    }
  });

  let viteServer: Awaited<ReturnType<typeof createViteServer>> | null = null;
  if (!isProd) {
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.join(rootDir, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'version.json') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use((req, res) => {
      if (req.path.startsWith('/assets/')) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = isProd ? Number(process.env.PORT) || 3000 : 3000;
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`Mast Tower server listening on http://0.0.0.0:${port}`);
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close();
    try {
      await viteServer?.close();
    } catch {
      // ignore vite close errors
    }
    closeDb();
    process.exit(0);
  };

  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start Mast Tower server:', err);
  process.exit(1);
});
