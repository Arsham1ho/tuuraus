import pg from "pg";

/** The small part of a Postgres client the server uses. Lets tests run on an in-memory database. */
export interface Db {
  query<R = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: R[] }>;
}

export interface Database extends Db {
  /** Runs fn inside BEGIN/COMMIT on one connection; rolls back on any error. */
  withTx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}

export function fromPool(pool: pg.Pool): Database {
  return {
    query: (text, params) => pool.query(text, params as unknown[]) as never,
    async withTx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({ query: (t, p) => client.query(t, p as unknown[]) as never });
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

let shared: Database | null | undefined;

/** For local development and tests: use this database instead of DATABASE_URL. */
export function setDatabase(db: Database | null): void {
  shared = db;
}

/** The production database from DATABASE_URL, or null when none is configured. */
export function getDatabase(): Database | null {
  if (shared !== undefined) return shared;
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  shared = url ? fromPool(new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 })) : null;
  return shared;
}

/** Tables. Reference data (cleaners, customers, history) comes from the seed module, as it would from the ERP. */
export const SCHEMA = [
  `create table if not exists sessions (
    id text primary key,
    created_at timestamptz not null default now(),
    date text not null,
    flow jsonb not null,
    weights jsonb not null,
    undo jsonb
  )`,
  `create table if not exists visits (
    session_id text not null,
    id text not null,
    customer_id text not null,
    cleaner_id text,
    planned_cleaner_id text not null,
    date text not null,
    start_min integer not null,
    original_date text not null,
    original_start integer not null,
    duration_min integer not null,
    service text not null,
    status text not null,
    needs_confirm boolean not null default false,
    drive_cost jsonb,
    primary key (session_id, id)
  )`,
  `create index if not exists visits_by_day on visits (session_id, date)`,
  `create table if not exists absences (
    session_id text not null,
    cleaner_id text not null,
    from_date text not null,
    to_date text not null,
    reason text not null
  )`,
  `create table if not exists messages (
    session_id text not null,
    id text not null,
    visit_id text not null,
    data jsonb not null,
    status text not null,
    attempts integer not null default 0,
    position integer not null,
    primary key (session_id, id)
  )`,
  `create table if not exists log_entries (
    session_id text not null,
    id integer not null,
    at text not null,
    ev jsonb not null,
    primary key (session_id, id)
  )`,
  `create table if not exists commands (
    session_id text not null,
    key text not null,
    created_at timestamptz not null default now(),
    primary key (session_id, key)
  )`,
  `create table if not exists sms_deliveries (
    message_key text primary key,
    delivered_at timestamptz not null default now()
  )`,
  // Added later: customer links, the ERP outbox and incoming texts. Safe to run on an existing database.
  `alter table messages add column if not exists link text`,
  `alter table messages add column if not exists reply text`,
  `alter table visits add column if not exists extra jsonb`,
  `create table if not exists links (
    token text primary key,
    session_id text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists outbox (
    session_id text not null,
    id integer not null,
    at text not null,
    type text not null,
    ref text not null,
    data jsonb not null,
    status text not null,
    attempts integer not null default 0,
    error text,
    primary key (session_id, id)
  )`,
  `create table if not exists inbox (
    session_id text not null,
    id integer not null,
    at text not null,
    from_number text not null,
    body text not null,
    cleaner_id text,
    result jsonb not null,
    primary key (session_id, id)
  )`,
  `create table if not exists erp_deliveries (
    event_key text primary key,
    delivered_at timestamptz not null default now()
  )`,
];

const migrated = new WeakSet<Db>();
export async function migrate(db: Database): Promise<void> {
  if (migrated.has(db)) return;
  for (const stmt of SCHEMA) await db.query(stmt);
  migrated.add(db);
}
