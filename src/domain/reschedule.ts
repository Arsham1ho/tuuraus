import { evaluate, rankSubstitutes, type Candidate } from "./substitutes.js";
import { nextWorkingDay } from "./time.js";
import { RULES, WEIGHTS } from "./rules.js";
import type { Visit, Weights, World } from "./types.js";

export interface SlotOption {
  date: string;
  start: number;
  cleanerId: string;
  cleanerName: string;
  isRegular: boolean;
  knows: number;
}

/**
 * When nobody can take the visit on its day, propose new times on the next
 * working days (Mon-Fri, no public holidays, 08-18). The regular cleaner is
 * preferred, so the customer keeps the familiar face. One option per day.
 */
export function nextFreeSlots(world: World, visit: Visit, limit = 3, w: Weights = WEIGHTS): SlotOption[] {
  const regularId = world.customers.find((c) => c.id === visit.customerId)?.regularCleanerId;
  const regular = world.cleaners.find((c) => c.id === regularId);
  const out: SlotOption[] = [];
  let date = visit.date;

  for (let i = 0; i < RULES.rescheduleDays && out.length < limit; i++) {
    date = nextWorkingDay(date);
    let pick: Candidate | undefined;
    if (regular) {
      const e = evaluate(world, visit, regular, date, w);
      if (e.ok) pick = e;
    }
    if (!pick) {
      // Rank as if nobody had the visit yet, so every cleaner is considered.
      pick = rankSubstitutes(world, { ...visit, cleanerId: null }, date, w).candidates[0];
    }
    if (pick) {
      out.push({
        date, start: pick.start, cleanerId: pick.cleaner.id, cleanerName: pick.cleaner.name,
        isRegular: pick.cleaner.id === regularId, knows: pick.knows,
      });
    }
  }
  return out;
}
