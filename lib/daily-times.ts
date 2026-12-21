import Anthropic from "@anthropic-ai/sdk";
import { aiFault, type AiFault } from "@/lib/ai-fault";
import {
  AARTI_NAME_MAX,
  isClock,
  MAX_AARTIS,
  readAartis,
  readSessions,
  SESSIONS_PER_DAY,
  WEEKDAYS,
  type Aarti,
  type Session,
  type Weekday,
} from "@/lib/opening-hours";
import { withoutContacts } from "@/lib/page-text";
import type { Usage } from "@/lib/poster-reader";
import { plainText } from "@/lib/website-events";

// A mandir's daily times from its own website (decision 0040): when it's
// open for darshan, and its daily aartis and poojas. Most mandir websites
// give them, often in the footer or on a "Timings" page, and families look
// for them most. Toran reads them with AI and puts them on the mandir's
// page by itself, where they also become daily events in What's on
// (lib/aarti-events.ts), unless a person has given the times already.
// Only the parts of a page around words like "aarti" and "darshan" are
// sent, without contact details (decision 0006); every time kept must be
// written on the page. The pure rules here are tested without the AI.

// Words that say a page gives a mandir's regular times.
const TIMES_WORDS =
  /\b(?:a?arti|aarthi|darshana?m?|poojas?|pujas?|abhishek\w*|timings?|opening (?:hours|times)|open(?:s|ing)? (?:daily|every|from|at)|temple hours|mangala?|shringar|rajbhog|sandhya|shayan|suprabhatam|bhog)\b/gi;

// Links that look like they lead to a mandir's times; the first kind
// before the second.
const TIMES_LINK = /timing|darshan|a?arti|opening|hours|pooja|puja|schedule/i;
const MAYBE_TIMES_LINK = /visit|daily|worship|services|about|contact/i;

// Pages read for times besides the home page, and how much of their words
// are sent at most.
export const TIMES_PAGES = 2;
export const MAX_TIMES_CHARS = 6000;

// Links on a page that look like they lead to the mandir's times (on its
// own website), best first.
export function timesLinks(html: string, pageUrl: string): string[] {
  const here = new URL(pageUrl);
  const strong: string[] = [];
  const weak: string[] = [];
  for (const [, attrs, text] of html.matchAll(
    /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi,
  )) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    if (!href) continue;
    let url: URL;
    try {
      url = new URL(href.replace(/&amp;/g, "&"), here);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (url.host !== here.host) continue;
    url.hash = "";
    if (url.pathname === here.pathname) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|docx?)$/i.test(url.pathname)) continue;
    const label = `${url.pathname} ${plainText(text)}`;
    const address = url.toString();
    if (TIMES_LINK.test(label)) strong.push(address);
    else if (MAYBE_TIMES_LINK.test(label)) weak.push(address);
  }
  return [...new Set([...strong, ...weak])].slice(0, TIMES_PAGES);
}

// The words of a page that could give its times: all of it but menus and
// what isn't words (footers stay: times are often there), without
// contact details.
export function timesText(html: string): string {
  const body = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html)?.[1] ?? html;
  return withoutContacts(
    plainText(
      body.replace(
        /<(nav|noscript|svg|template|select)\b[\s\S]*?<\/\1\s*>/gi,
        " ",
      ),
    ),
  );
}

