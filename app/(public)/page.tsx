import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventList, POSTCODE_CREDIT } from "@/components/event-list";
import { HomeStory } from "@/components/home-story";
import { JsonLd } from "@/components/json-ld";
import { LineIcon } from "@/components/line-icons";
import { LiveStrip } from "@/components/live-strip";
import { MandirCard } from "@/components/mandir-card";
import { NearMeLink } from "@/components/near-me-link";
import { Toran } from "@/components/ornaments";
import { PosterCard } from "@/components/poster-card";
import { RememberPlace } from "@/components/remember-place";
import { SectionHead } from "@/components/section-head";
import { YourMandirs, type MandirBrief } from "@/components/your-mandirs";
import { SiteFooter, SiteHeader, wideClass } from "@/components/public-shell";
import { chipClass, quietButtonClass } from "@/components/ui";
import { listFestivalDates, listMandirs } from "@/lib/directory";
import { formatDateRange, formatEventStart } from "@/lib/format";
import { regionKey } from "@/lib/i18n/client/mandirs";
import { listLiveSoon } from "@/lib/live";
import { getSeasonBanner } from "@/lib/season-banner";
import {
  listUpcomingEvents,
  positionForSearch,
  type ListedEvent,
} from "@/lib/whats-on";
import { eventPath } from "@/lib/share";
import {
  nearestFirstEachDay,
  nearTo,
  radiusFrom,
  specialFirstEachDay,
  stillOn,
} from "@/lib/whats-on-view";
import { siteUrl } from "@/lib/site";
import { siteData } from "@/lib/structured-data";
import {
  festivalText,
  localePath,
  pageLocale,
  pageT,
  seasonText,
} from "@/lib/i18n/page";
import { seasonBySlug } from "@/lib/seasons";
import { sevaSummary } from "@/lib/seva-needs";

