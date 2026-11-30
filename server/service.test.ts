import { newDb } from "pg-mem";
import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_TODAY } from "../src/data/seed.js";
import { fromPool, type Database } from "./db.js";
import { answerLink, BadRequest, cleanupSessions, Conflict, deliverOutbox, getLink, getState, receiveSms, parseAction, resetSession, runCommand, sendMessage } from "./service.js";

let db: Database;
beforeEach(() => {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  db = fromPool(new Pool());
});

const sick = { type: "markSick", cleanerId: "c1", from: DEMO_TODAY, to: DEMO_TODAY } as const;
const visitId = (customer: string) => `v-${DEMO_TODAY}-${customer}`;

describe("API service on Postgres", () => {
  it("creates a session with the sample data on first load", async () => {
    const s = await getState(db, "session-a");
    expect(s.world.visits.length).toBeGreaterThan(200);
    expect(s.flow.step).toBe(1);
  });

  it("applies a command and keeps it after a reload", async () => {
    await runCommand(db, "session-a", sick);
    await runCommand(db, "session-a", { type: "assign", visitId: visitId("m1"), cleanerId: "c2" });
    const again = await getState(db, "session-a");
    const v = again.world.visits.find((x) => x.id === visitId("m1"))!;
    expect(v).toMatchObject({ cleanerId: "c2", status: "tuurattu" });
    expect(again.flow.step).toBe(2);
    expect(again.messages).toHaveLength(1);
  });

  it("applies a retried command only once (idempotency key)", async () => {
    await runCommand(db, "session-a", sick, "k1");
    await runCommand(db, "session-a", sick, "k1");
    const s = await getState(db, "session-a");
    expect(s.world.absences).toHaveLength(1);
    expect(s.log).toHaveLength(1);
  });

  it("keeps sessions apart", async () => {
    await runCommand(db, "session-a", sick);
    const other = await getState(db, "session-b");
    expect(other.world.absences).toHaveLength(0);
  });

  it("supports undo across requests", async () => {
    await runCommand(db, "session-a", sick);
    await runCommand(db, "session-a", { type: "undo" });
    const s = await getState(db, "session-a");
    expect(s.world.absences).toHaveLength(0);
    expect(s.world.visits.some((v) => v.status === "avoin")).toBe(false);
  });

  it("rejects actions the browser must not send", () => {
    expect(() => parseAction({ type: "msgUpdate", id: "x", status: "sent", attempts: 1 })).toThrow(BadRequest);
    expect(() => parseAction({ type: "assign", visitId: "'; drop table visits;--", cleanerId: "c2" })).toThrow(BadRequest);
    expect(() => parseAction({ type: "markSick", cleanerId: "c1", from: "tomorrow", to: DEMO_TODAY })).toThrow(BadRequest);
  });

  it("sends a message with retries and never delivers it twice", async () => {
    await runCommand(db, "session-a", sick);
    const s1 = await runCommand(db, "session-a", { type: "assign", visitId: visitId("m1"), cleanerId: "c2" });
    const id = s1.messages[0].id;
    const sent = await sendMessage(db, "session-a", id, "flaky", { baseDelayMs: 0, latencyMs: 0 });
    expect(sent.messages[0]).toMatchObject({ status: "sent", attempts: 3 });
    expect(sent.log.filter((l) => l.ev.k === "smsRetry")).toHaveLength(2);
    const again = await sendMessage(db, "session-a", id, "ok", { baseDelayMs: 0, latencyMs: 0 });
    expect(again.log.filter((l) => l.ev.k === "smsSent")).toHaveLength(1);
  });

  it("marks a message failed when the line is down", async () => {
    await runCommand(db, "session-a", sick);
    const s1 = await runCommand(db, "session-a", { type: "assign", visitId: visitId("m1"), cleanerId: "c2" });
    const s2 = await sendMessage(db, "session-a", s1.messages[0].id, "down", { baseDelayMs: 0, latencyMs: 0 });
    expect(s2.messages[0].status).toBe("failed");
  });

  it("reset gives a clean session", async () => {
    await runCommand(db, "session-a", sick);
    const s = await resetSession(db, "session-a");
    expect(s.world.absences).toHaveLength(0);
    expect(s.log).toHaveLength(0);
  });
});

describe("absence reasons", () => {
  it("stores a holiday and rejects unknown reasons or reversed dates", async () => {
    const s = await runCommand(db, "session-h", parseAction({ type: "markSick", cleanerId: "c3", from: DEMO_TODAY, to: "2026-12-11", reason: "loma" }));
    expect(s.world.absences[0]).toMatchObject({ cleanerId: "c3", reason: "loma", to: "2026-12-11" });
    expect(() => parseAction({ type: "markSick", cleanerId: "c3", from: DEMO_TODAY, to: DEMO_TODAY, reason: "party" })).toThrow(BadRequest);
    expect(() => parseAction({ type: "markSick", cleanerId: "c3", from: "2026-12-11", to: DEMO_TODAY })).toThrow(BadRequest);
  });

  it("cleans up sessions older than a week and keeps new ones", async () => {
    await runCommand(db, "session-old", sick);
    await getState(db, "session-new");
    await db.query("update sessions set created_at = now() - interval '8 days' where id = 'session-old'");
    expect(await cleanupSessions(db)).toBe(1);
    const left = await db.query<{ id: string }>("select id from sessions");
    expect(left.rows.map((r) => r.id)).toEqual(["session-new"]);
    const rows = await db.query("select 1 from visits where session_id = 'session-old'");
    expect(rows.rows.length).toBe(0);
  });
});

