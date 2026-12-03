import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { londonDate } from "@/lib/format";
import {
  candidateLinks,
  eventPageLinks,
  eventsFeedUrl,
  eventsFromFeed,
  eventsFromIcs,
  eventsFromJsonLd,
  eventsFromMicrodata,
  eventsFromMicroformats,
  eventsFromTribeApi,
  eventsFromWix,
  wixListComplete,
  type FoundDocument,
  type FoundEvent,
  hasEventsFeed,
  writesEventsOut,
  patrikaLinks,
  type Platform,
  platformOf,
  robotsAllows,
  tribeEventsUrl,
  upcoming,
  wixEventPages,
} from "@/lib/website-events";
import { PAGES_PER_SITE, pageWords } from "@/lib/page-text";
import { timesExcerpt, timesLinks, timesText } from "@/lib/daily-times";
import { siteUrl } from "@/lib/site";

// Reads a mandir's own website for events it publishes in standard forms
// (lib/website-events.ts). Polite and careful: it says who it is, obeys
// robots.txt, reads at most about a dozen pages and feeds, gives up after
// a few seconds a page, and never fetches addresses inside a private
// network (a website address is typed in by people, so it can't be
// trusted).

export const AGENT = "ToranBot";

export type CheckOutcome = "found" | "none" | "blocked" | "unreachable";

export type CheckResult = {
  outcome: CheckOutcome;
  events: FoundEvent[];
  // Patrikas and posters linked or shown on the pages read, for a person
  // to type up (Toran can't read them itself).
  documents: FoundDocument[];
  pagesRead: number;
  // When the site has no event data Toran can read, the words of up to a
  // few of its pages that write dates out, for AI to read
  // (lib/page-text.ts): no contact details, cut to size.
  texts: { url: string; words: string }[];
  // What was read and, if nothing was found, why: shown on /ops/websites.
  notes: string[];
};

const TIMEOUT_MS = 8_000;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;
const SITE_BUDGET_MS = 25_000;
// Wix event pages read after its events lists (each is about 1MB).
const WIX_PAGES = 8;

// Addresses that aren't on the public internet: private networks,
// loopback, link-local (including cloud metadata at 169.254.169.254),
// shared, benchmarking, multicast and reserved, plus the IPv6 forms that
// carry an IPv4 address inside them (NAT64, 6to4, Teredo). Node checks
// IPv4-mapped IPv6 addresses (::ffff:7f00:1 is 127.0.0.1) against the
// IPv4 rules.
const NOT_PUBLIC = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  NOT_PUBLIC.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 96],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  NOT_PUBLIC.addSubnet(network, prefix, "ipv6");
}

// True for an address Toran must never fetch from, and for anything that
// isn't an address at all.
export function isPrivateAddress(address: string): boolean {
  const plain = address.replace(/%.*$/, "");
  const kind = isIP(plain);
  if (kind === 4) return NOT_PUBLIC.check(plain, "ipv4");
  if (kind === 6) return NOT_PUBLIC.check(plain, "ipv6");
  return true;
}

async function isPublicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || /\.(local|internal|localhost)$/i.test(host)) {
    return false;
  }
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    const addresses = await lookup(host, { all: true });
    return (
      addresses.length > 0 &&
      addresses.every((a) => !isPrivateAddress(a.address))
    );
  } catch {
    return false;
  }
}

async function readLimited(
  response: Response,
  maxBytes: number,
): Promise<Buffer | null> {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

const PAGE_TYPES =
  "text/html,text/calendar,application/json;q=0.9,application/xhtml+xml;q=0.9,*/*;q=0.5";

// Fetches a public web page or feed as text, following a few redirects
// (each checked again). Null if it can't, or shouldn't.
async function fetchText(
  url: string,
): Promise<{ url: string; text: string } | null> {
  const result = await fetchPublic(url, PAGE_TYPES, MAX_BYTES);
  return (
    result && { url: result.url, text: new TextDecoder().decode(result.body) }
  );
}

// The same for any file (a PDF or a picture), with its type as the site
// gave it.
async function fetchPublic(
  url: string,
  accept: string,
  maxBytes: number,
): Promise<{ url: string; body: Buffer; type: string } | null> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let target: URL;
    try {
      target = new URL(current);
    } catch {
      return null;
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return null;
    }
    if (!(await isPublicHost(target.hostname))) return null;
    let response: Response;
    try {
      response = await fetch(target, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": `${AGENT}/0.1 (+${siteUrl()}/demo)`,
          accept,
        },
      });
    } catch {
      return null;
    }
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) return null;
      current = new URL(next, target).toString();
      continue;
    }
    if (!response.ok) return null;
    const body = await readLimited(response, maxBytes).catch(() => null);
    return body === null
      ? null
      : {
          url: target.toString(),
          body,
          type: (response.headers.get("content-type") ?? "")
            .split(";")[0]
            .trim()
            .toLowerCase(),
        };
  }
  return null;
}

