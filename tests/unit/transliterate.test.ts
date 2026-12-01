import { describe, expect, it } from "vitest";
import { transliterate } from "@/lib/transliterate";

describe("transliterate", () => {
  it("writes Gujarati as it's said", () => {
    expect(transliterate("દિવાળી")).toBe("divali");
    expect(transliterate("નૂતન વર્ષ")).toBe("nutan varsh");
    expect(transliterate("જલારામ જયંતી")).toBe("jalaram jayanti");
    expect(transliterate("નવરાત્રી")).toBe("navratri");
    expect(transliterate("કાળી ચૌદસ")).toBe("kali chaudas");
  });

  it("writes Hindi as it's said, dropping the unsaid 'a's", () => {
    expect(transliterate("नवरात्रि")).toBe("navratri");
    expect(transliterate("शिवरात्रि")).toBe("shivratri");
    // A long vowel before keeps it.
    expect(transliterate("दीपावली")).toBe("dipavali");
    expect(transliterate("हनुमान जयंती")).toBe("hanuman jayanti");
    expect(transliterate("गुरु पूर्णिमा")).toBe("guru purnima");
  });

  it("writes Tamil with its soft sounds", () => {
    expect(transliterate("பொங்கல்")).toBe("pongal");
    expect(transliterate("முருகன்")).toBe("murugan");
    expect(transliterate("கந்த சஷ்டி")).toBe("kanda sashti");
    expect(transliterate("சரஸ்வதி")).toBe("sarasvati");
  });

  it("leaves English, numbers and other writing as they are", () => {
    expect(transliterate("Diwali (દિવાળી) 2026")).toBe("Diwali (divali) 2026");
    expect(transliterate("૨૦૨૬")).toBe("2026");
    expect(transliterate("Annakut")).toBe("Annakut");
  });
});
