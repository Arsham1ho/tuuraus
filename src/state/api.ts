import type { Connection } from "../integrations/sms.js";
import type { LinkAnswer, LinkView } from "./links.js";
import type { Action, State } from "./reducer.js";

/** Browser side of the API. One anonymous session id per browser, so each visitor has their own demo data. */
const SID_KEY = "tuuraus-session";

export function sessionId(): string {
  let id = localStorage.getItem(SID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SID_KEY, id);
  }
  return id;
}

async function call(path: string, init: RequestInit = {}): Promise<State> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Session-Id": sessionId(), ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return (await res.json()) as State;
}

export const api = {
  /** Resolves with the server state, or rejects when no API or database is available. */
  load: () => call("/api/state"),
  command: (action: Action, key: string) => call("/api/command", { method: "POST", body: JSON.stringify({ action }), headers: { "Idempotency-Key": key } }),
  reset: () => call("/api/reset", { method: "POST" }),
  send: (messageId: string, connection: Connection) => call("/api/send", { method: "POST", body: JSON.stringify({ messageId, connection }) }),
  inbound: (from: string, text: string, key: string) => call("/api/inbound-sms", { method: "POST", body: JSON.stringify({ from, text }), headers: { "Idempotency-Key": key } }),
  deliver: (connection: Connection) => call("/api/deliver", { method: "POST", body: JSON.stringify({ connection }) }),
};

export class LinkError extends Error {
  readonly status: number;
  constructor(status: number) { super(`link ${status}`); this.status = status; }
}

/** The customer's page talks to the API with the link token only, never with a planner session. */
export async function linkApi(token: string, answer?: LinkAnswer): Promise<LinkView> {
  const res = await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, answer }) });
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) throw new LinkError(res.status);
  return (await res.json()) as LinkView;
}
