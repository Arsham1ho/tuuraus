/** Pure planning state: data types, actions and the reducer. Shared by the browser and the API. */
import { buildWorld, DEMO_TODAY } from "../data/seed.js";
import { autoAssign } from "../domain/auto.js";
import { RULES, WEIGHTS } from "../domain/rules.js";
import { nextFreeSlots } from "../domain/reschedule.js";
import { evaluate, rankSubstitutes } from "../domain/substitutes.js";
import { inRange, nextWorkingDay } from "../domain/time.js";
import { AREAS, type Area, type Feedback, type Visit, type Weights, type World } from "../domain/types.js";
import type { ErrorEvent, LogEvent, MessageData } from "../i18n.js";
import { normalizePhone, readByRules, type SmsReading } from "../integrations/inbound.js";
import { diffEvents, OUTBOX_LIMIT, type OutboxEvent } from "../integrations/outbox.js";

export type { OutboxEvent };

/** Messages and log entries keep data, not text, so they can be shown in any language. */
export interface Message {
  id: string;
  visitId: string;
  data: MessageData;
  status: "draft" | "sending" | "sent" | "failed";
  attempts: number;
  /** Token of the customer's confirmation page, for messages that ask the customer to confirm. */
  link?: string;
  /** The customer's answer through that page. */
  reply?: "accepted" | "declined" | "homeSick" | "rated";
}

/** A text message a cleaner sent to the office number, and what the autopilot did with it. */
export interface InboundSms {
  id: number;
  at: string;
  from: string;
  text: string;
  cleanerId: string | null;
  /** Who read the text: the AI model (with its confidence) or the rules. */
  by?: SmsReading["by"];
  confidence?: number;
  result:
    | { k: "sick"; days: number; opened: number; assigned: number; left: number }
    | { k: "unclear" }
    | { k: "unknownSender" }
    | { k: "already" };
}

export interface LogEntry {
  id: number;
  at: string; // clock time of the action
  ev: LogEvent;
}

export type Step = 1 | 2 | 3 | 4 | 5;
export interface Flow {
  step: Step;
  cleanerId?: string;
  from?: string;
  to?: string;
  /** Set when the autopilot handled the absence from a text message. */
  auto?: { assigned: number; left: number };
}

export interface State {
  world: World;
  date: string;
  messages: Message[];
  log: LogEntry[];
  error: ErrorEvent | null;
  weights: Weights;
  /** The absence being handled in the five-step flow. */
  flow: Flow;
  /** Events for the ERP, newest first (see integrations/outbox.ts). */
  outbox: OutboxEvent[];
  /** Text messages received from cleaners, newest first. */
  inbox: InboundSms[];
  /** The state before the last planning change, kept in memory only, for one-step undo. */
  undo?: State;
}

export type Action =
  | { type: "markSick"; cleanerId: string; from: string; to: string; reason?: "sairas" | "loma" }
  | { type: "undoSick"; cleanerId: string; date: string }
  | { type: "assign"; visitId: string; cleanerId: string }
  | { type: "reschedule"; visitId: string; date: string; start: number; cleanerId: string }
  | { type: "autoAssign"; date: string }
  | { type: "customerReply"; visitId: string; accepted: boolean }
  | { type: "customerSick"; visitId: string }
  | { type: "requestFeedback"; at: number }
  | { type: "customerFeedback"; visitId: string; rating: number; missed: Area[]; comment?: string; at: number }
  | { type: "setWeights"; weights: Weights }
  | { type: "msgUpdate"; id: string; status: Message["status"]; attempts: number; ev?: LogEvent }
  /** reading: set by the server after the AI model has read the text; without it the rules read it. */
  | { type: "inboundSms"; from: string; text: string; reading?: SmsReading }
  | { type: "outboxUpdate"; id: number; status: OutboxEvent["status"]; attempts: number; error?: string; ev?: LogEvent }
  | { type: "outboxRetry" }
  | { type: "setDate"; date: string }
  | { type: "clearError" }
  | { type: "flowGo"; step: Step }
  | { type: "flowNew" }
  | { type: "undo" }
  | { type: "reset" };


export function initialState(): State {
  return { world: buildWorld(), date: DEMO_TODAY, messages: [], log: [], error: null, weights: WEIGHTS, flow: { step: 1 }, outbox: [], inbox: [] };
}

const now = () => new Date().toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" });
const nameOf = (w: World, id: string | null) => w.cleaners.find((c) => c.id === id)?.name ?? "?";
const customerOf = (w: World, v: Visit) => w.customers.find((c) => c.id === v.customerId)!;

