import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  FigureTable as Table,
  FigureTile as Tile,
} from "@/components/ops-figures";
import { OpsPage } from "@/components/ops-page";
import { Loading, Notice } from "@/components/ui";
import {
  daysAgo,
  DETAILS,
  followSpeed,
  rightShare,
  SOURCES,
  summariseAccuracy,
  summariseAutoPosts,
  type Detail,
  type Source,
  type Tally,
} from "@/lib/accuracy";
import { WAIT_REASONS, type WaitReason } from "@/lib/ai-checks";
import { requireToranAdmin } from "@/lib/auth";
import { pageTitle } from "@/lib/site";
import { createSessionClient } from "@/lib/supabase/session";

export const metadata: Metadata = {
  title: pageTitle("Accuracy · Admin"),
  robots: { index: false },
};

const PERIODS = [30, 90, 365] as const;
// Pages of rows to read, a thousand at a time.
const MAX_PAGES = 20;

export default function OpsAccuracyPage(props: PageProps<"/ops/accuracy">) {
  return (
    <OpsPage
      title="Accuracy"
      intro="How often what Toran reads goes live as read, and how soon websites' changes reach it."
    >
      <Suspense fallback={<Loading />}>
        <Accuracy {...props} />
      </Suspense>
    </OpsPage>
  );
}

const percent = (share: number | null) =>
  share === null ? "–" : `${Math.round(share * 100)}%`;

const hours = (h: number | null) =>
  h === null
    ? "–"
    : h < 1
      ? "under an hour"
      : h < 48
        ? `${Math.round(h)} ${Math.round(h) === 1 ? "hour" : "hours"}`
        : `${Math.round(h / 24)} days`;

