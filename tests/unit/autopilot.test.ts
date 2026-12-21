import { describe, expect, it } from "vitest";
import {
  alerts,
  type FailingSource,
  JOBS,
  jobHealth,
  type JobName,
  longFailing,
  morningEmail,
  readNight,
  type Standing,
  standingLines,
  waitingKind,
} from "@/lib/autopilot";

// The autopilot control room (decision 0041): how each job's latest run is
// judged, what needs an admin, and the morning report.

const now = new Date("2026-12-04T09:00:00Z");
const job = (name: JobName) => JOBS.find((j) => j.name === name)!;
const hoursAgo = (h: number) =>
  new Date(now.getTime() - h * 3_600_000).toISOString();
const context = { connections: 3, mayFill: 51 };
const health = (name: JobName, summary: unknown, ranHoursAgo = 5) =>
  jobHealth(
    job(name),
    { ran_at: hoursAgo(ranHoursAgo), summary },
    context,
    now,
  );

describe("jobHealth", () => {
  it("catches the daily times job looking at no mandirs (its first night)", () => {
    const first = health("times", {
      none: 0,
      same: 0,
      sites: 0,
      capped: 0,
      failed: 0,
      filled: 0,
      updated: 0,
      unchanged: 0,
      unreachable: 0,
      "nothing read": 0,
    });
    expect(first.state).toBe("warning");
    expect(first.warnings).toEqual([
      {
        code: "none",
        text: "Looked at no mandirs, though 51 mandirs have a website and no times.",
      },
    ]);
  });

  it("says what a good run did", () => {
    const good = health("times", {
      sites: 12,
      filled: 7,
      updated: 1,
      none: 3,
      unreachable: 1,
      failed: 0,
    });
    expect(good.state).toBe("ok");
    expect(good.did).toBe(
      "Looked at 12 mandirs' websites, 7 filled, 1 updated, 3 give no times, 1 couldn't be reached.",
    );
  });

  it("warns when the list couldn't be read, or most AI reads failed", () => {
    expect(health("times", { sites: 0, problem: "timeout" }).warnings).toEqual([
      {
        code: "problem",
        text: "Couldn't list the mandirs to look at: timeout",
      },
    ]);
    expect(
      health("times", { sites: 6, failed: 4 }).warnings.map((w) => w.code),
    ).toEqual(["failed-ai"]);
    // One failure in twelve is normal.
    expect(health("times", { sites: 12, failed: 1 }).state).toBe("ok");
  });

  it("warns when the connected websites weren't read, or the AI budget ran out", () => {
    expect(
      health("websites", { sites: 0 }).warnings.map((w) => w.text),
    ).toEqual(["Read no websites, though 3 are connected."]);
    expect(
      health("websites", { sites: 3, capped: true, failed: 1 }).warnings.map(
        (w) => w.code,
      ),
    ).toEqual(["failed", "budget"]);
    expect(
      health("websites", { sites: 3, published: 2, queued: 1, postersRead: 1 })
        .did,
    ).toBe(
      "Read 3 connected websites, 2 events added, 1 waiting to be checked, 1 poster read.",
    );
  });

  it("warns when the nightly clean-up failed or reads couldn't be saved", () => {
    const night = health("nightly", {
      retention: null,
      websites: { checked: 12, added: 2, failed: 1 },
      calendars: { checked: 4, added: 1, failed: 0 },
      aarti: 3,
    });
    expect(night.warnings.map((w) => w.code)).toEqual(["cleanup", "unsaved"]);
    expect(night.did).toBe(
      "Read 4 calendars and checked 12 websites, 3 new events to check, 3 aartis renewed.",
    );
  });

  it("knows a job that has stopped, or never ran", () => {
    expect(health("nightly", { retention: {} }, 40).state).toBe("late");
    // A weekly email a few days old is fine.
    expect(health("weekly", { sent: 10 }, 100).state).toBe("ok");
    expect(jobHealth(job("times"), null, context, now).state).toBe("never");
  });

  it("warns when emails failed", () => {
    expect(
      health("seva-roundup", { error: "The seva places couldn't be read." })
        .warnings,
    ).toEqual([{ code: "error", text: "The seva places couldn't be read." }]);
    expect(health("weekly", { sent: 9, failed: 2 }).warnings[0].text).toBe(
      "2 messages couldn't be sent.",
    );
  });
});

const source = (
  kind: FailingSource["kind"],
  daysAgo: number,
  id = "m1",
): FailingSource => ({
  kind,
  mandir: { id, slug: `mandir-${id}`, name: `Mandir ${id}`, town: "Leicester" },
  failingSince: hoursAgo(daysAgo * 24),
  lastOutcome: "unreachable",
});

