// Repeating events, kept to the patterns mandirs actually use: weekly,
// fortnightly, "the first / second / … / last Saturday of the month",
// every day (a daily aarti, or a festival's run of nights like Navratri),
// and on some days of the week (an evening aarti Monday to Saturday).
// Stored as a small iCalendar RRULE in events.recurrence, with each actual
// date written to event_occurrences so pages can query by date.

export type Repeat =
  | { kind: "daily" }
  | { kind: "weekly"; interval: 1 | 2 }
  | { kind: "monthly"; week: 1 | 2 | 3 | 4 | -1 } // -1 = last
  // Some days of each week: 0 is Sunday … 6 is Saturday.
  | { kind: "days"; days: number[] };

import type { SharedKey } from "@/lib/i18n/shared-messages";
import { pageLocale, sharedT } from "@/lib/i18n/locale";

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const ORDINALS: Record<string, string> = {
  "1": "First",
  "2": "Second",
  "3": "Third",
  "4": "Fourth",
  "-1": "Last",
};

const dateOnly = (value: string) => new Date(`${value}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

// Which week of its month a date falls in (1–5), and whether it's the last.
export function weekOfMonth(date: string): { week: number; last: boolean } {
  const d = dateOnly(date);
  const week = Math.floor((d.getUTCDate() - 1) / 7) + 1;
  const last = addDays(d, 7).getUTCMonth() !== d.getUTCMonth();
  return { week, last };
}

export function toRule(
  repeat: Repeat,
  firstDate: string,
  until: string,
): string {
  const day = DAYS[dateOnly(firstDate).getUTCDay()];
  const end = until.replaceAll("-", "");
  if (repeat.kind === "daily") return `RRULE:FREQ=DAILY;UNTIL=${end}`;
  if (repeat.kind === "weekly") {
    return `RRULE:FREQ=WEEKLY;INTERVAL=${repeat.interval};BYDAY=${day};UNTIL=${end}`;
  }
  if (repeat.kind === "days") {
    const byday = mondayFirst(repeat.days)
      .map((d) => DAYS[d])
      .join(",");
    return `RRULE:FREQ=WEEKLY;BYDAY=${byday};UNTIL=${end}`;
  }
  return `RRULE:FREQ=MONTHLY;BYDAY=${repeat.week}${day};UNTIL=${end}`;
}

type Parsed = {
  repeat: Repeat;
  weekday: number;
  until: string;
};

export function parseRule(rule: string): Parsed | null {
  const parts = Object.fromEntries(
    rule
      .replace(/^RRULE:/, "")
      .split(";")
      .map((p) => p.split("=") as [string, string]),
  );
  const untilMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(parts.UNTIL ?? "");
  if (!untilMatch) return null;
  const until = `${untilMatch[1]}-${untilMatch[2]}-${untilMatch[3]}`;
  if (parts.FREQ === "DAILY") {
    return { repeat: { kind: "daily" }, weekday: -1, until };
  }
  // Some days of the week: BYDAY=MO,TU,WE.
  if (parts.FREQ === "WEEKLY" && (parts.BYDAY ?? "").includes(",")) {
    if ((parts.INTERVAL ?? "1") !== "1") return null;
    const days = parts.BYDAY.split(",").map((d) =>
      DAYS.indexOf(d as (typeof DAYS)[number]),
    );
    if (days.some((d) => d < 0) || new Set(days).size !== days.length) {
      return null;
    }
    return { repeat: { kind: "days", days }, weekday: -1, until };
  }
  const byday = /^(-1|[1-4])?(SU|MO|TU|WE|TH|FR|SA)$/.exec(parts.BYDAY ?? "");
  if (!byday) return null;
  const weekday = DAYS.indexOf(byday[2] as (typeof DAYS)[number]);
  if (parts.FREQ === "WEEKLY") {
    const interval = Number(parts.INTERVAL ?? "1");
    if (interval !== 1 && interval !== 2) return null;
    return { repeat: { kind: "weekly", interval }, weekday, until };
  }
  if (parts.FREQ === "MONTHLY" && byday[1]) {
    const week = Number(byday[1]) as 1 | 2 | 3 | 4 | -1;
    return { repeat: { kind: "monthly", week }, weekday, until };
  }
  return null;
}

// "Sat 10 Oct 2026", for the end of a festival's run: with the year, since
// a page can't know how far off "Wed 1 Dec" is, and nor can its reader.
function untilDay(until: string): string {
  const locale = pageLocale();
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : `${locale}-IN`, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(dateOnly(until))
    .replace(",", "");
}

// "Every Saturday", "Every other Sunday", "First Saturday of the month",
// "Every day until Sat 10 Oct 2026". A mandir's daily aarti (origin
// "aarti") goes on: its last date is only how far ahead Toran has put it,
// so it's "Every day".
export function describeRule(
  rule: string,
  origin?: string | null,
): string | null {
  const parsed = parseRule(rule);
  if (!parsed) return null;
  if (parsed.repeat.kind === "daily" && origin === "aarti") {
    return sharedT()("repeat.everyDay");
  }
  if (parsed.repeat.kind === "daily") {
    const until = untilDay(parsed.until);
    return pageLocale() !== "en"
      ? sharedT()("repeat.daily", { until })
      : `Every day until ${until}`;
  }
  if (parsed.repeat.kind === "days") {
    return pageLocale() !== "en"
      ? sharedT()("repeat.weekly", {
          day: mondayFirst(parsed.repeat.days)
            .map((d) => sharedT()(`repeat.day.${d}` as SharedKey))
            .join(", "),
        })
      : `Every ${daysInWords(parsed.repeat.days)}`;
  }
  if (pageLocale() !== "en") {
    // Gujarati or Hindi wording, from the translations (lib/i18n).
    const t = sharedT();
    const day = t(`repeat.day.${parsed.weekday}` as SharedKey);
    if (parsed.repeat.kind === "weekly") {
      return t(
        parsed.repeat.interval === 1 ? "repeat.weekly" : "repeat.fortnightly",
        { day },
      );
    }
    return t("repeat.monthly", {
      day,
      ordinal: t(`repeat.ordinal.${parsed.repeat.week}` as SharedKey),
    });
  }
  const day = DAY_NAMES[parsed.weekday];
  if (parsed.repeat.kind === "weekly") {
    return parsed.repeat.interval === 1 ? `Every ${day}` : `Every other ${day}`;
  }
  return `${ORDINALS[String(parsed.repeat.week)]} ${day} of the month`;
}

// Days of the week from Monday, as a week reads on a mandir's notice.
export function mondayFirst(days: readonly number[]): number[] {
  return [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
}

// "Monday to Saturday", "Saturday and Sunday", "Monday, Wednesday and
// Friday": three or more days in a row read as a run.
export function daysInWords(days: readonly number[]): string {
  const sorted = mondayFirst(days);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (
      j + 1 < sorted.length &&
      (sorted[j + 1] + 6) % 7 === ((sorted[j] + 6) % 7) + 1
    ) {
      j++;
    }
    if (j - i >= 2) {
      parts.push(`${DAY_NAMES[sorted[i]]} to ${DAY_NAMES[sorted[j]]}`);
    } else {
      for (let k = i; k <= j; k++) parts.push(DAY_NAMES[sorted[k]]);
    }
    i = j + 1;
  }
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
    : parts[0];
}

// Every date (YYYY-MM-DD) the event happens, from the first date to the
// "until" date inclusive. At most MAX_DATES, as a safety limit.
// A year of days (a daily aarti), and a little more.
const MAX_DATES = 370;

export function occurrenceDates(rule: string, firstDate: string): string[] {
  const parsed = parseRule(rule);
  if (!parsed) return [firstDate];
  const out: string[] = [];
  const until = dateOnly(parsed.until);
  if (parsed.repeat.kind === "days") {
    const on = new Set(parsed.repeat.days);
    for (
      let d = dateOnly(firstDate);
      d <= until && out.length < MAX_DATES;
      d = addDays(d, 1)
    ) {
      if (on.has(d.getUTCDay())) out.push(iso(d));
    }
    return out;
  }
  if (parsed.repeat.kind === "daily" || parsed.repeat.kind === "weekly") {
    const step =
      parsed.repeat.kind === "daily" ? 1 : 7 * parsed.repeat.interval;
    for (
      let d = dateOnly(firstDate);
      d <= until && out.length < MAX_DATES;
      d = addDays(d, step)
    ) {
      out.push(iso(d));
    }
    return out;
  }
  const { week } = parsed.repeat;
  const first = dateOnly(firstDate);
  for (let m = 0; out.length < MAX_DATES; m++) {
    const monthStart = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + m, 1),
    );
    if (monthStart > until) break;
    let d: Date;
    if (week === -1) {
      const monthEnd = new Date(
        Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
      );
      d = addDays(monthEnd, -((monthEnd.getUTCDay() - parsed.weekday + 7) % 7));
    } else {
      const offset = (parsed.weekday - monthStart.getUTCDay() + 7) % 7;
      d = addDays(monthStart, offset + 7 * (week - 1));
      if (d.getUTCMonth() !== monthStart.getUTCMonth()) continue;
    }
    if (d >= first && d <= until) out.push(iso(d));
  }
  return out;
}
