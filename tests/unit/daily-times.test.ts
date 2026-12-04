import { describe, expect, it } from "vitest";
import {
  cleanTimes,
  clocksIn,
  mayFillTimes,
  mentionsDailyTimes,
  parseTimes,
  timesExcerpt,
  timesLinks,
  timesText,
  type ReadTimes,
} from "@/lib/daily-times";

// A mandir's daily times from its own website (decision 0040): the rules
// that decide what's sent to be read and what's kept, without the AI.

const read = (over: Partial<ReadTimes>): ReadTimes => ({
  forThisMandir: true,
  opening: [],
  aartis: [],
  ...over,
});

describe("clocksIn", () => {
  it("reads the usual ways of writing a time", () => {
    const found = clocksIn(
      "Mangla aarti 7am, Rajbhog 11.30 a.m., Sandhya 7:00 pm, Shayan 20:30, 12 noon",
    );
    for (const clock of ["07:00", "11:30", "19:00", "20:30", "12:00"]) {
      expect(found.has(clock)).toBe(true);
    }
  });

  it("keeps both halves of the day for a time without am or pm", () => {
    const found = clocksIn("Darshan 9:30 to 1:00");
    expect(found.has("09:30")).toBe(true);
    expect(found.has("13:00")).toBe(true);
  });

  it("reads the first of a range, on either side of midday", () => {
    expect(clocksIn("Bhajans 7–8pm").has("19:00")).toBe(true);
    expect(clocksIn("Open 9 to 12.30 pm").has("09:00")).toBe(true);
  });

  it("doesn't take prices, dates or bare numbers for times", () => {
    expect([...clocksIn("Thali £7.50 on 12 March, room 5")]).toEqual([]);
  });
});

describe("what's sent to be read", () => {
  it("is a page that talks about aartis or darshan and gives times", () => {
    expect(
      mentionsDailyTimes("Darshan: 7:30am – 12:30pm and 4pm – 8pm daily"),
    ).toBe(true);
    // Times, but nothing about the mandir's own.
    expect(mentionsDailyTimes("Bus 7:30 and 8:30 from the station")).toBe(
      false,
    );
    // Aarti, but no times.
    expect(mentionsDailyTimes("Join us for aarti every evening")).toBe(false);
  });

  it("keeps footers, where times often are, and leaves out menus and contacts", () => {
    const html = `<body><nav><a href="/">Home</a> Aarti</nav><main>Welcome</main>
      <footer>Temple timings: 8am – 1pm, 4pm – 8pm. Call 020 8123 4567 or email
      priest@mandir.example</footer></body>`;
    const text = timesText(html);
    expect(text).toContain("Temple timings: 8am – 1pm");
    expect(text).not.toContain("Home");
    expect(text).not.toContain("020 8123 4567");
    expect(text).not.toContain("priest@mandir.example");
  });

  it("is just the parts around talk of times", () => {
    const text = `${"News about the hall. ".repeat(100)}Daily aarti at 7:00 and 19:00.${" Building fund appeal.".repeat(100)}`;
    const excerpt = timesExcerpt(text);
    expect(excerpt).toContain("Daily aarti at 7:00 and 19:00.");
    expect(excerpt.length).toBeLessThan(1100);
    expect(timesExcerpt("Nothing about it here")).toBe("");
  });

  it("follows links to a timings page on the same website, best first", () => {
    const html = `<a href="/about-us">About us</a>
      <a href="https://other.example/timings">Elsewhere</a>
      <a href="/visit">Plan a visit</a>
      <a href="/darshan-timings">Darshan</a>
      <a href="/patrika.pdf">Timings PDF</a>`;
    expect(timesLinks(html, "https://mandir.example/")).toEqual([
      "https://mandir.example/darshan-timings",
      "https://mandir.example/about-us",
    ]);
  });
});

