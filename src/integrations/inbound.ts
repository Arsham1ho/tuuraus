/**
 * Reads a free-text message a cleaner sends to the office number, e.g.
 * "Kuumetta, en pääse tänään töihin". Only a clear sick report is acted on
 * automatically; anything else is left for a person.
 */
export interface SickReport {
  days: 1 | 2 | 5;
}

const SICK = /(sair|kipe|kuume|flunssa|oksen|migreen|vatsatau|korona|\bsick\b|\bill\b|fever|\bflu\b)/i;
const NOT = /(en ole (enää )?(sairas|kipeä)|parempi|terve(nä)?\b|better|no longer sick)/i;
const WEEK = /(viiko|loppuviik|\bweek\b)/i;
const TWO = /(\b2\b|kaksi|kahdeksi|huomenna|ylihuomen|two days|tomorrow)/i;

export function parseSickText(text: string): SickReport | null {
  const t = text.trim();
  if (!t || NOT.test(t) || !SICK.test(t)) return null;
  if (WEEK.test(t)) return { days: 5 };
  if (TWO.test(t)) return { days: 2 };
  return { days: 1 };
}

/** Phone numbers are compared without spaces or a leading 00. */
export const normalizePhone = (p: string) => p.replace(/[\s-]/g, "").replace(/^00/, "+");
