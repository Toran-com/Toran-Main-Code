// Reads events a mandir's own website already publishes in machine-readable
// forms: schema.org event data in the page (JSON-LD or microdata), the
// older hCalendar and h-event microformats, iCalendar (.ics) feeds, Google
// Calendars embedded in the page, the event list of WordPress's The
// Events Calendar plugin, the events feed some sites built as web
// apps load their events from (/api/events), and the events Wix sites
// send inside their pages. Patrikas and posters (PDFs and pictures) are
// found but not read: they're listed for a person to type up. No guessing
// events from page text; that would need AI. Whatever it reads is
// cleaned into plain text a family can read, then checked by a person in
// the poster queue. Pure functions, so the rules are tested without
// fetching anything.

import { type EventKind, guessKind } from "@/lib/event-kinds";
import { londonDate, londonTime } from "@/lib/format";
import {
  nextDateOf,
  repeatFromIcs,
  type SourceRepeat,
} from "@/lib/website-repeat";

export type FoundEvent = {
  title: string;
  date: string; // YYYY-MM-DD in London
  time: string; // HH:MM in London, or "" for all day
  summary: string;
  link: string;
  kind: EventKind;
  // The website's own id for the event (a calendar's UID, an events
  // plugin's id, a page's address), so a later read can tell it's the
  // same event even if its name or date changed (lib/website-sync.ts).
  key?: string;
  // When it ends ("21:00"), on the same day; where it's held, as the site
  // wrote it; what it costs; where to book.
  endTime?: string;
  location?: string;
  cost?: string;
  ticketsUrl?: string;
  // A repeating event (a weekly aarti in a calendar): how it repeats, from
  // its next date ("date" above), and the dates it skips.
  repeat?: SourceRepeat;
  // One event a website lists date by date (every Sunday's love feast as
  // its own listing): the ids of those listings (lib/website-series.ts).
  members?: string[];
  // When the website says it last changed the event (an ISO time), if it
  // says: how soon a change there reached Toran (decision 0034).
  modifiedAt?: string;
};

// ---- Cleaning text -----------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  pound: "£",
  copy: "©",
  bull: "•",
  middot: "·",
};

const ENTITY = /&(#\d+|#x[0-9a-f]+|[a-z]+);/gi;

function decodeEntities(text: string): string {
  return text.replace(ENTITY, (whole, name: string) => {
    const lower = name.toLowerCase();
    if (lower in ENTITIES) return ENTITIES[lower];
    try {
      if (lower.startsWith("#x")) {
        return String.fromCodePoint(parseInt(lower.slice(2), 16));
      }
      if (lower.startsWith("#")) {
        return String.fromCodePoint(Number(lower.slice(1)));
      }
    } catch {
      // An impossible code point: leave it as it was.
    }
    return whole;
  });
}

// Plain text from whatever a website put in an event's name or
// description: HTML (even HTML that was encoded twice, so "&lt;p&gt;"
// shows up as tags), escape sequences like "\n" left in by a plugin,
// WordPress shortcodes and "Read more" links. Spaces tidied.
export function plainText(html: string): string {
  let text = html.replace(/\\[nrt]/g, " ").replace(/\\\//g, "/");
  for (let i = 0; i < 2 && /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(text); i++) {
    text = decodeEntities(text);
  }
  text = text
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[a-z][^>]*>/gi, " ");
  text = decodeEntities(text)
    // Shortcodes from page builders: [vc_row], [/et_pb_text], [caption …].
    .replace(
      /\[\/?(?:[a-z]+_[a-z0-9_]*|caption|gallery|embed)(?:\s[^\]]*)?\]/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  return text
    .replace(/\s*\[(?:…|\.\.\.)\]$/, "…")
    .replace(
      /\s*(?:read more|continue reading|find out more|learn more|more info)\s*[»→›.…]*$/i,
      "",
    )
    .trim();
}

const SMALL_WORDS = new Set([
  "a",
  "an",
  "and",
  "at",
  "by",
  "for",
  "in",
  "of",
  "on",
  "the",
  "to",
  "with",
]);

// Names written in capitals ("DIWALI MELA") in title case instead.
function tidyTitle(title: string): string {
  const letters = title.replace(/[^a-z]/gi, "");
  if (letters.length < 5 || letters !== letters.toUpperCase()) return title;
  return title
    .toLowerCase()
    .replace(/[a-z][a-z']*/g, (word, at: number) =>
      at > 0 && SMALL_WORDS.has(word)
        ? word
        : word[0].toUpperCase() + word.slice(1),
    );
}

// At most `max` characters: whole sentences if one ends late enough,
// otherwise cut at a word.
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const sentence = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? "),
  );
  if (sentence > max * 0.6) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(" ");
  const kept = (space > max / 2 ? cut.slice(0, space) : cut)
    .trimEnd()
    .replace(/[,;:–-]$/, "");
  return `${kept}…`;
}

// The first time of day written in some text: "11:30am", "6.30 pm",
// "7pm", "18:30". "HH:MM", or null.
export function timeIn(text: string): string | null {
  const twelve =
    /\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i.exec(
      text,
    );
  if (twelve) {
    let hour = Number(twelve[1]) % 12;
    if (/^p/i.test(twelve[3])) hour += 12;
    const time = `${String(hour).padStart(2, "0")}:${twelve[2] ?? "00"}`;
    return time === "00:00" ? null : time;
  }
  const day = /\b([01]\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (day && `${day[1]}:${day[2]}` !== "00:00") return `${day[1]}:${day[2]}`;
  return null;
}

type RawEvent = {
  title: string;
  date: string;
  time: string;
  summary: string;
  link: string;
  key?: string;
  endTime?: string;
  location?: string;
  cost?: string;
  ticketsUrl?: string;
  repeat?: SourceRepeat;
  modifiedAt?: string;
  // An event over several whole days (a month-long book marathon, three
  // days of a festival): its last day.
  lastDate?: string;
};

// A time a website gives for when it changed an event, as an ISO time:
// "20261111T155642Z" (a calendar), "2026-11-11 15:56:42" (the Events
// Calendar plugin, in UTC), "2026-11-11T15:56:42+00:00" (JSON-LD).
export function changedTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  const ics = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(v);
  const iso = ics
    ? `${ics[1]}-${ics[2]}-${ics[3]}T${ics[4]}:${ics[5]}:${ics[6]}Z`
    : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)
      ? `${v.replace(" ", "T")}Z`
      : v;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) return undefined;
  const at = Date.parse(iso);
  return Number.isNaN(at) ? undefined : new Date(at).toISOString();
}

