import { describe, expect, it } from "vitest";
import { buildWorld, DEMO_TODAY } from "../data/seed.js";
import { travelMin } from "./distance.js";
import { nextFreeSlots } from "./reschedule.js";
import { RULES, WEIGHTS } from "./rules.js";
import { evaluate, rankSubstitutes, startOptions, weekHours } from "./substitutes.js";
import { fmtDate, fmtHours, fmtTime, isWorkingDay, nextWorkingDay, toMin, weekStart } from "./time.js";
import type { Cleaner, Visit, World } from "./types.js";

const sick = (w: World, cleanerId: string, from = DEMO_TODAY, to = from) =>
  w.absences.push({ cleanerId, from, to, reason: "sairas" });
const visitOf = (w: World, customerId: string, date = DEMO_TODAY): Visit => {
  const v = w.visits.find((x) => x.customerId === customerId && x.date === date);
  if (!v) throw new Error("no visit");
  return { ...v, cleanerId: null };
};
const cleaner = (w: World, id: string): Cleaner => w.cleaners.find((c) => c.id === id)!;

describe("time", () => {
  it("formats Finnish times and dates", () => {
    expect(toMin("09:30")).toBe(570);
    expect(fmtTime(570)).toBe("9.30");
    expect(fmtDate("2026-12-07")).toBe("ma 7.12.");
  });
  it("skips weekends and holidays", () => {
    expect(isWorkingDay("2026-12-05")).toBe(false); // Saturday
    expect(isWorkingDay("2026-12-24")).toBe(false); // Christmas Eve
    expect(nextWorkingDay("2026-12-23")).toBe("2026-12-28");
    expect(weekStart("2026-12-10")).toBe("2026-12-07");
  });
});

describe("formats in both languages", () => {
  it("writes dates, times and hours the Finnish and English way", () => {
    expect(fmtDate("2026-12-07", "en")).toBe("Mon 7 Dec");
    expect(fmtTime(570, "en")).toBe("9:30");
    expect(fmtHours(24.5)).toBe("24,5");
    expect(fmtHours(24.5, "en")).toBe("24.5");
  });
});

describe("distance", () => {
  it("never estimates less than the minimum transfer time", () => {
    const p = { lat: 60.17, lng: 24.94 };
    expect(travelMin(p, p)).toBe(RULES.minTravelMin);
  });
});

describe("start options", () => {
  it("tries the agreed time first and stays inside 08-18", () => {
    const opts = startOptions(toMin("08:15"), 120);
    expect(opts[0]).toBe(toMin("08:15"));
    expect(Math.min(...opts)).toBeGreaterThanOrEqual(RULES.dayStart);
    expect(Math.max(...opts) + 120).toBeLessThanOrEqual(RULES.dayEnd);
  });
});

describe("hard rules", () => {
  it("never suggests an absent cleaner", () => {
    const w = buildWorld();
    sick(w, "c1");
    const r = rankSubstitutes(w, visitOf(w, "m1"));
    expect(r.candidates.map((c) => c.cleaner.id)).not.toContain("c1");
    expect(r.rejected.find((x) => x.cleaner.id === "c1")?.reason).toEqual({ code: "absent" });
  });

  it("never sends a cleaner allergic to cats into a home with a cat", () => {
    const w = buildWorld();
    const e = evaluate(w, visitOf(w, "m2"), cleaner(w, "c3"));
    expect(e.ok).toBe(false);
    if (!e.ok) expect(e.reason).toEqual({ code: "allergy", pet: "kissa" });
  });

  it("gives window washing only to trained cleaners", () => {
    const w = buildWorld();
    const e = evaluate(w, visitOf(w, "m3"), cleaner(w, "c2"));
    expect(e.ok).toBe(false);
    if (!e.ok) expect(e.reason).toEqual({ code: "skill", service: "ikkunanpesu" });
  });

  it("counts driving time between visits", () => {
    const w = buildWorld();
    // Tero ends at Arabianranta 13.00; Töölö is about 12 min away, so 12.30 is impossible.
    const e = evaluate(w, visitOf(w, "m2"), cleaner(w, "c4"));
    expect(e.ok).toBe(true);
    if (e.ok) expect(e.start).toBeGreaterThanOrEqual(toMin("13:00") + 10);
  });

  it("refuses a cleaner whose weekly hours would go over the limit", () => {
    const w = buildWorld();
    const v0 = visitOf(w, "m1");
    // Limit set just above what she already works this week, so a 2.5 h visit no longer fits.
    const c = { ...cleaner(w, "c2"), maxWeeklyHours: weekHours(w, "c2", v0.date) + 1 };
    w.cleaners = w.cleaners.map((x) => (x.id === "c2" ? c : x));
    const e = evaluate(w, visitOf(w, "m1"), c);
    expect(e.ok).toBe(false);
    if (!e.ok) expect(e.reason.code).toBe("hoursFull");
  });

  it("never double-books a cleaner", () => {
    const w = buildWorld();
    sick(w, "c1");
    for (const id of ["m1", "m2"]) {
      const v = visitOf(w, id);
      for (const c of rankSubstitutes(w, v).candidates) {
        const others = w.visits.filter((o) => o.cleanerId === c.cleaner.id && o.date === v.date);
        for (const o of others) {
          const overlap = o.start < c.start + v.durationMin && o.start + o.durationMin > c.start;
          expect(overlap).toBe(false);
        }
      }
    }
  });
});

