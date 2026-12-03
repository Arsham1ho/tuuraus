import { describe, expect, it } from "vitest";
import { initialState, reducer } from "../src/state/reducer.js";
import { MIN_CONFIDENCE, readSms, toReading } from "./ai.js";

/** A fake Gemini endpoint: answers with the given JSON text, status or delay. */
function fakeGemini(answer: unknown, { status = 200, delayMs = 0 } = {}) {
  const calls: { url: string; body: unknown }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    if (delayMs) {
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, delayMs);
        init.signal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); });
      });
    }
    const text = typeof answer === "string" ? answer : JSON.stringify(answer);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

const KEY = "test-key";
const MIKKO = "+358 40 000 0001";

describe("AI reading of a cleaner's text", () => {
  it("uses the model's structured answer", async () => {
    const { fetchFn, calls } = fakeGemini({ sick: true, days: "5", confidence: 0.93 });
    const r = await readSms("Vatsa on ollut sekaisin koko yön, en pysty tulemaan tällä viikolla", { apiKey: KEY, fetchFn });
    expect(r).toEqual({ by: "ai", sick: true, days: 5, confidence: 0.93 });
    // The text is sent as quoted data, with a JSON schema and temperature 0.
    const body = calls[0].body as { contents: { parts: { text: string }[] }[]; generationConfig: { temperature: number; responseSchema: unknown } };
    expect(body.contents[0].parts[0].text).toMatch(/^Message: "/);
    expect(body.generationConfig.temperature).toBe(0);
    expect(body.generationConfig.responseSchema).toBeTruthy();
  });

  it("leaves an unsure sick report for a person", async () => {
    const { fetchFn } = fakeGemini({ sick: true, days: "1", confidence: MIN_CONFIDENCE - 0.1 });
    const r = await readSms("en tiiä pääsenkö", { apiKey: KEY, fetchFn });
    expect(r.by).toBe("ai");
    expect(r.sick).toBe(false);
  });

  it("falls back to the rules without a key, on an HTTP error, on bad JSON and on a timeout", async () => {
    const text = "Kuumetta, en pääse tänään";
    expect(await readSms(text)).toMatchObject({ by: "rules", sick: true, days: 1 });
    expect(await readSms(text, { apiKey: KEY, fetchFn: fakeGemini({}, { status: 429 }).fetchFn })).toMatchObject({ by: "rules", sick: true });
    expect(await readSms(text, { apiKey: KEY, fetchFn: fakeGemini("not json").fetchFn })).toMatchObject({ by: "rules", sick: true });
    expect(await readSms(text, { apiKey: KEY, fetchFn: fakeGemini({ sick: "yes" }).fetchFn })).toMatchObject({ by: "rules" });
    const slow = fakeGemini({ sick: false, days: "1", confidence: 1 }, { delayMs: 500 });
    expect(await readSms(text, { apiKey: KEY, fetchFn: slow.fetchFn, timeoutMs: 50 })).toMatchObject({ by: "rules", sick: true });
  });

  it("validates the model's JSON", () => {
    expect(toReading({ sick: true, days: "2", confidence: 1.4 })).toEqual({ by: "ai", sick: true, days: 2, confidence: 1 });
    expect(toReading({ sick: true, days: "3", confidence: 0.9 })).toBeNull();
    expect(toReading(null)).toBeNull();
  });

  it("the reducer acts on the AI reading, also where the rules would not have understood", () => {
    const text = "Vatsa sekaisin koko yön, en pysty tulemaan";
    const byRules = reducer(initialState(), { type: "inboundSms", from: MIKKO, text });
    expect(byRules.inbox[0].result.k).toBe("unclear");
    const byAi = reducer(initialState(), { type: "inboundSms", from: MIKKO, text, reading: { by: "ai", sick: true, days: 1, confidence: 0.9 } });
    expect(byAi.inbox[0]).toMatchObject({ by: "ai", confidence: 0.9, result: { k: "sick" } });
    expect(byAi.world.absences).toHaveLength(1);
  });
});
