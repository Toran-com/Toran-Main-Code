import type { Metadata } from "next";
import Link from "next/link";
import { Morph, morphName } from "@/components/morph";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EventCardView } from "@/components/event-card-view";
import { MandirCover } from "@/components/mandir-cover";
import { AskToPost } from "@/components/ask-to-post";
import { FollowButton } from "@/components/follow";
import { MandirNotices } from "@/components/mandir-notices";
import { CallAndDirections, directionsTo } from "@/components/call-directions";
import { GlobeIcon, PlayIcon } from "@/components/icons";
import { photoUrl } from "@/lib/mandir-photo";
import { JsonLd } from "@/components/json-ld";
import { Badge, LoadProblem } from "@/components/public-shell";
import { ReadAloud } from "@/components/read-aloud";
import { ShareButtons } from "@/components/share-buttons";
import { SubscribeCalendar } from "@/components/subscribe-calendar";
import { OpeningTimes, OpenNowBadge } from "@/components/opening-times";
import { VisitingInfo } from "@/components/visiting-info";
import {
  actionTileClass,
  actionTilesClass,
  buttonClass,
  quietButtonClass,
} from "@/components/ui";
import {
  getMandir,
  listMandirs,
  type MandirDetails,
  type MandirEvent,
} from "@/lib/directory";
import { kindLabel, sourceLabel } from "@/lib/event-kinds";
import {
  dateLocale,
  formatEventStart,
  formatSpokenStart,
  websiteLabel,
} from "@/lib/format";
import { readingText } from "@/lib/read-aloud";
import { isCalendarDay } from "@/lib/calendar-days";
import { describeRule } from "@/lib/recurrence";
import { eventPath } from "@/lib/share";
import { pageMetadata, pageTitle, siteUrl } from "@/lib/site";
import { breadcrumbData, eventData, mandirData } from "@/lib/structured-data";
import { regionKey } from "@/lib/i18n/client/mandirs";
import {
  localePath,
  pageLocale,
  pageT,
  seasonText,
  storedLang,
} from "@/lib/i18n/page";
import { mandirKit } from "@/lib/season-kit";

// Every mandir page is fully static. A mandir added after the build is
// rendered on its first visit (which waits for it), so an unknown address
// gets a proper 404 rather than a page that streams "not found".
export const ensureStatic = "navigation";

// A build without a database still needs one path to check the page
// against; it shows "not found".
const NO_MANDIRS = "no-mandirs-yet";

export async function generateStaticParams() {
  const result = await listMandirs();
  const slugs = result.state === "ok" ? result.data.map((m) => m.slug) : [];
  return (slugs.length ? slugs : [NO_MANDIRS]).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/mandirs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await getMandir(slug);
  if (result.state !== "ok" || !result.data) return { title: pageTitle() };
  const { name, town } = result.data;
  return pageMetadata(
    `${name}, ${town}`,
    pageT()("mandir.description", { name, town }),
    localePath(`/mandirs/${slug}`),
  );
}