// Just the parts of a page's words around talk of aartis, darshan and
// opening times, joined: what's worth sending to be read.
export function timesExcerpt(text: string): string {
  const windows: [number, number][] = [];
  for (const match of text.matchAll(TIMES_WORDS)) {
    const at = match.index ?? 0;
    const from = Math.max(0, at - 300);
    const to = Math.min(text.length, at + 700);
    const last = windows[windows.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else windows.push([from, to]);
  }
  return windows
    .map(([from, to]) => text.slice(from, to).trim())
    .join(" … ")
    .slice(0, MAX_TIMES_CHARS);
}

const HM = (h: number, m: number) =>
  `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

// Every time of day written in some words, as "HH:MM": "7am", "7:30",
// "7.30 pm", "19:30", "12 noon", and the first of "7–8pm". A time with
// no am or pm could be either, so both are kept. Only used to check that
// a time read is written on the page, so erring wide is safe.
export function clocksIn(text: string): Set<string> {
  const found = new Set<string>();
  const add = (h: number, m: number, meridiem: string) => {
    if (m > 59) return;
    const mer = meridiem.toLowerCase().replace(/[.\s]/g, "");
    if (mer === "am") {
      if (h >= 1 && h <= 12) found.add(HM(h % 12, m));
    } else if (mer === "pm") {
      if (h >= 1 && h <= 12) found.add(HM((h % 12) + 12, m));
    } else if (mer === "noon" || mer === "midday") {
      if (h === 12) found.add(HM(12, m));
    } else if (h <= 23) {
      found.add(HM(h, m));
      if (h >= 1 && h < 12) found.add(HM(h + 12, m));
    }
  };
  const MERIDIEM = String.raw`(a\.?\s?m\.?|p\.?\s?m\.?|noon|midday)`;
  // A time with minutes, or with am or pm.
  for (const [, h, m, mer] of text.matchAll(
    new RegExp(
      String.raw`(?<![\d£$.:])(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\s*${MERIDIEM}?(?![\d])`,
      "gi",
    ),
  )) {
    if (m === undefined && mer === undefined) continue;
    add(Number(h), Number(m ?? 0), mer ?? "");
  }
  // "7–8pm", "9 to 12.30 pm": the first of a range, which may be on
  // either side of midday.
  for (const [, h, m] of text.matchAll(
    new RegExp(
      String.raw`(?<![\d£$.:])(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|—|to)\s*\d{1,2}(?:[:.]\d{2})?\s*${MERIDIEM}`,
      "gi",
    ),
  )) {
    add(Number(h), Number(m ?? 0), "");
  }
  if (/\b(?:noon|midday)\b/i.test(text)) found.add("12:00");
  return found;
}

// Whether some words give a mandir's regular times: they talk about
// aartis, darshan or opening times, and write at least two times of day.
export function mentionsDailyTimes(text: string): boolean {
  return (
    new RegExp(TIMES_WORDS.source, "i").test(text) && clocksIn(text).size >= 2
  );
}

// What the AI read: open for darshan on these days at these times, and
// these aartis and poojas.
export type ReadTimes = {
  forThisMandir: boolean;
  opening: { days: number[]; opens: string; closes: string }[];
  aartis: { name: string; days: number[]; time: string }[];
};

export type DailyTimes = { sessions: Session[]; aartis: Aarti[] };

const minutes = (clock: string) =>
  Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

const weekdays = (days: readonly number[]): Weekday[] =>
  [
    ...new Set(
      days.filter((d): d is Weekday => WEEKDAYS.includes(d as Weekday)),
    ),
  ].sort();

// What the AI read, made safe to put on a mandir's page by itself: only
// times written in the words it read, opening before closing, at most two
// sessions a day that don't overlap, at most six aartis, names that fit.
// Anything else is left out, and counted.
export function cleanTimes(
  read: ReadTimes,
  words: string,
): DailyTimes & { left: number } {
  if (!read.forThisMandir) return { sessions: [], aartis: [], left: 0 };
  const written = clocksIn(words);
  const onPage = (clock: string) => isClock(clock) && written.has(clock);
  let left = 0;

  const byDay = new Map<Weekday, Session[]>();
  for (const o of read.opening) {
    const days = weekdays(o.days);
    if (
      !days.length ||
      !onPage(o.opens) ||
      !onPage(o.closes) ||
      minutes(o.closes) <= minutes(o.opens)
    ) {
      left++;
      continue;
    }
    for (const day of days) {
      byDay.set(day, [
        ...(byDay.get(day) ?? []),
        { day, opens: o.opens, closes: o.closes },
      ]);
    }
  }
  const sessions: Session[] = [];
  for (const day of WEEKDAYS) {
    const kept: Session[] = [];
    for (const s of (byDay.get(day) ?? []).sort(
      (a, b) => minutes(a.opens) - minutes(b.opens),
    )) {
      const last = kept[kept.length - 1];
      if (kept.length >= SESSIONS_PER_DAY) break;
      if (last && minutes(s.opens) < minutes(last.closes)) continue;
      kept.push(s);
    }
    sessions.push(...kept);
  }

  const seen = new Set<string>();
  const aartis: Aarti[] = [];
  for (const a of read.aartis) {
    const days = weekdays(a.days);
    const name = shortName(a.name);
    if (!days.length || !name || !onPage(a.time) || !namedOn(name, words)) {
      left++;
      continue;
    }
    const key = `${name}|${a.time}|${days.join("")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    aartis.push(
      days.length === 7 ? { name, time: a.time } : { name, time: a.time, days },
    );
  }
  aartis.sort(
    (a, b) =>
      minutes(a.time) - minutes(b.time) ||
      (a.days?.join("") ?? "1234567").localeCompare(
        b.days?.join("") ?? "1234567",
      ),
  );
  left += Math.max(0, aartis.length - MAX_AARTIS);
  return { sessions, aartis: aartis.slice(0, MAX_AARTIS), left };
}

// Whether an aarti's name is the page's own: one of its words (of four
// letters or more) is written there, so a name can't be made up.
function namedOn(name: string, words: string): boolean {
  const page = words.toLowerCase();
  return name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .some((word) => word.length >= 4 && page.includes(word));
}

// An aarti's name, tidied and short enough to keep: cut at a word if it's
// too long.
function shortName(name: string): string {
  const tidy = name.replace(/\s+/g, " ").trim();
  if (tidy.length <= AARTI_NAME_MAX) return tidy;
  const cut = tidy.slice(0, AARTI_NAME_MAX + 1);
  return cut.slice(0, cut.lastIndexOf(" ")).trim() || "";
}

// Whether Toran may put times it read on a mandir's page: when the page
// shows none (nothing kept, or empty lists), or when the ones there are
// Toran's own from the website. A person's times are never changed, and
// times a person took off aren't put back.
export function mayFillTimes(mandir: {
  times_from: string | null;
  opening_hours: unknown;
  aarti_times: unknown;
}): boolean {
  // A person took them all off: they stay off (decision 0041).
  if (mandir.times_from === "declined") return false;
  return (
    mandir.times_from === "website" ||
    (!readSessions(mandir.opening_hours).length &&
      !readAartis(mandir.aarti_times).length)
  );
}

// ---- Reading with AI ---------------------------------------------------------

const SCHEMA = {
  type: "object",
  properties: {
    for_this_mandir: { type: "boolean" },
    opening: {
      type: "array",
      items: {
        type: "object",
        properties: {
          days: { type: "array", items: { type: "integer" } },
          opens: { type: "string" },
          closes: { type: "string" },
        },
        required: ["days", "opens", "closes"],
        additionalProperties: false,
      },
    },
    aartis: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          days: { type: "array", items: { type: "integer" } },
          time: { type: "string" },
        },
        required: ["name", "days", "time"],
        additionalProperties: false,
      },
    },
  },
  required: ["for_this_mandir", "opening", "aartis"],
  additionalProperties: false,
} as const;

