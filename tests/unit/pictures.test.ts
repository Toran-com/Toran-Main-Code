import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMMON_ICONS, MORE_ICONS } from "@/components/icon";
import { EVENT_KINDS } from "@/lib/event-kinds";
import { thingFor } from "@/lib/skies";

describe("the icon sheets", () => {
  it.each([
    ["icons", COMMON_ICONS],
    ["icons-more", MORE_ICONS],
  ])(
    "%s has every icon the code can ask it for, and no others",
    (name, wanted) => {
      const sheet = readFileSync(`assets/${name}.svg`, "utf8");
      const ids = [...sheet.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
      expect(ids.sort()).toEqual([...wanted].sort());
    },
  );
});

describe("the things beside events", () => {
  it("has a drawing for every kind of event", () => {
    for (const kind of Object.keys(EVENT_KINDS)) {
      expect(existsSync(`public${thingFor(kind)}`), kind).toBe(true);
    }
    expect(thingFor("something new")).toBe("/art/things/other.svg");
  });
});

describe("the festival posters", () => {
  const files = readdirSync("public/art/festivals");
  // A poster is put into the page as live SVG, so two on one page mustn't
  // share a name, and it must never carry a script.
  it("each name their sky after themselves and hold only drawings", () => {
    for (const file of files) {
      const svg = readFileSync(`public/art/festivals/${file}`, "utf8");
      const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(ids, file).toEqual([`sky-${file.replace(".svg", "")}`]);
      expect(svg, file).not.toMatch(/<script|\son\w+=|href=/i);
    }
  });
  it("each have something that moves", () => {
    for (const file of files) {
      const svg = readFileSync(`public/art/festivals/${file}`, "utf8");
      expect(svg, file).toMatch(/class="m-/);
    }
  });
});
