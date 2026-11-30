import { buildWorld, DEMO_TODAY } from "../src/data/seed.js";
import { WEIGHTS } from "../src/domain/rules.js";
import type { Absence, Visit } from "../src/domain/types.js";
import type { Flow, InboundSms, LogEntry, Message, OutboxEvent, State } from "../src/state/reducer.js";
import type { Db } from "./db.js";

/**
 * Loads and saves one demo session. Each visitor gets their own session, so
 * reviewers trying the demo at the same time never see each other's changes.
 */

type VisitRow = {
  id: string; customer_id: string; cleaner_id: string | null; planned_cleaner_id: string; date: string;
  start_min: number; original_date: string; original_start: number; duration_min: number; service: string;
  status: string; needs_confirm: boolean; drive_cost: Visit["driveCost"] | null; extra: Pick<Visit, "homeSick" | "fixFor" | "feedback"> | null;
};

/** Optional visit fields live in one json column. */
const extraOf = (v: Visit) => {
  const e = { homeSick: v.homeSick, fixFor: v.fixFor, feedback: v.feedback };
  return Object.values(e).some((x) => x !== undefined) ? JSON.stringify(e) : null;
};

const toVisit = (r: VisitRow): Visit => ({
  id: r.id, customerId: r.customer_id, cleanerId: r.cleaner_id, plannedCleanerId: r.planned_cleaner_id,
  date: r.date, start: Number(r.start_min), originalDate: r.original_date, originalStart: Number(r.original_start),
  durationMin: Number(r.duration_min), service: r.service as Visit["service"], status: r.status as Visit["status"],
  needsCustomerConfirm: !!r.needs_confirm, ...(r.drive_cost ? { driveCost: r.drive_cost } : {}),
  ...(r.extra?.homeSick ? { homeSick: true } : {}), ...(r.extra?.fixFor ? { fixFor: r.extra.fixFor } : {}),
  ...(r.extra?.feedback ? { feedback: r.extra.feedback } : {}),
});

const visitParams = (sid: string, v: Visit) => [
  sid, v.id, v.customerId, v.cleanerId, v.plannedCleanerId, v.date, v.start, v.originalDate, v.originalStart,
  v.durationMin, v.service, v.status, v.needsCustomerConfirm, v.driveCost ? JSON.stringify(v.driveCost) : null, extraOf(v),
];
const VISIT_COLS = "session_id, id, customer_id, cleaner_id, planned_cleaner_id, date, start_min, original_date, original_start, duration_min, service, status, needs_confirm, drive_cost, extra";

async function insertVisits(db: Db, sid: string, visits: Visit[]) {
  const per = 15;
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
  for (const t of ["visits", "absences", "messages", "log_entries", "commands", "outbox", "inbox", "links", "sessions"]) {
    await db.query(`delete from ${t} where ${t === "sessions" ? "id" : "session_id"} = $1`, [sid]);
  }
  // Delivery records are keyed by session, so a reset session starts with a clean slate.
  await db.query("delete from sms_deliveries where message_key like $1", [`${sid}:%`]);
  await db.query("delete from erp_deliveries where event_key like $1", [`${sid}:%`]);
}

