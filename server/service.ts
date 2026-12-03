import { randomBytes } from "node:crypto";
import { readSms } from "./ai.js";
import { deliverEvents } from "../src/integrations/erp.js";
import { FakeGateway, sendWithRetry, type Connection } from "../src/integrations/sms.js";
import { linkAction, linkView, parseAnswer, withLinks, type LinkView } from "../src/state/links.js";
import { reducer, type Action, type State } from "../src/state/reducer.js";
import { migrate, type Database, type Db } from "./db.js";
import { deleteSession, loadState, saveState } from "./repo.js";

/** Actions a browser may send. Message status changes are server-only (see sendMessage). */
const CLIENT_ACTIONS = new Set<Action["type"]>([
  "markSick", "undoSick", "assign", "reschedule", "autoAssign", "customerReply",
  "setWeights", "setDate", "flowGo", "flowNew", "undo", "clearError", "outboxRetry", "requestFeedback",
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
    // The server's clock decides when the 24-hour feedback window starts.
    case "requestFeedback": return { type: "requestFeedback", at: Date.now() };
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
/** Unguessable token for a customer link: 16 random bytes. */
const newToken = () => randomBytes(16).toString("base64url");

/** Saves a new state, giving new confirmation messages a customer link. */
async function commit(db: Db, sid: string, prev: State, after: State): Promise<State> {
  const next = withLinks(prev, after, newToken);
  const had = new Set(prev.messages.map((m) => m.link).filter(Boolean));
  for (const m of next.messages) {
    if (m.link && !had.has(m.link)) await db.query("insert into links (token, session_id) values ($1, $2)", [m.link, sid]);
  }
  await saveState(db, sid, prev, next);
  return next;
}

export async function runCommand(database: Database, sid: string, action: Action, key?: string): Promise<State> {
  await migrate(database);
  return database.withTx(async (db) => {
    if (key) {
      const seen = await db.query("select key from commands where session_id = $1 and key = $2", [sid, key]);
      if (seen.rows.length) return loadState(db, sid);
    }
    const prev = await loadState(db, sid);
    const next = await commit(db, sid, prev, reducer(prev, action));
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
  const gw = new FakeGateway();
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
  for (const { id } of old.rows) await deleteSession(database, id);
  return old.rows.length;
}

const PHONE = /^\+?[\d\s-]{6,20}$/;

/**
 * Webhook for an incoming text message (what an SMS provider would call).
 * The autopilot in the reducer decides what to do with it.
 */
export async function receiveSms(database: Database, sid: string, from: unknown, text: unknown, key?: string): Promise<State> {
  if (typeof from !== "string" || !PHONE.test(from)) throw new BadRequest("bad from");
  if (typeof text !== "string" || !text.trim() || text.length > 320) throw new BadRequest("bad text");
  // The AI model reads the text before the command runs; the reducer only gets its structured answer.
  const reading = await readSms(text, { apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL });
  return runCommand(database, sid, { type: "inboundSms", from, text, reading }, key);
}

/**
 * Delivers waiting outbox events to the (simulated) ERP, oldest first, with retries.
 * The ERP gets the event key, so an event is never applied twice there.
 * In production a background worker would do this; in the demo the planner's browser asks for it.
 */
export async function deliverOutbox(database: Database, sid: string, connection: Connection, opts = { baseDelayMs: 200, latencyMs: 60 }): Promise<State> {
  await migrate(database);
  const gw = new FakeGateway();
  gw.connection = connection;
  gw.latencyMs = opts.latencyMs;
  const state = await getState(database, sid);
  if (!state.outbox.some((e) => e.status === "pending")) return state;

  const updates = await deliverEvents(state.outbox, gw, {
    key: (e) => `${sid}:evt-${e.id}`,
    baseDelayMs: opts.baseDelayMs,
    seen: async (k) => (await database.query("select event_key from erp_deliveries where event_key = $1", [k])).rows.length > 0,
    record: async (k) => { await database.query("insert into erp_deliveries (event_key) values ($1) on conflict (event_key) do nothing", [k]); },
  });

  return database.withTx(async (db) => {
    const prev = await loadState(db, sid);
    // Only events that are still waiting are updated; another request may have changed others meanwhile.
    const waiting = new Set(prev.outbox.filter((e) => e.status === "pending").map((e) => e.id));
    const next = updates.filter((u) => waiting.has(u.id)).reduce<State>(reducer, prev);
    await saveState(db, sid, prev, next);
    return next;
  });
}

async function sessionOfLink(database: Database, token: unknown): Promise<{ sid: string; token: string } | null> {
  if (typeof token !== "string" || !/^[\w-]{16,40}$/.test(token)) return null;
  await migrate(database);
  const r = await database.query<{ session_id: string }>("select session_id from links where token = $1", [token]);
  return r.rows[0] ? { sid: r.rows[0].session_id, token } : null;
}

/** The customer's view of one confirmation link, or null for an unknown token. */
export async function getLink(database: Database, token: unknown): Promise<LinkView | null> {
  const found = await sessionOfLink(database, token);
  if (!found) return null;
  return linkView(await getState(database, found.sid), found.token);
}

export class Conflict extends Error {}

/**
 * The customer answers: accept or decline a new time, report illness at home, or rate the visit.
 * Each answer is allowed only while the page offers it (once, and a survey within 24 hours).
 */
export async function answerLink(database: Database, token: unknown, input: unknown): Promise<LinkView | null> {
  const answer = parseAnswer(input);
  if (!answer) throw new BadRequest("bad answer");
  const found = await sessionOfLink(database, token);
  if (!found) return null;
  return database.withTx(async (db) => {
    const prev = await loadState(db, found.sid);
    const action = linkAction(prev, found.token, answer);
    if (action === "missing") return null;
    if (action === "conflict") throw new Conflict(linkView(prev, found.token)?.state ?? "closed");
    const after = reducer(prev, action);
    if (after === prev) throw new Conflict("no-change");
    // A move for illness sends a new message, which gets its own link.
    const next = await commit(db, found.sid, prev, after);
    return linkView(next, found.token);
  });
}

