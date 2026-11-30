import { describe, expect, it } from "vitest";
import { DEMO_TODAY } from "../data/seed.js";
import { linkAction, linkView, localToken, parseAnswer, withLinks } from "../state/links.js";
import { initialState, reducer, type Action, type State } from "../state/reducer.js";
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

describe("undo and the ERP", () => {
  it("delivering events to the ERP does not take away the planner's undo", () => {
    const s1 = text(initialState(), MIKKO, "sairas");
    expect(s1.undo).toBeDefined();
    const s2 = reducer(s1, { type: "outboxUpdate", id: s1.outbox[0].id, status: "delivered", attempts: 1 });
    expect(s2.undo).toBeDefined();
    const back = reducer(s2, { type: "undo" });
    expect(back.world.absences).toEqual([]);
    expect(back.outbox.find((e) => e.id === s1.outbox[0].id)!.status).toBe("delivered"); // the ERP's view is kept
  });
});

describe("customer links", () => {
  const confirmLink = (s: State) => s.messages.find((m) => m.data.needsConfirm)!;

  it("every message gets a link; a change that needs an answer can be answered once", () => {
    const s1 = text(initialState(), MIKKO, "sairas");
    expect(s1.messages.every((m) => m.link)).toBe(true);
    const m = confirmLink(s1);
    expect(linkView(s1, m.link!)).toMatchObject({ customer: "Rantanen", cleaner: "Tero", state: "waiting" });
    const info = s1.messages.find((x) => !x.data.needsConfirm)!;
    expect(linkView(s1, info.link!)).toMatchObject({ state: "info", canReportSick: true });
    const s2 = reducer(s1, { type: "customerReply", visitId: m.visitId, accepted: true });
    expect(linkView(s2, m.link!)!.state).toBe("accepted");
    expect(linkAction(s2, m.link!, "decline")).toBe("conflict");
    expect(linkView(s2, "nope")).toBeNull();
  });

  it("illness at home moves the visit to the next free time and asks the customer to confirm", () => {
    const s1 = text(initialState(), MIKKO, "sairas");
    const info = s1.messages.find((x) => !x.data.needsConfirm)!;
    const action = linkAction(s1, info.link!, "homeSick");
    expect(action).toEqual({ type: "customerSick", visitId: info.visitId });
    const s2 = withLinks(s1, reducer(s1, action as Action), localToken);
    const v = s2.world.visits.find((x) => x.id === info.visitId)!;
    expect(v).toMatchObject({ status: "siirretty", homeSick: true, needsCustomerConfirm: true });
    expect(v.date > DEMO_TODAY).toBe(true);
    // The old link now shows the new proposal; reporting twice is not possible.
    expect(linkView(s2, info.link!)).toMatchObject({ kind: "homeSick", state: "waiting", canReportSick: false, date: v.date });
    expect(linkAction(s2, info.link!, "homeSick")).toBe("conflict");
    // The planner cannot undo the customer's report, and the ERP hears about the move.
    expect(s2.undo).toBeUndefined();
    expect(s2.outbox[0]).toMatchObject({ type: "visit.moved", ref: info.visitId });
    // Declining keeps the new day (the old one is not possible) and opens the visit.
    const s3 = reducer(s2, linkAction(s2, info.link!, "decline") as Action);
    expect(s3.world.visits.find((x) => x.id === info.visitId)).toMatchObject({ status: "avoin", date: v.date });
  });

  it("a survey answer with something left undone books a free fix visit, within 24 hours only", () => {
    let s = text(initialState(), MIKKO, "sairas");
    s = reducer(s, { type: "customerReply", visitId: confirmLink(s).visitId, accepted: true });
    const T0 = 1_000_000;
    s = withLinks(s, reducer(s, { type: "requestFeedback", at: T0 }), localToken);
    const surveys = s.messages.filter((m) => m.data.kind === "feedback");
    expect(surveys).toHaveLength(2);
    expect(reducer(s, { type: "requestFeedback", at: T0 })).toBe(s); // asked once per visit

    const [a, b] = surveys;
    expect(linkView(s, a.link!, T0)).toMatchObject({ kind: "feedback", state: "waiting" });
    expect(linkView(s, a.link!, T0 + 25 * 3600_000)!.state).toBe("closed");
    expect(linkAction(s, a.link!, { rating: 4, missed: [] }, T0 + 25 * 3600_000)).toBe("conflict");

    const good = reducer(s, linkAction(s, a.link!, { rating: 5, missed: [] }, T0 + 60_000) as Action);
    expect(good.world.visits.some((v) => v.fixFor)).toBe(false);
    expect(good.outbox[0]).toMatchObject({ type: "visit.rated" });

    const bad = reducer(good, linkAction(good, b.link!, { rating: 3, missed: ["kylpyhuone"], comment: "Suihku jäi" }, T0 + 60_000) as Action);
    const fix = bad.world.visits.find((v) => v.fixFor === b.visitId)!;
    expect(fix).toMatchObject({ durationMin: 60, status: "suunniteltu" });
    expect(fix.date > DEMO_TODAY).toBe(true);
    expect(linkView(bad, b.link!, T0)).toMatchObject({ state: "rated", fix: { date: fix.date } });
    expect(bad.outbox.some((e) => e.type === "visit.created" && e.ref === fix.id)).toBe(true);
    expect(bad.log[0].ev).toMatchObject({ k: "feedback", rating: 3, fix: { date: fix.date } });
    expect(linkAction(bad, b.link!, { rating: 1, missed: [] }, T0)).toBe("conflict");
  });

  it("rejects malformed answers", () => {
    expect(parseAnswer("accept")).toBe("accept");
    expect(parseAnswer({ rating: 6, missed: [] })).toBeNull();
    expect(parseAnswer({ rating: 3, missed: ["garage"] })).toBeNull();
    expect(parseAnswer({ rating: 3, missed: [], comment: "x".repeat(301) })).toBeNull();
    expect(parseAnswer("drop table")).toBeNull();
  });
});
