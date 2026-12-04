// Shared database connection for the db scripts.
// DATABASE_URL set   -> real Postgres (AWS RDS / Aurora), via node-postgres with TLS.
// DATABASE_URL unset -> PGlite (Postgres compiled to WASM) in db/.local, for a quick check without any server.
import fs from 'node:fs';
import path from 'node:path';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  label: string;
}

export async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const client = new pg.Client({
      connectionString: url,
      // RDS requires TLS. Set DATABASE_SSL=disable only for a local Postgres.
      ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: process.env.DATABASE_SSL !== 'no-verify' },
      // A dropped connection must not leave locks behind (a half-finished seed once blocked the next one).
      idle_in_transaction_session_timeout: 60_000,
    });
    await client.connect();
    const host = new URL(url).hostname;
    return {
      label: `postgres @ ${host}`,
      query: (sql, params) => client.query(sql, params as unknown[]) as never,
      exec: async sql => { await client.query(sql); },
      close: () => client.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = path.resolve(process.cwd(), 'db/.local/pglite');
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    label: `pglite @ ${path.relative(process.cwd(), dir)}`,
    query: (sql, params) => db.query(sql, params) as never,
    exec: async sql => { await db.exec(sql); },
    close: () => db.close(),
  };
}
