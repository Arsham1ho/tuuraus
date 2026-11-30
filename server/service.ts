import { FakeSmsGateway, sendWithRetry, type Connection } from "../src/integrations/sms.js";
import { reducer, type Action, type State } from "../src/state/reducer.js";
import { migrate, type Database } from "./db.js";
import { deleteSession, loadState, saveState } from "./repo.js";

/** Actions a browser may send. Message status changes are server-only (see sendMessage). */
const CLIENT_ACTIONS = new Set<Action["type"]>([
  "markSick", "undoSick", "assign", "reschedule", "autoAssign", "customerReply",
  "setWeights", "setDate", "flowGo", "flowNew", "undo", "clearError",
]);

export class BadRequest extends Error {}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[\w-]{1,40}$/;

/** Checks the shape of an incoming action before it touches the database. */
export function parseAction(input: unknown): Action {
  if (!input || typeof input !== "object") throw new BadRequest("action must be an object");
  const a = input as Record<string, unknown>;
  if (typeof a.type !== "string" || !CLIENT_ACTIONS.has(a.type as Action["type"])) throw new BadRequest(`unknown action ${String(a.type)}`);
  const str = (k: string, re: RegExp) => { if (typeof a[k] !== "string" || !re.test(a[k] as string)) throw new BadRequest(`bad ${k}`); };
  const num = (k: string) => { if (typeof a[k] !== "number" || !Number.isFinite(a[k])) throw new BadRequest(`bad ${k}`); };
  switch (a.type) {
    case "markSick":
      str("cleanerId", ID); str("from", ISO); str("to", ISO);
      if (a.reason !== undefined && a.reason !== "sairas" && a.reason !== "loma") throw new BadRequest("bad reason");
      if ((a.to as string) < (a.from as string)) throw new BadRequest("to before from");
      break;
    case "undoSick": str("cleanerId", ID); str("date", ISO); break;
    case "assign": str("visitId", ID); str("cleanerId", ID); break;
    case "reschedule": str("visitId", ID); str("cleanerId", ID); str("date", ISO); num("start"); break;
    case "autoAssign": case "setDate": str("date", ISO); break;
    case "customerReply": str("visitId", ID); if (typeof a.accepted !== "boolean") throw new BadRequest("bad accepted"); break;
    case "flowGo": if (![1, 2, 3, 4, 5].includes(a.step as number)) throw new BadRequest("bad step"); break;
    case "setWeights": if (!a.weights || typeof a.weights !== "object") throw new BadRequest("bad weights"); break;
  }
  return a as unknown as Action;
}

export async function getState(database: Database, sid: string): Promise<State> {
  await migrate(database);
  return database.withTx((db) => loadState(db, sid));
}

/**
 * Applies one action in a transaction. The idempotency key makes retries safe:
 * if the browser resends a command after a network error, it is applied once.
 */
export async function runCommand(database: Database, sid: string, action: Action, key?: string): Promise<State> {
  await migrate(database);
  return database.withTx(async (db) => {
    if (key) {
      const seen = await db.query("select key from commands where session_id = $1 and key = $2", [sid, key]);
      if (seen.rows.length) return loadState(db, sid);
    }
    const prev = await loadState(db, sid);
    const next = reducer(prev, action);
    await saveState(db, sid, prev, next);
    if (key) await db.query("insert into commands (session_id, key) values ($1, $2)", [sid, key]);
    return next;
  });
}

export async function resetSession(database: Database, sid: string): Promise<State> {
  await migrate(database);
  return database.withTx(async (db) => {
    await deleteSession(db, sid);
    return loadState(db, sid);
  });
}

/**
 * Sends one customer message through the simulated provider, with retries.
 * Delivery is recorded in the database, so the same message is never delivered twice,
 * even across serverless instances.
 */
export async function sendMessage(database: Database, sid: string, messageId: string, connection: Connection, opts = { baseDelayMs: 250, latencyMs: 120 }): Promise<State> {
  await migrate(database);
  const key = `${sid}:${messageId}`;
  const gw = new FakeSmsGateway();
  gw.connection = connection;
  gw.latencyMs = opts.latencyMs;

  let state = await getState(database, sid);
  const msg = state.messages.find((m) => m.id === messageId);
  if (!msg) throw new BadRequest("unknown message");
  if (msg.status === "sent") return state;

  const delivered = await database.query("select message_key from sms_deliveries where message_key = $1", [key]);
  const events: Action[] = [];
  let attempts = 0;
  let ok = delivered.rows.length > 0;
  if (!ok) {
    const r = await sendWithRetry(gw, key, {
      baseDelayMs: opts.baseDelayMs,
      onAttempt: (n, res) => {
        attempts = n;
        if (!res.ok && n < 3) events.push({ type: "msgUpdate", id: messageId, status: "sending", attempts: n + 1, ev: { k: "smsRetry", customer: msg.data.customer, attempt: n, error: res.error ?? "?" } });
      },
    });
    ok = r.ok;
    attempts = r.attempts;
    if (ok) await database.query("insert into sms_deliveries (message_key) values ($1)", [key]);
  }
  events.push(ok
    ? { type: "msgUpdate", id: messageId, status: "sent", attempts, ev: delivered.rows.length ? { k: "smsDuplicate", customer: msg.data.customer } : { k: "smsSent", customer: msg.data.customer, attempts } }
    : { type: "msgUpdate", id: messageId, status: "failed", attempts, ev: { k: "smsGaveUp", customer: msg.data.customer, attempts } });

  return database.withTx(async (db) => {
    const prev = await loadState(db, sid);
    state = events.reduce(reducer, prev);
    await saveState(db, sid, prev, state);
    return state;
  });
}

/** Deletes demo sessions older than `days` with all their rows. Run daily by a Vercel cron. */
export async function cleanupSessions(database: Database, days = 7): Promise<number> {
  await migrate(database);
  const old = await database.query<{ id: string }>(
    "select id from sessions where created_at < $1", [new Date(Date.now() - days * 86_400_000)]);
  for (const { id } of old.rows) {
    await database.query("delete from sms_deliveries where message_key like $1", [`${id}:%`]);
    await deleteSession(database, id);
  }
  return old.rows.length;
}
