import { RULES } from "./rules.js";
import type { DriveCost, Point } from "./types.js";

/** Straight-line distance in km (haversine). */
export function straightKm(a: Point, b: Point): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Estimated road distance. A real version would call a routing service. */
export function roadKm(a: Point, b: Point): number {
  return straightKm(a, b) * RULES.roadFactor;
}

/** Driving time in minutes, never less than the minimum transfer time. */
export function travelMin(a: Point, b: Point): number {
  const min = Math.round((roadKm(a, b) / RULES.avgSpeedKmh) * 60);
  return Math.max(RULES.minTravelMin, min);
}

/** Estimated cost of one drive: kilometre allowance plus paid driving time with employer side costs. */
export function driveCost(a: Point, b: Point): DriveCost {
  const km = roadKm(a, b);
  const min = travelMin(a, b);
  const eur = km * RULES.mileageEurPerKm + (min / 60) * RULES.wageEurPerHour * RULES.sideCostFactor;
  return { km, min, eur: Math.round(eur * 100) / 100 };
}
