import { roadKm, travelMin } from "./distance";
import { RULES, WEIGHTS } from "./rules";
import { addDays, fmtHours, fmtTime, inRange, weekStart } from "./time";
import type { Cleaner, Customer, Point, Visit, Weights, World } from "./types";

export interface Candidate {
  ok: true;
  cleaner: Cleaner;
  start: number;
  shift: number; // minutes, + later, - earlier
  km: number; // drive from the previous place
  knows: number; // earlier visits in this home
  weekHours: number; // already planned this week
  score: number;
  reasons: string[];
  needsCustomerConfirm: boolean;
}

export interface Rejection {
  ok: false;
  cleaner: Cleaner;
  reason: string;
}

export type Evaluation = Candidate | Rejection;

const SERVICE_SKILL: Record<string, string> = {
  ikkunanpesu: "Ei ikkunanpesukoulutusta",
  muuttosiivous: "Ei muuttosiivouskoulutusta",
  kotisiivous: "Ei kotisiivouskoulutusta",
};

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
  const reject = (reason: string): Rejection => ({ ok: false, cleaner, reason });

  if (isAbsent(world, cleaner.id, date)) return reject("Poissa (sairas tai lomalla)");
  if (!cleaner.skills.includes(visit.service)) return reject(SERVICE_SKILL[visit.service]);
  const allergy = cleaner.allergies.find((a) => customer.pets.includes(a));
  if (allergy) return reject(`Allergia: ${allergy}`);

  const hours = weekHours(world, cleaner.id, date, visit.id);
  if (hours + visit.durationMin / 60 > cleaner.maxWeeklyHours) {
    return reject(`Viikkotunnit täynnä (${fmtHours(hours)}/${fmtHours(cleaner.maxWeeklyHours)} h)`);
  }

  const slot = findSlot(world, cleaner, visit, date, customer);
  if (!slot) return reject("Ei vapaata aikaa ajomatkoineen");

  const shift = slot.start - visit.start;
  const km = roadKm(slot.from, customer.location);
  const knows = world.history[customer.id]?.[cleaner.id] ?? 0;
  const needsCustomerConfirm = Math.abs(shift) > RULES.slideMin;

  let score = 0;
  const reasons: string[] = [];

  if (knows > 0) {
    score += Math.min(w.knowsHomeMax, w.knowsHomeBase + w.knowsHomePerVisit * knows);
    reasons.push(`Tuntee kodin (${knows} ${knows === 1 ? "käynti" : "käyntiä"})`);
  } else {
    reasons.push("Ei aiempia käyntejä tässä kodissa");
  }

  score += Math.max(0, w.shortDriveMax * (1 - km / w.shortDriveZeroKm));
  reasons.push(`Ajomatka ${fmtHours(km)} km`);

  if (shift === 0) {
    score += w.startUnchanged;
    reasons.push(`Aloitus sovitusti klo ${fmtTime(slot.start)}`);
  } else if (!needsCustomerConfirm) {
    score += w.startWithinSlide;
    reasons.push(`Aloitus klo ${fmtTime(slot.start)} (${shift > 0 ? "+" : ""}${shift} min, liukuman sisällä)`);
  } else {
    reasons.push(`Aloitus klo ${fmtTime(slot.start)} (${shift > 0 ? "+" : ""}${shift} min): vahvista asiakkaalta`);
  }

  score += w.hoursBalanceMax * Math.max(0, 1 - hours / cleaner.maxWeeklyHours);
  reasons.push(`Viikkotunnit ${fmtHours(hours)}/${fmtHours(cleaner.maxWeeklyHours)} h`);

  if (customer.access === "avain toimistolla") reasons.push("Avain noudettava toimistolta");

  return {
    ok: true, cleaner, start: slot.start, shift, km, knows, weekHours: hours,
    score: Math.round(score), reasons, needsCustomerConfirm,
  };
}

export interface Ranking {
  candidates: Candidate[];
  rejected: Rejection[];
}

/** Everyone except the cleaner who is already on the visit, best first. */
export function rankSubstitutes(world: World, visit: Visit, date = visit.date): Ranking {
  const evals = world.cleaners
    .filter((c) => c.id !== visit.cleanerId)
    .map((c) => evaluate(world, visit, c, date));
  const candidates = evals.filter((e): e is Candidate => e.ok).sort((a, b) => b.score - a.score || a.cleaner.name.localeCompare(b.cleaner.name));
  const rejected = evals.filter((e): e is Rejection => !e.ok);
  return { candidates, rejected };
}
