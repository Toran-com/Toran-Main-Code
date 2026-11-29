import { describe, expect, it } from "vitest";
import {
  eventsFromIcs,
  eventsFromJsonLd,
  eventsFromTribeApi,
  fillFrom,
  upcoming,
  type FoundEvent,
} from "@/lib/website-events";
import { nextDateOf } from "@/lib/website-repeat";
import { oneOf } from "@/lib/website-sync";

// Found by the accuracy test set (decision 0035): events over several
// days, yearly ones, and details one copy of an event gives and another
// doesn't.

// Sunday 29 November 2026.
const NOW = new Date("2026-11-29T10:00:00Z");

describe("events over several whole days", () => {
  it("are on every day, from today if they've begun", () => {
    const json = JSON.stringify({
      events: [
        {
          id: 1,
          title: "Winter Book Marathon",
          start_date: "2026-11-27 00:00:00",
          end_date: "2026-12-24 23:59:59",
          all_day: true,
          url: "https://mandir.example/event/books/",
        },
      ],
    });
    const [found] = upcoming(
      eventsFromTribeApi(json, "https://mandir.example/"),
      NOW,
    );
    expect(found).toMatchObject({
      date: "2026-11-29",
      repeat: { choice: "daily", first: "2026-11-29", until: "2026-12-24" },
    });
  });

  it("from a calendar, whose end is the day after the last", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:navratri@mandir",
      "SUMMARY:Navratri",
      "DTSTART;VALUE=DATE:20261210",
      "DTEND;VALUE=DATE:20261219",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:diwali@mandir",
      "SUMMARY:Diwali",
      "DTSTART;VALUE=DATE:20261208",
      "DTEND;VALUE=DATE:20261209",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const found = eventsFromIcs(
      ics,
      "https://mandir.example/feed.ics",
      "2026-11-29",
    );
    expect(found.find((e) => e.title === "Navratri")?.repeat).toMatchObject({
      choice: "daily",
      first: "2026-12-10",
      until: "2026-12-18",
    });
    // One day is just that day.
    expect(found.find((e) => e.title === "Diwali")?.repeat).toBeUndefined();
  });

  it("from a page, midnight to 23:59 days later", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Event",
      name: "Book Marathon",
      startDate: "2026-12-01T00:00:00+00:00",
      endDate: "2026-12-05T23:59:59+00:00",
    })}</script>`;
    expect(
      eventsFromJsonLd(html, "https://mandir.example/")[0].repeat,
    ).toMatchObject({ first: "2026-12-01", until: "2026-12-05" });
  });

  it("are gone once their last day has passed, and one-off on it", () => {
    const span = (until: string): FoundEvent => ({
      title: "Book Marathon",
      date: "2026-11-01",
      time: "",
      summary: "",
      link: "https://mandir.example/",
      kind: "other",
      repeat: {
        choice: "daily",
        first: "2026-11-01",
        until,
        skipped: [],
        source: `span|2026-11-01|${until}`,
      },
    });
    expect(upcoming([span("2026-11-28")], NOW)).toEqual([]);
    const [last] = upcoming([span("2026-11-29")], NOW);
    expect(last.date).toBe("2026-11-29");
    expect(last.repeat).toBeUndefined();
  });
});

describe("repeats Toran can't show", () => {
  it("are on their next date, as a one-off", () => {
    expect(nextDateOf("FREQ=YEARLY", "2017-04-10", "2026-11-29")).toBe(
      "2027-04-10",
    );
    expect(
      nextDateOf("FREQ=MONTHLY;BYMONTHDAY=15", "2026-01-15", "2026-11-29"),
    ).toBe("2026-12-15");
    expect(
      nextDateOf("FREQ=WEEKLY;INTERVAL=3", "2026-11-07", "2026-11-29"),
    ).toBe("2026-12-19");
    // Once a year on the 29th of February: the next leap year.
    expect(nextDateOf("FREQ=YEARLY", "2024-02-29", "2026-11-29")).toBe(
      "2028-02-29",
    );
    expect(
      nextDateOf("FREQ=YEARLY;UNTIL=20250101", "2017-04-10", "2026-11-29"),
    ).toBe(null);
    expect(
      nextDateOf("FREQ=MONTHLY;BYDAY=2TU,4TU", "2026-01-13", "2026-11-29"),
    ).toBe(null);
  });

  it("aren't left out of a calendar", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:installation@mandir",
      "SUMMARY:Radha Madhava Installation Day",
      "DTSTART;VALUE=DATE:20170410",
      "DTEND;VALUE=DATE:20170411",
      "RRULE:FREQ=YEARLY",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    expect(
      eventsFromIcs(ics, "https://mandir.example/feed.ics", "2026-11-29"),
    ).toMatchObject([
      { title: "Radha Madhava Installation Day", date: "2027-04-10" },
    ]);
  });
});

describe("one event listed twice", () => {
  const plugin: FoundEvent = {
    title: "Appearance of Sri Nityananda Prabhu",
    date: "2027-02-19",
    time: "",
    summary: "",
    link: "https://mandir.example/event/nityananda/",
    kind: "festival",
    key: "tribe:1",
    cost: "Free",
  };
  const calendar: FoundEvent = {
    ...plugin,
    key: "ics:1",
    time: "04:00",
    cost: undefined,
    location: "Main temple",
  };

  it("takes what each copy gives", () => {
    expect(oneOf([plugin, calendar])).toMatchObject({
      key: "tribe:1",
      time: "04:00",
      cost: "Free",
      location: "Main temple",
    });
    expect(
      upcoming([plugin, calendar], new Date("2027-01-01T00:00:00Z")),
    ).toEqual([expect.objectContaining({ time: "04:00", cost: "Free" })]);
  });

  it("keeps what the copy it follows says", () => {
    expect(fillFrom({ ...calendar }, { ...plugin, time: "05:00" }).time).toBe(
      "04:00",
    );
  });
});
