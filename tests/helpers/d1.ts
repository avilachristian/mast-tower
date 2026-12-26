import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { D1Database } from '../../worker/cloudflareTypes';

/** Real SQLite transactions and JSON functions, exposed through D1's async API. */
export function createTestD1(options?: { maxMigration?: string }) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const name of readdirSync(resolve('migrations'))
    .filter(
      (n) =>
        n.endsWith('.sql') &&
        (!options?.maxMigration || n <= options.maxMigration)
    )
    .sort())
    sqlite.exec(readFileSync(resolve('migrations', name), 'utf8'));
  let queryCount = 0;
  const statement = (sql: string, args: unknown[] = []) => {
    const exec = () => {
      queryCount++;
      if (args.length > 100) {
        throw new Error('D1_ERROR: too many SQL variables');
      }
      for (let i = 0; i < args.length; i++) {
        if (args[i] === undefined) {
          throw new TypeError(
            `D1_TYPE_ERROR: Type 'undefined' not supported for value at bind index ${i + 1}`
          );
        }
      }
      const prepared = sqlite.prepare(sql);
      const params = args as (string | number | null | Uint8Array)[];
      if (prepared.columns().length) {
        const results = prepared.all(...params);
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
      bind: (...values: unknown[]) => statement(sql, values),
      all: async () => exec(),
      run: async () => exec(),
      first: async (column?: string) => {
        const res = exec();
        const row = res.results[0] as Record<string, unknown> | undefined;
        if (!row) return null;
        if (column !== undefined) {
          if (!Object.prototype.hasOwnProperty.call(row, column)) {
            throw new Error(`D1_ERROR: no such column: ${column}`);
          }
          return row[column] ?? null;
        }
        return row;
      },
      _exec: exec,
    };
  };
  function insert(table: string, row: Record<string, unknown>) {
    const keys = Object.keys(row);
    sqlite
      .prepare(
        `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`
      )
      .run(...(Object.values(row) as (string | number | null)[]));
  }
  return {
    prepare: statement,
    batch: async (stmts: ReturnType<typeof statement>[]) => {
      sqlite.exec('BEGIN');
      try {
        const result = stmts.map((s) => s._exec());
        sqlite.exec('COMMIT');
        return result;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
    getQueryCount: () => queryCount,
    seedRawMedia: (row: Record<string, unknown>) =>
      insert('media_objects', row),
    seedLegacyProjectWithoutDto: (row: Record<string, unknown>) =>
      insert('projects', row),
    sqlite,
  } as unknown as D1Database & {
    getQueryCount: () => number;
    seedRawMedia: (row: Record<string, unknown>) => void;
    seedLegacyProjectWithoutDto: (row: Record<string, unknown>) => void;
    sqlite: DatabaseSync;
  };
}
