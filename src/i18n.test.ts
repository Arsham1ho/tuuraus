import { describe, expect, it } from "vitest";
import { makeT, type MessageData } from "./i18n.js";

const fi = makeT("fi");
const en = makeT("en");

describe("translations", () => {
  it("turns reason codes into Finnish and English text", () => {
    expect(fi.reason({ code: "knows", n: 3 })).toBe("Tuntee kodin (3 käyntiä)");
    expect(fi.reason({ code: "knows", n: 1 })).toBe("Tuntee kodin (1 käynti)");
    expect(en.reason({ code: "knows", n: 1 })).toBe("Knows the home (1 visit)");
    expect(en.reason({ code: "startConfirm", time: 795, shift: 45 })).toBe("Starts at 13:15 (+45 min): confirm with customer");
    expect(fi.reject({ code: "allergy", pet: "koira" })).toBe("Allergia: koira");
    expect(en.reject({ code: "allergy", pet: "koira" })).toBe("Allergic to dogs");
  });

  it("writes the customer message in the chosen language", () => {
    const m: MessageData = { kind: "sub", customer: "Rantanen", cleaner: "Tero Aaltonen", knows: 1, isRegular: false,
      date: "2026-12-07", start: 795, originalDate: "2026-12-07", originalStart: 750, needsConfirm: true };
    expect(fi.message(m)).toContain("Kotisi siivoaa Tero, joka on siivonnut kotisi aiemmin, klo 13.15 (sovittu aika oli klo 12.30).");
    expect(en.message(m)).toContain("Your home will be cleaned by Tero, who has cleaned your home before, at 13:15 (the agreed time was 12:30).");
  });

  it("has every UI string in both languages", () => {
    const missing = Object.keys(fi).filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });
});

describe("Finnish punctuation", () => {
  it("never writes a double full stop after a Finnish date", () => {
    const text = fi.log({ k: "sick", cleaner: "Mikko Korhonen", from: "2026-12-07", to: "2026-12-07", opened: 3 });
    expect(text).toBe("Mikko Korhonen merkitty sairaaksi ma 7.12. 3 käyntiä avattiin tuurattavaksi.");
    expect(fi.sickNote("Mikko Korhonen", "ma 7.12.")).not.toContain("..");
  });
});
