import { HOLIDAYS } from "./rules";

/** "09:30" -> 570 */
export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** 570 -> "9.30" (Finnish style) */
export function fmtTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}.${String(m).padStart(2, "0")}`;
}

function parse(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** 1 = Monday ... 7 = Sunday */
export function weekday(iso: string): number {
  const w = parse(iso).getUTCDay();
  return w === 0 ? 7 : w;
}

export function isHoliday(iso: string): boolean {
  return HOLIDAYS.has(iso);
}

export function isWorkingDay(iso: string): boolean {
  return weekday(iso) <= 5 && !isHoliday(iso);
}

export function nextWorkingDay(iso: string): string {
  let d = addDays(iso, 1);
  while (!isWorkingDay(d)) d = addDays(d, 1);
  return d;
}

export function prevWorkingDay(iso: string): string {
  let d = addDays(iso, -1);
  while (!isWorkingDay(d)) d = addDays(d, -1);
  return d;
}

/** Monday of the ISO week that contains the date. */
export function weekStart(iso: string): string {
  return addDays(iso, 1 - weekday(iso));
}

export function inRange(iso: string, from: string, to: string): boolean {
  return iso >= from && iso <= to;
}

const WD = ["", "ma", "ti", "ke", "to", "pe", "la", "su"];

/** "2026-12-07" -> "ma 7.12." */
export function fmtDate(iso: string): string {
  const d = parse(iso);
  return `${WD[weekday(iso)]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
}

/** 7.5 -> "7,5" */
export function fmtHours(h: number): string {
  return (Math.round(h * 10) / 10).toString().replace(".", ",");
}
