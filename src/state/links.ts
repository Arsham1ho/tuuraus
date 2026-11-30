import { DEMO_TODAY } from "../data/seed.js";
import { AREAS, type Area, type Feedback, type ServiceType } from "../domain/types.js";
import type { MessageData } from "../i18n.js";
import { FEEDBACK_WINDOW_MS, type Action, type Message, type State } from "./reducer.js";

/**
 * Customer links. Every message to a customer gets a token; the token opens a small
 * page (/v/<token>) for that one visit, where the customer can confirm a new time,
 * report illness at home, or rate the visit afterwards.
 * The server makes random tokens; the browser-only demo uses "local-<message id>".
 */
export function withLinks(prev: State, next: State, token: (m: Message) => string): State {
  if (prev.messages === next.messages) return next;
  const old = new Set(prev.messages.map((m) => m.id));
  let changed = false;
  const messages = next.messages.map((m) => {
    if (m.link || old.has(m.id)) return m;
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
  kind: MessageData["kind"];
  service: ServiceType;
  date: string;
  start: number;
  originalDate: string;
  originalStart: number;
  durationMin: number;
  /** waiting: an answer is needed; info: nothing to do; rated: survey answered. */
  state: "waiting" | "info" | "accepted" | "declined" | "closed" | "rated";
  /** The customer may still move the visit because someone at home is ill. */
  canReportSick: boolean;
  /** Survey only: answers are accepted until this time (ms). */
  deadline?: number;
  feedback?: Feedback;
  /** Survey only: the free fix visit booked from the answer. */
  fix?: { date: string; start: number; cleaner: string };
}

export type LinkAnswer = "accept" | "decline" | "homeSick" | { rating: number; missed: Area[]; comment?: string };

const first = (name: string) => name.split(" ")[0];

export function findLinked(s: State, token: string): Message | undefined {
  return s.messages.find((m) => m.link === token);
}

/**
 * The token names a visit. A confirmation page always shows the visit's latest
 * proposal, so an older link still works after the time has changed again.
 */
export function linkView(s: State, token: string, now = Date.now()): LinkView | null {
  const m = findLinked(s, token);
  const v = m && s.world.visits.find((x) => x.id === m.visitId);
  if (!m || !v) return null;
  const view = (x: Message) => ({
    customer: x.data.customer, cleaner: first(x.data.cleaner), knows: x.data.knows, kind: x.data.kind,
    service: v.service, date: x.data.date, start: x.data.start, originalDate: x.data.originalDate,
    originalStart: x.data.originalStart, durationMin: v.durationMin,
  });

  if (m.data.kind === "feedback") {
    const deadline = (m.data.sentAt ?? 0) + FEEDBACK_WINDOW_MS;
    const fv = s.world.visits.find((x) => x.fixFor === v.id);
    const fixer = fv && s.world.cleaners.find((c) => c.id === fv.cleanerId);
    return {
      ...view(m), canReportSick: false, deadline,
      state: m.reply === "rated" ? "rated" : now > deadline ? "closed" : "waiting",
      ...(v.feedback ? { feedback: v.feedback } : {}),
      ...(fv && fixer ? { fix: { date: fv.date, start: fv.start, cleaner: first(fixer.name) } } : {}),
    };
  }

  const latest = s.messages.find((x) => x.visitId === v.id && x.data.kind !== "feedback") ?? m;
  const state: LinkView["state"] = v.status === "avoin" ? (latest.reply === "declined" ? "declined" : "closed")
    : v.needsCustomerConfirm ? "waiting" : latest.reply === "accepted" ? "accepted" : "info";
  return { ...view(latest), state, canReportSick: v.status !== "avoin" && !v.homeSick && !v.fixFor && v.date >= DEMO_TODAY };
}

/** Checks the shape of an answer from the customer's page; null when it is not one. */
export function parseAnswer(input: unknown): LinkAnswer | null {
  if (input === "accept" || input === "decline" || input === "homeSick") return input;
  if (!input || typeof input !== "object") return null;
  const a = input as Record<string, unknown>;
  if (!Number.isInteger(a.rating) || (a.rating as number) < 1 || (a.rating as number) > 5) return null;
  if (!Array.isArray(a.missed) || a.missed.some((x) => !AREAS.includes(x as Area))) return null;
  if (a.comment !== undefined && (typeof a.comment !== "string" || a.comment.length > 300)) return null;
  return { rating: a.rating as number, missed: a.missed as Area[], ...(a.comment ? { comment: a.comment as string } : {}) };
}

/**
 * Turns the customer's answer into a planning action, or "conflict" when the page
 * no longer allows it (already answered, too late, visit changed meanwhile).
 */
export function linkAction(s: State, token: string, answer: LinkAnswer, now = Date.now()): Action | "missing" | "conflict" {
  const m = findLinked(s, token);
  const view = linkView(s, token, now);
  if (!m || !view) return "missing";
  if (typeof answer === "object") {
    if (view.kind !== "feedback" || view.state !== "waiting") return "conflict";
    return { type: "customerFeedback", visitId: m.visitId, rating: answer.rating, missed: answer.missed, comment: answer.comment, at: now };
  }
  if (view.kind === "feedback") return "conflict";
  if (answer === "homeSick") return view.canReportSick ? { type: "customerSick", visitId: m.visitId } : "conflict";
  if (view.state !== "waiting") return "conflict";
  return { type: "customerReply", visitId: m.visitId, accepted: answer === "accept" };
}
