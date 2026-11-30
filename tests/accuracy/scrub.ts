import { plainText, shorten } from "@/lib/website-events";

// The accuracy test set (decision 0035) keeps copies of what mandirs'
// websites publish, in this public repository, so only their event data
// is kept: the links and tags Toran follows, and the structured events.
// No page text, no descriptions, and no names, email addresses or phone
// numbers.

export type Saved = {
  status: number;
  // Where a redirect points.
  location?: string;
  type?: string;
  body?: string;
};

// UK phone numbers, written any of the usual ways.
const PHONE = /(?:\+44\s?\(?0?\)?\s?|\b0)(?:\d[\s-]?){9,10}\b/g;
const EMAIL = /[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi;

// A phone number inside a web address, written in it ("Contact+079…",
// "Contact%20079…").
const PHONE_IN_ADDRESS =
  /(%20|%2B|\+|=|\b)((?:44|0)7\d{9}|0[1-9]\d{8,9})(?!\d)/g;

// Every email address (a Google Calendar's id is one) becomes the same
// made-up one each time it appears, so the copy still fits together; and
// phone numbers go, written out or inside web addresses.
export function emailMask(): (text: string) => string {
  const seen = new Map<string, string>();
  return (text) =>
    noPhones(text.replace(PHONE_IN_ADDRESS, "$1[phone]")).replace(
      EMAIL,
      (found) => {
        const encoded = found.includes("%40");
        const plain = found.replace(/%40/i, "@").toLowerCase();
        let masked = seen.get(plain);
        if (!masked) {
          masked = `calendar${seen.size + 1}@example.org`;
          seen.set(plain, masked);
        }
        return encoded ? masked.replace("@", "%40") : masked;
      },
    );
}

const noPhones = (text: string) => text.replace(PHONE, "[phone]");

// A description keeps only the times written in it ("Starts 11:30am"),
// which Toran reads when a listing gives no start time; every other word
// goes. Only from the part Toran reads (its first 280 characters), and
// 12-hour times first, as Toran looks for those first. A description
// with no time becomes a dash, so it's still there.
export function timesOnly(text: string): string {
  const plain = shorten(plainText(text), 280);
  if (!plain) return "";
  const twelve = plain.match(
    /\b(?:1[0-2]|0?[1-9])(?:[:.][0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z])/gi,
  );
  const day = plain.match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/g);
  return [...(twelve ?? []), ...(day ?? [])].join(" ") || "–";
}

// A web page cut down to the tags Toran reads, with only the attributes
// it reads: links (not their words), frames, scripts' and style sheets' addresses, the generator
// tag, and structured event data. Everything else (the page's text,
// pictures, descriptions) is gone, so posters on a page aren't kept.
const KEEP_ATTRS: Record<string, string[]> = {
  a: ["href"],
  iframe: ["src"],
  link: ["rel", "href", "type"],
  script: ["src", "type"],
  base: ["href"],
  meta: ["name", "content"],
};

