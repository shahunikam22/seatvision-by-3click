import pg from "pg";
import { env } from "./env.js";

const { Pool } = pg;

// Parse PostgreSQL NUMERIC/DECIMAL & BIGINT cleanly for JS arithmetic
pg.types.setTypeParser(1700, (val: string) => parseFloat(val));

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<T>>;
}

let poolInstance: pg.Pool | null = null;

function shouldUseSsl(): boolean {
  if (env.DB_SSL) return true;
  return /supabase\.(co|com)|sslmode=require/i.test(env.DATABASE_URL);
}

export function getPool(): pg.Pool {
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString: env.DATABASE_URL,
      max: env.DB_CONNECTION_LIMIT,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: shouldUseSsl() ? { rejectUnauthorized: false } : undefined,
    });
  }
  return poolInstance;
}

export async function query<T = Record<string, unknown>>(
  text: string,
  values?: unknown[],
): Promise<QueryResult<T>> {
  const res = await getPool().query(text, values);
  return { rows: res.rows as T[], rowCount: res.rowCount ?? 0 };
}

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  engine: "postgresql";
  latencyMs: number;
  version?: string;
}> {
  const start = Date.now();
  try {
    const res = await getPool().query<{ version: string }>("SELECT version()");
    return {
      ok: true,
      engine: "postgresql",
      latencyMs: Date.now() - start,
      version: String(res.rows[0]?.version ?? "unknown"),
    };
  } catch {
    return { ok: false, engine: "postgresql", latencyMs: Date.now() - start };
  }
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  const wrapped: DbClient = {
    async query<R = Record<string, unknown>>(text: string, values?: unknown[]) {
      const res = await client.query(text, values);
      return { rows: res.rows as R[], rowCount: res.rowCount ?? 0 };
    },
  };
  try {
    await client.query("BEGIN");
    const result = await fn(wrapped);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Helper to build parameterized multi-row VALUES placeholders:
 * e.g. buildBulkInsertValues(rows) -> { placeholders: "($1,$2),($3,$4)", flatValues: [...] }
 */
export function buildBulkInsertValues(rows: unknown[][]): {
  placeholders: string;
  flatValues: unknown[];
} {
  const flatValues: unknown[] = [];
  const groups: string[] = [];
  let idx = 1;
  for (const row of rows) {
    const rowPh = row.map((val) => {
      flatValues.push(val);
      return `$${idx++}`;
    });
    groups.push(`(${rowPh.join(", ")})`);
  }
  return { placeholders: groups.join(", "), flatValues };
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
