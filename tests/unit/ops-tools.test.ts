import { describe, expect, it } from "vitest";
import { currentTool, OPS_GROUPS, opsTabs } from "@/lib/ops-tools";

describe("the admin menu", () => {
  it("knows which tool a page is", () => {
    expect(currentTool("/ops")).toBe("/ops");
    expect(currentTool("/ops/mandirs/new")).toBe("/ops/mandirs");
    // Pages that share a place in the menu.
    expect(currentTool("/ops/growth")).toBe("/ops/today");
    expect(currentTool("/ops/stats")).toBe("/ops/today");
    expect(currentTool("/ops/committee-email")).toBe("/ops/digest");
  });
  it("starts each set of tabs with the page the menu opens", () => {
    for (const tool of OPS_GROUPS.flatMap((g) => g.tools)) {
      if (!tool.tabs) continue;
      expect(tool.tabs[0].href).toBe(tool.href);
      for (const tab of tool.tabs) expect(opsTabs(tab.href)).toBe(tool.tabs);
    }
    expect(opsTabs("/ops/mandirs")).toEqual([]);
  });
});
