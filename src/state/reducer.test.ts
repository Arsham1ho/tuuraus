import { describe, expect, it } from "vitest";
import { DEMO_TODAY } from "../data/seed.js";
import { initialState, reducer, type State } from "./reducer.js";

const sick = (s: State) => reducer(s, { type: "markSick", cleanerId: "c1", from: DEMO_TODAY, to: DEMO_TODAY });
const vid = (c: string) => `v-${DEMO_TODAY}-${c}`;

describe("reducer edge cases (also what the API accepts)", () => {
  it("does not reassign a visit that still has its own cleaner", () => {
    const s0 = initialState();
    const s1 = reducer(s0, { type: "assign", visitId: vid("m4"), cleanerId: "c3" });
    expect(s1).toBe(s0);
  });

  it("does not reschedule a visit that is not open", () => {
    const s0 = initialState();
    expect(reducer(s0, { type: "reschedule", visitId: vid("m4"), date: "2026-12-08", start: 600, cleanerId: "c2" })).toBe(s0);
  });

  it("ignores a second sick mark for days already marked", () => {
    const s1 = sick(initialState());
    const s2 = sick(s1);
    expect(s2).toBe(s1);
    expect(s2.world.absences).toHaveLength(1);
  });

  it("ignores reversed dates and unknown cleaners", () => {
    const s0 = initialState();
    expect(reducer(s0, { type: "markSick", cleanerId: "c1", from: "2026-12-09", to: DEMO_TODAY })).toBe(s0);
    expect(reducer(s0, { type: "markSick", cleanerId: "nobody", from: DEMO_TODAY, to: DEMO_TODAY })).toBe(s0);
  });

  it("undo with nothing to undo changes nothing", () => {
    const s0 = initialState();
    expect(reducer(s0, { type: "undo" })).toBe(s0);
  });

  it("assigning the same open visit twice keeps the first choice", () => {
    const s1 = sick(initialState());
    const s2 = reducer(s1, { type: "assign", visitId: vid("m1"), cleanerId: "c2" });
    const s3 = reducer(s2, { type: "assign", visitId: vid("m1"), cleanerId: "c8" });
    expect(s3.world.visits.find((v) => v.id === vid("m1"))!.cleanerId).toBe("c2");
    expect(s3.messages).toHaveLength(1);
  });
});
