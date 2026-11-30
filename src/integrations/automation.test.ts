import { describe, expect, it } from "vitest";
import { DEMO_TODAY } from "../data/seed.js";
import { linkView, localToken, withLinks } from "../state/links.js";
import { initialState, reducer, type State } from "../state/reducer.js";
import { deliverEvents } from "./erp.js";
import { parseSickText } from "./inbound.js";
import { FakeGateway } from "./sms.js";

const MIKKO = "+358 40 000 0001";
const text = (s: State, from: string, body: string) => withLinks(s, reducer(s, { type: "inboundSms", from, text: body }), localToken);

describe("reading a cleaner's text message", () => {
  it("recognises sick reports and their length", () => {
    expect(parseSickText("Huomenta, kuumetta yöllä. En pääse tänään töihin.")).toEqual({ days: 1 });
    expect(parseSickText("Olen kipeänä, flunssa. Tänään ja huomenna pois.")).toEqual({ days: 2 });
    expect(parseSickText("Sairas koko loppuviikon")).toEqual({ days: 5 });
    expect(parseSickText("I'm ill with the flu, off tomorrow too")).toEqual({ days: 2 });
  });
  it("leaves anything unclear to a person", () => {
    expect(parseSickText("Myöhästyn vähän, bussi jäi.")).toBeNull();
    expect(parseSickText("En ole enää kipeä, tulen huomenna")).toBeNull();
    expect(parseSickText("")).toBeNull();
  });
});

describe("autopilot", () => {
  it("marks the absence, fills what it can and drafts the messages", () => {
    const s = text(initialState(), MIKKO, "Kuumetta, en pääse tänään");
    expect(s.world.absences).toEqual([{ cleanerId: "c1", from: DEMO_TODAY, to: DEMO_TODAY, reason: "sairas" }]);
    expect(s.inbox[0].result).toEqual({ k: "sick", days: 1, opened: 3, assigned: 2, left: 1 });
    expect(s.flow).toMatchObject({ step: 2, cleanerId: "c1", auto: { assigned: 2, left: 1 } });
    expect(s.messages).toHaveLength(2);
    expect(s.log[0].ev).toMatchObject({ k: "inSick", assigned: 2, left: 1 });
    // One step to undo, like any planning change.
    expect(reducer(s, { type: "undo" }).world.absences).toEqual([]);
  });

  it("does nothing on an unclear text, an unknown number or a second report", () => {
    const s0 = initialState();
    const unclear = text(s0, MIKKO, "Myöhästyn vähän");
    expect(unclear.world).toBe(s0.world);
    expect(unclear.inbox[0].result.k).toBe("unclear");
    const stranger = text(s0, "+358 50 999 9999", "sairas");
    expect(stranger.world).toBe(s0.world);
    expect(stranger.inbox[0]).toMatchObject({ cleanerId: null, result: { k: "unknownSender" } });
    const again = text(text(s0, MIKKO, "sairas"), "00358400000001", "sairas edelleen");
    expect(again.inbox[0].result.k).toBe("already");
    expect(again.world.absences).toHaveLength(1);
  });
});

describe("outbox for the ERP", () => {
  it("records every change as an event, including an undo", () => {
    const s1 = text(initialState(), MIKKO, "sairas");
    const types = s1.outbox.map((e) => e.type).sort();
    expect(types).toEqual(["absence.created", "visit.assigned", "visit.assigned", "visit.opened"]);
    expect(s1.outbox.every((e) => e.status === "pending")).toBe(true);
    const s2 = reducer(s1, { type: "undo" });
    expect(s2.outbox.slice(0, 4).map((e) => e.type).sort()).toEqual(["absence.removed", "visit.restored", "visit.restored", "visit.restored"]);
    expect(s2.outbox[0].id).toBe(8);
  });

  it("delivers in order with retries, holds the rest after a failure, and retries on request", async () => {
    let s = text(initialState(), MIKKO, "sairas");
    const gw = new FakeGateway();
    gw.latencyMs = 0;
    gw.connection = "down";
    let ups = await deliverEvents(s.outbox, gw, { key: (e) => `e${e.id}`, baseDelayMs: 0 });
    s = ups.reduce<State>(reducer, s);
    expect(s.outbox.every((e) => e.status === "failed")).toBe(true);
    expect(s.outbox.at(-1)!.attempts).toBe(3); // the oldest was tried, the rest waited
    expect(s.log[0].ev).toEqual({ k: "erpFailed", n: 4 });

    gw.connection = "flaky";
    s = reducer(s, { type: "outboxRetry" });
    ups = await deliverEvents(s.outbox, gw, { key: (e) => `e${e.id}`, baseDelayMs: 0 });
    s = ups.reduce<State>(reducer, s);
    expect(s.outbox.every((e) => e.status === "delivered")).toBe(true);
  });
});

describe("customer confirmation link", () => {
  it("only messages that need an answer get a link, and it can be answered once", () => {
    const s1 = text(initialState(), MIKKO, "sairas");
    const linked = s1.messages.filter((m) => m.link);
    expect(linked).toHaveLength(1);
    const token = linked[0].link!;
    expect(linkView(s1, token)).toMatchObject({ customer: "Rantanen", cleaner: "Tero", state: "waiting" });
    const s2 = reducer(s1, { type: "customerReply", visitId: linked[0].visitId, accepted: true });
    expect(linkView(s2, token)!.state).toBe("accepted");
    expect(reducer(s2, { type: "customerReply", visitId: linked[0].visitId, accepted: false })).toBe(s2);
    expect(linkView(s2, "nope")).toBeNull();
  });
});