function addLog(s: State, ev: LogEvent): LogEntry[] {
  const id = (s.log[0]?.id ?? 0) + 1;
  return [{ id, at: now(), ev }, ...s.log];
}

function replaceVisit(w: World, v: Visit): World {
  return { ...w, visits: w.visits.map((x) => (x.id === v.id ? v : x)) };
}

/** Planning changes can be undone once; sending messages and navigation cannot. */
const UNDOABLE = new Set<Action["type"]>(["markSick", "undoSick", "assign", "reschedule", "autoAssign", "customerReply", "inboundSms"]);

const NOT_UNDOABLE_PAST = new Set<Action["type"]>(["msgUpdate", "customerSick", "requestFeedback", "customerFeedback"]);

/** The customer has this long to report shortcomings after the survey is sent. */
export const FEEDBACK_WINDOW_MS = 24 * 3600_000;

/**
 * A free extra visit for what the customer reported missing: one hour, on the next
 * working days. The regular cleaner is preferred (knows the home), then whoever did
 * the visit, then the best ranked substitute.
 */
function planFix(w: World, v: Visit, weights: Weights): Visit | null {
  const regular = w.customers.find((c) => c.id === v.customerId)?.regularCleanerId;
  let date = v.date < DEMO_TODAY ? DEMO_TODAY : v.date;
  for (let i = 0; i < RULES.rescheduleDays; i++) {
    date = nextWorkingDay(date);
    const draft: Visit = {
      id: `${v.id}-fix`, customerId: v.customerId, cleanerId: null, plannedCleanerId: "", date, start: v.originalStart,
      originalDate: date, originalStart: v.originalStart, durationMin: 60, service: v.service, status: "suunniteltu",
      needsCustomerConfirm: false, fixFor: v.id,
    };
    for (const id of [regular, v.cleanerId]) {
      const c = w.cleaners.find((x) => x.id === id);
      const e = c && evaluate(w, draft, c, date, weights);
      if (e?.ok) return { ...draft, cleanerId: c!.id, plannedCleanerId: c!.id, start: e.start, originalStart: e.start };
    }
    const best = rankSubstitutes(w, draft, date, weights).candidates[0];
    if (best) return { ...draft, cleanerId: best.cleaner.id, plannedCleanerId: best.cleaner.id, start: best.start, originalStart: best.start };
  }
  return null;
}

/** Adds an outbox event for every visit or absence that changed. */
function withEvents(prev: State, next: State): State {
  const ev = diffEvents(prev.world, next.world, (prev.outbox[0]?.id ?? 0) + 1, now());
  if (!ev.length) return next;
  return { ...next, outbox: [...ev.reverse(), ...next.outbox].slice(0, OUTBOX_LIMIT) };
}

export function reducer(s: State, a: Action): State {
  if (a.type === "undo") {
    if (!s.undo) return s;
    const prev = s.undo;
    // The ERP has already heard about the change, so undoing it sends new events; received texts stay received.
    return withEvents(s, { ...prev, undo: undefined, date: prev.date, log: addLog(prev, { k: "undone" }), outbox: s.outbox, inbox: s.inbox });
  }
  if (a.type === "reset") return initialState();
  const next = apply(s, a);
  if (next === s) return s;
  const out = withEvents(s, next);
  if (UNDOABLE.has(a.type) && !out.error) return { ...out, undo: { ...s, undo: undefined } };
  // Sent messages and the customer's own answers cannot be taken back by the planner's undo.
  if (NOT_UNDOABLE_PAST.has(a.type)) return { ...out, undo: undefined };
  return out;
}