// Plain-English notes on a check, for Toran's admins: what was read, and
// why nothing was found when that's the case.
function describe(
  platform: Platform,
  read: {
    pages: number;
    feeds: number;
    tribe: boolean;
    google: boolean;
    app: boolean;
    wix: boolean;
  },
  found: number,
  writtenOut: boolean,
  documents: number,
): string[] {
  const notes: string[] = [];
  const pages = `${read.pages} ${read.pages === 1 ? "page" : "pages"}`;
  const feeds = read.feeds
    ? ` and ${read.feeds} calendar ${read.feeds === 1 ? "feed" : "feeds"}`
    : "";
  notes.push(`Read ${pages}${feeds}.`);
  if (read.tribe) {
    notes.push(
      "Built with WordPress and The Events Calendar: read its list of events.",
    );
  }
  if (read.google) notes.push("Read the Google Calendar shown on the site.");
  if (read.wix) {
    notes.push("Built with Wix: read the events Wix sends with its pages.");
  }
  if (read.app) {
    notes.push(
      "Built as a web app that loads its events in the browser: read its events feed.",
    );
  }
  if (documents) {
    notes.push(
      `Found ${documents} ${documents === 1 ? "patrika or poster" : "patrikas or posters"} to type up.`,
    );
  }
  if (found) return notes;
  if (platform === "wix") {
    notes.push("Built with Wix, with no Wix events list on the pages read.");
  } else if (platform === "squarespace" || platform === "weebly") {
    notes.push(
      "Built with a site builder that doesn't publish event data Toran can read.",
    );
  }
  if (documents) return notes;
  notes.push(
    writtenOut
      ? "The site writes dates out for people (on a page or in a poster picture) but publishes no event data. Ask the committee to add events on Toran, or forward their posters."
      : "No events found on the pages read.",
  );
  return notes;
}