describe("alerts", () => {
  const ok = JOBS.map((j) =>
    jobHealth(j, { ran_at: hoursAgo(2), summary: { sites: 3 } }, context, now),
  ).filter((j) => j.state === "ok");

  it("is nothing when all is well", () => {
    expect(alerts(ok, [], { spentPence: 100, capPence: 1000 }, now)).toEqual(
      [],
    );
  });

  it("asks about a page-updating job that never ran, not an email not set up", () => {
    const never = JOBS.map((j) => jobHealth(j, null, context, now));
    expect(
      alerts(never, [], { spentPence: 0, capPence: 1000 }, now).map(
        (a) => a.key,
      ),
    ).toEqual(["never:nightly", "never:websites", "never:times"]);
  });

  it("says when a job stopped, and repeats each warning", () => {
    const list = alerts(
      [health("nightly", { retention: {} }, 60), health("times", { sites: 0 })],
      [],
      { spentPence: 0, capPence: 1000 },
      now,
    );
    expect(list.map((a) => a.text)).toEqual([
      "Nightly check has stopped: it last ran 2 days ago.",
      "Daily times: Looked at no mandirs, though 51 mandirs have a website and no times.",
    ]);
  });

  it("warns near the month's AI limit", () => {
    expect(alerts([], [], { spentPence: 799, capPence: 1000 }, now)).toEqual(
      [],
    );
    expect(
      alerts([], [], { spentPence: 812, capPence: 1000 }, now)[0].text,
    ).toBe(
      "AI reading has used £8.12 of its £10.00 limit this month. When it's used up, reading stops until next month.",
    );
  });

  it("asks about a website failing for a week, not one failing since yesterday", () => {
    const list = alerts(
      [],
      [source("website", 9, "a"), source("calendar", 1, "b")],
      { spentPence: 0, capPence: 1000 },
      now,
    );
    expect(list).toEqual([
      {
        key: "source:website:a",
        text: "Mandir a, Leicester: its website hasn't been readable for 9 days. It may have moved.",
        link: "/ops/mandirs/mandir-a",
      },
    ]);
  });

  it("lists the longest failing first", () => {
    expect(
      longFailing(
        [source("website", 8, "new"), source("connected", 30, "old")],
        now,
      ).map((s) => s.mandir.id),
    ).toEqual(["old", "new"]);
  });
});

describe("one alert per website", () => {
  it("says a mandir's website once, though it's read two ways", () => {
    const list = alerts(
      [],
      [
        source("website", 9, "a"),
        source("connected", 8, "a"),
        source("calendar", 9, "a"),
      ],
      { spentPence: 0, capPence: 1000 },
      now,
    );
    expect(list.map((a) => a.text)).toEqual([
      "Mandir a, Leicester: its website hasn't been readable for 9 days. It may have moved.",
      "Mandir a, Leicester: its events calendar hasn't been readable for 9 days. It may have moved.",
    ]);
  });
});

describe("where Toran stands", () => {
  const standing: Standing = {
    mandirs: 106,
    withEvents: 38,
    events: 412,
    dateOnly: 200,
    found: 41,
    byPeople: 3,
    waiting: { website: 12, ai: 30, people: 2 },
  };

  it("sorts what waits into the queue's three piles", () => {
    expect(waitingKind({ from: "website" })).toBe("website");
    expect(waitingKind({ from: "website", read: "machine" })).toBe("ai");
    expect(waitingKind({ from: "whatsapp", read: "machine" })).toBe("ai");
    expect(waitingKind({ from: "email" })).toBe("people");
    expect(waitingKind(null)).toBe("people");
  });

  it("says what families find, what went live and what waits", () => {
    expect(standingLines(standing)).toEqual([
      "38 of 106 mandirs have an event with a time coming up (412 events in all, and 200 listed with only a date).",
      "41 events Toran found went live in the last day, and mandirs and visitors added 3.",
      "44 events waiting for a person in the review queue (12 from websites, 30 read by AI, 2 sent by people).",
    ]);
    expect(
      standingLines({
        ...standing,
        found: 0,
        byPeople: 0,
        waiting: { website: 0, ai: 0, people: 0 },
      }).slice(1),
    ).toEqual([
      "0 events Toran found went live in the last day.",
      "Nothing waiting in the review queue.",
    ]);
  });

  it("leads the morning email, and its subject", () => {
    const email = morningEmail(
      {
        night: readNight([], {}, 0),
        jobs: [],
        list: [],
        spend: { spentPence: 0, capPence: 1000 },
        standing,
      },
      "https://toran.org.uk",
    );
    expect(email.subject).toBe(
      "Toran: 41 events went live, 38 of 106 mandirs have events, nothing needs you",
    );
    expect(
      email.text.startsWith("Where Toran stands:\n\n- 38 of 106 mandirs"),
    ).toBe(true);
    expect(email.html).toContain("<strong>Where Toran stands</strong>");
  });
});

