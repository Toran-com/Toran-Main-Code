import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import {
  knownFor,
  matchesFor,
  type Listed,
  type Waiting,
} from "@/lib/duplicate-check";
import { checkEvent, type EventInput } from "@/lib/event-form";
import { saveEvent, updateEvent } from "@/lib/event-store";
import { reviewPoster } from "@/lib/poster-review";
import { londonDate, londonToUtc } from "@/lib/format";
import { compareEvents } from "@/lib/duplicates";
import { fillFrom, type FoundEvent } from "@/lib/website-events";
import { groupSeries } from "@/lib/website-series";

// Keeping a connected website and the mandir's page in step (decision
// 0033). Every event Toran takes from the website is remembered by the
// website's own id for it, so on later reads:
//
// - a new event is added (straight away, or for the committee to check);
// - a changed one (time, date, name, details, how it repeats) is changed
//   on Toran too, keeping its page and links;
// - one the website stops listing is cancelled after two reads in a row
//   (one bad night doesn't empty a page), and comes back if it returns;
// - one the committee has changed on Toran since is left as they made it,
//   taken off included;
// - an event the committee already added is taken over, not copied;
// - a repeating event without an end is renewed before its year runs out.
//
// A read that looks wrong (far fewer events than last time, or the website
// down) adds and changes nothing it can't undo: nothing is cancelled. And
// no more than MAX_WRITES changes are made in one read.
//
// The decisions are one pure function (planSync), tested on its own; the
// rest reads and writes the database.

type Db = SupabaseClient<Database>;

// Writes are quick (60 in about a second), so a whole calendar can go on in
// one read; the limit only stops a runaway.
export const MAX_WRITES = 250;
// Why publishing a waiting event can stop that isn't a failure: a doubt
// for a person (a possible copy, a cancelled one) or someone got there
// first. Anything else is the database refusing, and is reported.
const DOUBTS = new Set(["maybe", "cancelled", "done", "claimed"]);

// Reads in a row an event must be missing before it's cancelled.
export const MISSING_TO_CANCEL = 2;
// A repeating event with no end is renewed when it has this many days left.
const RENEW_DAYS = 60;

export type Mapping = {
  key: string;
  eventId: string;
  fingerprint: string;
  appliedAt: string;
  missing: number;
  cancelledBySync: boolean;
};

export type SyncedEvent = {
  id: string;
  status: string;
  updatedAt: string;
  // Its first date and its last (the same for a one-off), London days.
  firstDate: string;
  lastDate: string;
  title: string;
  time: string;
};

export type Action =
  | { type: "create"; key: string; found: FoundEvent }
  | { type: "queue"; key: string; found: FoundEvent }
  // Already waiting in the review queue from an earlier website check:
  // put that one on, rather than leave it for a person (decision 0044).
  // Waiting as Toran's AI read it off the website's pages (`machine`), it's
  // put on as the website gives it, and the AI's copy is closed: the
  // website's own listing settles what the AI wasn't sure of (decision
  // 0047).
  | {
      type: "take";
      key: string;
      found: FoundEvent;
      claimId: string;
      machine?: boolean;
    }
  | {
      type: "update";
      key: string;
      found: FoundEvent;
      eventId: string;
      restore: boolean;
    }
  | {
      type: "adopt";
      key: string;
      found: FoundEvent;
      eventId: string;
      // The committee's event says what the website says: one more time
      // Toran's read was right.
      clean: boolean;
    }
  | { type: "seen"; key: string }
  // The website gave an event it already follows a new id (a plugin
  // reinstalled, say): the same Toran event, under the new id.
  | {
      type: "rekey";
      key: string;
      from: string;
      found: FoundEvent;
      eventId: string;
      changed: boolean;
    }
  // A listing Toran followed on its own that's now part of one repeating
  // event (lib/website-series.ts): its event goes, unless the committee
  // has changed it, and Toran stops following it.
  | { type: "absorb"; key: string; eventId: string; remove: boolean }
  | { type: "missing"; key: string }
  | { type: "cancel"; key: string; eventId: string }
  | { type: "committee"; key: string };

