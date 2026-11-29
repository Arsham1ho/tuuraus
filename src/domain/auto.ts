import { WEIGHTS } from "./rules.js";
import { rankSubstitutes, type Candidate } from "./substitutes.js";
import type { Visit, Weights, World } from "./types.js";

export interface AutoResult {
  /** Visits that got a substitute, in the order they were decided. */
  assigned: { visit: Visit; pick: Candidate }[];
  /** Visits that still have nobody and need a new time. */
  left: Visit[];
  /** The world with every assignment applied. */
  world: World;
}

/**
 * Gives every open visit of the day its best substitute.
 * The hardest visits (fewest possible substitutes) go first, so an easy visit
 * never takes the only person a hard visit could have had. After each choice
 * the rest are ranked again, because that cleaner's day has changed.
 */
export function autoAssign(world: World, date: string, w: Weights = WEIGHTS): AutoResult {
  let current = world;
  const assigned: AutoResult["assigned"] = [];
  const left: Visit[] = [];
  let open = current.visits.filter((v) => v.date === date && v.status === "avoin");

  while (open.length) {
    const ranked = open
      .map((v) => ({ v, r: rankSubstitutes(current, v, date, w) }))
      .sort((a, b) => a.r.candidates.length - b.r.candidates.length || a.v.start - b.v.start);
    const { v, r } = ranked[0];
    const pick = r.candidates[0];
    if (!pick) {
      left.push(v);
    } else {
      const nv: Visit = { ...v, cleanerId: pick.cleaner.id, start: pick.start, status: "tuurattu", needsCustomerConfirm: pick.needsCustomerConfirm, driveCost: pick.cost };
      current = { ...current, visits: current.visits.map((x) => (x.id === v.id ? nv : x)) };
      assigned.push({ visit: nv, pick });
    }
    open = open.filter((x) => x.id !== v.id);
  }
  return { assigned, left, world: current };
}