function apply(s: State, a: Action): State {
  const w = s.world;
  switch (a.type) {
    case "markSick": {
      // Unknown cleaner, reversed dates or days already marked: nothing to do.
      if (!w.cleaners.some((c) => c.id === a.cleanerId) || a.to < a.from) return s;
      if (w.absences.some((x) => x.cleanerId === a.cleanerId && x.from <= a.to && a.from <= x.to)) return s;
      const reason = a.reason ?? "sairas";
      const absences = [...w.absences, { cleanerId: a.cleanerId, from: a.from, to: a.to, reason }];
      let opened = 0;
      const visits = w.visits.map((v) => {
        if (v.cleanerId === a.cleanerId && v.status === "suunniteltu" && inRange(v.date, a.from, a.to)) {
          opened++;
          return { ...v, cleanerId: null, status: "avoin" as const };
        }
        return v;
      });
      return {
        ...s, world: { ...w, absences, visits }, error: null, date: a.from,
        flow: { step: 2, cleanerId: a.cleanerId, from: a.from, to: a.to },
        log: addLog(s, { k: "sick", cleaner: nameOf(w, a.cleanerId), from: a.from, to: a.to, opened, reason }),
      };
    }

    case "undoSick": {
      const absences = w.absences.filter((x) => !(x.cleanerId === a.cleanerId && inRange(a.date, x.from, x.to)));
      const removed = w.absences.find((x) => x.cleanerId === a.cleanerId && inRange(a.date, x.from, x.to));
      if (!removed) return s;
      let back = 0;
      const visits = w.visits.map((v) => {
        if (v.plannedCleanerId === a.cleanerId && v.status === "avoin" && inRange(v.date, removed.from, removed.to)) {
          back++;
          return { ...v, cleanerId: a.cleanerId, status: "suunniteltu" as const };
        }
        return v;
      });
      return {
        ...s, world: { ...w, absences, visits }, error: null,
        flow: s.flow.cleanerId === a.cleanerId ? { step: 1 } : s.flow,
        log: addLog(s, { k: "undo", cleaner: nameOf(w, a.cleanerId), back }),
      };
    }

    case "assign": {
      const v = w.visits.find((x) => x.id === a.visitId);
      const c = w.cleaners.find((x) => x.id === a.cleanerId);
      // Only a visit that has lost its cleaner can get a substitute.
      if (!v || !c || v.status !== "avoin") return s;
      // Check the rules again at the moment of saving, so an override can never break them.
      const e = evaluate(w, { ...v, cleanerId: null }, c, v.date, s.weights);
      if (!e.ok) return { ...s, error: { k: "cannot", cleaner: c.name, reason: e.reason } };
      const nv: Visit = {
        ...v, cleanerId: c.id, start: e.start, status: "tuurattu",
        needsCustomerConfirm: Math.abs(e.start - v.originalStart) > RULES.slideMin, driveCost: e.cost,
      };
      const cust = customerOf(w, v);
      const msg: Message = {
        id: `msg-${v.id}-${s.messages.length}`, visitId: v.id, status: "draft", attempts: 0,
        data: { kind: "sub", customer: cust.name, cleaner: c.name, knows: e.knows, isRegular: false, date: nv.date, start: nv.start, originalDate: v.originalDate, originalStart: v.originalStart, needsConfirm: nv.needsCustomerConfirm },
      };
      return {
        ...s, world: replaceVisit(w, nv), messages: [msg, ...s.messages], error: null,
        log: addLog(s, { k: "assign", customer: cust.name, date: v.date, cleaner: c.name, start: nv.start, confirm: nv.needsCustomerConfirm }),
      };
    }

    case "reschedule": {
      const v = w.visits.find((x) => x.id === a.visitId);
      const c = w.cleaners.find((x) => x.id === a.cleanerId);
      if (!v || !c || v.status !== "avoin") return s;
      const e = evaluate(w, { ...v, cleanerId: null, start: a.start }, c, a.date, s.weights);
      if (!e.ok) return { ...s, error: { k: "taken", reason: e.reason } };
      const nv: Visit = { ...v, date: a.date, start: e.start, cleanerId: c.id, status: "siirretty", needsCustomerConfirm: true, driveCost: e.cost };
      const cust = customerOf(w, v);
      const isRegular = cust.regularCleanerId === c.id;
      const msg: Message = {
        id: `msg-${v.id}-${s.messages.length}`, visitId: v.id, status: "draft", attempts: 0,
        data: { kind: "resched", customer: cust.name, cleaner: c.name, knows: e.knows, isRegular, date: nv.date, start: nv.start, originalDate: v.originalDate, originalStart: v.originalStart, needsConfirm: true },
      };
      return {
        ...s, world: replaceVisit(w, nv), messages: [msg, ...s.messages], error: null,
        log: addLog(s, { k: "resched", customer: cust.name, from: v.originalDate, to: a.date, start: nv.start, cleaner: c.name }),
      };
    }

    case "autoAssign": {
      const r = autoAssign(w, a.date, s.weights);
      if (r.assigned.length === 0 && r.left.length === 0) return s;
      const msgs: Message[] = r.assigned.map(({ visit: nv, pick }, i) => {
        const orig = w.visits.find((x) => x.id === nv.id)!;
        return {
          id: `msg-${nv.id}-${s.messages.length + i}`, visitId: nv.id, status: "draft", attempts: 0,
          data: { kind: "sub", customer: customerOf(w, nv).name, cleaner: pick.cleaner.name, knows: pick.knows, isRegular: false, date: nv.date, start: nv.start, originalDate: orig.originalDate, originalStart: orig.originalStart, needsConfirm: nv.needsCustomerConfirm },
        };
      });
      return {
        ...s, world: r.world, messages: [...msgs.reverse(), ...s.messages], error: null,
        log: addLog(s, { k: "auto", date: a.date, assigned: r.assigned.length, left: r.left.length }),
      };
    }

    case "customerReply": {
      const v = w.visits.find((x) => x.id === a.visitId);
      // Only a visit waiting for the customer can be answered, and only once.
      if (!v || !v.needsCustomerConfirm) return s;
      const cust = customerOf(w, v).name;
      const latest = s.messages.find((m) => m.visitId === v.id);
      const messages = latest ? s.messages.map((m) => (m === latest ? { ...m, reply: a.accepted ? "accepted" as const : "declined" as const } : m)) : s.messages;
      if (a.accepted) {
        return { ...s, messages, world: replaceVisit(w, { ...v, needsCustomerConfirm: false }), log: addLog(s, { k: "confirmed", customer: cust }) };
      }
      // Declined: the visit goes back to its original time with nobody on it, ready for another choice.
      // A visit moved for illness at home stays on its new day: the old one is not possible.
      const back: Visit = v.homeSick
        ? { ...v, cleanerId: null, status: "avoin", needsCustomerConfirm: false, driveCost: undefined }
        : { ...v, cleanerId: null, status: "avoin", date: v.originalDate, start: v.originalStart, needsCustomerConfirm: false, driveCost: undefined };
      return { ...s, messages, world: replaceVisit(w, back), date: v.originalDate, log: addLog(s, { k: "declined", customer: cust }) };
    }

    case "customerSick": {
      // Someone at home is ill: move the visit to the next free time, the regular cleaner first.
      const v = w.visits.find((x) => x.id === a.visitId);
      if (!v || v.status === "avoin" || v.homeSick || v.fixFor || v.date < DEMO_TODAY) return s;
      const slot = nextFreeSlots(w, { ...v, cleanerId: null }, 1, s.weights)[0];
      if (!slot) return s;
      const nv: Visit = { ...v, date: slot.date, start: slot.start, cleanerId: slot.cleanerId, status: "siirretty", needsCustomerConfirm: true, homeSick: true, driveCost: undefined };
      const cust = customerOf(w, v);
      const latest = s.messages.find((m) => m.visitId === v.id && m.data.kind !== "feedback");
      const marked = s.messages.map((m) => (m === latest ? { ...m, reply: "homeSick" as const } : m));
      // Shown to the customer at once on their page (in production also sent as a text).
      const msg: Message = {
        id: `msg-${v.id}-${s.messages.length}`, visitId: v.id, status: "sent", attempts: 0,
        data: { kind: "homeSick", customer: cust.name, cleaner: slot.cleanerName, knows: slot.knows, isRegular: slot.isRegular, date: nv.date, start: nv.start, originalDate: v.date, originalStart: v.start, needsConfirm: true },
      };
      return {
        ...s, world: replaceVisit(w, nv), messages: [msg, ...marked], error: null,
        log: addLog(s, { k: "homeSick", customer: cust.name, date: nv.date, start: nv.start, cleaner: slot.cleanerName }),
      };
    }

    case "requestFeedback": {
      // A short survey after every visit a substitute did (or that moved), once the time is settled.
      const asked = new Set(s.messages.filter((m) => m.data.kind === "feedback").map((m) => m.visitId));
      const due = w.visits.filter((v) => (v.status === "tuurattu" || v.status === "siirretty") && v.cleanerId && !v.needsCustomerConfirm && !asked.has(v.id));
      if (!due.length) return s;
      const msgs: Message[] = due.map((v) => ({
        id: `fb-${v.id}`, visitId: v.id, status: "sent", attempts: 0,
        data: { kind: "feedback", customer: customerOf(w, v).name, cleaner: nameOf(w, v.cleanerId), knows: 0, isRegular: false, date: v.date, start: v.start, originalDate: v.originalDate, originalStart: v.originalStart, needsConfirm: false, sentAt: a.at },
      }));
      return { ...s, messages: [...msgs, ...s.messages], log: addLog(s, { k: "feedbackSent", n: msgs.length }) };
    }

    case "customerFeedback": {
      const v = w.visits.find((x) => x.id === a.visitId);
      const m = s.messages.find((x) => x.visitId === a.visitId && x.data.kind === "feedback");
      // One answer, within 24 hours of the survey.
      if (!v || !m || m.reply || a.at - (m.data.sentAt ?? 0) > FEEDBACK_WINDOW_MS) return s;
      if (!Number.isInteger(a.rating) || a.rating < 1 || a.rating > 5) return s;
      const missed = AREAS.filter((x) => a.missed.includes(x));
      const comment = a.comment?.trim().slice(0, 300);
      const feedback: Feedback = { rating: a.rating, missed, ...(comment ? { comment } : {}) };
      let world = replaceVisit(w, { ...v, feedback });
      let fix: { date: string; start: number; cleaner: string } | undefined;
      // Something left undone (or a poor rating): book a free fix visit right away.
      if (missed.length || a.rating <= 2) {
        const fv = planFix(world, v, s.weights);
        if (fv) {
          world = { ...world, visits: [...world.visits, fv] };
          fix = { date: fv.date, start: fv.start, cleaner: nameOf(w, fv.cleanerId) };
        }
      }
      const messages = s.messages.map((x) => (x === m ? { ...x, reply: "rated" as const } : x));
      return { ...s, world, messages, error: null, log: addLog(s, { k: "feedback", customer: customerOf(w, v).name, rating: a.rating, ...(fix ? { fix } : {}) }) };
    }

    case "inboundSms": {
      // Autopilot: a clear sick report from a known number is handled end to end; anything else is left for a person.
      const id = (s.inbox[0]?.id ?? 0) + 1;
      const c = w.cleaners.find((x) => normalizePhone(x.phone) === normalizePhone(a.from));
      const reading = a.reading ?? readByRules(a.text);
      const received = (result: InboundSms["result"]): InboundSms[] =>
        [{ id, at: now(), from: a.from, text: a.text.slice(0, 320), cleanerId: c?.id ?? null, by: reading.by, confidence: reading.confidence, result }, ...s.inbox].slice(0, 50);
      if (!c) return { ...s, inbox: received({ k: "unknownSender" }), log: addLog(s, { k: "inUnknown", from: a.from }) };
      const report = reading.sick ? { days: reading.days } : null;
      if (!report) return { ...s, inbox: received({ k: "unclear" }), log: addLog(s, { k: "inUnclear", cleaner: c.name }) };

      const from = DEMO_TODAY;
      let to = from;
      for (let i = 1; i < report.days; i++) to = nextWorkingDay(to);
      let st = apply(s, { type: "markSick", cleanerId: c.id, from, to });
      if (st === s) return { ...s, inbox: received({ k: "already" }), log: addLog(s, { k: "inAlready", cleaner: c.name }) };
      const openOf = (x: State) => x.world.visits.filter((v) => v.plannedCleanerId === c.id && v.status === "avoin" && inRange(v.originalDate, from, to));
      const opened = openOf(st).length;
      for (const d of [...new Set(openOf(st).map((v) => v.date))].sort()) st = apply(st, { type: "autoAssign", date: d });
      const left = openOf(st).length;
      const assigned = opened - left;
      return {
        ...st, error: null, date: from,
        flow: { ...st.flow, step: 2, auto: { assigned, left } },
        inbox: received({ k: "sick", days: report.days, opened, assigned, left }),
        log: addLog(s, { k: "inSick", cleaner: c.name, opened, assigned, left }),
      };
    }

    case "outboxUpdate": {
      const outbox = s.outbox.map((e) => (e.id === a.id ? { ...e, status: a.status, attempts: a.attempts, error: a.error } : e));
      return { ...s, outbox, log: a.ev ? addLog(s, a.ev) : s.log };
    }
    case "outboxRetry": {
      if (!s.outbox.some((e) => e.status === "failed")) return s;
      return { ...s, outbox: s.outbox.map((e) => (e.status === "failed" ? { ...e, status: "pending" as const, attempts: 0, error: undefined } : e)) };
    }

    case "flowGo":
      return { ...s, flow: { ...s.flow, step: a.step }, error: null };
    case "flowNew":
      return { ...s, flow: { step: 1 }, error: null };

    case "setWeights":
      return { ...s, weights: a.weights };

    case "msgUpdate": {
      const messages = s.messages.map((x) => (x.id === a.id ? { ...x, status: a.status, attempts: a.attempts } : x));
      return { ...s, messages, log: a.ev ? addLog(s, a.ev) : s.log };
    }

    case "setDate":
      return { ...s, date: a.date, error: null };
    case "clearError":
      return { ...s, error: null };
    case "undo":
    case "reset":
      return s; // handled in reducer()
  }
}