// The website's id for an event, or (when it gives none) its name and
// date, or for a repeating one its name and how it repeats.
export function sourceKey(found: FoundEvent): string {
  if (found.key) return found.key;
  const name = found.title.toLowerCase().replace(/\s+/g, " ").trim();
  return `t:${name}|${found.repeat ? found.repeat.source : found.date}`.slice(
    0,
    300,
  );
}

// What the website says about an event, as a hash, to tell when it changes.
// A repeating event's next date moves on every day, so it counts by its
// rule instead.
export function fingerprint(found: FoundEvent): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        found.title,
        found.repeat ? found.repeat.source : found.date,
        found.time,
        found.endTime ?? "",
        found.summary,
        found.location ?? "",
        found.cost ?? "",
        found.ticketsUrl ?? "",
        found.link,
        found.repeat?.until ?? "",
        found.repeat?.skipped ?? [],
      ]),
    )
    .digest("hex");
}

const tidy = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// One repeating event listed twice (in a calendar, and date by date).
function sameRepeat(a: FoundEvent, b: FoundEvent): boolean {
  if (!a.repeat || !b.repeat) return false;
  const name = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return (
    name(a.title) === name(b.title) &&
    a.time === b.time &&
    a.repeat.choice === b.repeat.choice &&
    a.repeat.first === b.repeat.first
  );
}

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// The website's listings, with the copies of each event together.
export function copiesOf(found: FoundEvent[]): FoundEvent[][] {
  const groups: FoundEvent[][] = [];
  for (const f of found) {
    const group = groups.find((g) =>
      g.some(
        (other) =>
          sourceKey(other) === sourceKey(f) ||
          (!f.repeat && !other.repeat && compareEvents(other, f) === "same") ||
          sameRepeat(f, other),
      ),
    );
    if (group) group.push(f);
    else groups.push([f]);
  }
  return groups;
}

// One event from its copies: the one Toran follows (or the first), with
// what it leaves out filled in from the others. An events plugin may give
// the price and a calendar the start time, for the same event.
export function oneOf(
  group: FoundEvent[],
  followed: (f: FoundEvent) => boolean = () => false,
): FoundEvent {
  const main = group.find(followed) ?? group[0];
  const one: FoundEvent = { ...main };
  for (const other of group) if (other !== main) fillFrom(one, other);
  return one;
}

