import { useEffect, useReducer } from "react";
import { buildWorld, DEMO_TODAY } from "../data/seed";
import { autoAssign } from "../domain/auto";
import { RULES, WEIGHTS } from "../domain/rules";
import { evaluate } from "../domain/substitutes";
import { inRange } from "../domain/time";
import type { Visit, Weights, World } from "../domain/types";
import type { ErrorEvent, LogEvent, MessageData } from "../i18n";

/** Messages and log entries keep data, not text, so they can be shown in any language. */
export interface Message {
  id: string;
  visitId: string;
  data: MessageData;
  status: "draft" | "sending" | "sent" | "failed";
  attempts: number;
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
  /** The state before the last planning change, kept in memory only, for one-step undo. */
  undo?: State;
}

export type Action =
  | { type: "markSick"; cleanerId: string; from: string; to: string }
  | { type: "undoSick"; cleanerId: string; date: string }
  | { type: "assign"; visitId: string; cleanerId: string }
  | { type: "reschedule"; visitId: string; date: string; start: number; cleanerId: string }
  | { type: "autoAssign"; date: string }
  | { type: "customerReply"; visitId: string; accepted: boolean }
  | { type: "setWeights"; weights: Weights }
  | { type: "msgUpdate"; id: string; status: Message["status"]; attempts: number; ev?: LogEvent }
  | { type: "setDate"; date: string }
  | { type: "clearError" }
  | { type: "flowGo"; step: Step }
  | { type: "flowNew" }
  | { type: "undo" }
  | { type: "reset" };

const KEY = "tuuraus-demo-v4";

export function initialState(): State {
  return { world: buildWorld(), date: DEMO_TODAY, messages: [], log: [], error: null, weights: WEIGHTS, flow: { step: 1 } };
}

const now = () => new Date().toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" });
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
const UNDOABLE = new Set<Action["type"]>(["markSick", "undoSick", "assign", "reschedule", "autoAssign", "customerReply"]);

export function reducer(s: State, a: Action): State {
  if (a.type === "undo") {
    if (!s.undo) return s;
    const prev = s.undo;
    return { ...prev, undo: undefined, date: prev.date, log: addLog(prev, { k: "undone" }) };
  }
  const next = apply(s, a);
  if (next === s) return s;
  if (UNDOABLE.has(a.type) && !next.error) return { ...next, undo: { ...s, undo: undefined } };
  if (a.type === "msgUpdate" || a.type === "reset") return { ...next, undo: undefined };
  return next;
}

function apply(s: State, a: Action): State {
  const w = s.world;
  switch (a.type) {
    case "markSick": {
      const absences = [...w.absences, { cleanerId: a.cleanerId, from: a.from, to: a.to, reason: "sairas" as const }];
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
        log: addLog(s, { k: "sick", cleaner: nameOf(w, a.cleanerId), from: a.from, to: a.to, opened }),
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
      if (!v || !c) return s;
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
      if (!v || !c) return s;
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
      if (!v) return s;
      const cust = customerOf(w, v).name;
      if (a.accepted) {
        return { ...s, world: replaceVisit(w, { ...v, needsCustomerConfirm: false }), log: addLog(s, { k: "confirmed", customer: cust }) };
      }
      // Declined: the visit goes back to its original time with nobody on it, ready for another choice.
      const back: Visit = { ...v, cleanerId: null, status: "avoin", date: v.originalDate, start: v.originalStart, needsCustomerConfirm: false, driveCost: undefined };
      return { ...s, world: replaceVisit(w, back), date: v.originalDate, log: addLog(s, { k: "declined", customer: cust }) };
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
      return s; // handled in reducer()
    case "reset":
      return initialState();
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const st = JSON.parse(raw) as State;
      // A send that was cut off by a page reload is shown as not sent, so it can be tried again.
      return { ...st, messages: st.messages.map((m) => (m.status === "sending" ? { ...m, status: "failed" } : m)) };
    }
  } catch {
    /* broken or missing saved state: start fresh */
  }
  return initialState();
}

/** App state, saved in the browser so a refresh keeps the demo where it was. */
export function useStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ ...state, undo: undefined }));
  }, [state]);
  return [state, dispatch] as const;
}
