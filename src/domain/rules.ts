import type { Weights } from "./types.js";

/**
 * Business rules in one place. They follow Kotova's public terms
 * (yleiset sopimusehdot): work Mon-Fri 08-18, no public holidays,
 * the start time may slide 30 minutes either way.
 * The weights are a business decision and would be agreed with the shift planner.
 */
export const RULES = {
  dayStart: 8 * 60,
  dayEnd: 18 * 60,
  /** Start may move this much without asking the customer. */
  slideMin: 30,
  /** How far a substitute's start may move at most (earlier, later). */
  searchEarlierMin: 60,
  searchLaterMin: 120,
  stepMin: 15,
  /** Extra time to pick up the key from the office. */
  keyPickupMin: 20,
  /** Road distance is roughly 1.3 x straight line in the city. */
  roadFactor: 1.3,
  avgSpeedKmh: 30,
  minTravelMin: 10,
  /** How many working days ahead a new time is searched. */
  rescheduleDays: 15,
  /** Cost assumptions for the estimate. Kilometre allowance per km, cleaner hourly wage, employer side costs. */
  mileageEurPerKm: 0.55,
  wageEurPerHour: 15.54,
  sideCostFactor: 1.3,
} as const;

export const WEIGHTS: Weights = {
  knowsHomeBase: 40,
  knowsHomePerVisit: 5,
  knowsHomeMax: 60,
  shortDriveMax: 30,
  shortDriveZeroKm: 15,
  startUnchanged: 15,
  startWithinSlide: 8,
  hoursBalanceMax: 15,
};

/** Finnish public holidays and Christmas Eve, when Kotova does not clean. */
export const HOLIDAYS = new Set([
  "2026-12-06", "2026-12-24", "2026-12-25", "2026-12-26",
  "2027-01-01", "2027-01-06", "2027-04-02", "2027-04-05",
  "2027-05-01", "2027-05-13", "2027-06-25", "2027-06-26",
]);