export function planSync({
  found,
  mappings,
  events,
  match,
  autoPublish,
  suspicious,
  today,
  maxWrites = MAX_WRITES,
}: {
  found: FoundEvent[];
  mappings: Mapping[];
  // The Toran events the mappings point to, and those matched below.
  events: ReadonlyMap<string, SyncedEvent>;
  // An event already on the page (or waiting to be checked) that's the
  // same as this one, if any.
  // `fromWebsite`: a queue item an earlier check of a website put there,
  // with nothing holding it for a person, or one Toran's AI read off the
  // website's pages (`machine`), whatever held it.
  match: (found: FoundEvent) => {
    id: string;
    kind: "event" | "queue";
    fromWebsite?: boolean;
    machine?: boolean;
  } | null;
  autoPublish: boolean;
  suspicious: boolean;
  today: string;
  maxWrites?: number;
}): Action[] {
  const byKey = new Map(mappings.map((m) => [m.key, m]));
  const byEvent = new Map(mappings.map((m) => [m.eventId, m]));
  const mappedEvents = new Set(mappings.map((m) => m.eventId));
  const committeeChanged = (event: SyncedEvent, m: Mapping) =>
    Date.parse(event.updatedAt) > Date.parse(m.appliedAt) + 2000;
  const actions: Action[] = [];

  // One event a website lists twice (its events plugin and its calendar
  // feed, say) is one event: the copy Toran already follows, if any.
  const groups = copiesOf(found);
  // Every id this read lists, copies and the listings of a repeating
  // event included.
  const listed = new Set([
    ...found.map(sourceKey),
    ...found.flatMap((f) => f.members ?? []),
  ]);

  for (const group of groups) {
    const f = oneOf(group, (g) => byKey.has(sourceKey(g)));
    const key = sourceKey(f);
    const m = byKey.get(key);
    const event = m ? events.get(m.eventId) : undefined;
    // Taken off by the committee since Toran last wrote it: it stays off,
    // as their other changes stay (decision 0041). One Toran itself took
    // off (a merged copy) is added again below.
    if (
      m &&
      event &&
      event.status === "removed" &&
      committeeChanged(event, m)
    ) {
      actions.push({ type: "committee", key });
      continue;
    }
    if (m && event && event.status !== "removed") {
      if (committeeChanged(event, m)) {
        actions.push({ type: "committee", key });
        continue;
      }
      const restore = event.status === "cancelled" && m.cancelledBySync;
      if (event.status === "cancelled" && !restore) {
        actions.push({ type: "seen", key });
        continue;
      }
      const renew =
        Boolean(f.repeat) &&
        !f.repeat?.until &&
        event.lastDate < addDays(today, RENEW_DAYS);
      if (restore || renew || fingerprint(f) !== m.fingerprint) {
        actions.push({
          type: "update",
          key,
          found: f,
          eventId: m.eventId,
          restore,
        });
      } else {
        actions.push({ type: "seen", key });
      }
      continue;
    }
    // Not taken from the website before (or its event was removed).
    // Listed date by date, and Toran followed some of those dates on their
    // own: the first becomes the repeating event, the rest go.
    const parts = (f.members ?? []).flatMap((k) => {
      const pm = byKey.get(k);
      const pe = pm ? events.get(pm.eventId) : undefined;
      return pm && pe && pe.status !== "removed" ? [{ m: pm, event: pe }] : [];
    });
    if (parts.length) {
      parts.sort((a, b) => a.event.firstDate.localeCompare(b.event.firstDate));
      const keep = parts.find((p) => !committeeChanged(p.event, p.m));
      if (!keep) {
        actions.push({ type: "committee", key });
        continue;
      }
      actions.push({
        type: "rekey",
        key,
        from: keep.m.key,
        found: f,
        eventId: keep.m.eventId,
        changed: true,
      });
      mappedEvents.add(keep.m.eventId);
      for (const p of parts) {
        if (p === keep) continue;
        actions.push({
          type: "absorb",
          key: p.m.key,
          eventId: p.m.eventId,
          remove: !committeeChanged(p.event, p.m),
        });
      }
      continue;
    }
    const same = match(f);
    const followed = same?.kind === "event" ? byEvent.get(same.id) : undefined;
    if (followed && !listed.has(followed.key)) {
      // Followed under an id this read doesn't list: the website renamed
      // its id. The same event, not a cancellation and a new one.
      actions.push({
        type: "rekey",
        key,
        from: followed.key,
        found: f,
        eventId: followed.eventId,
        changed: fingerprint(f) !== followed.fingerprint,
      });
      listed.add(followed.key);
      continue;
    }
    if (same?.kind === "event" && !mappedEvents.has(same.id)) {
      const existing = events.get(same.id);
      actions.push({
        type: "adopt",
        key,
        found: f,
        eventId: same.id,
        clean: Boolean(
          existing &&
          tidy(existing.title) === tidy(f.title) &&
          existing.firstDate === f.date &&
          existing.time === f.time,
        ),
      });
      mappedEvents.add(same.id);
      continue;
    }
    if (same?.kind === "queue" && same.fromWebsite && autoPublish) {
      actions.push({
        type: "take",
        key,
        found: f,
        claimId: same.id,
        ...(same.machine ? { machine: true } : {}),
      });
      continue;
    }
    if (same) continue; // waiting to be checked, or already followed
    actions.push({ type: autoPublish ? "create" : "queue", key, found: f });
  }

  // What the website no longer lists.
  for (const m of mappings) {
    if (listed.has(m.key)) continue;
    const event = events.get(m.eventId);
    if (!event || event.status !== "published") continue;
    if (event.lastDate < today) continue; // it's been and gone
    if (suspicious || committeeChanged(event, m)) continue;
    actions.push(
      m.missing + 1 >= MISSING_TO_CANCEL
        ? { type: "cancel", key: m.key, eventId: m.eventId }
        : { type: "missing", key: m.key },
    );
  }

  // At most maxWrites changes, the most urgent first: cancellations, then
  // changes, then new events soonest first.
  const order = { cancel: 0, update: 1, create: 2, take: 2, queue: 3 } as const;
  const writes = actions
    .filter(
      (a): a is Extract<Action, { type: keyof typeof order }> =>
        a.type in order,
    )
    .sort(
      (a, b) =>
        order[a.type] - order[b.type] ||
        ("found" in a && "found" in b
          ? a.found.date.localeCompare(b.found.date)
          : 0),
    );
  const allowed = new Set(writes.slice(0, maxWrites));
  return actions.filter((a) => !(a.type in order) || allowed.has(a as never));
}

