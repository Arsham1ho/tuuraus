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

/**
 * How a text was read. On the server an AI model reads it first (see server/ai.ts);
 * the rules above are the fallback and the browser-only mode.
 */
export interface SmsReading {
  by: "ai" | "rules";
  sick: boolean;
  days: SickReport["days"];
  /** The model's own confidence, 0–1 (AI only). */
  confidence?: number;
}

export function readByRules(text: string): SmsReading {
  const r = parseSickText(text);
  return r ? { by: "rules", sick: true, days: r.days } : { by: "rules", sick: false, days: 1 };
}
