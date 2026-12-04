import { describe, expect, it } from "vitest";
import {
  alertEmail,
  alerts,
  type FailingSource,
  JOBS,
  jobHealth,
  type JobName,
  longFailing,
  readLastLook,
  shouldEmail,
} from "@/lib/autopilot";

// The autopilot control room (decision 0041): how each job's latest run is
// judged, what needs an admin, and when that's emailed.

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
    ).toEqual(["failed"]);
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

describe("shouldEmail", () => {
  const a = { key: "times:none", text: "x", link: "/ops/autopilot" };
  const b = { key: "spend", text: "y", link: "/ops/websites" };

  it("emails something new, once", () => {
    expect(shouldEmail([a], null, now)).toBe(true);
    expect(
      shouldEmail([a], { keys: ["times:none"], emailedAt: hoursAgo(20) }, now),
    ).toBe(false);
    expect(
      shouldEmail(
        [a, b],
        { keys: ["times:none"], emailedAt: hoursAgo(20) },
        now,
      ),
    ).toBe(true);
  });

  it("reminds weekly while something lasts, and never when all is well", () => {
    expect(
      shouldEmail(
        [a],
        { keys: ["times:none"], emailedAt: hoursAgo(24 * 7) },
        now,
      ),
    ).toBe(true);
    expect(shouldEmail([], { keys: [], emailedAt: null }, now)).toBe(false);
  });

  it("reads the last look safely", () => {
    expect(readLastLook(null)).toBeNull();
    expect(
      readLastLook({ keys: ["spend", 3], emailed_at: "2026-12-01T05:00:00Z" }),
    ).toEqual({ keys: ["spend"], emailedAt: "2026-12-01T05:00:00Z" });
  });
});

describe("alertEmail", () => {
  it("lists what needs an admin, with links, and escapes names", () => {
    const email = alertEmail(
      [
        {
          key: "source:website:x",
          text: "Shree <Ram> Mandir, Leicester: its website hasn't been readable for 9 days.",
          link: "/ops/mandirs/shree-ram",
        },
      ],
      "https://toran.org.uk",
    );
    expect(email.subject).toBe("Toran's autopilot: 1 thing needs you");
    expect(email.text).toContain("https://toran.org.uk/ops/mandirs/shree-ram");
    expect(email.text).toContain("https://toran.org.uk/ops/autopilot");
    expect(email.html).toContain("Shree &lt;Ram&gt; Mandir");
    expect(email.html).not.toContain("<Ram>");
  });
});
