import type { Action } from "../state/reducer.js";
import type { OutboxEvent } from "./outbox.js";
import { sendWithRetry, type FakeGateway } from "./sms.js";

type Update = Extract<Action, { type: "outboxUpdate" }>;

export interface DeliverOptions {
  /** Idempotency key the ERP receives for an event. */
  key: (e: OutboxEvent) => string;
  baseDelayMs?: number;
  /** Durable record of what the ERP has already accepted (the server uses a table). */
  seen?: (key: string) => Promise<boolean>;
  record?: (key: string) => Promise<void>;
  /** Called after each event, so the browser can show progress. */
  onUpdate?: (u: Update) => void;
}

/**
 * Delivers waiting events to the (simulated) ERP, oldest first, each with retries.
 * Order matters to the ERP, so after the first failure the rest wait too.
 * Returns the status changes as actions, with one log line if something failed.
 */
export async function deliverEvents(outbox: OutboxEvent[], gw: FakeGateway, o: DeliverOptions): Promise<Update[]> {
  const pending = outbox.filter((e) => e.status === "pending").reverse();
  const updates: Update[] = [];
  let blocked = false;
  for (const e of pending) {
    const key = o.key(e);
    let u: Update;
    if (await o.seen?.(key)) u = { type: "outboxUpdate", id: e.id, status: "delivered", attempts: e.attempts };
    else if (blocked) u = { type: "outboxUpdate", id: e.id, status: "failed", attempts: e.attempts, error: "waiting" };
    else {
      const r = await sendWithRetry(gw, key, { baseDelayMs: o.baseDelayMs ?? 300 });
      if (r.ok) await o.record?.(key);
      else blocked = true;
      u = { type: "outboxUpdate", id: e.id, status: r.ok ? "delivered" : "failed", attempts: r.attempts, ...(r.ok ? {} : { error: r.error ?? "?" }) };
    }
    updates.push(u);
    o.onUpdate?.(u);
  }
  const failed = updates.filter((u) => u.status === "failed");
  if (failed.length) failed[failed.length - 1] = { ...failed[failed.length - 1], ev: { k: "erpFailed", n: failed.length } };
  return updates.map((u) => failed.find((f) => f.id === u.id) ?? u);
}
