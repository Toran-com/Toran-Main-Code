// Pure helpers for laying out event lists: distance filtering and
// grouping by day. Kept apart from data loading so they can be tested.

import type { EventPin } from "@/components/events-map";
import { dateLocale, formatEventStart, londonDate } from "@/lib/format";
import { distanceMiles, type Position } from "@/lib/geo";
import { pageLocale, sharedT } from "@/lib/i18n/locale";
import { withLocale } from "@/lib/i18n/paths";
import { eventPath } from "@/lib/share";
import type { ListedEvent } from "@/lib/whats-on";

export type EventNear = ListedEvent & { miles: number | null };

// An event that doesn't say when it ends is taken to last this long.
export const ASSUMED_MINUTES = 90;

// What's on leaves off what's over: an event is on until it ends (or
// ASSUMED_MINUTES after it starts, if it doesn't say), an all-day one until
// the end of its last day. A repeating one that's over moves to its next
// date. So "Today" only shows what's on now or later today.
export function stillOn<
  T extends Pick<
    ListedEvent,
    "next_starts_at" | "next_ends_at" | "then_starts_at" | "all_day"
  >,
>(events: readonly T[], now: Date): T[] {
  const today = londonDate(now);
  const over = (e: T) =>
    e.all_day
      ? londonDate(new Date(e.next_ends_at ?? e.next_starts_at)) < today
      : (e.next_ends_at
          ? Date.parse(e.next_ends_at)
          : Date.parse(e.next_starts_at) + ASSUMED_MINUTES * 60_000) <=
        now.getTime();
  return events
    .flatMap((e) => {
      if (!over(e)) return [e];
      if (!e.then_starts_at) return [];
      const length = e.next_ends_at
        ? Date.parse(e.next_ends_at) - Date.parse(e.next_starts_at)
        : 0;
      return [
        {
          ...e,
          next_starts_at: e.then_starts_at,
          next_ends_at: length
            ? new Date(Date.parse(e.then_starts_at) + length).toISOString()
            : null,
          then_starts_at: null,
        },
      ];
    })
    .sort(
      (a, b) => Date.parse(a.next_starts_at) - Date.parse(b.next_starts_at),
    );
}

export function nearTo(
  events: readonly ListedEvent[],
  origin: Position | null,
  withinMiles: number,
): EventNear[] {
  if (!origin) return events.map((e) => ({ ...e, miles: null }));
  return events.flatMap((e) => {
    const { latitude, longitude } = e.mandir;
    if (latitude === null || longitude === null) return [];
    const miles = distanceMiles(origin, { latitude, longitude });
    return miles <= withinMiles ? [{ ...e, miles }] : [];
  });
}

// The next few events near a place (the home page): each day's nearest
// first, so those are the ones shown.
export function nearestFirstEachDay(events: readonly EventNear[]): EventNear[] {
  return events
    .map((e, i) => ({ e, i, day: londonDate(new Date(e.next_starts_at)) }))
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        (a.e.miles ?? Infinity) - (b.e.miles ?? Infinity) ||
        a.i - b.i,
    )
    .map(({ e }) => e);
}

// An event on every day (a mandir's daily aarti): on each day's list
// after that day's other events, so a festival or a katha isn't pushed off
// the first few by every mandir's morning aarti (decision 0049).
export function everyDay(e: {
  recurrence: string | null;
  origin?: string | null;
}): boolean {
  return e.origin === "aarti" || /FREQ=DAILY/.test(e.recurrence ?? "");
}

// Each day's one-off events first, then the weekly classes and groups,
// then the everyday ones, otherwise in the order they came (by time, or
// nearest first): a festival or a katha is what people come to find.
export function specialFirstEachDay<
  T extends {
    next_starts_at: string;
    recurrence: string | null;
    origin?: string | null;
  },
>(events: readonly T[]): T[] {
  return events
    .map((e, i) => ({
      e,
      i,
      day: londonDate(new Date(e.next_starts_at)),
      often: everyDay(e) ? 2 : e.recurrence ? 1 : 0,
    }))
    .sort(
      (a, b) => a.day.localeCompare(b.day) || a.often - b.often || a.i - b.i,
    )
    .map(({ e }) => e);
}

// A day's events in the order they happen, all-day ones first. Which of a
// long day's events are shown is chosen before this (special ones first, or
// the nearest); how they're laid out is always by the clock (decision 0053).
export function inTimeOrder<
  T extends { next_starts_at: string; all_day: boolean },
>(events: readonly T[]): T[] {
  return [...events].sort(
    (a, b) =>
      Number(b.all_day) - Number(a.all_day) ||
      Date.parse(a.next_starts_at) - Date.parse(b.next_starts_at),
  );
}

// "Today", "Tomorrow", or "Saturday 17 October". Static pages pass null
// for "now", so they never say "Today" on a page saved yesterday.
export function dayHeading(iso: string, now: Date | null): string {
  const day = londonDate(new Date(iso));
  if (!now) return longDay(day);
  const today = londonDate(now);
  const tomorrow = londonDate(new Date(now.getTime() + 86_400_000));
  if (day === today) return sharedT()("heading.today");
  if (day === tomorrow) return sharedT()("heading.tomorrow");
  return longDay(day);
}

