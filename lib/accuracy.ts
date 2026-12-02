// How accurate Toran's reading is, from real use (decision 0034): of the
// events Toran read (from websites, posters and messages, visitors'
// reports), how many went live just as read, how many a person had to
// correct, and which details; and how soon a change on a connected
// website reached Toran. Pure functions over rows the Accuracy page
// (/ops/accuracy) loads.

export const SOURCES = {
  "website-auto": "Websites, published straight away",
  "website-checked": "Websites, checked first",
  posters: "Posters and messages",
  visitors: "Sent in by visitors",
} as const;

export type Source = keyof typeof SOURCES;

// The start of the last so many days, as an ISO time.
export function daysAgo(days: number, now = new Date()): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

// The details a person can correct, in the order they're shown.
export const DETAILS = {
  title: "Name",
  date: "Date",
  time: "Time",
  end: "End time",
  repeat: "How it repeats",
  place: "Where",
  price: "Price or tickets",
  details: "Description",
  kind: "Kind of event",
} as const;

export type Detail = keyof typeof DETAILS;

export type ClaimRow = {
  mandirId: string;
  status: string;
  // What Toran read (event_claims.read), and what went live.
  read: unknown;
  proposed: unknown;
  eventId: string | null;
};

export type CorrectionRow = {
  eventId: string;
  changed: string[];
  added: string[];
  outcome: string | null;
};

export type Tally = {
  // Events read, whatever became of them.
  read: number;
  // Went live with nothing corrected, so far.
  asRead: number;
  // Went live, then a person put a detail right.
  corrected: number;
  // Turned down before going live, or taken down after.
  turnedDown: number;
  waiting: number;
  // Checked before Toran kept what it read: can't be told.
  unknown: number;
};

const empty = (): Tally => ({
  read: 0,
  asRead: 0,
  corrected: 0,
  turnedDown: 0,
  waiting: 0,
  unknown: 0,
});

// The share that went live just as Toran read it, of those decided.
export function rightShare(t: Tally): number | null {
  const decided = t.asRead + t.corrected + t.turnedDown;
  return decided ? t.asRead / decided : null;
}

type Fields = Record<string, unknown>;
const fieldsOf = (v: unknown): Fields | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Fields) : null;
const textOf = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// Which of each detail's fields, in a poster or found event.
const CLAIM_FIELDS: Record<Detail, string[]> = {
  title: ["title", "title_gu"],
  date: ["date"],
  time: ["time"],
  end: ["end_time"],
  repeat: ["repeat", "until"],
  place: ["location_note"],
  price: ["cost_note", "tickets_url"],
  details: ["summary", "summary_gu"],
  kind: ["kind"],
};

// What a person changed between what Toran read and what went live.
export function claimChanges(
  read: unknown,
  published: unknown,
): { changed: Detail[]; added: Detail[] } {
  const a = fieldsOf(read) ?? {};
  const b = fieldsOf(published) ?? {};
  const changed: Detail[] = [];
  const added: Detail[] = [];
  for (const [detail, fields] of Object.entries(CLAIM_FIELDS) as [
    Detail,
    string[],
  ][]) {
    const before = fields.map((f) => textOf(a[f]));
    const after = fields.map((f) => textOf(b[f]));
    // "none" is no repeat.
    if (detail === "repeat") {
      if (before[0] === "none") before[0] = "";
      if (after[0] === "none") after[0] = "";
    }
    if (before.join("\u0000") === after.join("\u0000")) continue;
    // A kind left out is the same as Toran's guess at it.
    if (detail === "kind" && !after[0]) continue;
    (before.every((v) => !v) ? added : changed).push(detail);
  }
  return { changed, added };
}

function sourceOf(claim: ClaimRow): Source {
  const from = textOf((fieldsOf(claim.read) ?? fieldsOf(claim.proposed))?.from);
  if (from === "website") return "website-checked";
  if (from === "visitor") return "visitors";
  return "posters";
}

export type Accuracy = {
  total: Tally;
  bySource: Record<Source, Tally>;
  byMandir: Map<string, Tally>;
  // How often each detail was wrong (changed) or missing (added).
  details: Record<Detail, { changed: number; added: number }>;
};

