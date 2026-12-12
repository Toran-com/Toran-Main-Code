import { describe, expect, it } from "vitest";
import { takeable } from "@/lib/website-queue";

// Website events waiting in the review queue go on by themselves
// (decision 0046): which ones may.

const today = "2026-12-12";
const claim = (proposed: Record<string, unknown>, reasons: string[] = []) => ({
  proposed: { title: "Geeta path", from: "website", ...proposed },
  wait_reasons: reasons,
});

describe("takeable", () => {
  it("takes an upcoming event a website check queued", () => {
    expect(takeable(claim({ date: "2026-12-20" }), today)).toBe(true);
    expect(takeable(claim({ date: today }), today)).toBe(true);
  });

  it("leaves one that's been and gone", () => {
    expect(takeable(claim({ date: "2026-12-01" }), today)).toBe(false);
  });

  it("leaves one held for a reason, and AI reads, posters and messages", () => {
    expect(takeable(claim({ date: "2026-12-20" }, ["far"]), today)).toBe(false);
    expect(
      takeable(claim({ date: "2026-12-20", read: "machine" }), today),
    ).toBe(false);
    expect(takeable(claim({ date: "2026-12-20", from: "email" }), today)).toBe(
      false,
    );
    expect(takeable(claim({ from: "website" }), today)).toBe(false);
  });
});
