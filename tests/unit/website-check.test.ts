import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Every host looks public unless its name says otherwise; the network is a
// fake website served from a table.
vi.mock("node:dns/promises", () => ({
  lookup: async (host: string) => [
    {
      address: host.startsWith("private") ? "10.0.0.5" : "93.184.216.34",
      family: 4,
    },
  ],
}));

import {
  checkWebsite,
  fetchDocument,
  isPrivateAddress,
} from "@/lib/website-check";
import { newEvents } from "@/lib/website-claims";

const now = new Date("2026-10-14T09:00:00Z");

let site: Record<
  string,
  { status?: number; body?: string; location?: string; type?: string }
>;
const fetched: string[] = [];

beforeEach(() => {
  fetched.length = 0;
  vi.stubGlobal("fetch", async (input: URL | string) => {
    const url = input.toString();
    fetched.push(url);
    const page = site[url];
    if (!page) return new Response("Not found", { status: 404 });
    return new Response(page.body ?? "", {
      status: page.status ?? 200,
      headers: {
        ...(page.location && { location: page.location }),
        ...(page.type && { "content-type": page.type }),
      },
    });
  });
});
afterEach(() => vi.unstubAllGlobals());

const jsonLd = (event: object) =>
  `<script type="application/ld+json">${JSON.stringify(event)}</script>`;

