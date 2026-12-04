// Server-only Postgres access for the new UI (/ui-preview) when it runs against the AWS database.
// Turned on with PREVIEW_DATA=postgres + PREVIEW_DATABASE_URL. Never import this from a client component.
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

export const liveData = () => process.env.PREVIEW_DATA === 'postgres' && !!process.env.PREVIEW_DATABASE_URL;

declare global {
  // eslint-disable-next-line no-var
  var __cmV2Pool: Pool | undefined;
}

function pool(): Pool {
  if (!global.__cmV2Pool) {
    const ssl = process.env.PREVIEW_DATABASE_SSL;
    global.__cmV2Pool = new Pool({
      connectionString: process.env.PREVIEW_DATABASE_URL,
      // RDS forces TLS. 'no-verify' encrypts without checking the RDS CA (dev only).
      ssl: ssl === 'disable' ? false : { rejectUnauthorized: ssl !== 'no-verify' },
      max: 10,
      idleTimeoutMillis: 30_000,
      // Aurora Serverless may be paused; the first connection can take ~20s to resume it.
      connectionTimeoutMillis: 45_000,
      // A dropped client must not keep row/table locks open.
      idle_in_transaction_session_timeout: 60_000,
      statement_timeout: 60_000,
    });
  }
  return global.__cmV2Pool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  const t0 = Date.now();
  const { rows } = await pool().query<T>(sql, params);
  if (process.env.PREVIEW_DB_TRACE === '1') console.log(`[db] ${Date.now() - t0}ms ${sql.replace(/\s+/g, ' ').slice(0, 90)}`);
  return rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