export type OwnPlace = { name: string; postcode: string | null };

// Whether where an event is held is just the mandir itself (its name or
// postcode): not worth saying on every event.
export function isOwnPlace(location: string, own?: OwnPlace): boolean {
  if (!own) return false;
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const where = squash(location);
  if (own.postcode && where.includes(squash(own.postcode))) return true;
  // "Bhaktivedanta Manor (ISKCON)" is "Bhaktivedanta Manor" on its site.
  const name = squash(own.name.replace(/\([^)]*\)/g, ""));
  if (name.length < 6) return false;
  return where.includes(name) || (where.length >= 6 && name.includes(where));
}

// A found event as the committee's form would send it.
export function inputFrom(found: FoundEvent, own?: OwnPlace): EventInput {
  return {
    title: found.title,
    date: found.date,
    time: found.time,
    end_time: found.endTime ?? "",
    summary: found.summary,
    repeat: found.repeat?.choice ?? "none",
    until: found.repeat?.until ?? "",
    kind: found.kind,
    cost_note: found.cost ?? "",
    tickets_url: found.ticketsUrl ?? "",
    location_note:
      found.location && !isOwnPlace(found.location, own) ? found.location : "",
  };
}

export type SyncResult = {
  created: number;
  queued: FoundEvent[];
  updated: number;
  cancelled: number;
  adopted: number;
  clean: number;
  keptForCommittee: number;
  // Listings followed on their own, now one repeating event.
  merged: number;
  // Adds and changes the database refused, and what it said first: never
  // quiet, so a night that saves nothing says why (decision 0047).
  failedWrites: number;
  problem?: string;
};