// Only the address: the title, description and link preview picture come
// from the root layout.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// The home page (DESIGN.md): a welcome under the sky of the hour it is,
// with the headline, the main button and a street of mandirs along its
// foot; then what's on, the next festivals as posters, mandirs to look
// round, "See how Toran works", and a midnight band for committees.
export default function Home({ searchParams }: PageProps<"/">) {
  const t = pageT();
  return (
    <>
      <JsonLd data={siteData(siteUrl())} />
      <SiteHeader />
      <main className="flex min-h-[100svh] w-full flex-1 flex-col">
        <section
          data-hero
          className="hero-sky sky sky-dusk relative isolate overflow-hidden text-white"
        >
          <Toran night />
          <div aria-hidden="true" className="hero-glow -z-10" />
          <div
            className={`${wideClass} flex flex-col items-center gap-4 pt-5 text-center sm:gap-6 sm:pt-12`}
          >
            <Suspense fallback={null}>
              <SeasonLink />
            </Suspense>
            <h1 className="rise font-display max-w-4xl text-[2.625rem] leading-[0.98] tracking-tight text-balance drop-shadow-[0_2px_12px_rgb(20_10_40/0.35)] sm:text-7xl lg:text-[clamp(4.5rem,10svh,6.25rem)]">
              {t("home.tagline")}
            </h1>
            <p className="rise max-w-2xl text-lg leading-snug font-semibold text-balance text-white drop-shadow-[0_1px_8px_rgb(20_10_40/0.5)] sm:text-2xl">
              {t("home.intro")}
            </p>
            <div className="rise flex w-full max-w-md flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-3">
              <NearMeLink
                href={localePath("/whats-on")}
                className="bg-press text-on-press hover:bg-press-deep inline-flex min-h-14 items-center justify-center gap-2 rounded-full px-7 py-3.5 text-xl leading-tight font-bold text-balance no-underline shadow-[0_14px_34px_rgb(20_10_40/0.4)] transition active:scale-[0.98]"
              >
                <LineIcon name="pin" />
                {t("home.findNear")}
              </NearMeLink>
              <Link
                href={localePath("/festivals")}
                className="inline-flex min-h-14 items-center justify-center rounded-full border-2 border-white/80 bg-[#1b1436]/35 px-7 py-3 text-xl leading-tight font-bold text-balance text-white no-underline transition hover:bg-[#1b1436]/55"
              >
                {t("home.allFestivals")}
              </Link>
            </div>
          </div>
          <div aria-hidden="true" className="skyline mt-6 sm:-mt-2" />
        </section>

        <div
          className={`${wideClass} flex flex-col gap-14 pt-8 sm:gap-24 sm:pt-16`}
        >
          <Suspense fallback={null}>
            <HappeningNow />
          </Suspense>

          <Suspense fallback={null}>
            <Followed />
          </Suspense>

          {/* What's on comes first: most people open Toran to find
              something to go to. The six steps of how it works follow,
              for anyone new. */}
          <Suspense fallback={null}>
            <ComingUp searchParams={searchParams} />
          </Suspense>

          <Suspense fallback={null}>
            <FestivalsSoon />
          </Suspense>

          <Suspense fallback={null}>
            <Mandirs />
          </Suspense>

          <HomeStory />

          <Suspense fallback={null}>
            <SevaSoon />
          </Suspense>
        </div>

        {/* For committees: the mandir at night, and what to do. */}
        <section
          aria-labelledby="committees"
          className="sky sky-night relative isolate mt-16 -mb-16 overflow-hidden text-white sm:mt-28 sm:-mb-24"
        >
          <div
            className={`${wideClass} flex flex-wrap items-start gap-x-16 gap-y-8 pt-12 sm:pt-20`}
          >
            <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-4">
              <p className="text-night-accent text-lg font-bold">
                {t("shell.forMandirs")}
              </p>
              <h2
                id="committees"
                className="font-display text-[2.125rem] leading-[1.02] tracking-tight text-balance sm:text-6xl"
              >
                {t("home.committeesHeading")}
              </h2>
              <p className="max-w-lg text-lg text-white/90">
                {t("home.committeesBody")}
              </p>
              <Link
                href="/for-mandirs"
                className="bg-press text-on-press hover:bg-press-deep mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-3.5 text-lg font-bold no-underline transition active:scale-[0.98] sm:w-fit"
              >
                {t("home.committeesTitle")}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ol className="flex min-w-0 flex-[1_1_24rem] flex-col gap-3">
              {(
                [
                  "home.step1Title",
                  "home.step2Title",
                  "home.step3Title",
                ] as const
              ).map((title, i) => (
                <li
                  key={title}
                  className="flex items-center gap-4 rounded-2xl bg-white/10 px-4 py-4"
                >
                  <span
                    aria-hidden="true"
                    className="bg-press text-on-press font-display grid size-11 shrink-0 place-items-center rounded-full text-2xl"
                  >
                    {i + 1}
                  </span>
                  <span className="text-xl font-bold">{t(title)}</span>
                </li>
              ))}
            </ol>
          </div>
          {/* Fetched only as someone scrolls near it: the welcome has
              already brought the skyline of the hour. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/art/skyline-night.svg"
            alt=""
            loading="lazy"
            decoding="async"
            width={2400}
            height={670}
            className="mt-8 h-[clamp(13.5rem,27.9vw,27rem)] w-full object-cover object-bottom"
          />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

// In the weeks before a festival season, a way straight to its page.
async function SeasonLink() {
  const season = await getSeasonBanner();
  if (!season) return null;
  const t = pageT();
  const { name } = seasonText(seasonBySlug(season.slug)!);
  return (
    <Link
      href={localePath(`/${season.slug}`)}
      className="rise inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-[#1b1436]/45 px-5 py-1 text-base font-bold text-white no-underline transition-colors hover:bg-[#1b1436]/65"
    >
      {t("festival.atMandirs", { name })}
      <span aria-hidden="true">→</span>
    </Link>
  );
}

// The next festivals, each once, as posters in a row to swipe through
// (they snap into place, the next one peeking in at the edge).
async function FestivalsSoon() {
  const t = pageT();
  const result = await listFestivalDates();
  if (result.state !== "ok") return null;
  const seen = new Set<string>();
  const next = result.data
    .filter((d) => {
      if (!d.festival || seen.has(d.festival.slug)) return false;
      seen.add(d.festival.slug);
      return true;
    })
    .slice(0, 8);
  if (!next.length) return null;
  return (
    <section aria-labelledby="festivals-soon" className="flex flex-col gap-4">
      <SectionHead
        id="festivals-soon"
        title={t("home.festivalsSoon")}
        href={localePath("/festivals")}
        more={t("home.allFestivals")}
      />
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:scroll-px-8 sm:gap-4 sm:px-8 lg:-mx-12 lg:scroll-px-12 lg:px-12">
        {next.map((d) => (
          <li
            key={d.id}
            className="w-[13.5rem] shrink-0 snap-start sm:w-[17rem]"
          >
            <PosterCard
              slug={d.festival!.slug}
              name={festivalText(d.festival!.slug, d.festival!).name}
              when={formatDateRange(d.starts_on, d.ends_on)}
              date={d.starts_on}
              href={localePath(`/festivals/${d.festival!.slug}`)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

// Seva being asked for, with the way to the Seva page. Nothing when no
// mandir is asking.
async function SevaSoon() {
  const t = pageT();
  const seva = await sevaSummary();
  if (!seva?.events) return null;
  return (
    <section
      aria-labelledby="seva-soon"
      className="reveal bg-tile border-tile-line flex flex-wrap items-center gap-x-10 gap-y-5 rounded-3xl border p-6 sm:p-10"
    >
      <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-2">
        <h2
          id="seva-soon"
          className="font-display text-[1.75rem] leading-tight tracking-tight sm:text-5xl"
        >
          {t("home.sevaTitle")}
        </h2>
        <p className="text-muted text-lg">{t("sevaList.intro")}</p>
      </div>
      <div className="flex flex-col items-start gap-3">
        <p className="text-leaf-ink text-xl font-bold">
          {t.count("sevaList.count", seva.events)} ·{" "}
          {t.count("sevaList.free", seva.places)}
        </p>
        <Link href={localePath("/seva")} className={quietButtonClass}>
          {t("home.sevaLink")}
        </Link>
      </div>
    </section>
  );
}

// The next few events, straight from What's on: near the place this
// phone chose before (RememberPlace brings it here as ?near=), or
// anywhere.
async function ComingUp({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const t = pageT();
  const query = await searchParams;
  // Worked out per visit: it says "Today" and leaves off what's over.
  await connection();
  const near = String(query.near ?? "")
    .trim()
    .slice(0, 10);
  const within = radiusFrom(query.within);
  const [result, origin] = await Promise.all([
    listUpcomingEvents(),
    near ? positionForSearch(near) : Promise.resolve(null),
  ]);
  if (result.state !== "ok" || result.data.length === 0) return null;
  // Only what's still to come, each day's special events first.
  const now = new Date();
  const published = specialFirstEachDay(
    stillOn(result.data, now).filter((e) => e.status === "published"),
  );
  const position = origin && origin !== "unavailable" ? origin : null;
  const nearby = position
    ? specialFirstEachDay(
        nearestFirstEachDay(nearTo(published, position, within)),
      ).slice(0, 6)
    : [];
  const place = near.toUpperCase();
  const params = new URLSearchParams({ near });
  if (within !== 15) params.set("within", String(within));
  return (
    <section
      aria-labelledby="coming-up"
      className="flex min-w-0 flex-col gap-4"
    >
      <RememberPlace
        page={localePath("/")}
        near={near}
        within={within}
        status={
          !near
            ? "none"
            : origin === "unavailable"
              ? "unavailable"
              : origin
                ? "found"
                : "unknown"
        }
      />
      <SectionHead
        id="coming-up"
        title={
          nearby.length ? t("home.comingUpNear", { place }) : t("home.comingUp")
        }
      />
      <EventList
        events={nearby.length ? nearby : nearTo(published.slice(0, 6), null, 0)}
        now={now}
      />
      {/* Only the next six here; the rest is one tap away at the end too. */}
      <Link
        href={localePath(nearby.length ? `/whats-on?${params}` : "/whats-on")}
        className={`${quietButtonClass} self-start no-underline`}
      >
        {t("home.seeAll")} →
      </Link>
      {nearby.length > 0 && (
        <p className="text-muted text-base">{POSTCODE_CREDIT}</p>
      )}
    </section>
  );
}