// The last day of an event over whole days: "2026-11-27" to "2026-12-24",
// or midnight to 23:59 (or to the next midnight) days later.
function lastWholeDay(
  start: { date: string; time: string },
  end: { date: string; time: string } | null,
): string | undefined {
  if (!end || end.date <= start.date) return undefined;
  if (start.time && start.time !== "00:00") return undefined;
  if (!end.time || end.time >= "23:59") return end.date;
  if (end.time === "00:00") return dayBefore(end.date);
  return undefined;
}

const dayBefore = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);

// An end time on the start's own day, after the start; otherwise none.
function endOn(
  start: { date: string; time: string },
  end: { date: string; time: string } | null,
): string {
  if (!end || !start.time || !end.time || end.date !== start.date) return "";
  return end.time > start.time ? end.time : "";
}

// Text trimmed to a length, or nothing.
function clip(value: string | undefined, max: number): string | undefined {
  const t = plainText(value ?? "").trim();
  return t ? t.slice(0, max) : undefined;
}

// A found event made ready for the queue: clean name and description, a
// time (websites often give midnight when they mean "no time", with the
// real time only in the description), and a guess at its kind.
function finish(raw: RawEvent): FoundEvent | null {
  const title = shorten(tidyTitle(plainText(raw.title)), 120);
  if (title.length < 2) return null;
  let summary = plainText(raw.summary);
  if (summary.toLowerCase() === title.toLowerCase()) summary = "";
  summary = shorten(summary, 280);
  const time =
    raw.time && raw.time !== "00:00"
      ? raw.time
      : (timeIn(`${title} ${summary}`) ?? "");
  const event: FoundEvent = {
    title,
    date: raw.date,
    time,
    summary,
    link: raw.link,
    // The name says more than the description.
    kind: guessKind(title) === "other" ? guessKind(summary) : guessKind(title),
  };
  if (raw.key) event.key = raw.key.slice(0, 300);
  // An end only with a real start time, and not a site's "23:59" for the
  // end of the day.
  if (
    raw.endTime &&
    raw.time &&
    raw.time !== "00:00" &&
    raw.endTime < "23:59" &&
    raw.endTime > time
  ) {
    event.endTime = raw.endTime;
  }
  const location = clip(raw.location, 160);
  if (location) event.location = location;
  const cost = clip(raw.cost, 80);
  if (cost) event.cost = cost;
  if (raw.ticketsUrl && /^https?:\/\/\S+$/.test(raw.ticketsUrl)) {
    event.ticketsUrl = raw.ticketsUrl.slice(0, 300);
  }
  if (raw.repeat) event.repeat = raw.repeat;
  // Every day from the first to the last (Toran's "every day until").
  else if (
    raw.lastDate &&
    raw.lastDate > raw.date &&
    (!raw.time || raw.time === "00:00")
  ) {
    event.repeat = {
      choice: "daily",
      first: raw.date,
      until: raw.lastDate,
      skipped: [],
      source: `span|${raw.date}|${raw.lastDate}`,
    };
  }
  if (raw.modifiedAt) event.modifiedAt = raw.modifiedAt;
  return event;
}

function absolute(href: string, base: string): string | null {
  try {
    const url = new URL(href, base);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

// ---- Dates -------------------------------------------------------------------

// A start written as a date ("2026-11-08"), a time with an offset
// ("2026-11-08T18:30:00+00:00") or a local time with none (taken as
// London, where these mandirs are).
export function parseStart(
  value: string,
): { date: string; time: string } | null {
  const v = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (dateOnly) return { date: v, time: "" };
  const local =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(v);
  if (local) return { date: local[1], time: `${local[2]}:${local[3]}` };
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) return null;
  const at = new Date(v);
  if (Number.isNaN(at.getTime())) return null;
  return { date: londonDate(at), time: londonTime(at) };
}

// ---- schema.org events in JSON-LD -------------------------------------------

function isEventType(type: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some(
    (t) => typeof t === "string" && /(Event|Festival)$/.test(t),
  );
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return text(value[0]);
  if (value && typeof value === "object" && "rendered" in value) {
    // WordPress's REST API: { rendered: "<p>…</p>" }.
    return text((value as { rendered: unknown }).rendered);
  }
  return "";
}

function linkOf(value: unknown, base: string): string {
  if (typeof value === "string") return absolute(value, base) ?? "";
  if (value && typeof value === "object" && "url" in value) {
    return linkOf((value as { url: unknown }).url, base);
  }
  return "";
}

// Where a schema.org event is held: a place's name (and address), or text.
function placeOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return placeOf(value[0]);
  if (!value || typeof value !== "object") return "";
  const place = value as Record<string, unknown>;
  if (place["@type"] === "VirtualLocation") return "Online";
  const name = text(place.name);
  const address = place.address;
  const street =
    typeof address === "string"
      ? address
      : address && typeof address === "object"
        ? [
            text((address as Record<string, unknown>).streetAddress),
            text((address as Record<string, unknown>).addressLocality),
            text((address as Record<string, unknown>).postalCode),
          ]
            .filter(Boolean)
            .join(", ")
        : "";
  return [name, street].filter(Boolean).join(", ");
}