// Carries out the plan for one mandir. What's to be queued is returned for
// the caller (lib/website-claims.ts queues website events).
export async function applySync(
  db: Db,
  mandirId: string,
  found: FoundEvent[],
  {
    autoPublish,
    suspicious,
    now = new Date(),
    lastRead = null,
    confirmed = true,
  }: {
    autoPublish: boolean;
    suspicious: boolean;
    // Whether what it adds counts as confirmed by the mandir: yes for a
    // website its committee linked; no for one Toran linked itself
    // (decision 0042), which says "From the mandir's website".
    confirmed?: boolean;
    now?: Date;
    // When Toran last read this website: a change there since then is
    // one it was waiting for, and how soon it followed is measured.
    lastRead?: string | null;
  },
): Promise<SyncResult> {
  const today = londonDate(now);
  const { data: mandir } = await db
    .from("mandirs")
    .select("name, postcode")
    .eq("id", mandirId)
    .maybeSingle();
  const place: OwnPlace | undefined = mandir ?? undefined;
  const { data: rows } = await db
    .from("website_events")
    .select(
      "source_key, event_id, fingerprint, applied_at, missing, cancelled_by_sync",
    )
    .eq("mandir_id", mandirId);
  const mappings: Mapping[] = (rows ?? []).map((r) => ({
    key: r.source_key,
    eventId: r.event_id,
    fingerprint: r.fingerprint,
    appliedAt: r.applied_at,
    missing: r.missing,
    cancelledBySync: r.cancelled_by_sync,
  }));
  // Listings that are one repeating event, made one.
  found = groupSeries(found, today, new Set(mappings.map((m) => m.key)));
  const known = (await knownFor(db, [mandirId])).get(mandirId) ?? [];
  const match = (f: FoundEvent) => {
    const same = matchesFor<Listed | Waiting>(
      { title: f.title, date: f.date, time: f.time },
      known,
    ).find((m) => m.verdict === "same");
    return same
      ? {
          id: same.id,
          kind: same.kind,
          // Waiting from this website with nothing holding it; or read
          // off its pages by the AI, whatever held that read: the website
          // listing it settles it.
          fromWebsite:
            same.kind === "queue" &&
            same.pending === true &&
            same.from === "website" &&
            (same.machine === true || !(same.reasons ?? []).length),
          machine: same.kind === "queue" && same.machine === true,
        }
      : null;
  };
  const ids = [
    ...new Set([
      ...mappings.map((m) => m.eventId),
      ...found.flatMap((f) => {
        const m = match(f);
        return m?.kind === "event" ? [m.id] : [];
      }),
    ]),
  ];
  const events = await loadEvents(db, ids);
  const plan = planSync({
    found,
    mappings,
    events,
    match,
    autoPublish,
    suspicious,
    today,
  });

  const result: SyncResult = {
    created: 0,
    queued: [],
    updated: 0,
    cancelled: 0,
    adopted: 0,
    clean: 0,
    keptForCommittee: 0,
    merged: 0,
    failedWrites: 0,
  };
  const refused = (problem: string | undefined) => {
    result.failedWrites += 1;
    result.problem ??= problem ?? "the database refused it";
  };
  const byKey = new Map(mappings.map((m) => [m.key, m]));
  // What Toran changed to follow the website, and when the website changed
  // it (decision 0034).
  const changes: {
    mandir_id: string;
    kind: "added" | "changed" | "cancelled";
    changed_at: string | null;
    seen_at: string;
  }[] = [];
  const noteChange = (
    kind: "added" | "changed" | "cancelled",
    found?: FoundEvent,
  ) =>
    changes.push({
      mandir_id: mandirId,
      kind,
      changed_at:
        found?.modifiedAt &&
        lastRead &&
        found.modifiedAt > lastRead &&
        found.modifiedAt <= now.toISOString()
          ? found.modifiedAt
          : null,
      seen_at: now.toISOString(),
    });
  const done: {
    kind: "added" | "changed" | "cancelled" | "restored";
    event_id: string;
    title: string;
  }[] = [];
  // Puts a website's event on the page and remembers it: its new id;
  // "queue" when it doesn't pass the form's checks (a person looks); null
  // when it isn't added (already listed, which is then followed, or the
  // database refused it, which is counted and said).
  const create = async (
    key: string,
    found: FoundEvent,
  ): Promise<string | "queue" | null> => {
    const checked = checkEvent(inputFrom(found, place), now);
    if (!checked.ok) return "queue";
    const saved = await saveEvent(db, mandirId, checked.event, {
      confirmed,
      link: linkOf(found),
      origin: "website",
    });
    if (!saved.ok) {
      // Already on the page after all (added since this read began):
      // follow that one.
      if (saved.duplicate) {
        if (!(await followed(db, saved.duplicate))) {
          await remember(db, mandirId, key, saved.duplicate, found);
        }
      } else {
        refused(saved.problem);
      }
      return null;
    }
    await skipDates(db, saved.id, found);
    await remember(db, mandirId, key, saved.id, found);
    result.created += 1;
    noteChange("added", found);
    done.push({
      kind: "added",
      event_id: saved.id,
      title: checked.event.title.slice(0, 200),
    });
    return saved.id;
  };

  for (const action of plan) {
    switch (action.type) {
      case "create": {
        const made = await create(action.key, action.found);
        if (made === "queue") result.queued.push(action.found);
        break;
      }
      case "queue":
        result.queued.push(action.found);
        break;
      case "take": {
        if (action.machine) {
          // Toran's AI read it off the website's pages and held it; the
          // website lists it as data too, so it goes on as the website
          // gives it, and the AI's copy is closed as that event.
          const made = await create(action.key, action.found);
          if (typeof made !== "string") break;
          await db
            .from("event_claims")
            .update({
              status: "accepted",
              event_id: made,
              auto_published_at: now.toISOString(),
              confirmed_by: "website",
              reviewed_at: now.toISOString(),
            })
            .eq("id", action.claimId)
            .eq("status", "pending");
          break;
        }
        // Published as Toran (not as confirmed by the mandir), with the
        // same checks as a person's "Publish", so a copy is never listed
        // twice and a doubtful one stays waiting.
        const taken = await reviewPoster(db, action.claimId, "publish", "auto");
        if (!taken.ok) {
          if (!DOUBTS.has(taken.error)) refused(taken.problem ?? taken.error);
          break;
        }
        if (!taken.published) break;
        await db
          .from("event_claims")
          .update({ auto_published_at: now.toISOString() })
          .eq("id", action.claimId);
        await remember(
          db,
          mandirId,
          action.key,
          taken.published.id,
          action.found,
        );
        result.created += 1;
        noteChange("added", action.found);
        done.push({
          kind: "added",
          event_id: taken.published.id,
          title: taken.published.title.slice(0, 200),
        });
        break;
      }
      case "update": {
        const checked = checkEvent(inputFrom(action.found, place), now);
        if (!checked.ok) break;
        const saved = await updateEvent(db, action.eventId, checked.event);
        if (!saved.ok) {
          if (!saved.duplicate) refused(saved.problem);
          break;
        }
        await db
          .from("events")
          .update({
            link: linkOf(action.found),
            ...(action.restore ? { status: "published" } : {}),
          })
          .eq("id", action.eventId);
        await skipDates(db, action.eventId, action.found);
        await remember(db, mandirId, action.key, action.eventId, action.found);
        result.updated += 1;
        noteChange("changed", action.found);
        done.push({
          kind: action.restore ? "restored" : "changed",
          event_id: action.eventId,
          title: checked.event.title.slice(0, 200),
        });
        break;
      }
      case "adopt": {
        // One the committee published from "Posters waiting for you" is
        // Toran's read of the website: the dates the website skips are
        // skipped on it too.
        const { data: origin } = await db
          .from("events")
          .select("origin")
          .eq("id", action.eventId)
          .maybeSingle();
        if (origin?.origin === "website") {
          await skipDates(db, action.eventId, action.found);
        }
        const { data: event } = await db
          .from("events")
          .select("updated_at")
          .eq("id", action.eventId)
          .maybeSingle();
        if (!event) break;
        await db.from("website_events").upsert({
          mandir_id: mandirId,
          source_key: action.key,
          event_id: action.eventId,
          fingerprint: fingerprint(action.found),
          applied_at: event.updated_at,
          missing: 0,
          cancelled_by_sync: false,
        });
        result.adopted += 1;
        if (action.clean) result.clean += 1;
        break;
      }
      case "rekey": {
        await db
          .from("website_events")
          .update({ source_key: action.key, missing: 0 })
          .eq("mandir_id", mandirId)
          .eq("source_key", action.from);
        if (action.changed) {
          const checked = checkEvent(inputFrom(action.found, place), now);
          if (checked.ok) {
            const saved = await updateEvent(db, action.eventId, checked.event);
            if (saved.ok) {
              await db
                .from("events")
                .update({ link: linkOf(action.found) })
                .eq("id", action.eventId);
              await skipDates(db, action.eventId, action.found);
              result.updated += 1;
              noteChange("changed", action.found);
              done.push({
                kind: "changed",
                event_id: action.eventId,
                title: checked.event.title.slice(0, 200),
              });
            }
          }
        }
        await remember(db, mandirId, action.key, action.eventId, action.found);
        break;
      }
      case "absorb":
        if (action.remove) {
          await db
            .from("events")
            .update({ status: "removed" })
            .eq("id", action.eventId)
            .in("status", ["published", "draft", "cancelled"]);
        }
        await db
          .from("website_events")
          .delete()
          .eq("mandir_id", mandirId)
          .eq("source_key", action.key);
        result.merged += 1;
        break;
      case "seen":
        if (byKey.get(action.key)?.missing) {
          await db
            .from("website_events")
            .update({ missing: 0 })
            .eq("mandir_id", mandirId)
            .eq("source_key", action.key);
        }
        break;
      case "committee":
        result.keptForCommittee += 1;
        break;
      case "missing":
        await db
          .from("website_events")
          .update({ missing: (byKey.get(action.key)?.missing ?? 0) + 1 })
          .eq("mandir_id", mandirId)
          .eq("source_key", action.key);
        break;
      case "cancel": {
        const { data: event } = await db
          .from("events")
          .update({ status: "cancelled" })
          .eq("id", action.eventId)
          .select("updated_at, title")
          .maybeSingle();
        if (!event) break;
        await db
          .from("website_events")
          .update({
            missing: (byKey.get(action.key)?.missing ?? 0) + 1,
            cancelled_by_sync: true,
            applied_at: event.updated_at,
          })
          .eq("mandir_id", mandirId)
          .eq("source_key", action.key);
        result.cancelled += 1;
        noteChange("cancelled");
        done.push({
          kind: "cancelled",
          event_id: action.eventId,
          title: event.title.slice(0, 200),
        });
        break;
      }
    }
  }
  if (changes.length) await db.from("website_changes").insert(changes);
  // What Toran did to the page by itself, for the committee to see and
  // undo (decision 0041).
  if (done.length) {
    await db
      .from("autopilot_actions")
      .insert(
        done.map((d) => ({ ...d, mandir_id: mandirId, at: now.toISOString() })),
      );
  }
  return result;
}

