import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));

import { checkWebsite } from "@/lib/website-check";
import {
  eventsFromWix,
  wixEventPages,
  wixListComplete,
} from "@/lib/website-events";

// A Wix page as Wix sends it: its events in "wix-warmup-data" (only the
// fields Toran reads, with made-up events).
const wixPage = (data: object, links = "") =>
  `<html><img src="https://static.wixstatic.com/media/a.png">${links}` +
  `<script type="application/json" id="wix-warmup-data">${JSON.stringify(data)}</script></html>`;

const wixEvent = (over: Record<string, unknown> = {}) => ({
  id: "a73c7a86-d5b5-41a9-8232-9bf6307c0c2c",
  title: "SHRI RUDRAM CHANTING",
  description: "A Vedic prayer to Lord Shiva.",
  slug: "shri-rudram-chanting-2026-12-07-19-30",
  status: 0,
  modified: "2026-08-02T06:42:46.000Z",
  location: {
    name: "Shri Shirdi Saibaba Temple",
    address: "1 Temple Road, MK10 0AA",
    type: 0,
  },
  scheduling: {
    config: {
      scheduleTbd: false,
      startDate: "2026-12-07T19:30:00.000Z",
      endDate: "2026-12-07T20:00:00.000Z",
      timeZoneId: "Europe/London",
      endDateHidden: false,
    },
  },
  registration: { type: 1, status: 3 },
  ...over,
});

const list = (events: object[], hasMore = false) => ({
  appsWarmupData: {
    "140603ad": { widget1: { events: { events, hasMore } } },
  },
});

const PAGE = "https://wix.example.org/event-list";

describe("eventsFromWix", () => {
  it("reads an events list: name, London time, end, place, booking", () => {
    const html = wixPage(
      list([wixEvent()]),
      '<a href="https://wix.example.org/event-details/shri-rudram-chanting-2026-12-07-19-30">Details</a>',
    );
    expect(eventsFromWix(html, PAGE)).toEqual([
      expect.objectContaining({
        title: "Shri Rudram Chanting",
        date: "2026-12-07",
        time: "19:30",
        endTime: "20:00",
        summary: "A Vedic prayer to Lord Shiva.",
        key: "wix:a73c7a86-d5b5-41a9-8232-9bf6307c0c2c",
        link: "https://wix.example.org/event-details/shri-rudram-chanting-2026-12-07-19-30",
        location: "Shri Shirdi Saibaba Temple, 1 Temple Road, MK10 0AA",
        ticketsUrl:
          "https://wix.example.org/event-details/shri-rudram-chanting-2026-12-07-19-30",
        modifiedAt: "2026-08-02T06:42:46.000Z",
      }),
    ]);
  });

  it("turns summer UTC times into London times", () => {
    const html = wixPage(
      list([
        wixEvent({
          scheduling: {
            config: {
              startDate: "2026-07-04T17:00:00.000Z",
              endDate: "2026-07-04T20:00:00.000Z",
            },
          },
        }),
      ]),
    );
    const [event] = eventsFromWix(html, PAGE);
    expect([event.time, event.endTime]).toEqual(["18:00", "21:00"]);
    // No link to its own page on this one: the list it's on.
    expect(event.link).toBe(PAGE);
    expect(event.ticketsUrl).toBeUndefined();
  });

  it("reads one event on its own page", () => {
    const html = wixPage({
      appsWarmupData: {
        "140603ad": {
          EventsPageInitialState: { event: { event: wixEvent() } },
        },
      },
    });
    expect(eventsFromWix(html, PAGE).map((e) => e.key)).toEqual([
      "wix:a73c7a86-d5b5-41a9-8232-9bf6307c0c2c",
    ]);
  });

  it("gives prices: free, one price, or from the lowest", () => {
    const ticketed = (ticketing: object) =>
      eventsFromWix(
        wixPage(list([wixEvent({ registration: { type: 2, ticketing } })])),
        PAGE,
      )[0].cost;
    expect(
      ticketed({
        lowestTicketPrice: { amount: "0.00" },
        lowestTicketPriceFormatted: "£0",
      }),
    ).toBe("Free");
    expect(
      ticketed({
        lowestTicketPrice: { amount: "10.00" },
        lowestTicketPriceFormatted: "£10",
      }),
    ).toBe("£10");
    expect(
      ticketed({
        lowestTicketPrice: { amount: "5.00" },
        highestTicketPrice: { amount: "15.00" },
        lowestTicketPriceFormatted: "£5",
      }),
    ).toBe("From £5");
    // Sold out with no prices given: none.
    expect(ticketed({ soldOut: true })).toBeUndefined();
  });

  it("says online for online events", () => {
    const html = wixPage(list([wixEvent({ location: { type: 1 } })]));
    expect(eventsFromWix(html, PAGE)[0].location).toBe("Online");
  });

  it("reads a festival over whole days as every day until its last", () => {
    const html = wixPage(
      list([
        wixEvent({
          title: "Navratri",
          scheduling: {
            config: {
              startDate: "2026-10-11T00:00:00.000+01:00",
              endDate: "2026-10-19T23:59:00.000+01:00",
            },
          },
        }),
      ]),
    );
    expect(eventsFromWix(html, PAGE)[0].repeat).toMatchObject({
      choice: "daily",
      first: "2026-10-11",
      until: "2026-10-19",
    });
  });

  it("leaves out cancelled events, undecided dates and hidden ends", () => {
    const html = wixPage(
      list([
        wixEvent({ id: "1", title: "Cancelled", status: 3 }),
        wixEvent({
          id: "2",
          title: "Some time",
          scheduling: { config: { scheduleTbd: true } },
        }),
        wixEvent({
          id: "3",
          title: "Open end",
          scheduling: {
            config: {
              startDate: "2026-12-07T19:30:00.000Z",
              endDate: "2026-12-07T21:00:00.000Z",
              endDateHidden: true,
            },
          },
        }),
      ]),
    );
    const events = eventsFromWix(html, PAGE);
    expect(events.map((e) => e.title)).toEqual(["Open end"]);
    expect(events[0].endTime).toBeUndefined();
  });

  it("reads each event once, and nothing from other pages", () => {
    const twice = wixPage({
      appsWarmupData: {
        a: { one: { events: { events: [wixEvent()] } } },
        b: { two: { events: { events: [wixEvent()] } } },
      },
    });
    expect(eventsFromWix(twice, PAGE)).toHaveLength(1);
    expect(eventsFromWix("<p>No Wix here</p>", PAGE)).toEqual([]);
    expect(
      eventsFromWix(
        '<script id="wix-warmup-data" type="application/json">{broken</script>',
        PAGE,
      ),
    ).toEqual([]);
  });
});