// What a schema.org event costs and where to book: "£10", "Free".
function offerOf(
  value: unknown,
  base: string,
): { cost?: string; ticketsUrl?: string } {
  const offer = Array.isArray(value) ? value[0] : value;
  if (!offer || typeof offer !== "object") return {};
  const o = offer as Record<string, unknown>;
  const price = typeof o.price === "number" ? String(o.price) : text(o.price);
  const currency = text(o.priceCurrency);
  const cost =
    price === "0" || price === "0.00"
      ? "Free"
      : price
        ? `${currency === "GBP" || !currency ? "£" : `${currency} `}${price}`
        : undefined;
  const url = linkOf(o.url, base);
  return { cost, ticketsUrl: url || undefined };
}

// Every schema.org event in the page's JSON-LD blocks, wherever it sits
// (top level, in a list, in "@graph", or under an organisation's "event").
export function eventsFromJsonLd(html: string, pageUrl: string): FoundEvent[] {
  const found: FoundEvent[] = [];
  const blocks = html.matchAll(
    /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  );
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (isEventType(obj["@type"])) {
      const start =
        typeof obj.startDate === "string" ? parseStart(obj.startDate) : null;
      const end =
        typeof obj.endDate === "string" ? parseStart(obj.endDate) : null;
      const link = linkOf(obj.url, pageUrl) || pageUrl;
      const id = typeof obj["@id"] === "string" ? obj["@id"] : "";
      const event = start
        ? finish({
            title: text(obj.name),
            ...start,
            summary: text(obj.description),
            link,
            key: id || (link !== pageUrl ? link : undefined),
            endTime: endOn(start, end),
            location: placeOf(obj.location),
            ...offerOf(obj.offers, pageUrl),
            modifiedAt: changedTime(obj.dateModified),
            lastDate: lastWholeDay(start, end),
          })
        : null;
      if (event) found.push(event);
    }
    for (const key of [
      "@graph",
      "event",
      "events",
      "subEvent",
      "itemListElement",
      "item",
    ]) {
      if (key in obj) visit(obj[key], depth + 1);
    }
  };
  for (const [, body] of blocks) {
    try {
      // Some plugins leave raw line breaks inside strings, which JSON
      // forbids; outside strings they're only spacing.
      visit(JSON.parse(body.trim().replace(/[\u0000-\u001f]+/g, " ")), 0);
    } catch {
      // A broken block is skipped; the rest of the page may still be fine.
    }
  }
  return found;
}

// ---- schema.org events in microdata -----------------------------------------

// The tag carrying itemprop="<prop>" in a piece of HTML, and the text inside
// it.
function itemProp(
  html: string,
  prop: string,
): { attrs: string; inner: string } | null {
  const tag = new RegExp(
    `<([a-z0-9]+)\\b([^>]*\\bitemprop\\s*=\\s*["'][^"']*\\b${prop}\\b[^"']*["'][^>]*)>`,
    "i",
  ).exec(html);
  if (!tag) return null;
  const rest = html.slice(tag.index + tag[0].length);
  const close = rest.search(new RegExp(`</${tag[1]}\\s*>`, "i"));
  return { attrs: tag[2], inner: close >= 0 ? rest.slice(0, close) : "" };
}

function attr(attrs: string, name: string): string | null {
  return (
    new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(attrs)?.[1] ??
    null
  );
}

// Events marked up with itemtype="https://schema.org/Event".
export function eventsFromMicrodata(
  html: string,
  pageUrl: string,
): FoundEvent[] {
  const found: FoundEvent[] = [];
  const starts = [
    ...html.matchAll(
      /\bitemtype\s*=\s*["']https?:\/\/schema\.org\/\w*(?:Event|Festival)["']/gi,
    ),
  ].map((m) => m.index);
  starts.forEach((start, i) => {
    const chunk = html.slice(start, starts[i + 1] ?? start + 8000);
    const name = itemProp(chunk, "name");
    const when = itemProp(chunk, "startDate");
    const startValue =
      when && (attr(when.attrs, "content") ?? attr(when.attrs, "datetime"));
    const parsed = startValue ? parseStart(startValue) : null;
    if (!name || !parsed) return;
    const description = itemProp(chunk, "description");
    const url = itemProp(chunk, "url");
    const href = url
      ? (attr(url.attrs, "href") ?? attr(url.attrs, "content") ?? "")
      : "";
    const ends = itemProp(chunk, "endDate");
    const endValue =
      ends && (attr(ends.attrs, "content") ?? attr(ends.attrs, "datetime"));
    const place = itemProp(chunk, "location");
    const link = (href && absolute(href, pageUrl)) || pageUrl;
    const event = finish({
      title: attr(name.attrs, "content") ?? name.inner,
      ...parsed,
      summary: description
        ? (attr(description.attrs, "content") ?? description.inner)
        : "",
      link,
      key: link !== pageUrl ? link : undefined,
      endTime: endOn(parsed, endValue ? parseStart(endValue) : null),
      location: place ? plainText(place.inner) : undefined,
    });
    if (event) found.push(event);
  });
  return found;
}

// ---- Microformats: hCalendar and h-event ------------------------------------

// The first tag inside a piece of HTML with one of these classes, and the
// text inside it.
function classProp(
  html: string,
  names: string[],
): { attrs: string; inner: string } | null {
  for (const tag of html.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)) {
    const classes = attr(tag[2], "class")?.split(/\s+/) ?? [];
    if (!classes.some((c) => names.includes(c))) continue;
    const rest = html.slice(tag.index + tag[0].length);
    const close = rest.search(new RegExp(`</${tag[1]}\\s*>`, "i"));
    return { attrs: tag[2], inner: close >= 0 ? rest.slice(0, close) : "" };
  }
  return null;
}