// Checks one website: its home page and up to five pages that look like an
// events list, then the event data they lead to: calendar feeds, Google
// Calendars, WordPress's The Events Calendar, a web app's events feed,
// and single event pages.
// Patrikas and posters on the pages read are noted too (at most five).
// Stops after about 25 seconds.
export async function checkWebsite(
  website: string,
  now = new Date(),
): Promise<CheckResult> {
  let home: URL;
  try {
    home = new URL(website);
  } catch {
    return unreachable();
  }
  const deadline = Date.now() + SITE_BUDGET_MS;
  const inTime = () => Date.now() < deadline;

  const robots = await fetchText(`${home.origin}/robots.txt`);
  const allowed = (url: string) =>
    !robots || robotsAllows(robots.text, new URL(url).pathname, AGENT);
  if (!allowed(home.toString())) {
    return {
      outcome: "blocked",
      events: [],
      documents: [],
      pagesRead: 0,
      texts: [],
      notes: [
        "The site's robots.txt asks robots not to read it, so Toran stays away.",
      ],
    };
  }

  const first = await fetchText(home.toString());
  if (!first) return unreachable();

  const found: FoundEvent[] = [];
  const read = {
    pages: 1,
    feeds: 0,
    tribe: false,
    google: false,
    app: false,
    wix: false,
  };
  const documents = new Map<string, FoundDocument>();
  // Whether a Wix events list sent everything it has.
  let wixComplete = false;
  const fromPage = (html: string, url: string) => {
    wixComplete ||= wixListComplete(html);
    for (const d of patrikaLinks(html, url)) {
      if (documents.size < 5 && !documents.has(d.url)) {
        documents.set(d.url, d);
      }
    }
    return [
      // Wix's own data first: it carries Wix's id for each event.
      ...eventsFromWix(html, url),
      ...eventsFromJsonLd(html, url),
      ...eventsFromMicrodata(html, url),
      ...eventsFromMicroformats(html, url),
    ];
  };
  found.push(...fromPage(first.text, first.url));
  const platform = platformOf(first.text);
  let writtenOut = writesEventsOut(first.text);
  // Pages that write dates out for people, to read with AI if nothing else
  // can be read.
  const dated: { url: string; html: string }[] = writtenOut
    ? [{ url: first.url, html: first.text }]
    : [];
  const { pages, feeds } = candidateLinks(first.text, first.url);
  const singles = new Set<string>(eventPageLinks(first.text, first.url));

  // WordPress sites with The Events Calendar list their events at a fixed
  // address, whatever their pages look like.
  if (platform === "wordpress") {
    const url = tribeEventsUrl(new URL(first.url).origin, londonDate(now));
    if (allowed(url)) {
      const result = await fetchText(url);
      const events = result ? eventsFromTribeApi(result.text, first.url) : [];
      if (events.length) {
        read.tribe = true;
        found.push(...events);
      }
    }
  }

  // Sites built as web apps load their events in the browser from their
  // own feed, which says more than their pages ever do.
  if (!found.length && hasEventsFeed(first.text)) {
    const url = eventsFeedUrl(new URL(first.url).origin);
    if (allowed(url)) {
      const result = await fetchText(url);
      const events = result
        ? eventsFromFeed(result.text, new URL(first.url).origin)
        : [];
      if (events.length) {
        read.app = true;
        found.push(...events);
      }
    }
  }

  for (const page of pages.filter(allowed)) {
    if (!inTime()) break;
    const result = await fetchText(page);
    if (!result) continue;
    read.pages++;
    found.push(...fromPage(result.text, result.url));
    if (writesEventsOut(result.text)) {
      writtenOut = true;
      dated.push({ url: result.url, html: result.text });
    }
    for (const feed of candidateLinks(result.text, result.url).feeds) {
      if (!feeds.includes(feed) && feeds.length < 3) feeds.push(feed);
    }
    for (const single of eventPageLinks(result.text, result.url)) {
      singles.add(single);
    }
  }

  for (const feed of feeds.filter(allowed)) {
    if (!inTime()) break;
    const result = await fetchText(feed);
    if (!result || !/BEGIN:VCALENDAR/i.test(result.text)) continue;
    read.feeds++;
    if (/calendar\.google\.com/.test(feed)) read.google = true;
    found.push(...eventsFromIcs(result.text, result.url, londonDate(now)));
  }

  // A Wix events list sends only its first few events; the rest are on
  // their own pages, all listed in one sitemap.
  if (platform === "wix" && !(wixComplete && upcoming(found, now).length)) {
    const origin = new URL(first.url).origin;
    const sitemapUrl = `${origin}/event-pages-sitemap.xml`;
    const sitemap = allowed(sitemapUrl) ? await fetchText(sitemapUrl) : null;
    const known = new Set(found.map((e) => e.link));
    const wixPages = sitemap
      ? wixEventPages(sitemap.text, londonDate(now), known, WIX_PAGES)
      : [];
    for (const page of wixPages.filter(allowed)) {
      if (!inTime()) break;
      const result = await fetchText(page);
      if (!result) continue;
      read.pages++;
      found.push(...fromPage(result.text, result.url));
    }
  }
  read.wix = upcoming(found, now).some((e) => e.key?.startsWith("wix:"));

  // Some sites describe each event only on its own page.
  if (!upcoming(found, now).length) {
    for (const single of [...singles].filter(allowed).slice(0, 6)) {
      if (!inTime()) break;
      const result = await fetchText(single);
      if (!result) continue;
      read.pages++;
      found.push(...fromPage(result.text, result.url));
    }
  }

  const events = upcoming(found, now);
  return {
    outcome: events.length ? "found" : "none",
    events,
    documents: [...documents.values()],
    pagesRead: read.pages + read.feeds,
    texts: events.length
      ? []
      : dated
          .map((d) => ({ url: d.url, words: pageWords(d.html) }))
          .filter((t) => t.words.length >= 40)
          .slice(0, PAGES_PER_SITE),
    notes: describe(platform, read, events.length, writtenOut, documents.size),
  };
}

