import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CopyText } from "@/components/copy-text";
import { FigureTile } from "@/components/ops-figures";
import { OpsPage } from "@/components/ops-page";
import { cardClass, Loading, Notice } from "@/components/ui";
import { requireToranAdmin } from "@/lib/auth";
import { londonToUtc } from "@/lib/format";
import { change, growth, growthText } from "@/lib/growth";
import { londonDate } from "@/lib/london";
import { loadOutreach } from "@/lib/outreach-data";
import { monthStart } from "@/lib/page-text";
import { pageTitle, siteUrl } from "@/lib/site";
import { periodDays, readSummary, summarise } from "@/lib/stats";
import { createSessionClient } from "@/lib/supabase/session";

// "How Toran is doing" (decision 0043): the last seven days against the
// seven before, for Toran's team and to quote to mandirs and partners.

export const metadata: Metadata = {
  title: pageTitle("How Toran is doing · Admin"),
  robots: { index: false },
};

export default function GrowthPage() {
  return (
    <OpsPage
      path="/ops/growth"
      title="How Toran is doing"
      intro="The last seven days against the seven before: families reached, mandirs covered, events added without anyone typing them, and who to approach next."
    >
      <Suspense fallback={<Loading />}>
        <Growth />
      </Suspense>
    </OpsPage>
  );
}

async function Growth() {
  await requireToranAdmin("/ops/growth");
  await connection();
  const supabase = await createSessionClient();
  if (!supabase) {
    return <Notice tone="error">Couldn&apos;t load the figures.</Notice>;
  }
  const days = periodDays(londonDate(), 14);
  const before = days.slice(0, 7);
  const week = days.slice(7);
  const weekStart = londonToUtc(week[0], "00:00")!.toISOString();
  const [counts, mandirs, added, actions, budget, spent] = await Promise.all([
    supabase.rpc("daily_count_summary", { since: days[0] }),
    loadOutreach(supabase),
    supabase
      .from("events")
      .select("origin")
      .gte("created_at", weekStart)
      .neq("status", "removed")
      .limit(5000),
    supabase
      .from("autopilot_actions")
      .select("kind")
      .gte("at", weekStart)
      .limit(5000),
    supabase.from("ai_budget").select("monthly_cap_pence").maybeSingle(),
    supabase.from("ai_spend").select("pence").gte("at", monthStart()),
  ]);
  if (counts.error || !mandirs) {
    return <Notice tone="error">Couldn&apos;t load the figures.</Notice>;
  }
  const summary = readSummary(counts.data);
  const thisWeek = summarise(summary, week).totals;
  const lastWeek = summarise(summary, before).totals;
  const tally = (rows: { [k: string]: unknown }[] | null, key: string) =>
    (rows ?? []).reduce<Record<string, number>>((t, r) => {
      const k = String(r[key] ?? "");
      t[k] = (t[k] ?? 0) + 1;
      return t;
    }, {});
  const g = growth({
    weekFrom: week[0],
    weekTo: week[week.length - 1],
    views: { now: thisWeek.view, before: lastWeek.view },
    saves: {
      now: thisWeek.calendar + thisWeek.subscribe,
      before: lastWeek.calendar + lastWeek.subscribe,
    },
    shares: { now: thisWeek.share, before: lastWeek.share },
    mandirs,
    addedByOrigin: tally(added.data, "origin"),
    autopilot: tally(actions.data, "kind"),
    spentPence: (spent.data ?? []).reduce((n, r) => n + Number(r.pence), 0),
    capPence: budget.data?.monthly_cap_pence ?? 1000,
  });
  const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

  return (
    <>
      <section aria-labelledby="families" className="flex flex-col gap-3">
        <h2 id="families" className="text-2xl font-bold">
          Families
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <FigureTile
            label="Views"
            value={g.families.views.now}
            note={change(g.families.views)}
          />
          <FigureTile
            label="Added to calendars"
            value={g.families.saves.now}
            note={change(g.families.saves)}
          />
          <FigureTile
            label="Shared"
            value={g.families.shares.now}
            note={change(g.families.shares)}
          />
        </dl>
      </section>

      <section aria-labelledby="mandirs" className="flex flex-col gap-3">
        <h2 id="mandirs" className="text-2xl font-bold">
          Mandirs
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <FigureTile
            label="On Toran"
            value={g.mandirs.listed}
            note={`${g.mandirs.withCommittee} run by their committee`}
          />
          <FigureTile label="Websites Toran reads" value={g.mandirs.read} />
          <FigureTile
            label="With events coming up"
            value={g.mandirs.withEvents}
            note={`${g.mandirs.withTimes} with their times shown`}
          />
        </dl>
      </section>

      <section aria-labelledby="events" className="flex flex-col gap-3">
        <h2 id="events" className="text-2xl font-bold">
          Events and the autopilot
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FigureTile label="Coming up" value={g.events.upcoming} />
          <FigureTile
            label="Added by Toran this week"
            value={g.events.byToran}
            note={`${g.events.byPeople} added by people`}
          />
          <FigureTile
            label="Autopilot changes this week"
            value={g.autopilot.changes}
          />
          <FigureTile
            label="AI reading this month"
            value={pounds(g.autopilot.spentPence)}
            note={`of ${pounds(g.autopilot.capPence)}`}
          />
        </dl>
      </section>

      <section
        aria-labelledby="next"
        className={`${cardClass} flex flex-col gap-3 p-5`}
      >
        <h2 id="next" className="text-2xl font-bold">
          Approach next
        </h2>
        {g.next.length ? (
          <ul className="flex flex-col gap-2">
            {g.next.map((m) => (
              <li
                key={m.slug}
                className="flex flex-wrap items-baseline justify-between gap-x-3"
              >
                <Link
                  href={`/ops/outreach/${m.slug}`}
                  className="font-semibold underline"
                >
                  {m.name}, {m.town}
                </Link>
                <span className="text-muted text-base">
                  {m.upcoming} upcoming {m.upcoming === 1 ? "event" : "events"}{" "}
                  · {m.views.toLocaleString("en-GB")} views
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Every mandir has a committee.</p>
        )}
      </section>

      <section aria-labelledby="share" className="flex flex-col gap-2">
        <h2 id="share" className="text-xl font-bold">
          Share this week
        </h2>
        <p className="text-muted">
          The same figures as text, to paste into an email or a message.
        </p>
        <CopyText
          text={growthText(g, siteUrl())}
          label="Copy the week as text"
        />
      </section>
    </>
  );
}