function instructions(mandir: string): string {
  return [
    `You read the words of a Hindu mandir's own website to find its regular times, for its page on Toran, a UK directory of mandirs. The mandir is ${mandir}.`,
    "Give:",
    "- opening: when the mandir is open for darshan, as sessions. days are numbers, 1 for Monday to 7 for Sunday (all seven when it's every day). opens and closes are 24-hour HH:MM UK times. A mandir that closes in the afternoon has two sessions on those days.",
    '- aartis: each aarti or pooja held at the same time every week on the days given, named as the website names it (for example "Mangla aarti", "Abhishekam"), with its time as 24-hour HH:MM and its days as above.',
    "Only regular times that repeat every week. Leave out anything for a particular date or festival, events, classes, satsangs, office or phone hours, kitchen, shop or library hours, and times for another mandir or centre.",
    "If the words cover several mandirs or centres and you can't tell which times are this mandir's, set for_this_mandir to false and give empty lists. If there are no regular times, give empty lists.",
    "Never guess a time: only give times written in the words, turning am and pm into 24-hour.",
  ].join("\n");
}

export type TimesResult = (
  | { ok: true; times: ReadTimes }
  // Why it failed, when the AI couldn't be asked (lib/ai-fault.ts).
  | { ok: false; error: "refused" | "failed"; fault?: AiFault }
) & { usage?: Usage };

export async function readDailyTimes(
  words: string,
  context: { mandir: string; url: string; model: string },
  client: Pick<Anthropic, "messages"> = new Anthropic(),
): Promise<TimesResult> {
  let response: Anthropic.Message;
  try {
    response = await client.messages.create({
      model: context.model,
      max_tokens: 4000,
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: SCHEMA },
      },
      system: instructions(context.mandir),
      messages: [
        {
          role: "user",
          content: `These are words from the mandir's own website (${context.url}):\n\n${words}`,
        },
      ],
    });
  } catch (error) {
    console.error("Reading a mandir's daily times failed", error);
    return { ok: false, error: "failed", fault: aiFault(error) };
  }
  const usage: Usage | undefined = response.usage && {
    model: response.model,
    input_tokens:
      response.usage.input_tokens +
      (response.usage.cache_creation_input_tokens ?? 0) +
      (response.usage.cache_read_input_tokens ?? 0),
    output_tokens: response.usage.output_tokens,
  };
  const used = usage ? { usage } : {};
  if (response.stop_reason === "refusal") {
    return { ok: false, error: "refused", ...used };
  }
  const answer = response.content.find((block) => block.type === "text");
  if (!answer || answer.type !== "text") {
    return { ok: false, error: "failed", ...used };
  }
  try {
    return { ok: true, times: parseTimes(JSON.parse(answer.text)), ...used };
  } catch {
    return { ok: false, error: "failed", ...used };
  }
}

// The AI's answer, as ReadTimes, whatever shape it came in.
export function parseTimes(value: unknown): ReadTimes {
  const v = (value ?? {}) as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? x : []);
  const days = (x: unknown) =>
    list(x).filter((d): d is number => Number.isInteger(d));
  const text = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  return {
    forThisMandir: v.for_this_mandir === true,
    opening: list(v.opening).map((o) => ({
      days: days(o?.days),
      opens: text(o?.opens),
      closes: text(o?.closes),
    })),
    aartis: list(v.aartis).map((a) => ({
      name: text(a?.name),
      days: days(a?.days),
      time: text(a?.time),
    })),
  };
}