describe("checkWebsite", () => {
  it("reads hCalendar events and notes patrikas to type up", async () => {
    site = {
      "https://patrika.example.org/": {
        body: '<a href="/programme">Programme</a>',
      },
      "https://patrika.example.org/programme": {
        body: `<div class="vevent"><span class="summary">Annakut</span>
          <abbr class="dtstart" title="2026-11-09T11:00">9 Nov</abbr></div>
          <a href="/files/diwali-patrika-2026.pdf">Diwali patrika</a>
          <img src="/img/navratri-poster.jpg" alt="Navratri poster">`,
      },
    };
    const result = await checkWebsite("https://patrika.example.org/", now);
    expect(result.events.map((e) => `${e.title} ${e.date} ${e.time}`)).toEqual([
      "Annakut 2026-11-09 11:00",
    ]);
    expect(result.documents.map((d) => [d.kind, d.url])).toEqual([
      ["pdf", "https://patrika.example.org/files/diwali-patrika-2026.pdf"],
      ["picture", "https://patrika.example.org/img/navratri-poster.jpg"],
    ]);
    expect(result.notes).toContain("Found 2 patrikas or posters to type up.");
    // Found, not fetched: Toran doesn't read them itself.
    expect(fetched).not.toContain(
      "https://patrika.example.org/files/diwali-patrika-2026.pdf",
    );
  });

  it("reads the home page, an events page and a calendar feed", async () => {
    site = {
      "https://mandir.example.org/robots.txt": {
        body: "User-agent: *\nDisallow: /admin",
      },
      "https://mandir.example.org/": {
        body:
          jsonLd({
            "@type": "Event",
            name: "Diwali",
            startDate: "2026-11-08T18:00:00Z",
          }) + '<a href="/events">Events</a><a href="/admin/events">Admin</a>',
      },
      "https://mandir.example.org/events": {
        body:
          jsonLd({ "@type": "Event", name: "Garba", startDate: "2026-10-17" }) +
          jsonLd({
            "@type": "Event",
            name: "Last year",
            startDate: "2025-10-17",
          }) +
          '<a href="/feed.ics">Calendar</a>',
      },
      "https://mandir.example.org/feed.ics": {
        body: "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Havan\nDTSTART:20261025T100000Z\nEND:VEVENT\nEND:VCALENDAR",
      },
    };
    const result = await checkWebsite("https://mandir.example.org/", now);
    expect(result.outcome).toBe("found");
    expect(result.pagesRead).toBe(3);
    expect(result.events.map((e) => `${e.title} ${e.date} ${e.time}`)).toEqual([
      "Diwali 2026-11-08 18:00",
      "Garba 2026-10-17 ",
      // The clocks go back that morning, so 10:00 UTC is 10:00 in London.
      "Havan 2026-10-25 10:00",
    ]);
    // robots.txt keeps it out of /admin.
    expect(fetched).not.toContain("https://mandir.example.org/admin/events");
  });

  it("says when a site has nothing readable", async () => {
    site = {
      "https://plain.example.org/": { body: "<p>Diwali on 8 November</p>" },
    };
    expect(await checkWebsite("https://plain.example.org/", now)).toEqual({
      outcome: "none",
      events: [],
      documents: [],
      pagesRead: 1,
      texts: [],
      notes: ["Read 1 page.", "No events found on the pages read."],
    });
  });

  it("keeps the words of pages that write dates out, when nothing else can be read", async () => {
    site = {
      "https://words.example.org/": {
        body: `<nav><a href="/festivals">Festivals</a></nav><p>Welcome to our mandir.</p>`,
      },
      "https://words.example.org/festivals": {
        body: `<nav>Home</nav><main><h1>Festivals 2026</h1>
          <p>Diwali on 8 November at 6.30pm, Annakut on 9 November.
          Bookings: 07700 900123, or seva@mandir.example.org.</p></main>`,
      },
    };
    const result = await checkWebsite("https://words.example.org/", now);
    expect(result.outcome).toBe("none");
    expect(result.texts).toEqual([
      {
        url: "https://words.example.org/festivals",
        words:
          "Festivals 2026 Diwali on 8 November at 6.30pm, Annakut on 9 November. Bookings: [phone], or [email].",
      },
    ]);
  });

  it("keeps no page words when the site's events can be read", async () => {
    site = {
      "https://both.example.org/": {
        body:
          jsonLd({
            "@type": "Event",
            name: "Diwali",
            startDate: "2026-11-08",
          }) + "<p>Diwali on 8 November, Annakut on 9 November.</p>",
      },
    };
    const result = await checkWebsite("https://both.example.org/", now);
    expect(result.outcome).toBe("found");
    expect(result.texts).toEqual([]);
  });

  it("stays away when robots.txt says so", async () => {
    site = {
      "https://shy.example.org/robots.txt": {
        body: "User-agent: *\nDisallow: /",
      },
      "https://shy.example.org/": { body: "hello" },
    };
    expect((await checkWebsite("https://shy.example.org/", now)).outcome).toBe(
      "blocked",
    );
    expect(fetched).not.toContain("https://shy.example.org/");
  });

  it("follows redirects, but never into a private network", async () => {
    site = {
      "http://moved.example.org/": {
        status: 301,
        location: "https://moved.example.org/home",
      },
      "https://moved.example.org/home": {
        body: jsonLd({
          "@type": "Event",
          name: "Aarti",
          startDate: "2026-10-20",
        }),
      },
      "https://sneaky.example.org/": {
        status: 302,
        location: "http://private.example.org/",
      },
    };
    expect((await checkWebsite("http://moved.example.org/", now)).outcome).toBe(
      "found",
    );
    expect(
      (await checkWebsite("https://sneaky.example.org/", now)).outcome,
    ).toBe("unreachable");
    expect(fetched).not.toContain("http://private.example.org/");
  });

  it("refuses local and private addresses outright", async () => {
    for (const address of [
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      // The same addresses written as IPv6, or as numbers.
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:a9fe:a9fe]/latest/meta-data/",
      "http://2130706433/",
      "http://0x7f.1/",
      "http://private.example.org/",
      "ftp://mandir.example.org/",
      "not a web address",
    ]) {
      expect((await checkWebsite(address, now)).outcome).toBe("unreachable");
    }
    expect(fetched).toEqual([]);
  });
});

