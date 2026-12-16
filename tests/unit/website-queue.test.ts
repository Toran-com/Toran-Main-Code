import { describe, expect, it } from "vitest";
import { retryable, takeable } from "@/lib/website-queue";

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

describe("retryable", () => {
  // The AI's reads of a website that only wait for "may already be on your
  // page": until decision 0047, that's what a refused post was marked.
  it("tries again an AI read of a website held only as a look-alike", () => {
    const ai = { date: "2026-12-20", read: "machine" };
    expect(retryable(claim(ai, ["lookAlike"]), today)).toBe(true);
    expect(retryable(claim(ai), today)).toBe(true);
  });

  it("leaves one held for anything else, or gone, or not the AI's", () => {
    const ai = { date: "2026-12-20", read: "machine" };
    expect(retryable(claim(ai, ["lookAlike", "festival"]), today)).toBe(false);
    expect(retryable(claim(ai, ["disagree"]), today)).toBe(false);
    expect(
      retryable(claim({ ...ai, date: "2026-12-01" }, ["lookAlike"]), today),
    ).toBe(false);
    expect(retryable(claim({ date: "2026-12-20" }), today)).toBe(false);
    expect(
      retryable(claim({ ...ai, from: "email" }, ["lookAlike"]), today),
    ).toBe(false);
  });
});