export function summariseAccuracy({
  claims,
  autoEvents,
  corrections,
}: {
  claims: ClaimRow[];
  // Events Toran put live from a connected website without a check.
  autoEvents: { id: string; mandirId: string }[];
  corrections: CorrectionRow[];
}): Accuracy {
  const total = empty();
  const bySource = Object.fromEntries(
    Object.keys(SOURCES).map((s) => [s, empty()]),
  ) as Record<Source, Tally>;
  const byMandir = new Map<string, Tally>();
  const details = Object.fromEntries(
    Object.keys(DETAILS).map((d) => [d, { changed: 0, added: 0 }]),
  ) as Accuracy["details"];

  const fixes = new Map<string, CorrectionRow[]>();
  for (const c of corrections) {
    fixes.set(c.eventId, [...(fixes.get(c.eventId) ?? []), c]);
  }

  const count = (
    source: Source,
    mandirId: string,
    outcome: Exclude<keyof Tally, "read">,
    changed: Iterable<string> = [],
    added: Iterable<string> = [],
  ) => {
    const mandir = byMandir.get(mandirId) ?? empty();
    byMandir.set(mandirId, mandir);
    for (const t of [total, bySource[source], mandir]) {
      t.read += 1;
      t[outcome] += 1;
    }
    for (const d of new Set(changed))
      if (d in details) details[d as Detail].changed += 1;
    for (const d of new Set(added))
      if (d in details) details[d as Detail].added += 1;
  };

  // A live event: what people did to it afterwards.
  const judge = (
    source: Source,
    mandirId: string,
    eventId: string | null,
    before: { changed: string[]; added: string[] } = { changed: [], added: [] },
  ) => {
    const later = eventId ? (fixes.get(eventId) ?? []) : [];
    const changed = [...before.changed, ...later.flatMap((c) => c.changed)];
    const added = [...before.added, ...later.flatMap((c) => c.added)];
    const outcome = later.some((c) => c.outcome === "removed")
      ? "turnedDown"
      : changed.length
        ? "corrected"
        : "asRead";
    count(source, mandirId, outcome, changed, added);
  };

  for (const claim of claims) {
    const source = sourceOf(claim);
    if (claim.status === "superseded") continue;
    if (claim.status === "pending") count(source, claim.mandirId, "waiting");
    else if (claim.status === "rejected") {
      count(source, claim.mandirId, "turnedDown");
    } else if (claim.status === "accepted") {
      if (!fieldsOf(claim.read)) count(source, claim.mandirId, "unknown");
      else {
        judge(
          source,
          claim.mandirId,
          claim.eventId,
          claimChanges(claim.read, claim.proposed),
        );
      }
    }
  }
  for (const e of autoEvents) judge("website-auto", e.mandirId, e.id);
  return { total, bySource, byMandir, details };
}

// How soon changes on connected websites reached Toran: of those where the
// website said when it changed the event, the middle wait and the wait
// nine in ten were within, in hours.
export function followSpeed(
  changes: { changedAt: string | null; seenAt: string }[],
): { timed: number; middle: number | null; most: number | null } {
  const hours = changes
    .flatMap((c) =>
      c.changedAt
        ? [(Date.parse(c.seenAt) - Date.parse(c.changedAt)) / 3_600_000]
        : [],
    )
    .filter((h) => h >= 0)
    .sort((a, b) => a - b);
  const at = (q: number) =>
    hours.length
      ? hours[Math.min(hours.length - 1, Math.floor(q * hours.length))]
      : null;
  return { timed: hours.length, middle: at(0.5), most: at(0.9) };
}

// What Toran posted by itself (decision 0038), and what people did to it
// afterwards; and the AI reads that waited, by why they waited.
export type AutoPostRow = {
  eventId: string | null;
  autoPublishedAt: string | null;
  waitReasons: string[];
  // The source that gave just the same, when that's why it was posted
  // (decision 0039).
  confirmedBy?: string | null;
};

export type AutoPosts = {
  posted: number;
  corrected: number;
  takenDown: number;
  waited: number;
  // Of those posted: because two sources gave the same date and time.
  agreed: number;
  reasons: Record<string, number>;
};

export function summariseAutoPosts(
  claims: AutoPostRow[],
  corrections: CorrectionRow[],
): AutoPosts {
  const out: AutoPosts = {
    posted: 0,
    corrected: 0,
    takenDown: 0,
    waited: 0,
    agreed: 0,
    reasons: {},
  };
  for (const c of claims) {
    if (c.autoPublishedAt) {
      out.posted += 1;
      if (c.confirmedBy) out.agreed += 1;
      const later = corrections.filter((f) => f.eventId === c.eventId);
      if (later.some((f) => f.outcome === "removed")) out.takenDown += 1;
      else if (later.some((f) => f.changed.length)) out.corrected += 1;
    } else if (c.waitReasons.length) {
      out.waited += 1;
      for (const r of c.waitReasons) {
        out.reasons[r] = (out.reasons[r] ?? 0) + 1;
      }
    }
  }
  return out;
}
