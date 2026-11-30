import type { ServiceType } from "../domain/types.js";
import type { Message, State } from "./reducer.js";

/**
 * Customer confirmation links. A message that asks the customer to confirm gets
 * a token; the token opens a small page (/v/<token>) where the customer answers.
 * The server makes random tokens; the browser-only demo uses "local-<message id>".
 */
export function withLinks(prev: State, next: State, token: (m: Message) => string): State {
  if (prev.messages === next.messages) return next;
  const old = new Set(prev.messages.map((m) => m.id));
  let changed = false;
  const messages = next.messages.map((m) => {
    if (m.link || old.has(m.id) || !m.data.needsConfirm) return m;
    changed = true;
    return { ...m, link: token(m) };
  });
  return changed ? { ...next, messages } : next;
}

export const localToken = (m: Message) => `local-${m.id}`;
export const TOKEN = /^[\w-]{8,80}$/;

/** What the customer sees: no ids, no other customers, only their own visit. */
export interface LinkView {
  customer: string;
  cleaner: string;
  knows: number;
  kind: "sub" | "resched";
  service: ServiceType;
  date: string;
  start: number;
  originalDate: string;
  originalStart: number;
  durationMin: number;
  state: "waiting" | "accepted" | "declined" | "closed";
}

export function findLinked(s: State, token: string): Message | undefined {
  return s.messages.find((m) => m.link === token);
}

export function linkView(s: State, token: string): LinkView | null {
  const m = findLinked(s, token);
  const v = m && s.world.visits.find((x) => x.id === m.visitId);
  if (!m || !v) return null;
  const latest = s.messages.find((x) => x.visitId === v.id);
  const state = m.reply ?? (v.needsCustomerConfirm && latest === m ? "waiting" : "closed");
  return {
    customer: m.data.customer, cleaner: m.data.cleaner.split(" ")[0], knows: m.data.knows, kind: m.data.kind,
    service: v.service, date: m.data.date, start: m.data.start, originalDate: m.data.originalDate,
    originalStart: m.data.originalStart, durationMin: v.durationMin, state,
  };
}