function longDay(day: string): string {
  return new Intl.DateTimeFormat(dateLocale(), {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${day}T00:00:00Z`));
}

export function groupByDay<T extends { next_starts_at: string }>(
  events: readonly T[],
  now: Date | null,
): { day: string; heading: string; events: T[] }[] {
  const groups: { day: string; heading: string; events: T[] }[] = [];
  for (const e of events) {
    const day = londonDate(new Date(e.next_starts_at));
    const last = groups.at(-1);
    if (last?.day === day) last.events.push(e);
    else
      groups.push({
        day,
        heading: dayHeading(e.next_starts_at, now),
        events: [e],
      });
  }
  return groups;
}

// A long list with nothing chosen to narrow it (no place, area, type or
// day) shows only the first few events of each day, with a link to the
// rest of that day, so nobody has to scroll past a whole country's events
// to find their own. Diwali week could bring 150 or more.
export const LONG_LIST = 30;
export const PER_DAY = 6;

// A long list also stops after the first week of days with events, with a
// button for the later dates: with a whole country in it, it was forty
// phone screens long. Every weekly event's next date is in that week.
export const FIRST_DAYS = 7;

export function firstDays<T extends { next_starts_at: string }>(
  events: readonly T[],
  days: number = FIRST_DAYS,
): T[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    const day = londonDate(new Date(e.next_starts_at));
    if (!seen.has(day) && seen.size >= days) return false;
    seen.add(day);
    return true;
  });
}

// A day chosen in the address (?day=2026-11-08), or "" for none.
export function dayFrom(value: unknown): string {
  const day = String(value ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(Date.parse(`${day}T00:00:00Z`))
    ? day
    : "";
}

export function onDay<T extends { next_starts_at: string }>(
  events: readonly T[],
  day: string,
): T[] {
  return day
    ? events.filter((e) => londonDate(new Date(e.next_starts_at)) === day)
    : [...events];
}

// "Today" or "This weekend" on What's on: worked out on the day the page
// is seen, so a shared link means the same thing to whoever opens it.
export type When = "" | "today" | "weekend";

export function whenFrom(value: unknown): When {
  return value === "today" || value === "weekend" ? value : "";
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

// The next so many dates, from this one: the row of days on What's on.
export function nextDays(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

// The dates (London) a choice covers. This weekend is the coming Saturday
// and Sunday, or what's left of it on a Saturday or Sunday.
export function datesFor(when: When, today: string): string[] {
  if (when === "today") return [today];
  if (when !== "weekend") return [];
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  if (weekday === 0) return [today];
  const saturday = addDays(today, 6 - weekday);
  return [saturday, addDays(saturday, 1)];
}

export function onDays<T extends { next_starts_at: string }>(
  events: readonly T[],
  days: readonly string[],
): T[] {
  return days.length
    ? events.filter((e) =>
        days.includes(londonDate(new Date(e.next_starts_at))),
      )
    : [...events];
}

// How many events each area has, most first: for "Choose your area".
export function regionCounts(
  events: readonly { mandir: { region: string } }[],
): { region: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of events) {
    counts.set(e.mandir.region, (counts.get(e.mandir.region) ?? 0) + 1);
  }
  return [...counts]
    .map(([region, count]) => ({ region, count }))
    .sort((a, b) => b.count - a.count || a.region.localeCompare(b.region));
}

// A long day's heading, for "See all 31 on Sunday 8 November".
export function longDayHeading(day: string): string {
  return longDay(day);
}

export const RADII = [5, 15, 30, 60] as const;

export function radiusFrom(value: unknown): number {
  const n = Number(value);
  return (RADII as readonly number[]).includes(n) ? n : 15;
}

// What's on as a map: one pin per mandir with events in the list (not
// cancelled ones, and only mandirs with a map position), with its next
// few in words.
const PIN_EVENTS = 3;

export function pinsFor(events: readonly ListedEvent[]): EventPin[] {
  const locale = pageLocale();
  const pins = new Map<string, EventPin>();
  for (const e of events) {
    const { slug, name, town, latitude, longitude } = e.mandir;
    if (e.status === "cancelled" || latitude === null || longitude === null) {
      continue;
    }
    let pin = pins.get(slug);
    if (!pin) {
      pin = {
        slug,
        name,
        town,
        latitude,
        longitude,
        count: 0,
        events: [],
        more: withLocale(`/mandirs/${slug}`, locale),
      };
      pins.set(slug, pin);
    }
    pin.count++;
    if (pin.events.length < PIN_EVENTS) {
      pin.events.push({
        when: formatEventStart(e.next_starts_at, e.all_day),
        title: (locale === "gu" && e.title_gu) || e.title,
        path: withLocale(eventPath(slug, e.id), locale),
      });
    }
  }
  return [...pins.values()];
}
