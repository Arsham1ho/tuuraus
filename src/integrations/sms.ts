/**
 * A fake text-message gateway that runs in the browser. It behaves like a real
 * external API: it can be slow, it can fail, and it remembers what it has
 * delivered, so the same message is never delivered twice (idempotency key).
 * Nothing leaves the browser.
 */
export type Connection = "ok" | "flaky" | "down";

export interface SendResult {
  ok: boolean;
  duplicate?: boolean;
  error?: string;
}

export class FakeGateway {
  private delivered = new Set<string>();
  private failuresLeft = new Map<string, number>();
  connection: Connection = "ok";
  latencyMs = 500;

  async send(key: string): Promise<SendResult> {
    await new Promise((r) => setTimeout(r, this.latencyMs));
    if (this.delivered.has(key)) return { ok: true, duplicate: true };
    if (this.connection === "down") return { ok: false, error: "503" };
    if (this.connection === "flaky") {
      // A flaky line fails twice per message, then lets it through.
      const left = this.failuresLeft.get(key) ?? 2;
      if (left > 0) {
        this.failuresLeft.set(key, left - 1);
        return { ok: false, error: "timeout" };
      }
    }
    this.delivered.add(key);
    return { ok: true };
  }

  /** Forgets earlier deliveries, used when the demo data is reset. */
  forget() { this.delivered.clear(); this.failuresLeft.clear(); }
}

/** The SMS provider and the ERP behave the same way in the demo. */
export { FakeGateway as FakeSmsGateway };

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  onAttempt?: (attempt: number, result: SendResult) => void;
}

/** Sends with exponential backoff: wait 1x, 2x, 4x the base delay between attempts. */
export async function sendWithRetry(gw: FakeGateway, key: string, opts: RetryOptions = {}): Promise<SendResult & { attempts: number }> {
  const max = opts.maxAttempts ?? 3;
  const base = opts.baseDelayMs ?? 600;
  let last: SendResult = { ok: false };
  for (let attempt = 1; attempt <= max; attempt++) {
    last = await gw.send(key);
    opts.onAttempt?.(attempt, last);
    if (last.ok) return { ...last, attempts: attempt };
    if (attempt < max) await new Promise((r) => setTimeout(r, base * 2 ** (attempt - 1)));
  }
  return { ...last, attempts: max };
}

/** One gateway per external service for the whole app, like real services would be. */
export const gateway = new FakeGateway();
export const erpGateway = new FakeGateway();