describe("ranking", () => {
  it("puts the cleaner who knows the home and lives near first", () => {
    const w = buildWorld();
    sick(w, "c1");
    const r = rankSubstitutes(w, visitOf(w, "m1"));
    expect(r.candidates[0].cleaner.id).toBe("c2");
    expect(r.candidates[0].reasons[0]).toEqual({ code: "knows", n: 3 });
  });

  it("ranks a cleaner who knows the home above an equal stranger", () => {
    const w = buildWorld();
    const v = visitOf(w, "m1");
    const before = evaluate(w, v, cleaner(w, "c2"));
    w.history.m1.c2 = 0;
    const after = evaluate(w, v, cleaner(w, "c2"));
    expect(before.ok && after.ok && before.score > after.score).toBe(true);
  });
});

describe("30-minute slide rule", () => {
  it("asks the customer when the start moves more than 30 minutes", () => {
    const w = buildWorld();
    sick(w, "c1");
    const [only] = rankSubstitutes(w, visitOf(w, "m2")).candidates;
    expect(only.cleaner.id).toBe("c4");
    expect(only.shift).toBe(45);
    expect(only.needsCustomerConfirm).toBe(true);
  });

  it("does not ask when the move stays within 30 minutes", () => {
    const w = buildWorld();
    sick(w, "c1");
    const marjut = rankSubstitutes(w, visitOf(w, "m1")).candidates.find((c) => c.cleaner.id === "c8")!;
    expect(Math.abs(marjut.shift)).toBeLessThanOrEqual(30);
    expect(marjut.needsCustomerConfirm).toBe(false);
  });
});

describe("no substitute: propose a new time", () => {
  it("finds nobody for the window washing on Monday", () => {
    const w = buildWorld();
    sick(w, "c1");
    expect(rankSubstitutes(w, visitOf(w, "m3")).candidates).toHaveLength(0);
  });

  it("prefers the regular cleaner on the next working days", () => {
    const w = buildWorld();
    sick(w, "c1");
    const slots = nextFreeSlots(w, visitOf(w, "m3"));
    expect(slots).toHaveLength(3);
    expect(slots[0]).toMatchObject({ date: "2026-12-08", cleanerId: "c1", isRegular: true });
  });

  it("uses another trained cleaner when the regular one is still sick", () => {
    const w = buildWorld();
    sick(w, "c1", DEMO_TODAY, "2026-12-08");
    const [first] = nextFreeSlots(w, visitOf(w, "m3"));
    expect(first.date).toBe("2026-12-08");
    expect(first.cleanerId).toBe("c7"); // Jussi: trained, no dog allergy
  });

  it("never proposes weekends, holidays or times outside 08-18", () => {
    const w = buildWorld();
    sick(w, "c1", DEMO_TODAY, "2026-12-31");
    const v = { ...visitOf(w, "m3"), date: "2026-12-23" };
    for (const s of nextFreeSlots(w, v, 3)) {
      expect(isWorkingDay(s.date)).toBe(true);
      expect(s.date).not.toBe("2026-12-24");
      expect(s.start).toBeGreaterThanOrEqual(RULES.dayStart);
      expect(s.start + v.durationMin).toBeLessThanOrEqual(RULES.dayEnd);
    }
  });
});

