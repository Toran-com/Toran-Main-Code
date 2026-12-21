import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PosterCard } from "@/components/poster-card";
import { Badge, LoadProblem, PageHeading } from "@/components/public-shell";
import { FestivalsSkeleton } from "@/components/skeletons";
import { SubscribeCalendar } from "@/components/subscribe-calendar";
import { Notice } from "@/components/ui";
import { listFestivalDates, type FestivalDate } from "@/lib/directory";
import { calendarLabel, formatDateRange, monthOf } from "@/lib/format";
import { pageMetadata } from "@/lib/site";
import { seasonDays } from "@/lib/festival-season";
import { festivalPoster } from "@/lib/skies";
import { SEASONS } from "@/lib/seasons";
import { festivalText, localePath, pageT, seasonText } from "@/lib/i18n/page";

export async function generateMetadata(): Promise<Metadata> {
  const t = pageT();
  return pageMetadata(
    t("shell.festivals"),
    t("festivals.description"),
    localePath("/festivals"),
  );
}

export default function FestivalsPage() {
  const t = pageT();
  return (
    <div className="page-wide flex flex-col gap-6 sm:gap-10">
      <PageHeading title={t("shell.festivals")} intro={t("festivals.intro")} />
      <Suspense fallback={<FestivalsSkeleton />}>
        <Festivals />
      </Suspense>
    </div>
  );
}

async function Festivals() {
  const t = pageT();
  const result = await listFestivalDates();
  // Offered even when the dates can't be shown here.
  const subscribe = (
    <SubscribeCalendar
      path="/festivals/calendar.ics"
      title={t("festivals.calendarTitle")}
      body={t("festivals.calendarBody")}
    />
  );
  if (result.state !== "ok" || result.data.length === 0) {
    return (
      <>
        {result.state !== "ok" ? (
          <LoadProblem state={result.state} what={t("load.festivalDates")} />
        ) : (
          <Notice>{t("festivals.none")}</Notice>
        )}
        {subscribe}
      </>
    );
  }

  // The festival seasons with a page of their own, soonest first. The
  // dates already start from today (listFestivalDates), so no "today" is
  // needed and the page stays static.
  const seasons = SEASONS.flatMap((season) => {
    const main = seasonDays(result.data, season, "").find(
      (d) => d.slug === season.main,
    );
    return main ? [{ season, main }] : [];
  }).sort((a, b) => a.main.starts_on.localeCompare(b.main.starts_on));

  // Most dates haven't been checked against a panchang: said once at the
  // top, not under every festival. Only a few, and each says so itself.
  const unsure = result.data.filter((d) => !d.verified).length;
  const sayOnce = unsure > 3 && unsure * 2 > result.data.length;

  const months = new Map<string, FestivalDate[]>();
  for (const date of result.data) {
    const month = monthOf(date.starts_on);
    months.set(month, [...(months.get(month) ?? []), date]);
  }

  return (
    <>
      {/* Each season's own page, as a row of small round posters. */}
      {seasons.length > 0 && (
        <section aria-labelledby="seasons" className="flex flex-col gap-3">
          <h2
            id="seasons"
            className="font-display text-2xl leading-tight sm:text-3xl"
          >
            {t("festivals.seasons")}
          </h2>
          <ul className="-mx-4 flex snap-x scroll-px-4 [scrollbar-width:none] gap-1 overflow-x-auto px-4 pb-1 sm:-mx-8 sm:gap-3 sm:px-8 lg:-mx-12 lg:px-12">
            {seasons.map(({ season }) => (
              <li
                key={season.slug}
                className="w-28 shrink-0 snap-start sm:w-32"
              >
                <Link
                  href={localePath(`/${season.slug}`)}
                  // Said in full, since the festival's own poster is below.
                  aria-label={t("festival.atMandirs", {
                    name: seasonText(season).name,
                  })}
                  className="text-ink group flex flex-col items-center gap-2 text-center no-underline"
                >
                  <span className="border-press rounded-full border-[3px] p-1 transition-transform group-hover:scale-105">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={festivalPoster(season.main)}
                      alt=""
                      loading="lazy"
                      className="size-20 rounded-full object-cover sm:size-24"
                    />
                  </span>
                  <span className="text-base leading-tight font-bold">
                    {seasonText(season).name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-start gap-x-16 gap-y-12">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-8 sm:gap-10">
          {sayOnce && <Notice>{t("festivals.datesVary")}</Notice>}
          {/* A month is as wide as its posters, so short months share a row. */}
          <div className="flex flex-col gap-8 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-10">
            {[...months.entries()].map(([month, dates]) => (
              <section
                key={month}
                className="flex min-w-0 flex-col gap-3 sm:max-w-full"
              >
                <h2 className="font-display text-[1.75rem] leading-tight">
                  {month}
                </h2>
                <ul className="poster-grid grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.25rem),1fr))] gap-x-3 gap-y-6 sm:flex sm:flex-wrap sm:gap-x-4">
                  {dates.map((date) => (
                    <li key={date.id} className="sm:w-52">
                      <FestivalCard date={date} sayUnsure={!sayOnce} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
        <aside className="flex min-w-0 flex-[1_1_20rem] flex-col lg:sticky lg:top-28">
          {subscribe}
        </aside>
      </div>
    </>
  );
}

// A festival as its poster, with its date and a line on what it is.
function FestivalCard({
  date,
  sayUnsure,
}: {
  date: FestivalDate;
  sayUnsure: boolean;
}) {
  const t = pageT();
  const calendar = calendarLabel(date.calendar);
  const festival = date.festival && {
    slug: date.festival.slug,
    ...festivalText(date.festival.slug, date.festival),
  };
  const when = formatDateRange(date.starts_on, date.ends_on);
  return (
    <PosterCard
      slug={festival?.slug ?? ""}
      name={festival?.name ?? t("kind.festival")}
      when={calendar ? `${when} · ${calendar}` : when}
      date={date.starts_on}
      href={
        festival
          ? localePath(`/festivals/${festival.slug}`)
          : localePath("/festivals")
      }
    >
      {festival?.summary && <p className="leading-snug">{festival.summary}</p>}
      {sayUnsure && !date.verified && (
        <p>
          <Badge tone="marigold">{t("festival.dateNotChecked")}</Badge>
        </p>
      )}
    </PosterCard>
  );
}
