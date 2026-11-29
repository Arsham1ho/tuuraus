import { driveCost, travelMin } from "./distance.js";
import { RULES, WEIGHTS } from "./rules.js";
import { addDays, inRange, weekStart } from "./time.js";
import type { Cleaner, Customer, DriveCost, Pet, Point, ServiceType, Visit, Weights, World } from "./types.js";

/** Why a cleaner fits. Codes, not text, so the UI can show them in any language. */
export type Reason =
  | { code: "knows"; n: number }
  | { code: "newHome" }
  | { code: "drive"; km: number; min: number; eur: number }
  | { code: "startSame"; time: number }
  | { code: "startSlide"; time: number; shift: number }
  | { code: "startConfirm"; time: number; shift: number }
  | { code: "hours"; h: number; max: number }
  | { code: "key" };

/** Why a cleaner is ruled out. */
export type RejectReason =
  | { code: "absent" }
  | { code: "skill"; service: ServiceType }
  | { code: "allergy"; pet: Pet }
  | { code: "hoursFull"; h: number; max: number }
  | { code: "noTime" };

export interface Candidate {
  ok: true;
  cleaner: Cleaner;
  start: number;
  shift: number; // minutes, + later, - earlier
  km: number; // drive from the previous place
  cost: DriveCost; // estimated cost of that drive
  from: Point; // where the cleaner drives from
  knows: number; // earlier visits in this home
  weekHours: number; // already planned this week
  score: number;
  reasons: Reason[];
  needsCustomerConfirm: boolean;
}

export interface Rejection {
  ok: false;
  cleaner: Cleaner;
  reason: RejectReason;
}

export type Evaluation = Candidate | Rejection;

export function customerOf(world: World, visit: Visit): Customer {
  const c = world.customers.find((x) => x.id === visit.customerId);
  if (!c) throw new Error(`Unknown customer ${visit.customerId}`);
  return c;
}

export function isAbsent(world: World, cleanerId: string, date: string): boolean {
  return world.absences.some((a) => a.cleanerId === cleanerId && inRange(date, a.from, a.to));
}

/** The cleaner's other visits on that day, sorted by start. */
export function dayVisits(world: World, cleanerId: string, date: string, exceptId?: string): Visit[] {
  return world.visits
    .filter((v) => v.cleanerId === cleanerId && v.date === date && v.id !== exceptId)
    .sort((a, b) => a.start - b.start);
}

export function weekHours(world: World, cleanerId: string, date: string, exceptId?: string): number {
  const from = weekStart(date);
  const to = addDays(from, 6);
  const min = world.visits
    .filter((v) => v.cleanerId === cleanerId && v.id !== exceptId && inRange(v.date, from, to))
    .reduce((sum, v) => sum + v.durationMin, 0);
  return min / 60;
}

/** Start times to try, closest to the agreed time first. */
export function startOptions(start: number, duration: number): number[] {
  const out: number[] = [];
  for (let s = start - RULES.searchEarlierMin; s <= start + RULES.searchLaterMin; s += RULES.stepMin) {
    if (s >= RULES.dayStart && s + duration <= RULES.dayEnd) out.push(s);
  }
  return out.sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || a - b);
}

interface Slot {
  start: number;
  from: Point; // where the cleaner comes from
}

/**
 * Finds the start closest to the agreed time when the cleaner can be there,
 * counting driving time from the previous visit and to the next one.
 */