describe("automatic fill", () => {
  it("covers what it can, hardest first, and leaves the impossible visit open", async () => {
    const { autoAssign } = await import("./auto.js");
    const w = buildWorld();
    sick(w, "c1");
    w.visits = w.visits.map((v) => (v.cleanerId === "c1" && v.date === DEMO_TODAY ? { ...v, cleanerId: null, status: "avoin" } : v));
    const r = autoAssign(w, DEMO_TODAY);
    expect(r.assigned.map((a) => [a.visit.customerId, a.pick.cleaner.id])).toEqual([["m2", "c4"], ["m1", "c2"]]);
    expect(r.left.map((v) => v.customerId)).toEqual(["m3"]);
  });

  it("never double-books after several automatic choices", async () => {
    const { autoAssign } = await import("./auto.js");
    const w = buildWorld();
    for (const id of ["c1", "c2"]) sick(w, id);
    w.visits = w.visits.map((v) => (["c1", "c2"].includes(v.cleanerId ?? "") && v.date === DEMO_TODAY ? { ...v, cleanerId: null, status: "avoin" } : v));
    const r = autoAssign(w, DEMO_TODAY);
    const day = r.world.visits.filter((v) => v.date === DEMO_TODAY && v.cleanerId);
    for (const a of day) for (const b of day) {
      if (a.id !== b.id && a.cleanerId === b.cleanerId) {
        expect(a.start + a.durationMin <= b.start || b.start + b.durationMin <= a.start).toBe(true);
      }
    }
  });
});

describe("weights", () => {
  it("change the order when the planner values distance over knowing the home", () => {
    const w = buildWorld();
    sick(w, "c1");
    const v = visitOf(w, "m1");
    const custom = { ...WEIGHTS, knowsHomeBase: 0, knowsHomePerVisit: 0, knowsHomeMax: 0, shortDriveMax: 0, startUnchanged: 0, startWithinSlide: 0 };
    const top = rankSubstitutes(w, v, v.date, custom).candidates[0];
    expect(top.cleaner.id).not.toBe(rankSubstitutes(w, v).candidates[0].cleaner.id);
  });
});

describe("cost and report", () => {
  it("prices a drive with kilometres and paid time", async () => {
    const { driveCost } = await import("./distance.js");
    const a = { lat: 60.163, lng: 24.913 }, b = { lat: 60.158, lng: 24.875 };
    const c = driveCost(a, b);
    expect(c.eur).toBeCloseTo(c.km * RULES.mileageEurPerKm + (c.min / 60) * RULES.wageEurPerHour * RULES.sideCostFactor, 1);
  });

  it("writes one CSV row per visit with Finnish-friendly separators", async () => {
    const { dayReportCsv } = await import("./report.js");
    const w = buildWorld();
    const csv = dayReportCsv(w, DEMO_TODAY, {
      headers: ["Päivä", "Aika", "Asiakas", "Alue", "Palvelu", "Vakiosiivooja", "Tekijä", "Tila", "Vahvistus", "km", "€"],
      status: (s) => s, service: (s) => s, time: (m) => fmtTime(m), date: (d) => fmtDate(d), yes: "kyllä", no: "ei",
    });
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines[0]).toBe("Päivä;Aika;Asiakas;Alue;Palvelu;Vakiosiivooja;Tekijä;Tila;Vahvistus;km;€");
    expect(lines).toHaveLength(1 + w.visits.filter((v) => v.date === DEMO_TODAY).length);
    expect(lines[1]).toContain("Saarinen;Kallio");
  });
});

describe("undo", () => {
  it("restores the plan before the last change, once", async () => {
    const { reducer, initialState } = await import("../state/store.js");
    let s = initialState();
    s = reducer(s, { type: "markSick", cleanerId: "c1", from: DEMO_TODAY, to: DEMO_TODAY });
    const m1 = s.world.visits.find((v) => v.customerId === "m1" && v.date === DEMO_TODAY)!;
    s = reducer(s, { type: "assign", visitId: m1.id, cleanerId: "c2" });
    expect(s.world.visits.find((v) => v.id === m1.id)!.cleanerId).toBe("c2");
    s = reducer(s, { type: "undo" });
    expect(s.world.visits.find((v) => v.id === m1.id)!.status).toBe("avoin");
    expect(s.undo).toBeUndefined();
    expect(s.log[0].ev).toEqual({ k: "undone" });
  });
});
