import { describe, expect, it } from "vitest";
import { eventsFromIcs, eventsFromJsonLd } from "@/lib/website-events";
import { repeatFromIcs } from "@/lib/website-repeat";

// Thursday 26 November 2026.
const TODAY = "2026-11-26";

describe("repeatFromIcs", () => {
  it("carries a weekly event that began long ago on to its next date", () => {
    // Every Saturday since January.
    const r = repeatFromIcs("FREQ=WEEKLY;BYDAY=SA", "2026-01-03", TODAY);
    expect(r).toMatchObject({
      choice: "weekly",
      first: "2026-11-28",
      until: "",
    });
  });

  it("starts on the first day it really happens", () => {
    // "Every Saturday", but the calendar's first date is a Friday.
    const r = repeatFromIcs("FREQ=WEEKLY;BYDAY=SA", "2026-11-27", TODAY);
    expect(r?.first).toBe("2026-11-28");
  });

  it("reads the patterns mandirs use", () => {
    const choice = (rule: string, start = "2026-11-28") =>
      repeatFromIcs(rule, start, TODAY)?.choice;
    expect(choice("FREQ=DAILY")).toBe("daily");
    expect(choice("FREQ=WEEKLY")).toBe("weekly");
    expect(choice("FREQ=WEEKLY;INTERVAL=2;BYDAY=SA")).toBe("fortnightly");
    expect(choice("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA", "2026-11-30")).toBe(
      "days:1,2,3,4,5,6",
    );
    expect(choice("FREQ=MONTHLY;BYDAY=1SA", "2026-12-05")).toBe("monthly");
    expect(choice("FREQ=MONTHLY;BYDAY=-1SU", "2026-11-29")).toBe(
      "monthly-last",
    );
  });

  it("doesn't guess at patterns Toran can't show", () => {
    expect(
      repeatFromIcs("FREQ=MONTHLY;BYMONTHDAY=15", "2026-12-15", TODAY),
    ).toBe(null);
    expect(repeatFromIcs("FREQ=WEEKLY;INTERVAL=3", "2026-11-28", TODAY)).toBe(
      null,
    );
    expect(repeatFromIcs("FREQ=YEARLY", "2026-11-28", TODAY)).toBe(null);
  });

  it("keeps the calendar's end, and its count", () => {
    // Navratri: nine nights.
    expect(
      repeatFromIcs("FREQ=DAILY;UNTIL=20261208T235959Z", "2026-11-30", TODAY),
    ).toMatchObject({
      choice: "daily",
      first: "2026-11-30",
      until: "2026-12-08",
    });
    expect(
      repeatFromIcs("FREQ=DAILY;COUNT=9", "2026-11-30", TODAY)?.until,
    ).toBe("2026-12-08");
  });

  it("ends when every date has passed, and is one date when one is left", () => {
    expect(
      repeatFromIcs("FREQ=DAILY;UNTIL=20261120", "2026-11-10", TODAY),
    ).toBe(null);
    expect(
      repeatFromIcs("FREQ=DAILY;UNTIL=20261126", "2026-11-10", TODAY),
    ).toMatchObject({ choice: "none", first: "2026-11-26" });
  });

  it("skips the dates the calendar skips", () => {
    const r = repeatFromIcs(
      "FREQ=WEEKLY;BYDAY=SA",
      "2026-01-03",
      TODAY,
      new Set(["2026-11-28", "2026-12-12"]),
    );
    expect(r?.first).toBe("2026-12-05");
    expect(r?.skipped).toEqual(["2026-12-12"]);
  });
});

describe("eventsFromIcs", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:aarti-1@mandir",
    "SUMMARY:Saturday Sandhya Aarti",
    "DTSTART;TZID=Europe/London:20260103T190000",
    "DTEND;TZID=Europe/London:20260103T200000",
    "RRULE:FREQ=WEEKLY;BYDAY=SA",
    "EXDATE;TZID=Europe/London:20261205T190000",
    "LOCATION:Main hall",
    "LAST-MODIFIED:20261120T101500Z",
    "END:VEVENT",
    // One Saturday moved to the Sunday.
    "BEGIN:VEVENT",
    "UID:aarti-1@mandir",
    "RECURRENCE-ID;TZID=Europe/London:20261212T190000",
    "SUMMARY:Saturday Sandhya Aarti (Sunday this week)",
    "DTSTART;TZID=Europe/London:20261213T190000",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:diwali@mandir",
    "SUMMARY:Diwali",
    "DTSTART;TZID=Europe/London:20261108T183000",
    "STATUS:CANCELLED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const found = eventsFromIcs(ics, "https://mandir.example/feed.ics", TODAY);

  it("gives a repeating event once, from its next date, with what it skips", () => {
    const aarti = found.find((e) => e.key === "ics:aarti-1@mandir");
    expect(aarti).toMatchObject({
      title: "Saturday Sandhya Aarti",
      date: "2026-11-28",
      time: "19:00",
      endTime: "20:00",
      location: "Main hall",
      modifiedAt: "2026-11-20T10:15:00.000Z",
      repeat: { choice: "weekly", skipped: ["2026-12-05", "2026-12-12"] },
    });
  });

  it("gives a moved date as its own event, and leaves out cancelled ones", () => {
    expect(
      found.find((e) => e.key === "ics:aarti-1@mandir#2026-12-12"),
    ).toMatchObject({ date: "2026-12-13", time: "19:00" });
    expect(found.some((e) => e.title === "Diwali")).toBe(false);
  });
});

describe("eventsFromJsonLd details", () => {
  it("reads the end, the place and the price", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Event",
      "@id": "https://mandir.example/#garba",
      name: "Navratri Garba",
      startDate: "2026-12-10T19:30:00+00:00",
      endDate: "2026-12-10T23:00:00+00:00",
      location: {
        "@type": "Place",
        name: "Harrow Leisure Centre",
        address: { streetAddress: "Christchurch Ave", postalCode: "HA3 5BD" },
      },
      offers: {
        price: 10,
        priceCurrency: "GBP",
        url: "https://tickets.example/garba",
      },
    })}</script>`;
    expect(eventsFromJsonLd(html, "https://mandir.example/events")).toEqual([
      expect.objectContaining({
        key: "https://mandir.example/#garba",
        time: "19:30",
        endTime: "23:00",
        location: "Harrow Leisure Centre, Christchurch Ave, HA3 5BD",
        cost: "£10",
        ticketsUrl: "https://tickets.example/garba",
      }),
    ]);
  });

  it("says free when it is", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Event",
      name: "Bhajan Sandhya",
      startDate: "2026-12-10T19:30:00+00:00",
      offers: { price: "0", priceCurrency: "GBP" },
    })}</script>`;
    expect(eventsFromJsonLd(html, "https://mandir.example/")[0].cost).toBe(
      "Free",
    );
  });
});
