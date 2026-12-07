import { describe, expect, it } from "vitest";
import {
  emailMessage,
  mailtoLink,
  type OutreachMandir,
  outreachOrder,
  readOutreach,
  whatsappLink,
  whatsappMessage,
  whatToranDoes,
} from "@/lib/outreach";

// The outreach kit (decision 0043): who to talk to first, and messages that
// only say what's true.

const mandir = (over: Partial<OutreachMandir> = {}): OutreachMandir => ({
  id: "m1",
  slug: "shri-ram-mandir",
  name: "Shri Ram Mandir",
  town: "Leicester",
  region: "East Midlands",
  status: "listed",
  website: "https://shri-ram.example/",
  committee: 0,
  linked: true,
  hasTimes: false,
  upcoming: 0,
  fromWebsite: 0,
  views: 0,
  followers: 0,
  asks: 0,
  ...over,
});
const links = {
  page: "https://toran.org.uk/mandirs/shri-ram-mandir",
  join: "https://toran.org.uk/join?mandir=shri-ram-mandir",
};

describe("whatToranDoes", () => {
  it("says only what's true", () => {
    expect(whatToranDoes(mandir())).toEqual([
      "Shri Ram Mandir has its own page on Toran, ready for your events.",
    ]);
    expect(
      whatToranDoes(
        mandir({
          upcoming: 14,
          fromWebsite: 14,
          hasTimes: true,
          views: 1320,
          followers: 1,
          asks: 3,
        }),
      ),
    ).toEqual([
      "Toran lists 14 upcoming events at Shri Ram Mandir, all read from your own website.",
      "Your opening and aarti times are on it too.",
      "In the last 30 days, your page and events were looked at 1,320 times.",
      "1 person follows it to hear about new events.",
      "3 families have asked for Shri Ram Mandir's events to be on Toran.",
    ]);
    expect(whatToranDoes(mandir({ upcoming: 5, fromWebsite: 2 }))[0]).toBe(
      "Toran lists 5 upcoming events at Shri Ram Mandir, 2 of them read from your own website.",
    );
  });
});

describe("the messages", () => {
  it("are ready to send, with the join link", () => {
    const text = whatsappMessage(
      mandir({ upcoming: 3, fromWebsite: 3 }),
      links,
    );
    expect(text).toMatch(/^Namaste,\n\nShri Ram Mandir is already on Toran/);
    expect(text).toContain("Toran lists 3 upcoming events");
    expect(text).toContain(`Join here: ${links.join}`);
    expect(text).not.toMatch(/\b0 /);
    const email = emailMessage(mandir({ upcoming: 3 }), links);
    expect(email.subject).toBe("Shri Ram Mandir is already on Toran");
    expect(emailMessage(mandir(), links).subject).toBe(
      "Shri Ram Mandir's page on Toran is ready",
    );
    expect(email.body).toContain(
      "- check and fix anything Toran puts on for you",
    );
  });

  it("open WhatsApp and email with the message filled in", () => {
    expect(whatsappLink("Namaste & hello")).toBe(
      "https://wa.me/?text=Namaste%20%26%20hello",
    );
    expect(mailtoLink({ subject: "A b", body: "c\nd" })).toBe(
      "mailto:?subject=A%20b&body=c%0Ad",
    );
  });
});

describe("outreachOrder", () => {
  it("puts mandirs with no committee first, those Toran does most for first", () => {
    const list = [
      mandir({ slug: "quiet", name: "Quiet" }),
      mandir({ slug: "busy", name: "Busy", upcoming: 9 }),
      mandir({ slug: "seen", name: "Seen", views: 50 }),
      mandir({ slug: "joined", name: "Joined", upcoming: 20, committee: 2 }),
    ];
    expect(outreachOrder(list).map((m) => m.slug)).toEqual([
      "busy",
      "seen",
      "quiet",
    ]);
    expect(outreachOrder(list, { all: true })[0].slug).toBe("joined");
  });

  it("reads the database's rows safely", () => {
    expect(readOutreach(null)).toEqual([]);
    expect(
      readOutreach([{ slug: "a", name: "A", upcoming: 2, has_times: true }]),
    ).toMatchObject([{ slug: "a", name: "A", upcoming: 2, hasTimes: true }]);
  });
});
