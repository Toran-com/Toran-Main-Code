import type { OutreachMandir } from "@/lib/outreach";
import { outreachOrder } from "@/lib/outreach";

// "How Toran is doing" (/ops/growth, decision 0043): the week in numbers,
// for Toran's own team and to quote to mandirs and partners: families
// reached, mandirs covered, events added without anyone typing them, what
// the autopilot did, and which mandirs to approach next. Pure, so it's
// tested on its own.

// This week, and the week before, for comparing.
export type Pair = { now: number; before: number };

export type GrowthInput = {
  weekFrom: string;
  weekTo: string;
  views: Pair;
  saves: Pair;
  shares: Pair;
  mandirs: readonly OutreachMandir[];
  // Events added in the week, by where they came from (events.origin).
  addedByOrigin: Record<string, number>;
  // Changes the autopilot made to pages in the week, by kind.
  autopilot: Record<string, number>;
  spentPence: number;
  capPence: number;
};

export type Growth = {
  weekFrom: string;
  weekTo: string;
  families: { views: Pair; saves: Pair; shares: Pair };
  mandirs: {
    listed: number;
    withCommittee: number;
    read: number;
    withEvents: number;
    withTimes: number;
  };
  events: { upcoming: number; byToran: number; byPeople: number };
  autopilot: { changes: number; spentPence: number; capPence: number };
  next: OutreachMandir[];
};

// Events Toran put on by itself: from websites and the posters it read.
const BY_TORAN = ["website", "poster"];
// Added by a committee or Toran's team, or a visitor's tip they published.
const BY_PEOPLE = ["mandir", "visitor"];

export const NEXT_SHOWN = 5;

export function growth(input: GrowthInput): Growth {
  const sum = (keys: readonly string[]) =>
    keys.reduce((n, k) => n + (input.addedByOrigin[k] ?? 0), 0);
  return {
    weekFrom: input.weekFrom,
    weekTo: input.weekTo,
    families: {
      views: input.views,
      saves: input.saves,
      shares: input.shares,
    },
    mandirs: {
      listed: input.mandirs.length,
      withCommittee: input.mandirs.filter((m) => m.committee > 0).length,
      read: input.mandirs.filter((m) => m.linked).length,
      withEvents: input.mandirs.filter((m) => m.upcoming > 0).length,
      withTimes: input.mandirs.filter((m) => m.hasTimes).length,
    },
    events: {
      upcoming: input.mandirs.reduce((n, m) => n + m.upcoming, 0),
      byToran: sum(BY_TORAN),
      byPeople: sum(BY_PEOPLE),
    },
    autopilot: {
      changes: Object.values(input.autopilot).reduce((n, v) => n + v, 0),
      spentPence: input.spentPence,
      capPence: input.capPence,
    },
    next: outreachOrder(input.mandirs).slice(0, NEXT_SHOWN),
  };
}

// "+12% on last week", "same as last week", "new this week".
export function change(pair: Pair): string {
  if (pair.now === pair.before) return "same as last week";
  if (!pair.before) return "none the week before";
  const pct = Math.round(((pair.now - pair.before) / pair.before) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% on last week`;
}

const n = (v: number) => v.toLocaleString("en-GB");
const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

// The week as plain text, to paste into an email or a message.
export function growthText(g: Growth, site: string): string {
  const m = g.mandirs;
  return [
    `Toran, the week of ${g.weekFrom} to ${g.weekTo}`,
    [
      "Families",
      `- ${n(g.families.views.now)} views of mandirs' pages and events (${change(g.families.views)})`,
      `- ${n(g.families.saves.now)} added to calendars (${change(g.families.saves)})`,
      `- ${n(g.families.shares.now)} shared (${change(g.families.shares)})`,
    ].join("\n"),
    [
      "Mandirs",
      `- ${n(m.listed)} mandirs on Toran, ${n(m.withCommittee)} run by their committee`,
      `- ${n(m.read)} websites read by Toran every few nights`,
      `- ${n(m.withEvents)} with events coming up, ${n(m.withTimes)} with their times shown`,
    ].join("\n"),
    [
      "Events",
      `- ${n(g.events.upcoming)} coming up`,
      `- ${n(g.events.byToran)} added this week by Toran from websites and posters, ${n(g.events.byPeople)} by people`,
    ].join("\n"),
    [
      "Autopilot",
      `- ${n(g.autopilot.changes)} changes to mandirs' pages by Toran itself this week`,
      `- AI reading this month: ${pounds(g.autopilot.spentPence)} of ${pounds(g.autopilot.capPence)}`,
    ].join("\n"),
    ...(g.next.length
      ? [
          [
            "Mandirs to approach next",
            ...g.next.map(
              (x) =>
                `- ${x.name}, ${x.town}: ${x.upcoming} upcoming ${x.upcoming === 1 ? "event" : "events"}, ${n(x.views)} views`,
            ),
          ].join("\n"),
        ]
      : []),
    `${site}/ops/growth`,
  ].join("\n\n");
}