// Events marked up with the older microformats many WordPress themes and
// calendar plugins still use: class="vevent" (hCalendar) or "h-event",
// with the name in "summary" or "p-name" and the start in "dtstart" or
// "dt-start" (as a datetime or title, or a "value-title" inside).
export function eventsFromMicroformats(
  html: string,
  pageUrl: string,
): FoundEvent[] {
  const found: FoundEvent[] = [];
  const starts = [
    ...html.matchAll(
      /<[a-z0-9]+\b[^>]*\bclass\s*=\s*["'](?:[^"']*\s)?(?:vevent|h-event)(?:\s[^"']*)?["'][^>]*>/gi,
    ),
  ].map((m) => m.index);
  starts.forEach((start, i) => {
    const chunk = html.slice(start, starts[i + 1] ?? start + 8000);
    const inner = chunk.slice(chunk.indexOf(">") + 1);
    const name = classProp(inner, ["summary", "p-name"]);
    const when = classProp(inner, ["dtstart", "dt-start"]);
    if (!name || !when) return;
    const valueTitle =
      /class\s*=\s*["'][^"']*\bvalue-title\b[^"']*["'][^>]*\btitle\s*=\s*["']([^"']+)["']|\btitle\s*=\s*["']([^"']+)["'][^>]*class\s*=\s*["'][^"']*\bvalue-title\b/i.exec(
        when.inner,
      );
    const startValue =
      attr(when.attrs, "datetime") ??
      attr(when.attrs, "title") ??
      attr(when.attrs, "content") ??
      valueTitle?.[1] ??
      valueTitle?.[2] ??
      plainText(when.inner);
    // hCalendar also allows the compact form, "20261112T1800".
    const compact = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(
      startValue.trim(),
    );
    const parsed = parseStart(
      compact
        ? `${compact[1]}-${compact[2]}-${compact[3]}${compact[4] ? `T${compact[4]}:${compact[5]}` : ""}`
        : startValue,
    );
    if (!parsed) return;
    const description = classProp(inner, [
      "description",
      "p-summary",
      "e-content",
      "p-description",
    ]);
    const url = classProp(inner, ["url", "u-url"]);
    const href = url ? (attr(url.attrs, "href") ?? "") : "";
    const event = finish({
      title: name.inner,
      ...parsed,
      summary: description?.inner ?? "",
      link: (href && absolute(href, pageUrl)) || pageUrl,
    });
    if (event) found.push(event);
  });
  return found;
}

// ---- WordPress: The Events Calendar's list of events ------------------------

// The address of The Events Calendar's list of upcoming events on a
// WordPress site.
export function tribeEventsUrl(origin: string, today: string): string {
  return `${origin}/wp-json/tribe/events/v1/events?per_page=50&start_date=${today}`;
}

// Its answer: { events: [{ title, description, start_date, all_day, url }] },
// with times in the site's own time zone (a UK site: London).
export function eventsFromTribeApi(json: string, base: string): FoundEvent[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  const list = (data as { events?: unknown } | null)?.events;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const e = item as Record<string, unknown>;
    const start =
      typeof e.start_date === "string" ? parseStart(e.start_date) : null;
    if (!start) return [];
    const end = typeof e.end_date === "string" ? parseStart(e.end_date) : null;
    const venue =
      e.venue && typeof e.venue === "object"
        ? text((e.venue as Record<string, unknown>).venue)
        : "";
    const time = e.all_day === true ? "" : start.time;
    const event = finish({
      title: text(e.title),
      date: start.date,
      time,
      summary: text(e.excerpt) || text(e.description),
      link: linkOf(e.url, base) || base,
      key:
        typeof e.id === "number" || typeof e.id === "string"
          ? `tribe:${e.id}`
          : undefined,
      endTime: endOn({ date: start.date, time }, end),
      location: venue,
      cost: text(e.cost) || undefined,
      ticketsUrl: linkOf(e.website, base) || undefined,
      modifiedAt: changedTime(e.modified_utc),
      lastDate: e.all_day === true && end ? end.date : undefined,
    });
    return event ? [event] : [];
  });
}

// ---- A site's own events feed -------------------------------------------------

// Some mandirs' sites, built as web apps (Next.js), write no events into
// their pages: the browser loads them afterwards from the site's own
// feed, /api/events (London Sree Ayyappan Temple's, for one). Worth
// asking for when the site is such an app with an events page.
export function hasEventsFeed(html: string): boolean {
  return (
    /\/_next\/static\//.test(html) &&
    /<a\b[^>]*\bhref\s*=\s*["']\/events\/?["']/i.test(html)
  );
}

export function eventsFeedUrl(origin: string): string {
  return `${origin}/api/events?upcoming=true&limit=200`;
}

// "Ekadasi Viratham - ஏகாதசி விரதம்" (or "/" between them): an English
// name, then the same in
// the mandir's own script. The English is the name; the other, the start
// of the description.
export function splitScripts(title: string): { name: string; other: string } {
  const m = /^(.*?[A-Za-z].*?)\s+[-–/]\s+([^\x00-\x7F][^A-Za-z]*)$/.exec(
    title.trim(),
  );
  return m ? { name: m[1], other: m[2].trim() } : { name: title, other: "" };
}

// Its answer: { events: [{ title, description, slug, start_date,
// start_time, is_all_day }] }, dates and times in the mandir's own (UK)
// time.
export function eventsFromFeed(json: string, origin: string): FoundEvent[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  const list = (data as { events?: unknown } | null)?.events;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const e = item as Record<string, unknown>;
    const date = typeof e.start_date === "string" ? e.start_date.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const startTime =
      typeof e.start_time === "string"
        ? (/^([01]\d|2[0-3]):[0-5]\d/.exec(e.start_time)?.[0] ?? "")
        : "";
    const { name, other } = splitScripts(text(e.title));
    // The description, less any line that only repeats the name.
    const described = text(e.description)
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line && line !== name && line !== text(e.title))
      .join(" ");
    const slug = typeof e.slug === "string" ? e.slug : "";
    const endTime =
      typeof e.end_time === "string"
        ? (/^([01]\d|2[0-3]):[0-5]\d/.exec(e.end_time)?.[0] ?? "")
        : "";
    const event = finish({
      title: name,
      date,
      time: e.is_all_day === true ? "" : startTime,
      key: slug ? `feed:${slug}` : undefined,
      endTime: e.is_all_day === true ? "" : endTime,
      lastDate:
        typeof e.end_date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(e.end_date.trim())
          ? e.end_date.trim()
          : undefined,
      summary: described || other,
      link: slug
        ? (absolute(`/events/${encodeURIComponent(slug)}`, origin) ?? origin)
        : origin,
    });
    return event ? [event] : [];
  });
}

