import type { Visit, World } from "../domain/types.js";

/**
 * Outbox: every change to visits or absences becomes an event for the company's
 * ERP. Events are derived by comparing the data before and after an action, so
 * nothing can change without the ERP hearing about it (an undo, too).
 * Delivery happens separately, with retries; failed events wait for a manual retry.
 */
export type EventType =
  | "absence.created" | "absence.removed"
  | "visit.opened" | "visit.assigned" | "visit.moved" | "visit.restored" | "visit.confirmed" | "visit.updated"
  | "visit.created" | "visit.removed" | "visit.rated";

export interface OutboxEvent {
  id: number;
  at: string;
  type: EventType;
  /** The visit or cleaner the event is about. */
  ref: string;
  data: Record<string, string | number | boolean | null>;
  status: "pending" | "delivered" | "failed";
  attempts: number;
  error?: string;
}

/** Most recent events kept in the demo. */
export const OUTBOX_LIMIT = 150;

const visitData = (v: Visit) => ({
  visitId: v.id, customerId: v.customerId, cleanerId: v.cleanerId, date: v.date, start: v.start, status: v.status,
  needsCustomerConfirm: v.needsCustomerConfirm,
  ...(v.fixFor ? { fixFor: v.fixFor } : {}),
  ...(v.feedback ? { rating: v.feedback.rating, missed: v.feedback.missed.join(",") } : {}),
});

function visitEvent(before: Visit, after: Visit): EventType | null {
  if (before.status !== after.status) {
    switch (after.status) {
      case "avoin": return "visit.opened";
      case "tuurattu": return "visit.assigned";
      case "siirretty": return "visit.moved";
      case "suunniteltu": return "visit.restored";
    }
  }
  if (before.needsCustomerConfirm && !after.needsCustomerConfirm) return "visit.confirmed";
  if (before.cleanerId !== after.cleanerId || before.date !== after.date || before.start !== after.start) return "visit.updated";
  if (!before.feedback && after.feedback) return "visit.rated";
  return null;
}

const absKey = (a: World["absences"][number]) => `${a.cleanerId}|${a.from}|${a.to}`;

/** Events for everything that differs between two worlds, numbered from `nextId`. */
export function diffEvents(prev: World, next: World, nextId: number, at: string): OutboxEvent[] {
  if (prev === next) return [];
  const out: Omit<OutboxEvent, "id">[] = [];
  const mk = (type: EventType, ref: string, data: OutboxEvent["data"]) => out.push({ at, type, ref, data, status: "pending", attempts: 0 });

  if (prev.absences !== next.absences) {
    const was = new Set(prev.absences.map(absKey));
    const now = new Set(next.absences.map(absKey));
    for (const a of next.absences) if (!was.has(absKey(a))) mk("absence.created", a.cleanerId, { cleanerId: a.cleanerId, from: a.from, to: a.to, reason: a.reason });
    for (const a of prev.absences) if (!now.has(absKey(a))) mk("absence.removed", a.cleanerId, { cleanerId: a.cleanerId, from: a.from, to: a.to, reason: a.reason });
  }
  if (prev.visits !== next.visits) {
    const before = new Map(prev.visits.map((v) => [v.id, v]));
    for (const v of next.visits) {
      const b = before.get(v.id);
      if (!b) { mk("visit.created", v.id, visitData(v)); continue; }
      if (b === v) continue;
      const type = visitEvent(b, v);
      if (type) mk(type, v.id, visitData(v));
    }
    const now = new Set(next.visits.map((v) => v.id));
    for (const v of prev.visits) if (!now.has(v.id)) mk("visit.removed", v.id, visitData(v));
  }
  return out.map((e, i) => ({ ...e, id: nextId + i }));
}