describe("integrations on the server", () => {
  const fast = { baseDelayMs: 0, latencyMs: 0 };

  it("an incoming sick text runs the autopilot, once per provider message id", async () => {
    await receiveSms(db, "session-sms", "+358 40 000 0001", "Kuumetta, en pääse tänään", "provider-1");
    const s = await receiveSms(db, "session-sms", "+358 40 000 0001", "Kuumetta, en pääse tänään", "provider-1");
    expect(s.inbox).toHaveLength(1);
    expect(s.inbox[0].result).toMatchObject({ k: "sick", assigned: 2, left: 1 });
    expect((await getState(db, "session-sms")).flow.auto).toEqual({ assigned: 2, left: 1 });
    await expect(receiveSms(db, "session-sms", "not a number", "sairas")).rejects.toThrow(BadRequest);
    await expect(receiveSms(db, "session-sms", "+358 40 000 0001", "")).rejects.toThrow(BadRequest);
  });

  it("delivers the outbox to the ERP: fails when down, succeeds on retry, never twice", async () => {
    await receiveSms(db, "session-erp", "+358 40 000 0001", "sairas");
    let s = await deliverOutbox(db, "session-erp", "down", fast);
    expect(s.outbox.every((e) => e.status === "failed")).toBe(true);
    s = await runCommand(db, "session-erp", { type: "outboxRetry" });
    expect(s.outbox.every((e) => e.status === "pending")).toBe(true);
    s = await deliverOutbox(db, "session-erp", "flaky", fast);
    expect(s.outbox.every((e) => e.status === "delivered")).toBe(true);
    const rows = await db.query("select event_key from erp_deliveries where event_key like 'session-erp:%'");
    expect(rows.rows).toHaveLength(4);
  });

  it("the customer answers through the link, without a session, once", async () => {
    const s = await receiveSms(db, "session-link", "+358 40 000 0001", "sairas");
    const confirm = s.messages.find((m) => m.data.needsConfirm)!;
    const token = confirm.link!;
    expect(token).toMatch(/^[\w-]{20,}$/);
    expect(await getLink(db, token)).toMatchObject({ customer: "Rantanen", state: "waiting" });
    expect(await answerLink(db, token, "decline")).toMatchObject({ state: "declined" });
    await expect(answerLink(db, token, "accept")).rejects.toThrow(Conflict);
    await expect(answerLink(db, token, { rating: 9 })).rejects.toThrow(BadRequest);
    const after = await getState(db, "session-link");
    expect(after.world.visits.find((v) => v.id === confirm.visitId)!.status).toBe("avoin");
    expect(await getLink(db, "x".repeat(22))).toBeNull();
    expect(await getLink(db, "../../etc")).toBeNull();
  });

  it("illness at home and the quality survey work end to end, and a fix visit is saved", async () => {
    const sid = "session-quality";
    let s = await receiveSms(db, sid, "+358 40 000 0001", "sairas");
    const info = s.messages.find((m) => !m.data.needsConfirm)!;
    const confirm = s.messages.find((m) => m.data.needsConfirm)!;
    // Illness at home: the visit moves, and the new message gets its own stored link.
    expect(await answerLink(db, info.link!, "homeSick")).toMatchObject({ kind: "homeSick", state: "waiting" });
    s = await getState(db, sid);
    const moved = s.messages.find((m) => m.data.kind === "homeSick")!;
    expect(await getLink(db, moved.link!)).toMatchObject({ kind: "homeSick" });
    await expect(answerLink(db, info.link!, "homeSick")).rejects.toThrow(Conflict);

    await answerLink(db, confirm.link!, "accept");
    s = await runCommand(db, sid, parseAction({ type: "requestFeedback", at: 0 }));
    const survey = s.messages.find((m) => m.data.kind === "feedback" && m.visitId === confirm.visitId)!;
    expect(survey.data.sentAt).toBeGreaterThan(Date.now() - 60_000); // the server's clock, not the client's
    expect(await answerLink(db, survey.link!, { rating: 2, missed: ["lattiat"] })).toMatchObject({ state: "rated", fix: { cleaner: expect.any(String) } });
    const saved = await getState(db, sid);
    const fix = saved.world.visits.find((v) => v.fixFor === confirm.visitId)!;
    expect(fix).toMatchObject({ durationMin: 60 });
    expect(saved.world.visits.find((v) => v.id === confirm.visitId)!.feedback).toEqual({ rating: 2, missed: ["lattiat"] });
  });
});