function cutTag(name: string, open: string): string | null {
  const keep = KEEP_ATTRS[name];
  const attrs: string[] = [];
  for (const [, key, value] of open.matchAll(
    /\s([\w:-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/g,
  )) {
    if (keep.includes(key.toLowerCase()))
      attrs.push(`${key.toLowerCase()}=${value}`);
  }
  if (name === "script" && !attrs.some((a) => a.startsWith("src=")))
    return null;
  if (name === "meta" && !/name=["']?generator/i.test(attrs.join(" ")))
    return null;
  return `<${name}${attrs.length ? " " : ""}${attrs.join(" ")}>`;
}

export function skeleton(html: string): string {
  const kept = new Set<string>();
  const tag =
    /<script\b[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script\s*>|<a\b[^>]*>[\s\S]*?<\/a\s*>|<(link|iframe|script|meta|base)\b[^>]*>/gi;
  for (const [found, name] of html.matchAll(tag)) {
    if (/^<script\b[^>]*ld\+json/i.test(found)) {
      const json = found.replace(/^<script\b[^>]*>|<\/script\s*>$/gi, "");
      kept.add(
        `<script type="application/ld+json">${scrubJsonLd(json)}</script>`,
      );
    } else if (/^<a\b/i.test(found)) {
      const open = cutTag(
        "a",
        dropContactLinks(found.slice(0, found.indexOf(">") + 1)),
      );
      // Not links to pictures (galleries have hundreds).
      const picture =
        /href=["']?[^"'\s>]*\.(?:jpe?g|png|gif|webp)(?:[?#][^"'\s>]*)?["']?/i;
      if (open && open !== "<a>" && !picture.test(open)) {
        kept.add(`${open}</a>`);
      }
    } else {
      const cut = cutTag(name.toLowerCase(), found);
      if (cut) kept.add(cut);
    }
  }
  return `<!doctype html>\n${[...kept].join("\n")}\n`;
}

// mailto: and tel: links point at people.
function dropContactLinks(open: string): string {
  return open.replace(
    /\bhref\s*=\s*["'](?:mailto|tel|sms|whatsapp):[^"']*["']/gi,
    'href="#"',
  );
}

// Structured events keep only the fields Toran reads (an events plugin's
// list, a site's events feed, JSON-LD): never descriptions, organisers,
// performers, contact details or pictures.
const KEEP_KEYS = new Set([
  // Lists of events.
  "events",
  "data",
  "@graph",
  "@context",
  "event",
  "subEvent",
  "itemListElement",
  "item",
  // An event.
  "@type",
  "@id",
  "id",
  "title",
  "name",
  "slug",
  "url",
  "start_date",
  "end_date",
  "start_time",
  "end_time",
  "all_day",
  "is_all_day",
  "startDate",
  "endDate",
  "eventStatus",
  "status",
  "modified_utc",
  "dateModified",
  // Where, and what it costs.
  "venue",
  "location",
  "address",
  "streetAddress",
  "addressLocality",
  "postalCode",
  "cost",
  "website",
  "offers",
  "price",
  "priceCurrency",
]);

// Descriptions, as their times only (timesOnly).
const TIMES_ONLY = new Set(["description", "excerpt"]);

function scrubValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => {
        if (TIMES_ONLY.has(k)) {
          return typeof v === "string" && timesOnly(v)
            ? [[k, timesOnly(v)]]
            : [];
        }
        return KEEP_KEYS.has(k) ? [[k, scrubValue(v)]] : [];
      }),
    );
  }
  return typeof value === "string" ? noPhones(value) : value;
}

function scrubJsonLd(json: string): string {
  try {
    return JSON.stringify(scrubValue(JSON.parse(json)));
  } catch {
    return "{}";
  }
}

// A JSON answer (an events plugin's list, a site's events feed), without
// descriptions, people and pictures.
export function scrubJson(json: string): string {
  try {
    return JSON.stringify(scrubValue(JSON.parse(json)), null, 1);
  } catch {
    return "";
  }
}

// The iCalendar properties Toran reads; the rest (organisers, attendees,
// the calendar's own name) go, and descriptions keep only their times.
const ICS_KEEP = new Set([
  "BEGIN",
  "END",
  "VERSION",
  "PRODID",
  "CALSCALE",
  "METHOD",
  "TZID",
  "TZOFFSETFROM",
  "TZOFFSETTO",
  "TZNAME",
  "DTSTART",
  "DTEND",
  "DURATION",
  "RRULE",
  "RDATE",
  "EXDATE",
  "RECURRENCE-ID",
  "UID",
  "SUMMARY",
  "LOCATION",
  "URL",
  "STATUS",
  "LAST-MODIFIED",
  "TRANSP",
]);

// Events that ended before the day it was saved are left out too (they
// change nothing Toran shows), except repeating ones and their changed
// dates.
export function scrubIcs(ics: string, today: string): string {
  const lines = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const out: string[] = [];
  let event: string[] | null = null;
  const cutoff = today.replaceAll("-", "");
  for (const line of lines) {
    const name = line.split(/[;:]/)[0].toUpperCase();
    if (line === "BEGIN:VEVENT") {
      event = [line];
      continue;
    }
    if (event) {
      if (line === "END:VEVENT") {
        event.push(line);
        // Its last day: when it ends, or when it starts.
        const end =
          event.find((l) => /^DTEND[;:]/.test(l)) ??
          event.find((l) => /^DTSTART[;:]/.test(l)) ??
          "";
        const day = /(\d{8})/.exec(end)?.[1] ?? "";
        const repeats = event.some((l) => /^(RRULE|RECURRENCE-ID)[;:]/.test(l));
        if (repeats || day >= cutoff) out.push(...event);
        event = null;
      } else if (ICS_KEEP.has(name)) {
        event.push(noPhones(line));
      } else if (name === "DESCRIPTION") {
        const times = timesOnly(line.slice(line.indexOf(":") + 1));
        if (times) event.push(`DESCRIPTION:${times}`);
      }
      continue;
    }
    if (ICS_KEEP.has(name)) out.push(line);
  }
  return out.join("\r\n");
}

// One saved answer, cut down by what it is.
export function scrub(
  saved: Saved,
  url: string,
  today: string,
  mask: (text: string) => string,
): Saved {
  if (saved.body === undefined) return saved;
  const type = saved.type ?? "";
  const path = (() => {
    try {
      return new URL(url).pathname;
    } catch {
      return "";
    }
  })();
  let body: string;
  if (/robots\.txt$/i.test(path)) body = saved.body;
  else if (
    /calendar/.test(type) ||
    /^BEGIN:VCALENDAR/.test(saved.body.trim())
  ) {
    body = scrubIcs(saved.body, today);
  } else if (/json/.test(type) || /^[[{]/.test(saved.body.trim())) {
    body = scrubJson(saved.body);
  } else if (/html|xml/.test(type) || /^\s*</.test(saved.body)) {
    body = skeleton(saved.body);
  } else {
    // Style sheets, scripts, pictures: nothing Toran reads.
    body = "";
  }
  return { ...saved, body: mask(body) };
}