// "Your mandirs": every mandir's name and next event, for the browser to
// show the ones this phone follows (components/your-mandirs.tsx).
// "Happening now", while something is (decision 0026): worked out on the
// visitor's phone, so it shows nothing at all on a quiet evening.
async function HappeningNow() {
  const result = await listLiveSoon();
  if (result.state !== "ok" || result.data.length === 0) return null;
  return <LiveStrip events={result.data} href={localePath("/live")} />;
}

async function Followed() {
  const [mandirs, events] = await Promise.all([
    listMandirs(),
    listUpcomingEvents(),
  ]);
  if (mandirs.state !== "ok") return null;
  const gujarati = pageLocale() === "gu";
  const next = new Map<string, ListedEvent>();
  for (const e of events.state === "ok" ? events.data : []) {
    if (e.status !== "published") continue;
    const soonest = next.get(e.mandir.slug);
    if (!soonest || e.next_starts_at < soonest.next_starts_at) {
      next.set(e.mandir.slug, e);
    }
  }
  const brief: Record<string, MandirBrief> = {};
  for (const m of mandirs.data) {
    const e = next.get(m.slug);
    brief[m.slug] = {
      name: m.name,
      path: localePath(`/mandirs/${m.slug}`),
      tradition: m.tradition,
      photo_path: m.photo_path,
      next: e
        ? {
            title: (gujarati && e.title_gu) || e.title,
            when: formatEventStart(e.next_starts_at, e.all_day),
            path: localePath(eventPath(m.slug, e.id)),
          }
        : null,
    };
  }
  return <YourMandirs mandirs={brief} />;
}