// The words a mandir's website gives about its regular times (decision
// 0040): its home page and up to two pages that look like they give them
// ("Timings", "Darshan"), each cut to the parts around words like "aarti"
// and "darshan". As polite and careful as a check: robots.txt, public
// addresses only, a few seconds a page. Null when the site can't be read.
export async function fetchTimesPages(
  website: string,
): Promise<{ url: string; words: string }[] | null> {
  let home: URL;
  try {
    home = new URL(website);
  } catch {
    return null;
  }
  const deadline = Date.now() + SITE_BUDGET_MS;
  const robots = await fetchText(`${home.origin}/robots.txt`);
  const allowed = (url: string) =>
    !robots || robotsAllows(robots.text, new URL(url).pathname, AGENT);
  if (!allowed(home.toString())) return null;
  const first = await fetchText(home.toString());
  if (!first) return null;
  const pages = [{ url: first.url, html: first.text }];
  for (const link of timesLinks(first.text, first.url).filter(allowed)) {
    if (Date.now() >= deadline) break;
    const page = await fetchText(link);
    // Two links can lead to one page.
    if (page && !pages.some((p) => p.url === page.url)) {
      pages.push({ url: page.url, html: page.text });
    }
  }
  return pages
    .map((p) => ({ url: p.url, words: timesExcerpt(timesText(p.html)) }))
    .filter((p) => p.words.length > 0);
}

// Reads a mandir's own events calendar, at the address its committee gave
// (lib/calendar-feed.ts). Asked for by the mandir, so it's read like a
// person subscribing to it would, without robots.txt, but with the same
// care: public addresses only, a few seconds, a size limit.
export async function readCalendar(
  url: string,
  now = new Date(),
): Promise<CheckResult> {
  const result = await fetchText(url);
  if (!result) return unreachable();
  if (!/BEGIN:VCALENDAR/i.test(result.text)) {
    return {
      outcome: "none",
      events: [],
      documents: [],
      pagesRead: 1,
      texts: [],
      notes: ["The address answered, but not with a calendar."],
    };
  }
  const events = upcoming(eventsFromIcs(result.text, result.url), now);
  return {
    outcome: events.length ? "found" : "none",
    events,
    documents: [],
    pagesRead: 1,
    texts: [],
    notes: [
      events.length
        ? `Read the calendar: ${events.length} upcoming ${events.length === 1 ? "event" : "events"}.`
        : "Read the calendar: nothing coming up in it.",
    ],
  };
}

function unreachable(): CheckResult {
  return {
    outcome: "unreachable",
    events: [],
    documents: [],
    pagesRead: 0,
    texts: [],
    notes: ["The site didn't answer, or answered with an error."],
  };
}

// A patrika or poster a check found (lib/website-events.ts patrikaLinks),
// fetched to be read: as politely and carefully as the pages (robots.txt,
// public addresses only, a few seconds), and no bigger than "maxBytes".
// Its type from the site, or from the file's name when the site's isn't a
// PDF or picture type.
export async function fetchDocument(
  url: string,
  maxBytes: number,
): Promise<
  | { ok: true; data: Buffer; type: string }
  | { ok: false; error: "blocked" | "unreachable" }
> {
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return { ok: false, error: "unreachable" };
  }
  const robots = await fetchText(`${address.origin}/robots.txt`);
  if (robots && !robotsAllows(robots.text, address.pathname, AGENT)) {
    return { ok: false, error: "blocked" };
  }
  const file = await fetchPublic(
    url,
    "application/pdf,image/*;q=0.9,*/*;q=0.5",
    maxBytes,
  );
  if (!file) return { ok: false, error: "unreachable" };
  const byName: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
  };
  const extension = /\.([a-z]+)$/i.exec(address.pathname)?.[1].toLowerCase();
  // Some sites send PDFs as "application/octet-stream" or plain text.
  const type = Object.values(byName).includes(file.type)
    ? file.type
    : (byName[extension ?? ""] ?? file.type);
  return { ok: true, data: file.body, type };
}