describe("wixListComplete", () => {
  it("is true only when a list says there are no more", () => {
    expect(wixListComplete(wixPage(list([wixEvent()], false)))).toBe(true);
    expect(wixListComplete(wixPage(list([wixEvent()], true)))).toBe(false);
    expect(wixListComplete("<p>Hello</p>")).toBe(false);
  });
});

describe("wixEventPages", () => {
  const entry = (loc: string, lastmod: string) =>
    `<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
  const sitemap = `<urlset>${[
    entry(
      "https://wix.example.org/event-details/havan-2026-11-01-10-00",
      "2026-10-01",
    ),
    entry(
      "https://wix.example.org/event-details/aarti-2027-01-10-19-00",
      "2026-08-01",
    ),
    entry(
      "https://wix.example.org/event-details/aarti-2026-12-13-19-00",
      "2026-08-01",
    ),
    entry("https://wix.example.org/event-details/diwali", "2026-09-01"),
    entry("https://wix.example.org/event-details/holi", "2026-11-20"),
    entry("https://wix.example.org/event-details/read-already", "2026-11-29"),
  ].join("")}</urlset>`;

  it("dated pages from today first, soonest first, then the newest changed", () => {
    expect(
      wixEventPages(
        sitemap,
        "2026-11-30",
        new Set(["https://wix.example.org/event-details/read-already"]),
        4,
      ),
    ).toEqual([
      "https://wix.example.org/event-details/aarti-2026-12-13-19-00",
      "https://wix.example.org/event-details/aarti-2027-01-10-19-00",
      "https://wix.example.org/event-details/holi",
      "https://wix.example.org/event-details/diwali",
    ]);
  });
});

describe("checkWebsite on a Wix site", () => {
  const now = new Date("2026-11-30T09:00:00Z");
  let site: Record<string, string>;
  const fetched: string[] = [];
  beforeEach(() => {
    fetched.length = 0;
    vi.stubGlobal("fetch", async (input: URL | string) => {
      const url = input.toString();
      fetched.push(url);
      return url in site
        ? new Response(site[url])
        : new Response("Not found", { status: 404 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads its events list and stops when the list is complete", async () => {
    site = {
      "https://wix.example.org/": wixPage(
        {},
        '<a href="https://wix.example.org/event-list">Events</a>',
      ),
      "https://wix.example.org/event-list": wixPage(list([wixEvent()])),
    };
    const result = await checkWebsite("https://wix.example.org/", now);
    expect(result.events.map((e) => e.title)).toEqual(["Shri Rudram Chanting"]);
    expect(result.notes).toContain(
      "Built with Wix: read the events Wix sends with its pages.",
    );
    expect(fetched).not.toContain(
      "https://wix.example.org/event-pages-sitemap.xml",
    );
  });

  it("reads event pages from its sitemap when the list has more", async () => {
    site = {
      "https://wix.example.org/": wixPage(list([wixEvent()], true)),
      "https://wix.example.org/event-pages-sitemap.xml": `<urlset><url><loc>https://wix.example.org/event-details/havan-2026-12-20-10-00</loc></url></urlset>`,
      "https://wix.example.org/event-details/havan-2026-12-20-10-00": wixPage({
        appsWarmupData: {
          a: {
            EventsPageInitialState: {
              event: {
                event: wixEvent({
                  id: "b2",
                  title: "Havan",
                  scheduling: {
                    config: { startDate: "2026-12-20T10:00:00.000Z" },
                  },
                }),
              },
            },
          },
        },
      }),
    };
    const result = await checkWebsite("https://wix.example.org/", now);
    expect(result.events.map((e) => `${e.title} ${e.date} ${e.key}`)).toEqual([
      "Shri Rudram Chanting 2026-12-07 wix:a73c7a86-d5b5-41a9-8232-9bf6307c0c2c",
      "Havan 2026-12-20 wix:b2",
    ]);
  });
});