export async function loadState(db: Db, sid: string): Promise<State> {
  await ensureSession(db, sid);
  const base = buildWorld();
  const [meta, visits, absences, messages, log, outbox, inbox] = await Promise.all([
    db.query<{ date: string; flow: Flow; weights: State["weights"]; undo: State | null }>("select date, flow, weights, undo from sessions where id = $1", [sid]),
    db.query<VisitRow>("select * from visits where session_id = $1 order by id", [sid]),
    db.query<{ cleaner_id: string; from_date: string; to_date: string; reason: string }>("select cleaner_id, from_date, to_date, reason from absences where session_id = $1", [sid]),
    db.query<{ id: string; visit_id: string; data: Message["data"]; status: Message["status"]; attempts: number; link: string | null; reply: Message["reply"] | null }>("select id, visit_id, data, status, attempts, link, reply from messages where session_id = $1 order by position", [sid]),
    db.query<{ id: number; at: string; ev: LogEntry["ev"] }>("select id, at, ev from log_entries where session_id = $1 order by id desc", [sid]),
    db.query<{ id: number; at: string; type: OutboxEvent["type"]; ref: string; data: OutboxEvent["data"]; status: OutboxEvent["status"]; attempts: number; error: string | null }>("select id, at, type, ref, data, status, attempts, error from outbox where session_id = $1 order by id desc", [sid]),
    db.query<{ id: number; at: string; from_number: string; body: string; cleaner_id: string | null; result: InboundSms["result"] }>("select id, at, from_number, body, cleaner_id, result from inbox where session_id = $1 order by id desc", [sid]),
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
    messages: messages.rows.map((r) => ({
      id: r.id, visitId: r.visit_id, data: r.data, status: r.status, attempts: Number(r.attempts),
      ...(r.link ? { link: r.link } : {}), ...(r.reply ? { reply: r.reply } : {}),
    })),
    log: log.rows.map((r) => ({ id: Number(r.id), at: r.at, ev: r.ev })),
    outbox: outbox.rows.map((r) => ({ id: Number(r.id), at: r.at, type: r.type, ref: r.ref, data: r.data, status: r.status, attempts: Number(r.attempts), ...(r.error ? { error: r.error } : {}) })),
    inbox: inbox.rows.map((r) => ({ id: Number(r.id), at: r.at, from: r.from_number, text: r.body, cleanerId: r.cleaner_id, result: r.result })),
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
  // New visits (a fix visit) are inserted; visits gone after an undo are deleted.
  const added = next.world.visits.filter((v) => !before.has(v.id));
  if (added.length) await insertVisits(db, sid, added);
  const kept = new Set(next.world.visits.map((v) => v.id));
  for (const v of prev.world.visits) if (!kept.has(v.id)) await db.query("delete from visits where session_id = $1 and id = $2", [sid, v.id]);
  for (const v of next.world.visits) {
    const b = before.get(v.id);
    if (!b || same(b, v)) continue;
    await db.query(
      `update visits set cleaner_id = $3, date = $4, start_min = $5, status = $6, needs_confirm = $7, drive_cost = $8, extra = $9
       where session_id = $1 and id = $2`,
      [sid, v.id, v.cleanerId, v.date, v.start, v.status, v.needsCustomerConfirm, v.driveCost ? JSON.stringify(v.driveCost) : null, extraOf(v)],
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
      await db.query("insert into messages (session_id, id, visit_id, data, status, attempts, position, link, reply) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [sid, msg.id, msg.visitId, JSON.stringify(msg.data), msg.status, msg.attempts, pos++, msg.link ?? null, msg.reply ?? null]);
    }
  }

  if (!same(prev.log, next.log)) {
    await db.query("delete from log_entries where session_id = $1", [sid]);
    for (const l of next.log) {
      await db.query("insert into log_entries (session_id, id, at, ev) values ($1, $2, $3, $4)", [sid, l.id, l.at, JSON.stringify(l.ev)]);
    }
  }

  // Outbox rows change status as they are delivered: insert new ones, update changed ones, drop trimmed ones.
  if (prev.outbox !== next.outbox) {
    const was = new Map(prev.outbox.map((e) => [e.id, e]));
    for (const e of next.outbox) {
      const b = was.get(e.id);
      if (!b) {
        await db.query("insert into outbox (session_id, id, at, type, ref, data, status, attempts, error) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
          [sid, e.id, e.at, e.type, e.ref, JSON.stringify(e.data), e.status, e.attempts, e.error ?? null]);
      } else if (!same(b, e)) {
        await db.query("update outbox set status = $3, attempts = $4, error = $5 where session_id = $1 and id = $2", [sid, e.id, e.status, e.attempts, e.error ?? null]);
      }
    }
    const oldest = next.outbox.at(-1)?.id;
    if (oldest !== undefined) await db.query("delete from outbox where session_id = $1 and id < $2", [sid, oldest]);
  }

  // Received texts never change, so only new ones are written.
  if (prev.inbox !== next.inbox) {
    const was = new Set(prev.inbox.map((m) => m.id));
    for (const m of next.inbox) {
      if (was.has(m.id)) continue;
      await db.query("insert into inbox (session_id, id, at, from_number, body, cleaner_id, result) values ($1, $2, $3, $4, $5, $6, $7)",
        [sid, m.id, m.at, m.from, m.text, m.cleanerId, JSON.stringify(m.result)]);
    }
  }
}