// Mandirs to look round: those with something on soon, as pictures to
// swipe, then every region with how many it has. The way to the mandir
// list shows even when the counts can't be loaded.
async function Mandirs() {
  const t = pageT();
  const [result, events] = await Promise.all([
    listMandirs(),
    listUpcomingEvents(),
  ]);
  const browse = (
    <Link
      href={localePath("/mandirs")}
      className={`${quietButtonClass} w-full sm:w-fit`}
    >
      {t("home.mandirs")}
    </Link>
  );
  if (result.state !== "ok" || result.data.length === 0) {
    return <p>{browse}</p>;
  }
  const counts = new Map<string, number>();
  for (const m of result.data) {
    counts.set(m.region, (counts.get(m.region) ?? 0) + 1);
  }
  const regions = [...counts].sort((a, b) => b[1] - a[1]);
  // One each, soonest first, those with a photo of their own leading.
  const next = new Map<string, ListedEvent>();
  for (const e of events.state === "ok" ? events.data : []) {
    if (e.status === "published" && !e.all_day && !next.has(e.mandir.slug)) {
      next.set(e.mandir.slug, e);
    }
  }
  const shown = result.data
    .filter((m) => next.has(m.slug))
    .sort(
      (a, b) =>
        Number(!!b.photo_path) - Number(!!a.photo_path) ||
        next
          .get(a.slug)!
          .next_starts_at.localeCompare(next.get(b.slug)!.next_starts_at),
    )
    .slice(0, 10);
  return (
    <section aria-labelledby="mandirs" className="flex flex-col gap-4">
      <SectionHead
        id="mandirs"
        title={t("home.mandirCount", { count: result.data.length })}
        href={localePath("/mandirs")}
        more={t("home.mandirs")}
      />
      {shown.length > 0 && (
        <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:scroll-px-8 sm:gap-4 sm:px-8 lg:-mx-12 lg:scroll-px-12 lg:px-12">
          {shown.map((m) => {
            const e = next.get(m.slug)!;
            return (
              <li
                key={m.slug}
                className="w-[16.5rem] shrink-0 snap-start sm:w-[20rem]"
              >
                <MandirCard
                  mandir={m}
                  href={localePath(`/mandirs/${m.slug}`)}
                  next={{
                    when: formatEventStart(e.next_starts_at, e.all_day),
                    title: e.title,
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <ul className="flex flex-wrap gap-2">
        {regions.map(([region, count]) => {
          const key = regionKey(region);
          return (
            <li key={region}>
              <Link
                href={`${localePath("/whats-on")}?region=${encodeURIComponent(region)}`}
                prefetch={false}
                className={chipClass(false)}
              >
                {key ? t(key) : region}
                <span className="text-muted font-semibold">{count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
