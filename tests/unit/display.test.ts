import { describe, expect, it } from "vitest";
import { DISPLAY_SCRIPT, readDisplay, STANDARD } from "@/lib/display";

describe("text size and contrast", () => {
  it("reads what was saved", () => {
    expect(readDisplay('{"text":"xl","contrast":true}')).toEqual({
      text: "xl",
      contrast: true,
      still: false,
    });
  });
  it("falls back to standard for anything else", () => {
    expect(readDisplay(null)).toEqual(STANDARD);
    expect(readDisplay("not json")).toEqual(STANDARD);
    expect(readDisplay('{"text":"huge","contrast":"yes"}')).toEqual(STANDARD);
  });
  it("applies it before the page is drawn", () => {
    const styles = new Map<string, string>();
    const html = {
      dataset: {} as Record<string, string>,
      style: { setProperty: (k: string, v: string) => styles.set(k, v) },
    };
    const store = new Map([
      ["toran:display", '{"text":"lg","contrast":true,"still":true}'],
    ]);
    new Function("localStorage", "document", DISPLAY_SCRIPT)(
      { getItem: (k: string) => store.get(k) ?? null },
      { documentElement: html },
    );
    expect(html.dataset).toMatchObject({
      text: "lg",
      contrast: "high",
      motion: "less",
    });
    // And the light of the hour, for the home page's sky.
    expect(["dawn", "day", "dusk", "night"]).toContain(html.dataset.sky);
    const at = Number(styles.get("--sky-at"));
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThanOrEqual(1);
  });
  it("never breaks the page if storage is blocked", () => {
    expect(() =>
      new Function("localStorage", "document", DISPLAY_SCRIPT)(
        {
          getItem: () => {
            throw new Error("blocked");
          },
        },
        { documentElement: { dataset: {} } },
      ),
    ).not.toThrow();
  });
});
