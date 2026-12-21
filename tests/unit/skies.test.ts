import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  eventCover,
  eventSky,
  festivalPoster,
  mandirCover,
  mandirStyle,
  posterNamed,
  skyAt,
} from "@/lib/skies";
import { SEASONS } from "@/lib/seasons";

// "Aarti skies" (decision 0052): the pictures events, mandirs and festivals
// are given, and that each one is really there.
const drawn = (src: string) => existsSync(`public${src}`);

describe("the sky of the hour", () => {
  it("follows the aartis through the day", () => {
    expect(skyAt("05:00")).toBe("dawn");
    expect(skyAt("09:59")).toBe("dawn");
    expect(skyAt("11:30")).toBe("day");
    expect(skyAt("16:00")).toBe("dusk");
    expect(skyAt("19:30")).toBe("dusk");
    expect(skyAt("20:00")).toBe("night");
    expect(skyAt("00:30")).toBe("night");
  });
  it("uses UK time, and a festival has its own", () => {
    // 6:30pm in July is 17:30 UTC.
    const e = { at: "2027-07-10T17:30:00Z", all_day: false, kind: "bhajan" };
    expect(eventSky(e)).toBe("dusk");
    expect(eventSky({ ...e, all_day: true })).toBe("day");
    expect(eventSky({ ...e, kind: "festival" })).toBe("festival");
  });
});

describe("a mandir's cover", () => {
  it("is drawn as its tradition builds", () => {
    const style = (name: string, tradition?: string) =>
      mandirStyle({ name, tradition });
    expect(style("London Sri Murugan Temple")).toBe("dravida");
    expect(style("BAPS Shri Swaminarayan Mandir")).toBe("domes");
    expect(style("Shree Krishna Temple")).toBe("nagara");
    expect(style("Exeter Hindu Cultural Centre")).toBe("hall");
    expect(style("Shree Temple", "South Indian")).toBe("dravida");
  });
  it("is always the same for the same mandir, and is there", () => {
    for (let i = 0; i < 40; i++) {
      const m = { slug: `mandir-${i}`, name: "Shree Krishna Temple" };
      expect(mandirCover(m)).toBe(mandirCover(m));
      expect(drawn(mandirCover(m))).toBe(true);
    }
  });
});

describe("festival posters", () => {
  it("are found in an event's name, however it's spelt", () => {
    expect(posterNamed("Holi celebrations")).toBe(festivalPoster("holi"));
    expect(posterNamed("Holika Dahan")).toBe(festivalPoster("holika-dahan"));
    expect(posterNamed("Dev Diwali")).toBe(festivalPoster("dev-diwali"));
    expect(posterNamed("Deepavali pooja")).toBe(festivalPoster("diwali"));
    expect(posterNamed("Navarathri")).toBe(festivalPoster("navratri"));
    expect(posterNamed("Bhajan sandhya")).toBeNull();
    // Not part of another word.
    expect(posterNamed("School holiday club")).toBeNull();
  });
  it("are drawn for every season, and there's one for the rest", () => {
    for (const s of SEASONS) {
      expect(festivalPoster(s.main)).not.toBe(festivalPoster("nothing"));
      expect(drawn(festivalPoster(s.main))).toBe(true);
    }
    expect(drawn(festivalPoster("nothing"))).toBe(true);
  });
  it("lead an event's page, or its mandir does", () => {
    const m = { name: "Shree Krishna Temple" };
    const e = {
      title: "Satsang",
      at: "2027-01-10T19:00:00Z",
      all_day: false,
      kind: "bhajan",
    };
    expect(eventCover(m, e)).toBe("/art/mandirs/nagara-dusk.svg");
    expect(eventCover(m, { ...e, title: "Holi" })).toBe(festivalPoster("holi"));
    expect(drawn(eventCover(m, { ...e, kind: "festival" }))).toBe(true);
  });
});