// ---- Wix Events --------------------------------------------------------------

// Wix sites draw their event lists in the browser, but the page Wix sends
// already carries the events, as data for the list to start from (in a
// "wix-warmup-data" script): an events list's first page of events, or
// one event on its own page. Each has Wix's own id, a start and end (in
// UTC), a place, and how to book. Cancelled ones are left out, and ones
// with no date yet ("to be decided").
const WIX_DATA =
  /<script\b[^>]*\bid\s*=\s*["']wix-warmup-data["'][^>]*>([\s\S]*?)<\/script>/i;

// Wix's numbers for an event's state, its kind of booking and its place.
const WIX_CANCELLED = 3;
const WIX_TICKETS = 2;
const WIX_RSVP = 1;
const WIX_ONLINE = 1;

function wixCost(registration: Record<string, unknown>): string | undefined {
  if (registration.type !== WIX_TICKETS) return undefined;
  const ticketing = registration.ticketing as
    Record<string, unknown> | undefined;
  const lowest = ticketing?.lowestTicketPrice as
    Record<string, unknown> | undefined;
  const highest = ticketing?.highestTicketPrice as
    Record<string, unknown> | undefined;
  const amount = Number(text(lowest?.amount));
  if (!lowest || Number.isNaN(amount)) return undefined;
  const top = Number(text(highest?.amount));
  if (amount === 0 && !(top > 0)) return "Free";
  const shown = text(ticketing?.lowestTicketPriceFormatted);
  if (!shown) return undefined;
  return top > amount ? `From ${shown}` : shown;
}

function wixData(html: string): unknown {
  const block = WIX_DATA.exec(html)?.[1];
  if (!block) return null;
  try {
    return JSON.parse(block);
  } catch {
    return null;
  }
}

// Whether the page has a Wix events list that sent all its events (Wix
// says when there are more to load), so there's no need to look further.
export function wixListComplete(html: string): boolean {
  let complete = false;
  const visit = (node: unknown, depth: number) => {
    if (complete || depth > 14 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj.events) && obj.hasMore === false) {
      complete = true;
      return;
    }
    for (const value of Object.values(obj)) visit(value, depth + 1);
  };
  visit(wixData(html), 0);
  return complete;
}

export function eventsFromWix(html: string, pageUrl: string): FoundEvent[] {
  const data = wixData(html);
  if (!data) return [];
  const found: FoundEvent[] = [];
  const seen = new Set<string>();
  // The address of an event's own page, from the links on this page
  // (each site names that page itself: "event-details", "event-info").
  const pageOf = (slug: string) => {
    if (!slug) return pageUrl;
    const tail = `/${slug}`;
    for (const [, href] of html.matchAll(
      /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi,
    )) {
      const url = absolute(href.replace(/&amp;/g, "&"), pageUrl);
      if (url && new URL(url).pathname.replace(/\/$/, "").endsWith(tail)) {
        return url.split("#")[0];
      }
    }
    return pageUrl;
  };
  const visit = (node: unknown, depth: number) => {
    if (depth > 14 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    const scheduling = obj.scheduling as Record<string, unknown> | undefined;
    const config = scheduling?.config as Record<string, unknown> | undefined;
    if (typeof obj.title === "string" && config) {
      const id = typeof obj.id === "string" ? obj.id : "";
      if (id && seen.has(id)) return;
      if (id) seen.add(id);
      const start =
        config.scheduleTbd !== true && typeof config.startDate === "string"
          ? parseStart(config.startDate)
          : null;
      const end =
        config.endDateHidden !== true && typeof config.endDate === "string"
          ? parseStart(config.endDate)
          : null;
      if (!start || obj.status === WIX_CANCELLED) return;
      const place = (obj.location ?? {}) as Record<string, unknown>;
      const registration = (obj.registration ?? {}) as Record<string, unknown>;
      const link = pageOf(typeof obj.slug === "string" ? obj.slug : "");
      const event = finish({
        title: obj.title,
        ...start,
        summary: text(obj.description) || text(obj.about),
        link,
        key: id ? `wix:${id}` : undefined,
        endTime: endOn(start, end),
        location:
          place.type === WIX_ONLINE
            ? "Online"
            : [text(place.name), text(place.address)]
                .filter(Boolean)
                .join(", "),
        cost: wixCost(registration),
        ticketsUrl:
          (registration.type === WIX_TICKETS ||
            registration.type === WIX_RSVP) &&
          link !== pageUrl
            ? link
            : undefined,
        modifiedAt: changedTime(obj.modified),
        lastDate: lastWholeDay(start, end),
      });
      if (event) found.push(event);
      return;
    }
    for (const value of Object.values(obj)) visit(value, depth + 1);
  };
  visit(data, 0);
  return found;
}

// A Wix site lists every event's own page in one sitemap. The pages most
// likely to be coming up, at most "limit" of them, and none already
// read: those whose address ends with a date from today on (Wix names
// each date of a repeating event that way: "…-2026-12-07-19-30"), then
// the most recently changed.
export function wixEventPages(
  sitemap: string,
  today: string,
  skip: Set<string>,
  limit: number,
): string[] {
  const pages: { url: string; dated: string; changed: string }[] = [];
  for (const [, entry] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const url = /<loc>\s*([^<\s]+)\s*<\/loc>/i.exec(entry)?.[1];
    if (!url || skip.has(url.replace(/&amp;/g, "&"))) continue;
    const changed = /<lastmod>\s*([^<\s]+)/i.exec(entry)?.[1] ?? "";
    const d = /-(\d{4})-(\d{2})-(\d{2})(?:-\d{2}-\d{2})?\/?$/.exec(url);
    const dated = d ? `${d[1]}-${d[2]}-${d[3]}` : "";
    if (dated && dated < today) continue;
    pages.push({ url: url.replace(/&amp;/g, "&"), dated, changed });
  }
  pages.sort((a, b) =>
    Boolean(a.dated) !== Boolean(b.dated)
      ? a.dated
        ? -1
        : 1
      : a.dated !== b.dated
        ? a.dated.localeCompare(b.dated)
        : b.changed.localeCompare(a.changed),
  );
  return pages.slice(0, limit).map((p) => p.url);
}

// ---- iCalendar feeds ---------------------------------------------------------

// iCalendar text: long lines are folded onto the next line with a leading
// space, and commas, semicolons and new lines are escaped.
function unfold(ics: string): string[] {
  return ics
    .replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
}

function unescapeIcs(value: string): string {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\([,;\\])/g, "$1")
    .trim();
}