describe("cleanTimes", () => {
  const words =
    "Opening times: Monday to Friday 7:30am – 12:00pm and 4pm – 8pm. Weekends 7:30am – 8pm. Mangla aarti 7:30am, Sandhya aarti 7pm. Abhishekam on Sundays 10am.";

  it("keeps what's written on the page", () => {
    const times = cleanTimes(
      read({
        opening: [
          { days: [1, 2, 3, 4, 5], opens: "07:30", closes: "12:00" },
          { days: [1, 2, 3, 4, 5], opens: "16:00", closes: "20:00" },
          { days: [6, 7], opens: "07:30", closes: "20:00" },
        ],
        aartis: [
          { name: "Sandhya aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "19:00" },
          { name: "Mangla aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "07:30" },
          { name: "Abhishekam", days: [7], time: "10:00" },
        ],
      }),
      words,
    );
    expect(times.left).toBe(0);
    expect(times.sessions).toHaveLength(12);
    expect(times.sessions.filter((s) => s.day === 1)).toEqual([
      { day: 1, opens: "07:30", closes: "12:00" },
      { day: 1, opens: "16:00", closes: "20:00" },
    ]);
    expect(times.aartis).toEqual([
      { name: "Mangla aarti", time: "07:30" },
      { name: "Abhishekam", time: "10:00", days: [7] },
      { name: "Sandhya aarti", time: "19:00" },
    ]);
  });

  it("leaves out a time that isn't on the page", () => {
    const times = cleanTimes(
      read({
        aartis: [
          { name: "Shayan aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "21:00" },
          { name: "Sandhya aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "19:00" },
        ],
      }),
      words,
    );
    expect(times.aartis.map((a) => a.name)).toEqual(["Sandhya aarti"]);
    expect(times.left).toBe(1);
  });

  it("leaves out closing before opening, overlaps, made-up days and long names", () => {
    const times = cleanTimes(
      read({
        opening: [
          { days: [1], opens: "12:00", closes: "07:30" },
          { days: [2], opens: "07:30", closes: "20:00" },
          { days: [2], opens: "16:00", closes: "20:00" },
          { days: [9], opens: "07:30", closes: "12:00" },
        ],
        aartis: [
          {
            name: "Sandhya aarti with bhajans and prasad for all the family",
            days: [1, 2, 3, 4, 5, 6, 7],
            time: "19:00",
          },
        ],
      }),
      words,
    );
    expect(times.sessions).toEqual([
      { day: 2, opens: "07:30", closes: "20:00" },
    ]);
    expect(times.aartis[0].name).toBe("Sandhya aarti with bhajans and prasad");
    expect(times.left).toBe(2);
  });

  it("leaves out a name that isn't the page's own", () => {
    const times = cleanTimes(
      read({
        aartis: [
          {
            name: "Visit our sponsor",
            days: [1, 2, 3, 4, 5, 6, 7],
            time: "19:00",
          },
          { name: "Evening aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "19:00" },
        ],
      }),
      words,
    );
    expect(times.aartis.map((a) => a.name)).toEqual(["Evening aarti"]);
    expect(times.left).toBe(1);
  });

  it("keeps nothing when the words are another mandir's", () => {
    const times = cleanTimes(
      read({
        forThisMandir: false,
        aartis: [{ name: "Aarti", days: [1], time: "19:00" }],
      }),
      words,
    );
    expect(times).toEqual({ sessions: [], aartis: [], left: 0 });
  });

  it("keeps at most six aartis", () => {
    const many = "Aartis: 6am 7am 8am 9am 10am 11am 12 noon";
    const times = cleanTimes(
      read({
        aartis: [
          "06:00",
          "07:00",
          "08:00",
          "09:00",
          "10:00",
          "11:00",
          "12:00",
        ].map((time, i) => ({
          name: `Aarti ${i + 1}`,
          days: [1, 2, 3, 4, 5, 6, 7],
          time,
        })),
      }),
      many,
    );
    expect(times.aartis).toHaveLength(6);
    expect(times.left).toBe(1);
  });
});

describe("mayFillTimes", () => {
  it("fills a page with no times, or Toran's own, never a person's", () => {
    const none = { times_from: null, opening_hours: null, aarti_times: null };
    expect(mayFillTimes(none)).toBe(true);
    expect(
      mayFillTimes({ ...none, times_from: "website", aarti_times: [] }),
    ).toBe(true);
    // Times a person took off stay off.
    expect(mayFillTimes({ ...none, times_from: "declined" })).toBe(false);
    // Empty lists are no times either.
    expect(mayFillTimes({ ...none, opening_hours: [], aarti_times: [] })).toBe(
      true,
    );
    expect(
      mayFillTimes({
        ...none,
        aarti_times: [{ name: "Aarti", time: "19:00" }],
      }),
    ).toBe(false);
  });
});

describe("parseTimes", () => {
  it("reads any shape of answer safely", () => {
    expect(parseTimes(null)).toEqual({
      forThisMandir: false,
      opening: [],
      aartis: [],
    });
    expect(
      parseTimes({
        for_this_mandir: true,
        aartis: [{ name: " Aarti ", days: [1, "2", 3.5], time: "19:00" }],
      }),
    ).toEqual({
      forThisMandir: true,
      opening: [],
      aartis: [{ name: "Aarti", days: [1], time: "19:00" }],
    });
  });
});