export default async function MandirPage({
  params,
}: PageProps<"/mandirs/[slug]">) {
  const { slug } = await params;
  const t = pageT();
  const [result, kit] = await Promise.all([getMandir(slug), mandirKit(slug)]);
  if (result.state === "not connected") notFound();
  if (result.state === "unavailable") {
    return <LoadProblem state="unavailable" what={t("load.mandirPage")} />;
  }
  if (!result.data) notFound();
  // Ekadashi, Purnima and the like the mandir's calendar marks aren't
  // events to go to: folded away under its events, and left out of
  // everything else on the page (decision 0049).
  const days = result.data.events.filter(isCalendarDay);
  const mandir = {
    ...result.data,
    events: result.data.events.filter((e) => !isCalendarDay(e)),
  };

  return (
    <div className="page-wide flex flex-col gap-10 sm:gap-14">
      <JsonLd
        data={mandirData(mandir, `${siteUrl()}/mandirs/${mandir.slug}`)}
      />
      <JsonLd
        data={breadcrumbData([
          { name: "Toran", url: `${siteUrl()}/` },
          { name: t("shell.mandirs"), url: `${siteUrl()}/mandirs` },
          { name: mandir.name, url: `${siteUrl()}/mandirs/${mandir.slug}` },
        ])}
      />
      {/* Its picture across the page (its own photo, or a drawing in its
          tradition's style), then its name and what people come for. */}
      <header className="flex flex-col gap-4">
        <Link
          href={localePath("/mandirs")}
          className="text-peacock inline-flex min-h-11 items-center self-start font-bold no-underline hover:underline"
        >
          {t("mandir.all")}
        </Link>
        <div className="grid grid-cols-1 gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,28rem)] lg:items-center xl:gap-x-16">
          {mandir.photo_path ? (
            <MandirPhoto
              path={mandir.photo_path}
              alt={t("mandir.photoAlt", { name: mandir.name })}
            />
          ) : (
            <MandirCover
              mandir={mandir}
              eager
              className="-mx-4 -mt-3 aspect-[16/9] w-[calc(100%+2rem)] max-w-none sm:mx-0 sm:mt-0 sm:w-full sm:rounded-3xl"
            />
          )}
          <div className="rise flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2.5">
              <Morph name={morphName.mandir(mandir.slug)}>
                <h1
                  lang={storedLang()}
                  className="font-display text-[2.25rem] leading-[1.02] tracking-tight break-words sm:text-5xl"
                >
                  {mandir.name}
                </h1>
              </Morph>
              <p className="text-muted text-lg leading-snug">
                {mandir.town}, {regionName(mandir.region)}
                {mandir.tradition && ` · ${mandir.tradition}`}
              </p>
              <div className="flex flex-wrap items-center gap-2 empty:hidden">
                {mandir.status === "claimed" && (
                  <Badge tone="leaf">
                    <span aria-hidden="true">✓ </span>
                    {t("mandir.runByCommittee")}
                  </Badge>
                )}
                <OpenNowBadge hours={mandir.opening_hours} />
              </div>
            </div>
            {/* Before the buttons: "Closed today" matters before Directions. */}
            <MandirNotices notices={mandir.notices} />
            <FollowButton slug={mandir.slug} />
            <QuickLinks mandir={mandir} />
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-x-16 gap-y-12">
        <section
          aria-labelledby="whats-on"
          className="flex min-w-0 flex-[999_1_34rem] flex-col"
        >
          <h2
            id="whats-on"
            className="font-display mb-4 text-[1.75rem] leading-tight sm:text-4xl"
          >
            {t("shell.whatsOn")}
          </h2>
          {mandir.events.length ? (
            <ul className="grid gap-3">
              {mandir.events.map((event) => (
                <li key={event.id}>
                  <EventRow event={event} mandir={mandir} />
                </li>
              ))}
            </ul>
          ) : (
            <NoEvents
              website={mandir.website}
              ask={
                <AskToPost
                  slug={mandir.slug}
                  name={mandir.name}
                  url={`${siteUrl()}/for-mandirs`}
                  quiet
                />
              }
            />
          )}
          {days.length > 0 && (
            <details className="border-line mt-4 rounded-2xl border px-4 py-2">
              <summary className="cursor-pointer py-2 text-lg font-semibold">
                {t("mandir.calendarDays", { count: days.length })}
              </summary>
              <p className="text-muted mt-2 text-base">
                {t("mandir.calendarDaysNote")}
              </p>
              <ul className="mt-2 flex flex-col gap-1">
                {days.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={localePath(eventPath(mandir.slug, d.id))}
                      className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                    >
                      {formatEventStart(d.next_starts_at, true)} · {d.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <More
            links={[
              {
                href: localePath(`/mandirs/${mandir.slug}/tell-us`),
                label: t("mandir.tellUs"),
              },
              mandir.events.length > 0 && {
                href: localePath(`/mandirs/${mandir.slug}/print`),
                label: t("mandir.print"),
              },
              kit && {
                href: `/mandirs/${mandir.slug}/kit/${kit.season.slug}`,
                label: t("mandir.kit", {
                  period: seasonText(kit.season).period,
                }),
              },
              {
                href: localePath("/festivals"),
                label: t("mandir.festivalDates"),
              },
            ]}
          />
        </section>

        <aside className="flex min-w-0 flex-[1_1_20rem] flex-col gap-8">
          <SubscribeCalendar
            path={`/mandirs/${mandir.slug}/calendar.ics`}
            title={t("mandir.calendarTitle")}
            body={t("mandir.calendarBody", { name: mandir.name })}
          />
          <Facts mandir={mandir} />
          <OpeningTimes
            hours={mandir.opening_hours}
            aartis={mandir.aarti_times}
            fromWebsite={mandir.times_from === "website"}
          />
          <VisitingInfo
            facilities={mandir.facilities}
            note={mandir.visiting_note}
            phone={mandir.phone}
          />
          {mandir.status === "claimed" &&
            (mandir.request_types ?? []).length > 0 && (
              <section
                aria-labelledby="requests"
                className="bg-sunk flex flex-col gap-3 rounded-3xl p-6"
              >
                <h2 id="requests" className="text-xl font-semibold">
                  {t("request.cardTitle")}
                </h2>
                <p className="text-muted">{t("request.cardBody")}</p>
                <ul className="flex flex-wrap gap-2">
                  {mandir.request_types.map((r) => (
                    <li
                      key={r}
                      className="bg-surface rounded-full px-3 py-1 text-base"
                    >
                      {r}
                    </li>
                  ))}
                </ul>
                <Link
                  href={localePath(`/mandirs/${mandir.slug}/request`)}
                  className={`${buttonClass} self-start`}
                >
                  {t("request.button")}
                </Link>
              </section>
            )}
          <Link
            href={localePath("/first-visit")}
            className="text-peacock inline-flex min-h-11 items-center self-start font-semibold"
          >
            {t("firstVisit.link")} →
          </Link>
          {/* Events found on its website, but no committee on Toran yet:
              families can ask it to join (with nothing coming up, the ask
              is in "No events listed yet" instead). */}
          {mandir.status !== "claimed" && mandir.events.length > 0 && (
            <AskToPost
              slug={mandir.slug}
              name={mandir.name}
              url={`${siteUrl()}/for-mandirs`}
            />
          )}
          <section
            aria-labelledby="committee"
            className="bg-sunk flex flex-col gap-3 rounded-3xl p-6"
          >
            <h2 id="committee" className="text-xl font-semibold">
              {t("mandir.committeeTitle")}
            </h2>
            {mandir.status === "claimed" ? (
              <p className="text-muted">
                {t("mandir.claimedBefore")}{" "}
                <Link href="/account" className="text-peacock underline">
                  {t("mandir.logIn")}
                </Link>{" "}
                {t("mandir.claimedAfter")}
              </p>
            ) : (
              <p className="text-muted">{t("mandir.lookAfterBody")}</p>
            )}
            <Link
              href={localePath(`/mandirs/${mandir.slug}/claim`)}
              className={`${quietButtonClass} self-start`}
            >
              {t("mandir.lookAfter")}
            </Link>
          </section>
          <Link
            prefetch={false}
            href={`/corrections?page=${encodeURIComponent(`/mandirs/${mandir.slug}`)}`}
            className="text-muted inline-flex min-h-11 items-center self-center text-base"
          >
            {t("page.somethingWrong")}
          </Link>
        </aside>
      </div>
    </div>
  );
}

// The mandir and its next few events in a few sentences, for "Read
// aloud".
function spokenMandir(mandir: MandirDetails): string {
  const t = pageT();
  const gu = pageLocale() === "gu";
  return readingText([
    `${mandir.name}, ${mandir.town}`,
    mandir.tradition,
    mandir.events.length > 0 && t("shell.whatsOn"),
    ...mandir.events
      .slice(0, 5)
      .map(
        (e) =>
          `${gu && e.title_gu ? e.title_gu : e.title}: ${formatSpokenStart(e.next_starts_at, e.all_day)}`,
      ),
    mandir.getting_there,
  ]);
}

function Facts({ mandir }: { mandir: MandirDetails }) {
  const t = pageT();
  const directions = directionsTo(mandir);
  const rows: { label: string; value: ReactNode }[] = [];
  if (mandir.postcode && directions) {
    rows.push({
      label: t("mandir.postcode"),
      value: (
        <>
          {mandir.postcode} ·{" "}
          <a href={directions} className="text-peacock font-semibold underline">
            {t("mandir.directions")}
          </a>
        </>
      ),
    });
  }
  if (mandir.website) {
    rows.push({
      label: t("mandir.website"),
      value: (
        <a
          href={mandir.website}
          rel="noopener"
          className="text-peacock font-semibold break-all underline"
        >
          {websiteLabel(mandir.website)}
        </a>
      ),
    });
  }
  if (mandir.phone) {
    rows.push({
      label: t("mandir.phone"),
      value: (
        <a
          href={`tel:${mandir.phone.replace(/\s/g, "")}`}
          className="underline"
        >
          {mandir.phone}
        </a>
      ),
    });
  }
  if (mandir.charity_number) {
    rows.push({ label: t("mandir.charity"), value: mandir.charity_number });
  }
  if (!rows.length && !mandir.getting_there) return null;

  return (
    <section aria-labelledby="about" className="flex flex-col gap-2">
      <h2 id="about" className="text-xl font-semibold">
        {t("mandir.about")}
      </h2>
      <dl className="divide-line border-line flex flex-col divide-y border-y">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-3"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {mandir.getting_there && (
        <div className="flex flex-col gap-1 pt-1">
          <h3 className="font-semibold">{t("mandir.gettingThere")}</h3>
          <p className="text-muted whitespace-pre-line">
            {mandir.getting_there}
          </p>
        </div>
      )}
    </section>
  );
}

// The things people most often want, in one tap: directions and a call
// first, then its own website, its live stream, giving, sharing the page
// and hearing it read aloud, as tiles.
function QuickLinks({ mandir }: { mandir: MandirDetails }) {
  const t = pageT();
  return (
    <div className={actionTilesClass}>
      <CallAndDirections mandir={mandir} />
      {mandir.website && (
        <a href={mandir.website} rel="noopener" className={actionTileClass}>
          <GlobeIcon />
          {t("mandir.website")}
        </a>
      )}
      {mandir.live_url && (
        <a href={mandir.live_url} rel="noopener" className={actionTileClass}>
          <PlayIcon />
          {isYouTube(mandir.live_url)
            ? t("mandir.watchYouTube")
            : t("mandir.watchLive")}
        </a>
      )}
      {mandir.donate_url && (
        <a href={mandir.donate_url} rel="noopener" className={actionTileClass}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
          </svg>
          {t("mandir.give")}
        </a>
      )}
      <ShareButtons
        label={t("mandir.share")}
        text={t("mandir.shareText", { name: mandir.name, town: mandir.town })}
        path={localePath(`/mandirs/${mandir.slug}`)}
        copy={false}
        tile
      />
      <ReadAloud text={spokenMandir(mandir)} tile />
    </div>
  );
}

// One of the mandir's events as a tidy row: its date tile, name, time,
// a line of what it is and its badges. The whole row opens the event's
// page, which has the calendar, sharing and plan buttons.
function EventRow({
  event,
  mandir,
}: {
  event: MandirEvent;
  mandir: MandirDetails;
}) {
  const t = pageT();
  const cancelled = event.status === "cancelled";
  const rule = event.recurrence && describeRule(event.recurrence, event.origin);
  const kind = kindLabel(event.kind);
  const confirmed =
    event.confirmed_at &&
    t("mandir.confirmedOn", {
      date: new Intl.DateTimeFormat(dateLocale(), {
        timeZone: "Europe/London",
        day: "numeric",
        month: "short",
      }).format(new Date(event.confirmed_at)),
    });
  const summary = (pageLocale() === "gu" && event.summary_gu) || event.summary;
  return (
    <EventCardView
      id={event.id}
      id2={`event-${event.id}`}
      href={localePath(eventPath(mandir.slug, event.id))}
      title={event.title}
      titleGu={event.title_gu}
      kind={event.kind}
      at={event.next_starts_at}
      allDay={event.all_day}
      when={formatEventStart(event.next_starts_at, event.all_day)}
      rule={rule}
      cancelled={cancelled}
      lang={storedLang()}
    >
      {event.venue_name && (
        <p className="font-semibold">
          {t("event.atVenue", { venue: event.venue_name })}
        </p>
      )}
      {summary && <p className="text-muted line-clamp-2">{summary}</p>}
      {(cancelled || confirmed || kind || event.tickets_needed) && (
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-base">
          {cancelled && <Badge tone="kumkum">{t("event.cancelled")}</Badge>}
          {event.tickets_needed && (
            <Badge tone="marigold">{t("event.bookFirstBadge")}</Badge>
          )}
          {kind && <span className="text-muted">{kind}</span>}
          {kind && (confirmed || sourceLabel(event)) && (
            <span aria-hidden="true" className="text-muted -mx-0.5">
              ·
            </span>
          )}
          {confirmed ? (
            <span className="text-leaf-ink font-semibold">
              <span aria-hidden="true">✓ </span>
              {confirmed}
            </span>
          ) : (
            sourceLabel(event) && (
              <span className="text-muted">{sourceLabel(event)}</span>
            )
          )}
        </p>
      )}
      <JsonLd
        data={eventData(
          event,
          mandir,
          `${siteUrl()}${eventPath(mandir.slug, event.id)}`,
        )}
      />
    </EventCardView>
  );
}

// The other things to do from here, together under "More" rather than
// loose links under the events.
function More({
  links,
}: {
  links: (false | null | undefined | { href: string; label: string })[];
}) {
  const t = pageT();
  const shown = links.filter((l) => !!l);
  return (
    <section aria-labelledby="more" className="flex flex-col gap-2 pt-8">
      <h2 id="more" className="text-xl font-semibold">
        {t("mandir.more")}
      </h2>
      <ul className="divide-line border-line flex flex-col divide-y border-y">
        {shown.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              className="text-peacock flex min-h-12 items-center py-3 font-semibold no-underline hover:underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NoEvents({
  website,
  ask,
}: {
  website: string | null;
  // "Ask them to post on Toran".
  ask: ReactNode;
}) {
  const t = pageT();
  return (
    <div className="bg-sunk mt-2 rounded-3xl p-6">
      <p className="font-semibold">{t("whatsOn.noneYet")}</p>
      <p className="text-muted">
        {t("mandir.asking")}{" "}
        {website ? (
          <>
            {t("mandir.untilThenCheck")}{" "}
            <a href={website} rel="noopener" className="text-peacock underline">
              {websiteLabel(website)}
            </a>{" "}
            {t("mandir.orNoticeboard")}
          </>
        ) : (
          <>{t("mandir.untilThenNoticeboard")}</>
        )}
      </p>
      <div className="mt-5">{ask}</div>
    </div>
  );
}

// A region in the page's language, or as stored if it has no translation.
function regionName(region: string): string {
  const key = regionKey(region);
  return key ? pageT()(key) : region;
}

// The committee's photo of the mandir, full width. A phone always gets
// the small copy (tens of kilobytes); only a laptop-sized screen gets the
// larger one.
function MandirPhoto({ path, alt }: { path: string; alt: string }) {
  const small = photoUrl(path, 640);
  const large = photoUrl(path, 1200);
  if (!small || !large) return null;
  return (
    <picture className="relative -mx-4 -mt-3 block sm:mx-0 sm:mt-0">
      <source media="(min-width: 1024px)" srcSet={large} />
      <img
        src={small}
        alt={alt}
        width={640}
        height={360}
        decoding="async"
        className="bg-sunk aspect-[16/9] w-full object-cover sm:rounded-3xl"
      />
    </picture>
  );
}

// A YouTube address (youtube.com, m.youtube.com, youtu.be), for "Watch on
// YouTube" rather than "Watch live".
function isYouTube(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^(www|m)\./, "");
    return host === "youtube.com" || host === "youtu.be";
  } catch {
    return false;
  }
}