// Whether an event already follows some event on the website.
async function followed(db: Db, eventId: string): Promise<boolean> {
  const { count } = await db
    .from("website_events")
    .select("event_id", { count: "exact", head: true })
    .eq("event_id", eventId);
  return Boolean(count);
}

// The event's own page on the website, if it has one.
function linkOf(found: FoundEvent): string | null {
  return found.link && found.link.length <= 300 ? found.link : null;
}

// Notes what Toran wrote, and when, so a later change by the committee can
// be told apart.
async function remember(
  db: Db,
  mandirId: string,
  key: string,
  eventId: string,
  found: FoundEvent,
) {
  const { data: event } = await db
    .from("events")
    .select("updated_at")
    .eq("id", eventId)
    .maybeSingle();
  await db.from("website_events").upsert({
    mandir_id: mandirId,
    source_key: key,
    event_id: eventId,
    fingerprint: fingerprint(found),
    applied_at: event?.updated_at ?? new Date().toISOString(),
    missing: 0,
    cancelled_by_sync: false,
  });
}

// The dates a repeating event skips this time, marked cancelled.
async function skipDates(db: Db, eventId: string, found: FoundEvent) {
  const skipped = found.repeat?.skipped ?? [];
  if (!skipped.length) return;
  const starts = skipped.flatMap((d) => {
    const at = londonToUtc(d, found.time || "00:00");
    return at ? [at.toISOString()] : [];
  });
  if (!starts.length) return;
  await db
    .from("event_occurrences")
    .update({ cancelled: true })
    .eq("event_id", eventId)
    .in("starts_at", starts);
}

async function loadEvents(
  db: Db,
  ids: string[],
): Promise<Map<string, SyncedEvent>> {
  const map = new Map<string, SyncedEvent>();
  if (!ids.length) return map;
  const { data } = await db
    .from("events")
    .select(
      "id, status, updated_at, starts_at, all_day, title, event_occurrences (starts_at)",
    )
    .in("id", ids);
  for (const e of data ?? []) {
    const dates = (e.event_occurrences ?? []).map((o) =>
      londonDate(new Date(o.starts_at)),
    );
    const first = londonDate(new Date(e.starts_at));
    const last = dates.length ? dates.sort().at(-1)! : first;
    map.set(e.id, {
      id: e.id,
      status: e.status,
      updatedAt: e.updated_at,
      firstDate: first,
      lastDate: last,
      title: e.title,
      time: e.all_day
        ? ""
        : new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/London",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          }).format(new Date(e.starts_at)),
    });
  }
  return map;
}
