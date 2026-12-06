// "What Toran did for you" on a committee's page (decision 0041): every
// change Toran made to the page by itself lately, newest first, each with
// a way to fix or undo it. What its AI posted (event_claims, decision
// 0038) and what it did to follow the mandir's website or take its times
// (autopilot_actions) are one list. Pure, so it's tested on its own.

export const DID_DAYS = 14;
export const DID_SHOWN = 20;

export type DidEvent = {
  id: string;
  title: string;
  starts_at: string;
  all_day: boolean;
  status: string;
};

// What Toran's AI posted by itself.
export type Posted = {
  at: string;
  event: DidEvent | null;
  // Which two sources agreed, when that's why (lib/agreement.ts).
  agreed: string | null;
};

// What Toran did to follow the website, or the times it took from it.
export type Done = {
  id: number;
  at: string;
  kind: "added" | "changed" | "cancelled" | "restored" | "times";
  title: string;
  undone_at: string | null;
  event: DidEvent | null;
};

export type Undo = "remove" | "restore" | "times";

export type DidItem = {
  key: string;
  at: string;
  title: string;
  // When the event is on, for an event.
  event: DidEvent | null;
  what: string;
  // The autopilot_actions row an undo marks, and what undoing does.
  actionId: number | null;
  undo: Undo | null;
  // Toran's AI posted it: "Take down" as for any of the committee's events.
  posted: boolean;
};

const WHAT: Record<Done["kind"], string> = {
  added: "Added from your website",
  changed: "Changed to follow your website",
  restored: "Back on: your website lists it again",
  cancelled: "Cancelled: your website stopped listing it",
  times: "Filled in from your website",
};

export function whatToranDid(
  posted: readonly Posted[],
  done: readonly Done[],
  times: { fromWebsite: boolean },
): DidItem[] {
  const items: DidItem[] = [];
  for (const p of posted) {
    if (!p.event || p.event.status === "removed") continue;
    items.push({
      key: `posted-${p.event.id}`,
      at: p.at,
      title: p.event.title,
      event: p.event,
      what: p.agreed ?? "Read by Toran's AI: its checks passed",
      actionId: null,
      undo: null,
      posted: true,
    });
  }
  // Only the latest change to each event, or to the times: an event added
  // and changed since shows once.
  const seen = new Set<string>();
  for (const d of [...done].sort((a, b) => b.at.localeCompare(a.at))) {
    const target = d.kind === "times" ? "times" : (d.event?.id ?? "");
    if (!target || seen.has(target)) continue;
    seen.add(target);
    if (d.undone_at) continue;
    if (d.kind !== "times" && (!d.event || d.event.status === "removed")) {
      continue;
    }
    // Undo only what's still as Toran left it.
    const undo: Undo | null =
      d.kind === "added" && d.event?.status === "published"
        ? "remove"
        : d.kind === "cancelled" && d.event?.status === "cancelled"
          ? "restore"
          : d.kind === "times" && times.fromWebsite
            ? "times"
            : null;
    if (d.kind === "times" && !times.fromWebsite) continue;
    items.push({
      key: `done-${d.id}`,
      at: d.at,
      title: d.event?.title ?? d.title,
      event: d.kind === "times" ? null : d.event,
      what: WHAT[d.kind],
      actionId: d.id,
      undo,
      posted: false,
    });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, DID_SHOWN);
}
