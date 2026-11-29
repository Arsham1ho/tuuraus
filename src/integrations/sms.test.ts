import { describe, expect, it } from "vitest";
import { FakeSmsGateway, sendWithRetry } from "./sms.js";

const fast = () => { const g = new FakeSmsGateway(); g.latencyMs = 0; return g; };

describe("fake SMS gateway", () => {
  it("delivers at once on a good connection", async () => {
    const r = await sendWithRetry(fast(), "m1", { baseDelayMs: 0 });
    expect(r).toMatchObject({ ok: true, attempts: 1 });
  });

  it("retries a flaky connection and succeeds on the third attempt", async () => {
    const g = fast(); g.connection = "flaky";
    const seen: boolean[] = [];
    const r = await sendWithRetry(g, "m1", { baseDelayMs: 0, onAttempt: (_, x) => seen.push(x.ok) });
    expect(seen).toEqual([false, false, true]);
    expect(r).toMatchObject({ ok: true, attempts: 3 });
  });

  it("gives up after three attempts when the line is down", async () => {
    const g = fast(); g.connection = "down";
    const r = await sendWithRetry(g, "m1", { baseDelayMs: 0 });
    expect(r).toMatchObject({ ok: false, attempts: 3 });
  });

  it("never delivers the same message twice", async () => {
    const g = fast();
    await sendWithRetry(g, "m1", { baseDelayMs: 0 });
    const again = await sendWithRetry(g, "m1", { baseDelayMs: 0 });
    expect(again).toMatchObject({ ok: true, duplicate: true });
  });
});
