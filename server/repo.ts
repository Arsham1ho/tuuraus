import { buildWorld, DEMO_TODAY } from "../src/data/seed.js";
import { WEIGHTS } from "../src/domain/rules.js";
import type { Absence, Visit } from "../src/domain/types.js";
import type { Flow, LogEntry, Message, State } from "../src/state/reducer.js";
import type { Db } from "./db.js";

/**
 * Loads and saves one demo session. Each visitor gets their own session, so
 * reviewers trying the demo at the same time never see each other's changes.
 */

type VisitRow = {
  id: string; customer_id: string; cleaner_id: string | null; planned_cleaner_id: string; date: string;
  start_min: number; original_date: string; original_start: number; duration_min: number; service: string;
  status: string; needs_confirm: boolean; drive_cost: Visit["driveCost"] | null;
};

const toVisit = (r: VisitRow): Visit => ({
  id: r.id, customerId: r.customer_id, cleanerId: r.cleaner_id, plannedCleanerId: r.planned_cleaner_id,
  date: r.date, start: Number(r.start_min), originalDate: r.original_date, originalStart: Number(r.original_start),
  durationMin: Number(r.duration_min), service: r.service as Visit["service"], status: r.status as Visit["status"],
  needsCustomerConfirm: !!r.needs_confirm, ...(r.drive_cost ? { driveCost: r.drive_cost } : {}),
});

const visitParams = (sid: string, v: Visit) => [
  sid, v.id, v.customerId, v.cleanerId, v.plannedCleanerId, v.date, v.start, v.originalDate, v.originalStart,
  v.durationMin, v.service, v.status, v.needsCustomerConfirm, v.driveCost ? JSON.stringify(v.driveCost) : null,
];
const VISIT_COLS = "session_id, id, customer_id, cleaner_id, planned_cleaner_id, date, start_min, original_date, original_start, duration_min, service, status, needs_confirm, drive_cost";

async function insertVisits(db: Db, sid: string, visits: Visit[]) {
  const per = 14;
  for (let i = 0; i < visits.length; i += 50) {
    const chunk = visits.slice(i, i + 50);
    const values = chunk.map((_, j) => `(${Array.from({ length: per }, (_, k) => `$${j * per + k + 1}`).join(", ")})`).join(", ");
    await db.query(`insert into visits (${VISIT_COLS}) values ${values}`, chunk.flatMap((v) => visitParams(sid, v)));
  }
}

/** Creates the session with fresh sample data if it does not exist yet. */
export async function ensureSession(db: Db, sid: string): Promise<void> {
  const found = await db.query("select id from sessions where id = $1", [sid]);
  if (found.rows.length) return;
  await db.query("insert into sessions (id, date, flow, weights) values ($1, $2, $3, $4)",
    [sid, DEMO_TODAY, JSON.stringify({ step: 1 }), JSON.stringify(WEIGHTS)]);
  await insertVisits(db, sid, buildWorld().visits);
}

export async function deleteSession(db: Db, sid: string): Promise<void> {
  for (const t of ["visits", "absences", "messages", "log_entries", "commands", "sessions"]) {
    await db.query(`delete from ${t} where ${t === "sessions" ? "id" : "session_id"} = $1`, [sid]);
  }
}

export async function loadState(db: Db, sid: string): Promise<State> {
  await ensureSession(db, sid);
  const base = buildWorld();
  const [meta, visits, absences, messages, log] = await Promise.all([
    db.query<{ date: string; flow: Flow; weights: State["weights"]; undo: State | null }>("select date, flow, weights, undo from sessions where id = $1", [sid]),
    db.query<VisitRow>("select * from visits where session_id = $1 order by id", [sid]),
    db.query<{ cleaner_id: string; from_date: string; to_date: string; reason: string }>("select cleaner_id, from_date, to_date, reason from absences where session_id = $1", [sid]),
    db.query<{ id: string; visit_id: string; data: Message["data"]; status: Message["status"]; attempts: number }>("select id, visit_id, data, status, attempts from messages where session_id = $1 order by position", [sid]),
    db.query<{ id: number; at: string; ev: LogEntry["ev"] }>("select id, at, ev from log_entries where session_id = $1 order by id desc", [sid]),
  ]);
  const m = meta.rows[0];
  return {
    world: {
      ...base,
      visits: visits.rows.map(toVisit),
      absences: absences.rows.map((a): Absence => ({ cleanerId: a.cleaner_id, from: a.from_date, to: a.to_date, reason: a.reason as Absence["reason"] })),
    },
    date: m.date,
    flow: m.flow,
    weights: m.weights,
    messages: messages.rows.map((r) => ({ id: r.id, visitId: r.visit_id, data: r.data, status: r.status, attempts: Number(r.attempts) })),
    log: log.rows.map((r) => ({ id: Number(r.id), at: r.at, ev: r.ev })),
    error: null,
    ...(m.undo ? { undo: m.undo } : {}),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Writes only what changed between two states. */
export async function saveState(db: Db, sid: string, prev: State, next: State): Promise<void> {
  await db.query("update sessions set date = $2, flow = $3, weights = $4, undo = $5 where id = $1",
    [sid, next.date, JSON.stringify(next.flow), JSON.stringify(next.weights), next.undo ? JSON.stringify({ ...next.undo, undo: undefined }) : null]);

  const before = new Map(prev.world.visits.map((v) => [v.id, v]));
  for (const v of next.world.visits) {
    if (same(before.get(v.id), v)) continue;
    await db.query(
      `update visits set cleaner_id = $3, date = $4, start_min = $5, status = $6, needs_confirm = $7, drive_cost = $8
       where session_id = $1 and id = $2`,
      [sid, v.id, v.cleanerId, v.date, v.start, v.status, v.needsCustomerConfirm, v.driveCost ? JSON.stringify(v.driveCost) : null],
    );
  }

  if (!same(prev.world.absences, next.world.absences)) {
    await db.query("delete from absences where session_id = $1", [sid]);
    for (const a of next.world.absences) {
      await db.query("insert into absences (session_id, cleaner_id, from_date, to_date, reason) values ($1, $2, $3, $4, $5)", [sid, a.cleanerId, a.from, a.to, a.reason]);
    }
  }

  if (!same(prev.messages, next.messages)) {
    await db.query("delete from messages where session_id = $1", [sid]);
    let pos = 0;
    for (const msg of next.messages) {
      await db.query("insert into messages (session_id, id, visit_id, data, status, attempts, position) values ($1, $2, $3, $4, $5, $6, $7)",
        [sid, msg.id, msg.visitId, JSON.stringify(msg.data), msg.status, msg.attempts, pos++]);
    }
  }

  if (!same(prev.log, next.log)) {
    await db.query("delete from log_entries where session_id = $1", [sid]);
    for (const l of next.log) {
      await db.query("insert into log_entries (session_id, id, at, ev) values ($1, $2, $3, $4)", [sid, l.id, l.at, JSON.stringify(l.ev)]);
    }
  }
}