async function Accuracy({ searchParams }: PageProps<"/ops/accuracy">) {
  await requireToranAdmin("/ops/accuracy");
  const query = await searchParams;
  const days = PERIODS.find((d) => String(d) === query.days) ?? 90;
  const since = daysAgo(days);

  const supabase = await createSessionClient();
  if (!supabase) {
    return <Notice tone="error">Couldn&apos;t load the figures.</Notice>;
  }
  // Every row, a page at a time (the database sends at most a thousand).
  async function all<T>(
    read: (
      from: number,
      to: number,
    ) => PromiseLike<{ data: T[] | null; error: unknown }>,
  ): Promise<T[] | null> {
    const rows: T[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await read(page * 1000, page * 1000 + 999);
      if (error || !data) return null;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }
  const [claims, websiteEvents, corrections, changes] = await Promise.all([
    all((a, b) =>
      supabase
        .from("event_claims")
        .select(
          "mandir_id, status, read, proposed, event_id, auto_published_at, wait_reasons, confirmed_by",
        )
        .gte("created_at", since)
        .order("created_at")
        .range(a, b),
    ),
    all((a, b) =>
      supabase
        .from("events")
        .select("id, mandir_id")
        .eq("origin", "website")
        .gte("created_at", since)
        .order("created_at")
        .range(a, b),
    ),
    all((a, b) =>
      supabase
        .from("event_corrections")
        .select("event_id, changed, added, outcome")
        .gte("at", since)
        .order("at")
        .range(a, b),
    ),
    all((a, b) =>
      supabase
        .from("website_changes")
        .select("kind, changed_at, seen_at")
        .gte("seen_at", since)
        .order("seen_at")
        .range(a, b),
    ),
  ]);
  if (!claims || !websiteEvents || !corrections || !changes) {
    return <Notice tone="error">Couldn&apos;t load the figures.</Notice>;
  }

  // Website events that went live after a check are counted with the
  // check; the rest went live straight away.
  const checked = new Set(
    claims.flatMap((c) => (c.event_id ? [c.event_id] : [])),
  );
  const accuracy = summariseAccuracy({
    claims: claims.map((c) => ({
      mandirId: c.mandir_id,
      status: c.status,
      read: c.read,
      proposed: c.proposed,
      eventId: c.event_id,
    })),
    autoEvents: websiteEvents
      .filter((e) => !checked.has(e.id))
      .map((e) => ({ id: e.id, mandirId: e.mandir_id })),
    corrections: corrections.map((c) => ({
      eventId: c.event_id,
      changed: c.changed,
      added: c.added,
      outcome: c.outcome,
    })),
  });
  const auto = summariseAutoPosts(
    claims.map((c) => ({
      eventId: c.event_id,
      autoPublishedAt: c.auto_published_at,
      waitReasons: c.wait_reasons,
      confirmedBy: c.confirmed_by,
    })),
    corrections.map((c) => ({
      eventId: c.event_id,
      changed: c.changed,
      added: c.added,
      outcome: c.outcome,
    })),
  );
  const speed = followSpeed(
    changes.map((c) => ({ changedAt: c.changed_at, seenAt: c.seen_at })),
  );
  const followed = (kind: string) =>
    changes.filter((c) => c.kind === kind).length;

  const mandirIds = [...accuracy.byMandir.keys()];
  const { data: mandirs } = mandirIds.length
    ? await supabase
        .from("mandirs")
        .select("id, slug, name, town")
        .in("id", mandirIds.slice(0, 300))
    : { data: [] };
  const mandir = new Map((mandirs ?? []).map((m) => [m.id, m]));
  const tallyRow = (t: Tally) => [
    t.read,
    percent(rightShare(t)),
    t.asRead,
    t.corrected,
    t.turnedDown,
    t.waiting,
  ];
  const head = [
    "Read",
    "Right first time",
    "As read",
    "Corrected",
    "Turned down",
    "Waiting",
  ];

  return (
    <>
      <p className="text-muted">
        Every event Toran reads (from a website, a poster or message, or a
        visitor) counts once: it went live just as read, a person corrected a
        detail (before it went live or after), or it was turned down or taken
        down. &ldquo;Right first time&rdquo; is the share that went live as
        read, of those decided. A detail that was missing and filled in later
        doesn&apos;t count against it, but is shown below. Nothing here says who
        checked or corrected anything.
      </p>

      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {PERIODS.map((d) => (
          <Link
            key={d}
            href={`/ops/accuracy?days=${d}`}
            aria-current={d === days ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-base font-semibold ${
              d === days
                ? "border-ink bg-ink text-bg"
                : "border-line hover:bg-sunk"
            }`}
          >
            Last {d} days
          </Link>
        ))}
      </nav>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile
          label="Right first time"
          value={percent(rightShare(accuracy.total))}
          note={`of ${(accuracy.total.asRead + accuracy.total.corrected + accuracy.total.turnedDown).toLocaleString("en-GB")} decided`}
        />
        <Tile label="Events read" value={accuracy.total.read} />
        <Tile label="Corrected" value={accuracy.total.corrected} />
        <Tile label="Turned down" value={accuracy.total.turnedDown} />
        <Tile
          label="Website changes followed"
          value={followed("changed") + followed("cancelled")}
          note={
            speed.middle === null
              ? undefined
              : `usually within ${hours(speed.middle)}`
          }
        />
      </dl>

      <Table
        title="By where it came from"
        head={["From", ...head]}
        rows={(Object.keys(SOURCES) as Source[]).map((s) => [
          SOURCES[s],
          ...tallyRow(accuracy.bySource[s]),
        ])}
        empty="Nothing read yet."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Table
          title="Which details people put right"
          head={["Detail", "Was wrong", "Was missing"]}
          rows={(Object.keys(DETAILS) as Detail[]).map((d) => [
            DETAILS[d],
            accuracy.details[d].changed,
            accuracy.details[d].added,
          ])}
          empty="Nothing corrected yet."
        />
        <Table
          title="Following connected websites"
          head={["", "Count"]}
          rows={[
            ["Events added", followed("added")],
            ["Events changed to match", followed("changed")],
            ["Events cancelled (gone from the website)", followed("cancelled")],
            ["Changes the website gave a time for", speed.timed],
            ["Usually reached Toran within", hours(speed.middle)],
            ["Nine in ten within", hours(speed.most)],
          ]}
          empty="No connected website has changed yet."
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Table
          title="Posted by Toran (checks passed, or two sources agreed)"
          head={["", "Count"]}
          rows={
            auto.posted + auto.waited
              ? [
                  ["Posted straight away", auto.posted],
                  ["Of those, because two sources agreed", auto.agreed],
                  ["Corrected afterwards", auto.corrected],
                  ["Taken down afterwards", auto.takenDown],
                  [
                    "Right first time",
                    percent(
                      auto.posted
                        ? (auto.posted - auto.corrected - auto.takenDown) /
                            auto.posted
                        : null,
                    ),
                  ],
                  ["Waited to be checked", auto.waited],
                ]
              : []
          }
          empty="Toran hasn't read anything with AI in this period."
        />
        <Table
          title="Why AI reads waited"
          head={["Reason", "Count"]}
          rows={Object.entries(auto.reasons)
            .sort((a, b) => b[1] - a[1])
            .map(([r, n]) => [
              r in WAIT_REASONS
                ? WAIT_REASONS[r as WaitReason].replace(/^./, (c) =>
                    c.toUpperCase(),
                  )
                : r,
              n,
            ])}
          empty="None waited."
        />
      </div>

      <Table
        title="By mandir"
        head={["Mandir", ...head]}
        rows={[...accuracy.byMandir]
          .sort((a, b) => b[1].read - a[1].read)
          .slice(0, 50)
          .map(([id, t]) => {
            const m = mandir.get(id);
            return [
              m ? (
                <Link
                  key={id}
                  href={`/mandirs/${m.slug}`}
                  className="text-peacock underline"
                >
                  {m.name}, {m.town}
                </Link>
              ) : (
                id
              ),
              ...tallyRow(t),
            ];
          })}
        empty="Nothing read yet."
      />
      {accuracy.total.unknown > 0 && (
        <p className="text-muted">
          {accuracy.total.unknown.toLocaleString("en-GB")} checked before Toran
          kept what it read, so they can&apos;t be told either way.
        </p>
      )}
    </>
  );
}