export function findSlot(world: World, cleaner: Cleaner, visit: Visit, date: string, customer: Customer): Slot | null {
  const others = dayVisits(world, cleaner.id, date, visit.id);
  const keyExtra = customer.access === "avain toimistolla" ? RULES.keyPickupMin : 0;
  const placeOf = (v: Visit) => customerOf(world, v).location;

  for (const s of startOptions(visit.start, visit.durationMin)) {
    const end = s + visit.durationMin;
    const prev = [...others].reverse().find((o) => o.start < s);
    const next = others.find((o) => o.start >= s);
    const from = prev ? placeOf(prev) : cleaner.home;
    if (prev && prev.start + prev.durationMin + travelMin(placeOf(prev), customer.location) + keyExtra > s) continue;
    if (next && end + travelMin(customer.location, placeOf(next)) > next.start) continue;
    // A visit that starts before this one but ends inside it is caught by the prev check;
    // make sure no other visit overlaps at all.
    if (others.some((o) => o.start < end && o.start + o.durationMin > s)) continue;
    return { start: s, from };
  }
  return null;
}

export function evaluate(world: World, visit: Visit, cleaner: Cleaner, date = visit.date, w: Weights = WEIGHTS): Evaluation {
  const customer = customerOf(world, visit);
  const reject = (reason: RejectReason): Rejection => ({ ok: false, cleaner, reason });

  if (isAbsent(world, cleaner.id, date)) return reject({ code: "absent" });
  if (!cleaner.skills.includes(visit.service)) return reject({ code: "skill", service: visit.service });
  const allergy = cleaner.allergies.find((a) => customer.pets.includes(a));
  if (allergy) return reject({ code: "allergy", pet: allergy });

  const hours = weekHours(world, cleaner.id, date, visit.id);
  if (hours + visit.durationMin / 60 > cleaner.maxWeeklyHours) {
    return reject({ code: "hoursFull", h: hours, max: cleaner.maxWeeklyHours });
  }

  const slot = findSlot(world, cleaner, visit, date, customer);
  if (!slot) return reject({ code: "noTime" });

  const shift = slot.start - visit.start;
  const cost = driveCost(slot.from, customer.location);
  const km = cost.km;
  const knows = world.history[customer.id]?.[cleaner.id] ?? 0;
  const needsCustomerConfirm = Math.abs(shift) > RULES.slideMin;

  let score = 0;
  const reasons: Reason[] = [];

  if (knows > 0) {
    score += Math.min(w.knowsHomeMax, w.knowsHomeBase + w.knowsHomePerVisit * knows);
    reasons.push({ code: "knows", n: knows });
  } else {
    reasons.push({ code: "newHome" });
  }

  score += Math.max(0, w.shortDriveMax * (1 - km / w.shortDriveZeroKm));
  reasons.push({ code: "drive", km, min: cost.min, eur: cost.eur });

  if (shift === 0) {
    score += w.startUnchanged;
    reasons.push({ code: "startSame", time: slot.start });
  } else if (!needsCustomerConfirm) {
    score += w.startWithinSlide;
    reasons.push({ code: "startSlide", time: slot.start, shift });
  } else {
    reasons.push({ code: "startConfirm", time: slot.start, shift });
  }

  score += w.hoursBalanceMax * Math.max(0, 1 - hours / cleaner.maxWeeklyHours);
  reasons.push({ code: "hours", h: hours, max: cleaner.maxWeeklyHours });

  if (customer.access === "avain toimistolla") reasons.push({ code: "key" });

  return {
    ok: true, cleaner, start: slot.start, shift, km, cost, from: slot.from, knows, weekHours: hours,
    score: Math.round(score), reasons, needsCustomerConfirm,
  };
}

export interface Ranking {
  candidates: Candidate[];
  rejected: Rejection[];
}

/** Everyone except the cleaner who is already on the visit, best first. */
export function rankSubstitutes(world: World, visit: Visit, date = visit.date, w: Weights = WEIGHTS): Ranking {
  const evals = world.cleaners
    .filter((c) => c.id !== visit.cleanerId)
    .map((c) => evaluate(world, visit, c, date, w));
  const candidates = evals.filter((e): e is Candidate => e.ok).sort((a, b) => b.score - a.score || a.cleaner.name.localeCompare(b.cleaner.name));
  const rejected = evals.filter((e): e is Rejection => !e.ok);
  return { candidates, rejected };
}
