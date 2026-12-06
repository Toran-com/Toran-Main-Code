import { describe, expect, it } from "vitest";
import { feedAddress } from "@/lib/calendar-feed";
import { checkEvent, type EventInput } from "@/lib/event-form";
import { pageWords } from "@/lib/page-text";
import { toEventInputs } from "@/lib/poster-reader";
import {
  googleCalendarFeeds,
  mentionsSchedule,
  writesEventsOut,
} from "@/lib/website-events";

// Reading more of mandirs' websites: calendars embedded the older way,
// weekly programmes written out, and pages wrapped in one big form.

const FEED =
  "https://calendar.google.com/calendar/ical/6rkebg9jc7divbv0i9cs5972b4%40group.calendar.google.com/public/basic.ics";

describe("Google Calendars embedded the older way", () => {
  // As Bedford Hindu Temple's Google Site embeds its calendar.
  const html = `<iframe aria-label="Calendar, Temple Events (Public)" src="https://www.google.com/calendar/embed?color=%23ffad46&amp;src=6rkebg9jc7divbv0i9cs5972b4@group.calendar.google.com"></iframe>`;

  it("are found on the page", () => {
    expect(googleCalendarFeeds(html)).toEqual([FEED]);
  });

  it("can be given as a calendar's address", () => {
    expect(
      feedAddress(
        "https://www.google.com/calendar/embed?src=6rkebg9jc7divbv0i9cs5972b4@group.calendar.google.com",
      ),
    ).toEqual({ ok: true, url: FEED });
  });

  it("but not any page on www.google.com", () => {
    expect(
      googleCalendarFeeds(`<a href="https://www.google.com/maps?q=x">`),
    ).toEqual([]);
  });
});

describe("mentionsSchedule", () => {
  it("spots a weekly programme written out", () => {
    // As Shirdi Sai Baba Temple's home page has it.
    expect(
      mentionsSchedule(
        "<p>Hanuman Chalisa: Every Saturday 1:30 pm To 3:30 pm.</p>",
      ),
    ).toBe(true);
    expect(
      mentionsSchedule(
        "<p>Bal Vikas on Sundays 10am. Bhajans on Tuesdays at 7.30pm.</p>",
      ),
    ).toBe(true);
    expect(
      mentionsSchedule("<p>Each Thursday night Palki service is 8:00 PM</p>"),
    ).toBe(true);
  });

  it("doesn't count one day with a time, or days without times", () => {
    expect(mentionsSchedule("<p>Saturday 2pm: AGM</p>")).toBe(false);
    expect(
      mentionsSchedule(
        "<p>Open Monday to Sunday. Closed on bank holidays.</p>",
      ),
    ).toBe(false);
    expect(mentionsSchedule("<p>Open daily 8.00am - 2.00pm</p>")).toBe(false);
    // Words that only start like a day.
    expect(
      mentionsSchedule("<p>Satsang monthly at 7pm; a wedding at 2pm</p>"),
    ).toBe(false);
  });

  it("counts as writing events out, as dates do", () => {
    expect(writesEventsOut("<p>Every Saturday 1:30 pm</p>")).toBe(true);
    expect(
      writesEventsOut("<p>Diwali on 8th November, Annakut 10 Nov</p>"),
    ).toBe(true);
    expect(writesEventsOut("<p>Welcome to our mandir</p>")).toBe(false);
  });
});

describe("pageWords: a page wrapped in one form", () => {
  const programme = "Hanuman Chalisa every Saturday at 1:30 pm. ".repeat(12);

  it("keeps the page's words (ASP.NET sites put the whole page in a form)", () => {
    const html = `<body><form method="post" action="./" id="form1"><p>${programme}</p></form></body>`;
    expect(pageWords(html)).toContain("Hanuman Chalisa every Saturday");
  });

  it("still leaves out a small form, such as a search box", () => {
    const html = `<body><p>${programme}</p><form><label>Search the site</label><input></form></body>`;
    expect(pageWords(html)).not.toContain("Search the site");
  });
});

describe("toEventInputs: an event held every week", () => {
  const raw = {
    title: "Hanuman Chalisa",
    title_gu: "",
    date: "2026-12-05",
    end_date: "",
    repeat: "weekly",
    year_written: false,
    time: "13:30",
    summary: "",
    summary_gu: "",
    kind: "other",
    weekday: "Saturday",
    notice: "on",
  };

  it("repeats weekly from its next date, and can be published", () => {
    const [e] = toEventInputs({ events: [raw] }, "2026-12-03");
    expect(e).toMatchObject({
      title: "Hanuman Chalisa",
      date: "2026-12-05",
      repeat: "weekly",
      until: "",
    });
    // Checked as on the day it was read, not whenever the tests run.
    expect(
      checkEvent(e as EventInput, new Date("2026-12-03T12:00:00Z")).ok,
    ).toBe(true);
  });

  it("is a one-off when the AI says it doesn't repeat", () => {
    const [e] = toEventInputs(
      { events: [{ ...raw, repeat: "none" }] },
      "2026-12-03",
    );
    expect(e.repeat).toBe("none");
  });
});