describe("fetchDocument", () => {
  it("fetches a patrika, with its type from the site or its name", async () => {
    site = {
      "https://docs.example.org/patrika.pdf": { body: "%PDF-1.7" },
      "https://docs.example.org/poster": {
        body: "jpeg",
        type: "image/jpeg; charset=binary",
      },
    };
    const pdf = await fetchDocument(
      "https://docs.example.org/patrika.pdf",
      100,
    );
    expect(pdf).toEqual({
      ok: true,
      data: Buffer.from("%PDF-1.7"),
      type: "application/pdf",
    });
    expect(
      await fetchDocument("https://docs.example.org/poster", 100),
    ).toMatchObject({ ok: true, type: "image/jpeg" });
  });

  it("obeys robots.txt, size and private addresses", async () => {
    site = {
      "https://shy.example.org/robots.txt": {
        body: "User-agent: *\nDisallow: /files/",
      },
      "https://shy.example.org/files/patrika.pdf": { body: "%PDF" },
      "https://big.example.org/patrika.pdf": { body: "x".repeat(200) },
    };
    expect(
      await fetchDocument("https://shy.example.org/files/patrika.pdf", 100),
    ).toEqual({ ok: false, error: "blocked" });
    expect(fetched).not.toContain("https://shy.example.org/files/patrika.pdf");
    expect(
      await fetchDocument("https://big.example.org/patrika.pdf", 100),
    ).toEqual({ ok: false, error: "unreachable" });
    expect(
      await fetchDocument("https://private.example.org/patrika.pdf", 100),
    ).toEqual({ ok: false, error: "unreachable" });
    expect(await fetchDocument("not a url", 100)).toEqual({
      ok: false,
      error: "unreachable",
    });
  });
});

describe("isPrivateAddress", () => {
  it("knows private, loopback and link-local addresses", () => {
    for (const a of [
      "10.1.2.3",
      "127.0.0.1",
      "169.254.169.254",
      "172.20.0.1",
      "192.168.1.1",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:10.0.0.1",
      // How a URL writes [::ffff:127.0.0.1] once parsed.
      "::ffff:7f00:1",
      "::ffff:a9fe:a9fe",
      "::",
      "::127.0.0.1",
      "64:ff9b::7f00:1",
      "2002:7f00:1::1",
      "fe80::1%eth0",
      "0.0.0.0",
      "224.0.0.1",
      "not an address",
    ]) {
      expect(isPrivateAddress(a)).toBe(true);
    }
    for (const a of [
      "93.184.216.34",
      "8.8.8.8",
      "172.32.0.1",
      "2a00:1450::1",
      "::ffff:8.8.8.8",
    ]) {
      expect(isPrivateAddress(a)).toBe(false);
    }
  });
});

describe("newEvents", () => {
  const e = (title: string, date: string) => ({
    title,
    date,
    time: "",
    summary: "",
    link: "",
    kind: "other" as const,
  });
  it("skips events already listed or queued, however they're spelled", () => {
    expect(
      newEvents(
        [
          e("Deepavali", "2026-11-08"),
          e("Garba", "2026-10-17"),
          e("Annakoot Darshan", "2026-11-09"),
        ],
        [
          {
            kind: "event",
            id: "e1",
            title: "diwali ",
            date: "2026-11-08",
            time: "",
            cancelled: false,
          },
          {
            kind: "queue",
            id: "c1",
            title: "Annakut",
            date: "2026-11-09",
            time: "",
            discarded: true,
          },
        ],
      ).map((x) => x.title),
    ).toEqual(["Garba"]);
  });

  it("keeps an event that only may be the same, for a person to decide", () => {
    expect(
      newEvents(
        [e("Diwali fireworks", "2026-11-08")],
        [
          {
            kind: "event",
            id: "e1",
            title: "Diwali",
            date: "2026-11-08",
            time: "",
            cancelled: false,
          },
        ],
      ),
    ).toHaveLength(1);
  });

  it("finds each event once, however often a site lists it", () => {
    expect(
      newEvents([e("Diwali", "2026-11-08"), e("Deepavali", "2026-11-08")], []),
    ).toHaveLength(1);
  });
  it("adds at most 20 at once", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      e(`Event ${i}`, "2026-11-01"),
    );
    expect(newEvents(many, [])).toHaveLength(20);
  });
});