// DTSTART;VALUE=DATE:20261108, DTSTART:20261108T183000Z, or
// DTSTART;TZID=Europe/London:20261108T183000 (local times taken as London).
export function parseIcsStart(
  params: string,
  value: string,
): { date: string; time: string } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(
    value.trim(),
  );
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || /VALUE=DATE(?!-)/i.test(params)) return { date, time: "" };
  if (m[6]) {
    const at = new Date(`${date}T${m[4]}:${m[5]}:00Z`);
    return { date: londonDate(at), time: londonTime(at) };
  }
  return { date, time: `${m[4]}:${m[5]}` };
}

// Every event in a calendar feed. A repeating one (a weekly aarti) comes
// once, from its next date, with how it repeats and the dates it skips
// (EXDATE, and any date moved or cancelled on its own, RECURRENCE-ID);
// a date moved on its own comes as an event of its own.
export function eventsFromIcs(
  ics: string,
  feedUrl: string,
  today: string = londonDate(new Date()),
): FoundEvent[] {
  type Prop = { params: string; value: string };
  const items: Record<string, Prop[]>[] = [];
  let current: Record<string, Prop[]> | null = null;
  for (const line of unfold(ics)) {
    if (/^BEGIN:VEVENT/i.test(line)) {
      current = {};
      continue;
    }
    if (/^END:VEVENT/i.test(line)) {
      if (current) items.push(current);
      current = null;
      continue;
    }
    if (!current) continue;
    const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(line);
    if (m) {
      const name = m[1].toUpperCase();
      (current[name] ??= []).push({ params: m[2], value: m[3] });
    }
  }
  const one = (item: Record<string, Prop[]>, name: string) => item[name]?.[0];
  const dayOf = (p: Prop | undefined) =>
    p ? (parseIcsStart(p.params, p.value)?.date ?? null) : null;

  // Dates of a repeating event that are moved or cancelled on their own.
  const moved = new Map<string, string[]>();
  for (const item of items) {
    const uid = one(item, "UID")?.value;
    const day = dayOf(one(item, "RECURRENCE-ID"));
    if (uid && day) moved.set(uid, [...(moved.get(uid) ?? []), day]);
  }

  const found: FoundEvent[] = [];
  for (const item of items) {
    const summary = one(item, "SUMMARY")?.value;
    const startProp = one(item, "DTSTART");
    const start = startProp
      ? parseIcsStart(startProp.params, startProp.value)
      : null;
    if (!summary || !start) continue;
    if (/CANCELLED/i.test(one(item, "STATUS")?.value ?? "")) continue;
    const uid = one(item, "UID")?.value ?? "";
    const recurrenceDay = dayOf(one(item, "RECURRENCE-ID"));
    const endProp = one(item, "DTEND");
    const end = endProp ? parseIcsStart(endProp.params, endProp.value) : null;
    let date = start.date;
    let repeat: SourceRepeat | undefined;
    const rule = one(item, "RRULE")?.value;
    if (rule && !recurrenceDay) {
      const skipped = new Set([
        ...(item.EXDATE ?? []).flatMap((p) =>
          p.value
            .split(",")
            .map((v) => parseIcsStart(p.params, v)?.date)
            .filter((d): d is string => Boolean(d)),
        ),
        ...(moved.get(uid) ?? []),
      ]);
      const repeated = repeatFromIcs(rule, start.date, today, skipped);
      if (repeated) {
        date = repeated.first;
        if (repeated.choice !== "none") repeat = repeated;
      } else {
        // One Toran can't show as a repeat (once a year, say): its next
        // date. None left: every date has passed.
        const next = nextDateOf(rule, start.date, today, skipped);
        if (!next) continue;
        date = next;
      }
    }
    const event = finish({
      title: unescapeIcs(summary),
      date,
      time: start.time,
      summary: unescapeIcs(one(item, "DESCRIPTION")?.value ?? ""),
      link:
        absolute(unescapeIcs(one(item, "URL")?.value ?? ""), feedUrl) ??
        feedUrl,
      key: uid
        ? recurrenceDay
          ? `ics:${uid}#${recurrenceDay}`
          : `ics:${uid}`
        : undefined,
      endTime: endOn(start, end),
      location: unescapeIcs(one(item, "LOCATION")?.value ?? ""),
      repeat,
      modifiedAt: changedTime(one(item, "LAST-MODIFIED")?.value),
      // A date-only end is the day after the last.
      lastDate:
        !rule && !start.time && end && !end.time
          ? dayBefore(end.date)
          : undefined,
    });
    if (event) found.push(event);
  }
  return found;
}

// ---- Finding what to read next ----------------------------------------------