describe("linking websites", () => {
  it("warns when mandirs' websites couldn't be linked", () => {
    expect(
      health("websites", {
        sites: 3,
        linked: { added: 0, problem: "permission denied for table mandirs" },
      }).warnings.map((w) => w.text),
    ).toEqual([
      "Couldn't link mandirs' websites: permission denied for table mandirs",
    ]);
  });
});

describe("events the database refused", () => {
  it("says so first thing, with what the database said (decision 0047)", () => {
    const refusal = "permission denied for function is_mandir_admin";
    expect(
      health("websites", {
        sites: 40,
        failedWrites: 141,
        problem: refusal,
        fromQueue: { published: 0, left: 0, failed: 123, problem: refusal },
      }).warnings.map((w) => w.text),
    ).toEqual([
      `The database refused 264 events Toran tried to add or change: ${refusal}`,
    ]);
  });

  it("is quiet when nothing was refused", () => {
    expect(
      health("websites", {
        sites: 40,
        published: 12,
        failedWrites: 0,
        fromQueue: { published: 3, left: 2, failed: 0 },
      }).warnings,
    ).toEqual([]);
  });
});

describe("readNight", () => {
  it("adds up both of the night's website runs and what was logged", () => {
    const night = readNight(
      [
        {
          ran_at: hoursAgo(4),
          summary: {
            sites: 30,
            queued: 2,
            failed: 1,
            linked: { added: 0 },
            fromQueue: { published: 7, merged: 1, left: 2 },
          },
        },
        {
          ran_at: hoursAgo(6),
          summary: {
            sites: 40,
            queued: 5,
            linked: { added: 12 },
            postersAdded: 3,
            pagesAdded: 2,
          },
        },
      ],
      { added: 9, changed: 2, cancelled: 1, times: 4 },
      3,
    );
    expect(night).toEqual({
      sites: 70,
      linked: 12,
      added: 9,
      changed: 2,
      cancelled: 1,
      fromQueue: 7,
      fromPosters: 5,
      times: 4,
      // What's still waiting is the latest run's.
      queued: 2,
      byPeople: 3,
      failed: 1,
    });
  });

  it("is all noughts on a night nothing ran", () => {
    expect(readNight([], {}, 0)).toMatchObject({ sites: 0, added: 0 });
  });
});

describe("morningEmail", () => {
  const night = readNight(
    [{ ran_at: hoursAgo(4), summary: { sites: 70, linked: { added: 12 } } }],
    { added: 9, changed: 2, cancelled: 1, times: 4 },
    0,
  );
  const jobs = [
    health("websites", { sites: 70, published: 9 }),
    health("push", { sent: 3 }),
  ];
  const spend = { spentPence: 320, capPence: 1000 };

  it("says what Toran did, how each page job went, and that all is well", () => {
    const email = morningEmail(
      { night, jobs, list: [], spend },
      "https://toran.org.uk",
    );
    expect(email.subject).toBe(
      "Toran last night: 9 events added, nothing needs you",
    );
    expect(email.text).toContain(
      "Read 70 mandir websites (12 new ones linked).",
    );
    expect(email.text).toContain(
      "Added 9 events, changed 2 and cancelled 1, to follow mandirs' websites.",
    );
    expect(email.text).toContain("Took daily times from 4 mandirs' websites.");
    expect(email.text).not.toContain("posters and pages");
    expect(email.text).toContain("Connected websites: Ran.");
    // Only the jobs that update pages.
    expect(email.text).not.toContain("Phone notifications");
    expect(email.text).toContain("Nothing needs you.");
    expect(email.text).toContain("AI reading this month: £3.20 of £10.00.");
    expect(email.text).toContain("https://toran.org.uk/ops/autopilot");
  });

  it("lists what needs an admin, with links, and escapes names", () => {
    const email = morningEmail(
      {
        night,
        jobs,
        list: [
          {
            key: "source:website:x",
            text: "Shree <Ram> Mandir, Leicester: its website hasn't been readable for 9 days.",
            link: "/ops/mandirs/shree-ram",
          },
        ],
        spend,
      },
      "https://toran.org.uk",
    );
    expect(email.subject).toBe(
      "Toran last night: 9 events added, 1 thing needs you",
    );
    expect(email.text).toContain("https://toran.org.uk/ops/mandirs/shree-ram");
    expect(email.html).toContain("Shree &lt;Ram&gt; Mandir");
    expect(email.html).not.toContain("<Ram>");
  });
});
