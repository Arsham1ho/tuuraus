import { useEffect, useReducer } from "react";
import { buildWorld, DEMO_TODAY } from "../data/seed";
import { rescheduleMessage, substituteMessage } from "../domain/messages";
import { RULES } from "../domain/rules";
import { evaluate } from "../domain/substitutes";
import { fmtDate, fmtTime, inRange } from "../domain/time";
import type { Visit, World } from "../domain/types";

export interface Message {
  id: string;
  visitId: string;
  customerName: string;
  text: string;
  sent: boolean;
}

export interface LogEntry {
  id: number;
  at: string; // clock time of the action
  text: string;
}

export interface State {
  world: World;
  date: string;
  messages: Message[];
  log: LogEntry[];
  error: string | null;
}

export type Action =
  | { type: "markSick"; cleanerId: string; from: string; to: string }
  | { type: "undoSick"; cleanerId: string; date: string }
  | { type: "assign"; visitId: string; cleanerId: string }
  | { type: "reschedule"; visitId: string; date: string; start: number; cleanerId: string }
  | { type: "messageSent"; id: string }
  | { type: "setDate"; date: string }
  | { type: "clearError" }
  | { type: "reset" };

const KEY = "tuuraus-demo-v1";

export function initialState(): State {
  return { world: buildWorld(), date: DEMO_TODAY, messages: [], log: [], error: null };
}

const now = () => new Date().toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" });
const nameOf = (w: World, id: string | null) => w.cleaners.find((c) => c.id === id)?.name ?? "?";
const customerOf = (w: World, v: Visit) => w.customers.find((c) => c.id === v.customerId)!;

function addLog(s: State, text: string): LogEntry[] {
  const id = (s.log[0]?.id ?? 0) + 1;
  return [{ id, at: now(), text }, ...s.log];
}

function replaceVisit(w: World, v: Visit): World {
  return { ...w, visits: w.visits.map((x) => (x.id === v.id ? v : x)) };
}

export function reducer(s: State, a: Action): State {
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
      const span = a.from === a.to ? fmtDate(a.from) : `${fmtDate(a.from)}–${fmtDate(a.to)}`;
      return {
        ...s, world: { ...w, absences, visits }, error: null,
        log: addLog(s, `${nameOf(w, a.cleanerId)} merkitty sairaaksi ${span}. ${opened} käyntiä avattiin tuurattavaksi.`),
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
        log: addLog(s, `${nameOf(w, a.cleanerId)}: sairausmerkintä peruttu. ${back} avointa käyntiä palasi hänelle; jo tuuratut käynnit pysyvät ennallaan.`),
      };
    }

    case "assign": {
      const v = w.visits.find((x) => x.id === a.visitId);
      const c = w.cleaners.find((x) => x.id === a.cleanerId);
      if (!v || !c) return s;
      // Check the rules again at the moment of saving, so an override can never break them.
      const e = evaluate(w, { ...v, cleanerId: null }, c);
      if (!e.ok) return { ...s, error: `${c.name} ei voi ottaa käyntiä: ${e.reason}.` };
      const nv: Visit = {
        ...v, cleanerId: c.id, start: e.start, status: "tuurattu",
        needsCustomerConfirm: Math.abs(e.start - v.originalStart) > RULES.slideMin,
      };
      const cust = customerOf(w, v);
      const msg: Message = { id: `msg-${v.id}-${s.messages.length}`, visitId: v.id, customerName: cust.name, text: substituteMessage(cust, nv, c.name, e.knows), sent: false };
      const flag = nv.needsCustomerConfirm ? " Aika muuttui yli 30 min: vahvistetaan asiakkaalta." : "";
      return {
        ...s, world: replaceVisit(w, nv), messages: [msg, ...s.messages], error: null,
        log: addLog(s, `${cust.name} ${fmtDate(v.date)}: tuuraajaksi ${c.name}, klo ${fmtTime(nv.start)}.${flag}`),
      };
    }

    case "reschedule": {
      const v = w.visits.find((x) => x.id === a.visitId);
      const c = w.cleaners.find((x) => x.id === a.cleanerId);
      if (!v || !c) return s;
      const e = evaluate(w, { ...v, cleanerId: null, start: a.start }, c, a.date);
      if (!e.ok) return { ...s, error: `Aika ei ole enää vapaana: ${e.reason}.` };
      const nv: Visit = { ...v, date: a.date, start: e.start, cleanerId: c.id, status: "siirretty", needsCustomerConfirm: true };
      const cust = customerOf(w, v);
      const isRegular = cust.regularCleanerId === c.id;
      const msg: Message = { id: `msg-${v.id}-${s.messages.length}`, visitId: v.id, customerName: cust.name, text: rescheduleMessage(cust, nv, c.name, isRegular), sent: false };
      return {
        ...s, world: replaceVisit(w, nv), messages: [msg, ...s.messages], error: null,
        log: addLog(s, `${cust.name}: käynti siirretty ${fmtDate(v.originalDate)} → ${fmtDate(a.date)} klo ${fmtTime(nv.start)}, ${c.name}. Odottaa asiakkaan vahvistusta.`),
      };
    }

    case "messageSent": {
      const m = s.messages.find((x) => x.id === a.id);
      if (!m) return s;
      return {
        ...s, messages: s.messages.map((x) => (x.id === a.id ? { ...x, sent: true } : x)),
        log: addLog(s, `Viesti asiakkaalle ${m.customerName} merkitty lähetetyksi.`),
      };
    }

    case "setDate":
      return { ...s, date: a.date, error: null };
    case "clearError":
      return { ...s, error: null };
    case "reset":
      return initialState();
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {
    /* broken or missing saved state: start fresh */
  }
  return initialState();
}

/** App state, saved in the browser so a refresh keeps the demo where it was. */
export function useStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);
  return [state, dispatch] as const;
}
