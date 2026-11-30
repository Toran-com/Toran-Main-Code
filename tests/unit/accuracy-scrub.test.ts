import { describe, expect, it } from "vitest";
import {
  emailMask,
  scrub,
  scrubIcs,
  skeleton,
  timesOnly,
} from "../accuracy/scrub";
import { likeness, matchDates, score, type Answer } from "../accuracy/score";

// The accuracy test set keeps only event data, and no one's details
// (decision 0035).
describe("cutting a saved website down", () => {
  it("keeps the tags Toran reads, without the page's words", () => {
    const page = skeleton(`
      <html><head><meta name="generator" content="WordPress 6.8">
      <meta name="description" content="Call Rameshbhai on 07700 900123">
      <script src="/wp-content/x.js?v=1"></script><script>var secret = 1</script></head>
      <body><p>Rameshbhai will lead the bhajan.</p>
      <a href="/events" class="nav">Our events</a>
      <a href="mailto:ramesh@example.com">Email Ramesh</a>
      <a href="/gallery/photo.jpg">A photo</a>
      <img src="/poster.jpg" alt="Poster with Rameshbhai">
      <iframe src="https://calendar.google.com/calendar/embed?src=mandir%40gmail.com"></iframe>
      </body></html>`);
    expect(page).toContain('<a href="/events"></a>');
    expect(page).toContain('<script src="/wp-content/x.js?v=1">');
    expect(page).toContain('content="WordPress 6.8"');
    expect(page).toContain("calendar.google.com");
    for (const gone of [
      "Rameshbhai",
      "07700",
      "ramesh@",
      "secret",
      "photo.jpg",
      "poster.jpg",
      "Our events",
    ]) {
      expect(page).not.toContain(gone);
    }
  });

  it("keeps only the times a description gives", () => {
    expect(timesOnly("<p>Join Rameshbhai from 11:30am, lunch at 1pm</p>")).toBe(
      "11:30am 1pm",
    );
    expect(timesOnly("All welcome")).toBe("–");
    expect(timesOnly("")).toBe("");
  });

  it("keeps a calendar's events, not who organises them", () => {
    const ics = scrubIcs(
      [
        "BEGIN:VCALENDAR",
        "X-WR-CALNAME:Ramesh's calendar",
        "BEGIN:VEVENT",
        "SUMMARY:Bhajan",
        "DTSTART:20261205T190000Z",
        "ORGANIZER;CN=Ramesh Patel:mailto:ramesh@example.com",
        "ATTENDEE;CN=Priya:mailto:priya@example.com",
        "DESCRIPTION:Led by Ramesh from 7pm",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "SUMMARY:Long gone",
        "DTSTART:20200101T190000Z",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
      "2026-11-29",
    );
    expect(ics).toContain("SUMMARY:Bhajan");
    expect(ics).toContain("DESCRIPTION:7pm");
    for (const gone of ["Ramesh", "Priya", "Long gone"]) {
      expect(ics).not.toContain(gone);
    }
  });

  it("keeps an events list's fields Toran reads, nothing else", () => {
    const { body } = scrub(
      {
        status: 200,
        type: "application/json",
        body: JSON.stringify({
          events: [
            {
              id: 7,
              title: "Diwali",
              start_date: "2026-11-08 18:00:00",
              organizer: [{ organizer: "Ramesh", phone: "07700 900123" }],
              description: "<p>Contact Ramesh. Starts 6pm</p>",
              image: { url: "https://mandir.example/ramesh.jpg" },
            },
          ],
        }),
      },
      "https://mandir.example/wp-json/tribe/events/v1/events",
      "2026-11-01",
      emailMask(),
    );
    expect(JSON.parse(body!)).toEqual({
      events: [
        {
          id: 7,
          title: "Diwali",
          start_date: "2026-11-08 18:00:00",
          description: "6pm",
        },
      ],
    });
  });

  it("hides email addresses the same way everywhere, and phone numbers in addresses", () => {
    const mask = emailMask();
    expect(mask("src=mandir%40gmail.com and mandir@gmail.com")).toBe(
      "src=calendar1%40example.org and calendar1@example.org",
    );
    expect(mask("/form?text=Contact+07985249494+for+quote")).toBe(
      "/form?text=Contact+[phone]+for+quote",
    );
  });
});

describe("scoring", () => {
  const answer = (over: Partial<Answer> = {}): Answer => ({
    title: "Sri Advaita Acarya -- Appearance",
    date: "2027-02-13",
    time: "",
    end: "",
    place: "",
    price: "",
    ...over,
  });

  it("matches each date once, to the closest name", () => {
    const shown = [
      {
        ...answer({
          title: "(Fast till noon) for Sri Advaita Acarya Appearance",
        }),
        event: 0,
      },
      { ...answer(), event: 1 },
    ];
    expect(matchDates([answer()], shown)).toEqual([[0, 1]]);
    expect(score([answer()], shown)).toMatchObject({ found: 1, extra: 1 });
  });

  it("knows a name Toran tidied", () => {
    expect(
      likeness("Ekadasi Viratham / ஏகாதசி விரதம்", "Ekadasi Viratham"),
    ).toBe(1);
    expect(likeness("Diwali", "Navratri")).toBe(0);
  });
});