// Google Calendars shown on the page (an embedded calendar, or a "view our
// calendar" link): each public one has an iCalendar feed. Older sites
// (Google Sites, say) embed them at www.google.com/calendar/embed.
export function googleCalendarFeeds(html: string): string[] {
  const feeds = new Set<string>();
  const decoded = html.replace(/&amp;/g, "&");
  for (const [, query] of decoded.matchAll(
    /(?:calendar|www)\.google\.com\/calendar\/(?:u\/\d+\/?)?(?:embed|r)?\?([^"'\s<>]+)/gi,
  )) {
    const params = new URLSearchParams(query);
    const ids = [
      ...params.getAll("src"),
      ...params
        .getAll("cid")
        .map((cid) => Buffer.from(cid, "base64").toString("utf8")),
    ];
    for (const id of ids) {
      if (/^[\w.+-]+@[\w.-]+$/.test(id)) {
        feeds.add(
          `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`,
        );
      }
    }
  }
  return [...feeds];
}

const LIST_WORDS =
  /event|calendar|programme|program|what-?s-?on|festival|diary|schedule|upcoming|activities|utsav|timetable/i;

// Links on a page worth reading next: same-site pages that look like an
// events list or calendar, and calendar feeds anywhere (including Google
// Calendars embedded in the page).
export function candidateLinks(
  html: string,
  pageUrl: string,
): { pages: string[]; feeds: string[] } {
  const host = new URL(pageUrl).host;
  const pages = new Set<string>();
  const feeds = new Set<string>();
  for (const [, attrs] of html.matchAll(/<(?:a|link|iframe)\b([^>]*)>/gi)) {
    const href = /\b(?:href|src)\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    if (!href) continue;
    if (/^webcal:/i.test(href)) {
      feeds.add(href.replace(/^webcal:/i, "https:"));
      continue;
    }
    const url = absolute(href.replace(/&amp;/g, "&"), pageUrl);
    if (!url) continue;
    const isFeed =
      /\.ics(\?|$)/i.test(url) ||
      /[?&](?:ical|outlook-ical)=1\b/i.test(url) ||
      /\/feed\/ical\/?$/i.test(url) ||
      /type\s*=\s*["']text\/calendar/i.test(attrs);
    if (isFeed) {
      feeds.add(url);
      continue;
    }
    const target = new URL(url);
    if (target.host !== host) continue;
    target.hash = "";
    if (LIST_WORDS.test(target.pathname)) pages.add(target.toString());
  }
  for (const feed of googleCalendarFeeds(html)) feeds.add(feed);
  pages.delete(new URL(pageUrl).toString());
  return { pages: [...pages].slice(0, 5), feeds: [...feeds].slice(0, 3) };
}

// Links to single events from an events list ("/events/diwali-2026/"),
// for sites that only describe each event on its own page.
export function eventPageLinks(html: string, pageUrl: string): string[] {
  const host = new URL(pageUrl).host;
  const here = new URL(pageUrl).pathname.replace(/\/$/, "");
  const links = new Set<string>();
  for (const [, href] of html.matchAll(
    /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi,
  )) {
    const url = absolute(href.replace(/&amp;/g, "&"), pageUrl);
    if (!url) continue;
    const target = new URL(url);
    target.hash = "";
    target.search = "";
    const path = target.pathname.replace(/\/$/, "");
    if (
      target.host === host &&
      path !== here &&
      /\/(?:event|events|evento)\/[^/]+$/i.test(path) &&
      !/\/(?:page|category|tag|list|month|week|day|today|feed)\b/i.test(path)
    ) {
      links.add(target.toString());
    }
  }
  return [...links].slice(0, 6);
}

// ---- Patrikas and posters ----------------------------------------------------

// A patrika (programme) or poster the site links to or shows: Toran can't
// read these by itself, so they're listed for a person to type up.
export type FoundDocument = {
  url: string;
  kind: "pdf" | "picture";
  label: string;
};

const PATRIKA_WORDS =
  /patrika|programme|program|schedule|calendar|timetable|newsletter|events?\b|utsav|festival|poster|flyer|leaflet|diwali|deepavali|navratri|navaratri|janmashtami|annakut|holi|shivaratri|ganesh|ram\s*navami|hanuman|sharad|garba|dussehra|vijaya/i;
const NOT_A_POSTER = /logo|icon|favicon|avatar|sprite|banner-bg|placeholder/i;

// PDFs and pictures on a page that look like a programme or event poster:
// by the link's words, the picture's description, or the file's name.
export function patrikaLinks(html: string, pageUrl: string): FoundDocument[] {
  const found = new Map<string, FoundDocument>();
  for (const [, attrs, inner] of html.matchAll(
    /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi,
  )) {
    const href = attr(attrs, "href");
    const url = href && absolute(href.replace(/&amp;/g, "&"), pageUrl);
    if (!url || !/\.pdf(?:[?#]|$)/i.test(url)) continue;
    const words = plainText(inner);
    const file = decodeURIComponent(
      new URL(url).pathname.split("/").pop() ?? "",
    );
    if (!PATRIKA_WORDS.test(`${words} ${file}`)) continue;
    found.set(url, {
      url,
      kind: "pdf",
      label: shorten(words || file.replace(/\.pdf$/i, ""), 80),
    });
  }
  for (const [, attrs] of html.matchAll(/<img\b([^>]*)>/gi)) {
    const src = attr(attrs, "src") ?? attr(attrs, "data-src");
    const url = src && absolute(src.replace(/&amp;/g, "&"), pageUrl);
    if (!url || !/\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(url)) continue;
    const alt = plainText(attr(attrs, "alt") ?? "");
    const file = decodeURIComponent(
      new URL(url).pathname.split("/").pop() ?? "",
    );
    if (NOT_A_POSTER.test(`${alt} ${file}`)) continue;
    if (!PATRIKA_WORDS.test(`${alt} ${file}`)) continue;
    // Small pictures (thumbnails, icons) aren't posters.
    const width = Number(attr(attrs, "width") ?? 0);
    if (width && width < 200) continue;
    if (!found.has(url)) {
      found.set(url, {
        url,
        kind: "picture",
        label: shorten(alt || file.replace(/\.\w+$/, ""), 80),
      });
    }
  }
  return [...found.values()].slice(0, 5);
}

// ---- What kind of site it is ------------------------------------------------

export type Platform =
  | "wordpress"
  | "wix"
  | "squarespace"
  | "weebly"
  | "google-sites"
  | "godaddy"
  | null;

export function platformOf(html: string): Platform {
  if (/wp-content\/|wp-includes\/|api\.w\.org/i.test(html)) return "wordpress";
  if (/static\.wixstatic\.com|wix\.com\/|wix-warmup-data/i.test(html)) {
    return "wix";
  }
  if (/squarespace(?:-cdn)?\.com/i.test(html)) return "squarespace";
  if (/weebly\.com|editmysite\.com/i.test(html)) return "weebly";
  if (/sites\.google\.com|googleusercontent\.com\/sites/i.test(html)) {
    return "google-sites";
  }
  if (/img1\.wsimg\.com/i.test(html)) return "godaddy";
  return null;
}

// Whether the page names a few dates in its ordinary text: events written
// out for people, which Toran can't read without AI.
export function mentionsDates(html: string): boolean {
  const words = plainText(html);
  const months =
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const dates = words.match(
    new RegExp(
      `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${months})\\b|\\b(?:${months})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}[/.]\\d{1,2}[/.](?:20)?\\d{2}\\b`,
      "gi",
    ),
  );
  return (dates?.length ?? 0) >= 2;
}

// Whether the page sets out a weekly programme in its ordinary text:
// "Hanuman Chalisa: every Saturday 1:30 pm", "Sundays 6-7pm", "Every
// Thursday night Palki service is 8:00 PM". A day of the week with a time
// close by, twice; or once, after "every" or "each". Read with AI as
// events that repeat (lib/poster-reader.ts).
export function mentionsSchedule(html: string): boolean {
  const words = plainText(html);
  const day =
    "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?";
  const time =
    "\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.)|\\d{1,2}[:.]\\d{2}";
  const near = new RegExp(
    `\\b(every|each)?\\s*${day}\\b[^.\\n]{0,60}?(?:${time})`,
    "gi",
  );
  let withTime = 0;
  for (const [, every] of words.matchAll(near)) {
    if (every) return true;
    withTime += 1;
  }
  return withTime >= 2;
}

// Whether the page writes events out for people, as dates or as a weekly
// programme: worth reading with AI if nothing else on the site can be.
export function writesEventsOut(html: string): boolean {
  return mentionsDates(html) || mentionsSchedule(html);
}

// ---- Choosing what to keep --------------------------------------------------

// Lines in a mandir's calendar that say when to end a fast, not an event
// to go to: "Break fast 07:10 (sunrise) - 10:15", "Fasting till noon",
// "(Fast till noon) for Sri Advaita Acarya Appearance", "Parana". A breakfast that is an event ("Charity breakfast") stays.
const FAST_NOTE =
  /^[\s(]*(?:break\s?fast\b.*\d{1,2}[:.]\d{2}|fast(?:ing)?\s+(?:till|until)\b|parana\b)/i;

// Upcoming events only (today to two years ahead), one per title and day,
// leaving out notes about fasting.
export function upcoming(events: FoundEvent[], now = new Date()): FoundEvent[] {
  const today = londonDate(now);
  const latest = londonDate(new Date(now.getTime() + 2 * 366 * 86_400_000));
  // An event over several days that has already begun is on from today.
  const current = events.flatMap((e): FoundEvent[] => {
    if (!e.repeat?.source.startsWith("span|") || e.date >= today) return [e];
    if (e.repeat.until < today) return [];
    if (e.repeat.until === today) {
      const { repeat: _done, ...rest } = e;
      return [{ ...rest, date: today }];
    }
    return [{ ...e, date: today, repeat: { ...e.repeat, first: today } }];
  });
  const kept = new Map<string, FoundEvent>();
  const out: FoundEvent[] = [];
  for (const e of current) {
    const key = `${e.title.toLowerCase()}|${e.date}`;
    if (FAST_NOTE.test(e.title)) continue;
    if (e.date < today || e.date > latest) continue;
    const first = kept.get(key);
    // The same event twice (an events plugin and its calendar): once, with
    // what either says.
    if (first) fillFrom(first, e);
    else {
      const copy = { ...e };
      kept.set(key, copy);
      out.push(copy);
    }
  }
  return out;
}

// Fills in what one copy of an event leaves out from another copy of it:
// the start time (and its end), the end, the place, the price, where to
// book.
export function fillFrom(one: FoundEvent, other: FoundEvent): FoundEvent {
  if (!one.time && other.time && other.date === one.date) {
    one.time = other.time;
    if (other.endTime) one.endTime = other.endTime;
  }
  if (!one.endTime && other.endTime && other.time === one.time) {
    one.endTime = other.endTime;
  }
  if (!one.location && other.location) one.location = other.location;
  if (!one.cost && other.cost) one.cost = other.cost;
  if (!one.ticketsUrl && other.ticketsUrl) one.ticketsUrl = other.ticketsUrl;
  return one;
}

// ---- robots.txt --------------------------------------------------------------

// The rules for our user agent if it's named, otherwise for everyone ("*").
// The longest matching rule wins; Allow wins a tie.
export function robotsAllows(
  robotsTxt: string,
  path: string,
  agent: string,
): boolean {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow" || field === "disallow") {
      // "Disallow:" with nothing after it allows everything.
      if (value) current.rules.push({ allow: field === "allow", path: value });
    }
  }
  const name = agent.toLowerCase();
  const group =
    groups.find((g) => g.agents.some((a) => a !== "*" && name.includes(a))) ??
    groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of group.rules) {
    const pattern = new RegExp(
      `^${rule.path
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\\\$$/, "$")}`,
    );
    if (!pattern.test(path)) continue;
    const length = rule.path.length;
    if (
      !best ||
      length > best.length ||
      (length === best.length && rule.allow)
    ) {
      best = { allow: rule.allow, length };
    }
  }
  return best ? best.allow : true;
}
