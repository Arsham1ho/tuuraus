import { inRange } from "../domain/time.js";
import type { Visit, World } from "../domain/types.js";
import type { State } from "./reducer.js";

/** The visits touched by the absence being handled, in time order. */
export function affectedVisits(world: World, s: State): Visit[] {
  const { cleanerId, from, to } = s.flow;
  if (!cleanerId || !from || !to) return [];
  return world.visits
    .filter((v) => v.plannedCleanerId === cleanerId && inRange(v.originalDate, from, to))
    .sort((a, b) => a.originalDate.localeCompare(b.originalDate) || a.originalStart - b.originalStart);
}

export function stepsDone(s: State): boolean[] {
  const aff = affectedVisits(s.world, s);
  const open = aff.filter((v) => v.status === "avoin").length;
  const msgs = s.messages.filter((m) => aff.some((v) => v.id === m.visitId));
  const d1 = !!s.flow.cleanerId;
  return [
    d1,
    d1 && (s.flow.step > 2 || open === 0),
    d1 && open === 0,
    d1 && msgs.length > 0 && msgs.every((m) => m.status === "sent"),
    false,
  ];
}
