import { describe, expect, it } from "vitest";
import { type Done, type Posted, whatToranDid } from "@/lib/what-toran-did";

// "What Toran did for you" (decision 0041): what Toran's AI posted and what
// it did to follow the website, one list, newest first, each with the
// right way to undo it.

const event = (id: string, status = "published") => ({
  id,
  title: `Event ${id}`,
  starts_at: "2026-12-20T18:00:00Z",
  all_day: false,
  status,
});
const done = (
  id: number,
  kind: Done["kind"],
  at: string,
  ev: ReturnType<typeof event> | null,
  undone_at: string | null = null,
): Done => ({
  id,
  kind,
  at,
  title: ev?.title ?? "Opening and aarti times",
  undone_at,
  event: ev,
});

describe("whatToranDid", () => {
  it("puts everything in one list, newest first, with the way to undo each", () => {
    const posted: Posted[] = [
      { at: "2026-12-03T10:00:00Z", event: event("p"), agreed: null },
    ];
    const items = whatToranDid(
      posted,
      [
        done(1, "added", "2026-12-04T03:00:00Z", event("a")),
        done(2, "cancelled", "2026-12-02T03:00:00Z", event("c", "cancelled")),
        done(3, "times", "2026-12-01T03:00:00Z", null),
        done(4, "changed", "2026-11-30T03:00:00Z", event("ch")),
      ],
      { fromWebsite: true },
    );
    expect(items.map((i) => [i.title, i.what, i.undo, i.posted])).toEqual([
      ["Event a", "Added from your website", "remove", false],
      ["Event p", "Read by Toran's AI: its checks passed", null, true],
      [
        "Event c",
        "Cancelled: your website stopped listing it",
        "restore",
        false,
      ],
      [
        "Opening and aarti times",
        "Filled in from your website",
        "times",
        false,
      ],
      ["Event ch", "Changed to follow your website", null, false],
    ]);
  });

  it("shows only the latest change to an event", () => {
    const items = whatToranDid(
      [],
      [
        done(1, "added", "2026-12-01T03:00:00Z", event("a")),
        done(2, "changed", "2026-12-03T03:00:00Z", event("a")),
      ],
      { fromWebsite: false },
    );
    expect(items.map((i) => i.what)).toEqual([
      "Changed to follow your website",
    ]);
  });

  it("leaves out what's been undone, taken off, or changed back since", () => {
    const items = whatToranDid(
      [
        {
          at: "2026-12-03T10:00:00Z",
          event: event("p", "removed"),
          agreed: null,
        },
      ],
      [
        done(
          1,
          "added",
          "2026-12-04T03:00:00Z",
          event("a"),
          "2026-12-04T09:00:00Z",
        ),
        done(2, "added", "2026-12-04T03:00:00Z", event("r", "removed")),
        // The times aren't Toran's any more.
        done(3, "times", "2026-12-01T03:00:00Z", null),
      ],
      { fromWebsite: false },
    );
    expect(items).toEqual([]);
  });

  it("offers no undo when the committee has already changed it", () => {
    const [cancelledBack] = whatToranDid(
      [],
      [done(1, "cancelled", "2026-12-02T03:00:00Z", event("c", "published"))],
      { fromWebsite: false },
    );
    expect(cancelledBack.undo).toBeNull();
  });
});
