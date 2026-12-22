import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Empty } from "@/components/empty";
import { EventList, POSTCODE_CREDIT } from "@/components/event-list";
import { EventsMapView } from "@/components/events-map-view";
import { FollowedOnly } from "@/components/follow";
import { KindIcon } from "@/components/kind-icon";
import { PlanLink } from "@/components/plan";
import { PlacePicker } from "@/components/place-picker";
import { LoadProblem, PageHeading } from "@/components/public-shell";
import { WhatsOnSkeleton } from "@/components/skeletons";
import {
  chipClass,
  Notice,
  pillButtonClass,
  quietButtonClass,
} from "@/components/ui";
import { EVENT_KINDS, isEventKind, kindLabel } from "@/lib/event-kinds";
import { dateTileParts, londonDate } from "@/lib/format";
import { cleanSlugs } from "@/lib/follow";
import { regionKey } from "@/lib/i18n/client/mandirs";
import {
  EVENT_LANGUAGES,
  type EventLanguage,
  isEventLanguage,
  languageLabel,
} from "@/lib/event-languages";
import { REGIONS } from "@/lib/mandir-form";
import { pageMetadata } from "@/lib/site";
import { listUpcomingEvents, positionForSearch } from "@/lib/whats-on";
import {
  datesFor,
  dayFrom,
  firstDays,
  LONG_LIST,
  longDayHeading,
  nearestFirstEachDay,
  specialFirstEachDay,
  nearTo,
  nextDays,
  onDays,
  PER_DAY,
  pinsFor,
  RADII,
  radiusFrom,
  stillOn,
  whenFrom,
  type When,
} from "@/lib/whats-on-view";
import { pageT, localePath } from "@/lib/i18n/page";

export async function generateMetadata(): Promise<Metadata> {
  const t = pageT();
  return pageMetadata(
    t("whatsOn.title"),
    t("whatsOn.description"),
    localePath("/whats-on"),
  );
}

export default function WhatsOnPage(props: PageProps<"/whats-on">) {
  const t = pageT();
  // The choices along the top (where, which day, what kind), then the
  // events as cards, as many side by side as fit.
  return (
    <div className="page-wide flex flex-col gap-3 sm:gap-6">
      <PageHeading
        title={t("whatsOn.title")}
        // On a phone the events come sooner without it.
        intro={<span className="max-sm:hidden">{t("whatsOn.intro")}</span>}
      />
      <Suspense fallback={<WhatsOnSkeleton />}>
        <WhatsOn {...props} />
      </Suspense>
    </div>
  );
}

async function WhatsOn({ searchParams }: PageProps<"/whats-on">) {
  const t = pageT();
  const query = await searchParams;
  // The list says "Today" and "Tomorrow", so it's worked out per visit,
  // never ahead of time (for example when a link to it is prefetched).
  await connection();
  const near = String(query.near ?? "")
    .trim()
    .slice(0, 10);
  const within = radiusFrom(query.within);
  const region = String(query.region ?? "");
  const type = String(query.type ?? "");
  const asked = String(query.lang ?? "");
  const lang = isEventLanguage(asked) ? asked : "";
  const kind = isEventKind(type) ? type : "";
  const day = dayFrom(query.day);
  // "Today" or "This weekend" (a single day, from "more on this day", wins).
  const when = day ? "" : whenFrom(query.when);
  const view = query.view === "map" ? "map" : "list";
  // The mandirs followed on the visitor's phone, when they ask for those.
  const mandirs = cleanSlugs(query.mandirs);

  const [result, origin] = await Promise.all([
    listUpcomingEvents(),
    near ? positionForSearch(near) : Promise.resolve(null),
  ]);

  // Past the first week of a long list, when asked for.
  const later = query.later === "1";

  // Links that change one choice and keep the others.
  const here = (change: {
    type?: string;
    lang?: string;
    region?: string;
    day?: string;
    when?: When;
    view?: string;
    mandirs?: string;
    near?: string;
    within?: number;
    later?: boolean;
  }) => {
    const params = new URLSearchParams();
    const n = change.near ?? near;
    const w2 = change.within ?? within;
    if (n) params.set("near", n);
    if (n && w2 !== 15) params.set("within", String(w2));
    const r = change.region ?? region;
    const k = change.type ?? kind;
    // Choosing a day forgets "today" or "this weekend", and the other way.
    const d = change.day ?? (change.when === undefined ? day : "");
    const w = change.when ?? (change.day === undefined ? when : "");
    if (r) params.set("region", r);
    if (k) params.set("type", k);
    const l = change.lang ?? lang;
    if (l) params.set("lang", l);
    if (d) params.set("day", d);
    if (w) params.set("when", w);
    if ((change.view ?? view) === "map") params.set("view", "map");
    const m = change.mandirs ?? mandirs.join(",");
    if (m) params.set("mandirs", m);
    if (change.later) params.set("later", "1");
    const q = params.toString().replace(/%2C/g, ",");
    return q ? `${localePath("/whats-on")}?${q}` : localePath("/whats-on");
  };

  const keep = new URLSearchParams();
  if (kind) keep.set("type", kind);
  if (lang) keep.set("lang", lang);
  if (day) keep.set("day", day);
  if (when) keep.set("when", when);
  if (view === "map") keep.set("view", "map");
  if (mandirs.length) keep.set("mandirs", mandirs.join(","));
  const place = (
    <PlacePicker
      page={localePath("/whats-on")}
      near={near}
      within={within}
      radii={RADII}
      status={
        !near
          ? "none"
          : origin === "unavailable"
            ? "unavailable"
            : origin
              ? "found"
              : "unknown"
      }
      region={region}
      keep={keep.toString()}
      pick={query.pick === "1"}
    />
  );

  if (result.state !== "ok") {
    return (
      <>
        {place}
        <LoadProblem state={result.state} what={t("load.eventList")} />
      </>
    );
  }

  let problem: string | null = null;
  let position = null;
  if (near && origin === "unavailable") {
    problem = t("whatsOn.lookupFailed");
  } else if (near && !origin) {
    problem = t("whatsOn.notFound", { place: near });
  } else if (origin && origin !== "unavailable") {
    position = origin;
  }

  // What's over is left off, so "Today" is what's on now or later.
  const current = stillOn(result.data, new Date());
  const chosen = onDays(
    current.filter(
      (e) =>
        (!region || e.mandir.region === region) &&
        (!kind || e.kind === kind) &&
        (!lang || e.languages.includes(lang)) &&
        (!mandirs.length || mandirs.includes(e.mandir.slug)),
    ),
    day ? [day] : datesFor(when, londonDate()),
  );
  // Near a place: each day's events nearest first.
  const nearby = nearTo(chosen, position, within);
  // Each day's special events before the everyday ones (daily aarti).
  const events = specialFirstEachDay(
    position ? nearestFirstEachDay(nearby) : nearby,
  );
  const long =
    !position &&
    !region &&
    !kind &&
    !lang &&
    !day &&
    !when &&
    !mandirs.length &&
    events.length > LONG_LIST;

  // A long list stops after its first week, unless the rest is asked for
  // or a day is chosen.
  const soon =
    events.length > LONG_LIST && !day && !when && !later
      ? firstDays(events)
      : events;

  // What narrows the list, each with a way to take it off.
  const active = [
    region && {
      label: regionKey(region) ? t(regionKey(region)!) : region,
      href: here({ region: "" }),
    },
    lang && {
      label: languageLabel(lang),
      href: here({ lang: "" }),
    },
    // A day beyond the row of dates.
    day &&
      !nextDays(londonDate(), 22).includes(day) && {
        label: longDayHeading(day),
        href: here({ day: "" }),
      },
    mandirs.length > 0 && {
      label: t("whatsOn.followed"),
      href: here({ mandirs: "" }),
    },
  ].filter((f): f is { label: string; href: string } => !!f);

  // The days to choose from: the next three weeks, with a dot under those
  // that have something on, whatever else is chosen.
  const today = londonDate();
  const onAny = new Set(
    nearTo(
      current.filter(
        (e) =>
          (!region || e.mandir.region === region) &&
          (!kind || e.kind === kind) &&
          (!lang || e.languages.includes(lang)) &&
          (!mandirs.length || mandirs.includes(e.mandir.slug)),
      ),
      position,
      within,
    ).map((e) => londonDate(new Date(e.next_starts_at))),
  );
  // Today has its own button.
  const days = nextDays(today, 22).slice(1);
  const kinds = Object.keys(EVENT_KINDS).filter(
    (k) => k !== "other" && (k === kind || current.some((e) => e.kind === k)),
  );
  const row =
    "-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 py-1 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12";

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex flex-col gap-2 sm:gap-3">
        <div className="flex items-stretch gap-2 sm:gap-3">
          <div className="min-w-0 flex-1 sm:max-w-md">{place}</div>
          <Filters
            key={`${region}|${lang}`}
            region={region}
            lang={lang}
            languages={EVENT_LANGUAGES.filter((code) =>
              current.some((e) => e.languages.includes(code)),
            )}
            count={(region ? 1 : 0) + (lang ? 1 : 0)}
            here={here}
          />
        </div>
        {/* Which day: today, the weekend, or a date. */}
        <nav aria-label={t("whatsOn.when")} className={row}>
          {(["today", "weekend"] as const).map((w) => (
            <Link
              key={w}
              href={here({ when: when === w ? "" : w })}
              aria-current={when === w ? "page" : undefined}
              className={`flex h-[4.25rem] shrink-0 items-center justify-center rounded-2xl border px-4 text-base leading-tight font-bold no-underline transition-colors ${
                when === w
                  ? "border-ink bg-ink text-bg"
                  : "border-line bg-surface text-ink hover:border-line-strong"
              }`}
            >
              {w === "today" ? t("whatsOn.today") : t("whatsOn.weekend")}
            </Link>
          ))}
          {days.map((d) => {
            const { weekday, day: number, month } = dateTileParts(d);
            const on = day === d;
            const has = onAny.has(d);
            return (
              <Link
                key={d}
                href={here({ day: on ? "" : d })}
                prefetch={false}
                aria-current={on ? "page" : undefined}
                className={`flex h-[4.25rem] w-[3.5rem] shrink-0 flex-col items-center justify-center rounded-2xl border no-underline transition-colors ${
                  on
                    ? "border-ink bg-ink text-bg"
                    : `border-line bg-surface hover:border-line-strong ${has ? "text-ink" : "text-muted"}`
                }`}
              >
                <span className="text-base leading-none font-semibold">
                  {weekday}{" "}
                </span>
                <span className="font-display text-2xl leading-[1.15]">
                  {number}
                </span>
                {/* "Tue 22 Dec" to a screen reader. */}
                <span className="sr-only">
                  {` ${month.charAt(0)}${month.slice(1).toLowerCase()}`}
                </span>
                <span
                  className={`size-1.5 rounded-full ${has ? "bg-press" : "bg-transparent"}`}
                />
              </Link>
            );
          })}
        </nav>
        {/* What kind, each with its symbol. */}
        <nav aria-label={t("whatsOn.type")} className={row}>
          <Link
            href={here({ type: "" })}
            aria-current={kind ? undefined : "page"}
            className={chipClass(!kind)}
          >
            {t("whatsOn.anyType")}
          </Link>
          {kinds.map((k) => (
            <Link
              key={k}
              href={here({ type: k === kind ? "" : k })}
              aria-current={k === kind ? "page" : undefined}
              className={chipClass(k === kind)}
            >
              <KindIcon kind={k} className="size-5" />
              {kindLabel(k)}
            </Link>
          ))}
          <Link href={localePath("/regular")} className={chipClass(false)}>
            {t("whatsOn.regular")}
            <span aria-hidden="true">→</span>
          </Link>
        </nav>
        {active.length > 0 && (
          <ul aria-label={t("whatsOn.chosen")} className="flex flex-wrap gap-2">
            {active.map((f) => (
              <li key={f.href}>
                <Link
                  href={f.href}
                  aria-label={t("whatsOn.removeFilter", { filter: f.label })}
                  className="bg-press/20 text-ink hover:bg-press/35 inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-1.5 text-base font-bold no-underline transition-colors"
                >
                  {f.label}
                  <span aria-hidden="true">✕</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <p className="font-bold" aria-live="polite">
            {t.count("whatsOn.count", events.length)}
            {position &&
              events.length > 1 &&
              view === "list" &&
              t("whatsOn.nearestFirst")}
          </p>
          {!mandirs.length && <FollowedOnly href={here({})} />}
          <PlanLink />
        </div>
        <nav
          aria-label={t("whatsOn.showAs")}
          className="bg-sunk flex rounded-full p-1"
        >
          {(["list", "map"] as const).map((v) => (
            <Link
              key={v}
              href={here({ view: v })}
              aria-current={view === v ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-base font-bold no-underline transition-colors ${
                view === v
                  ? "bg-surface text-ink shadow-card"
                  : "text-muted hover:text-ink"
              }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {v === "map" ? (
                  <>
                    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                    <circle cx="12" cy="9.5" r="2.5" />
                  </>
                ) : (
                  <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
                )}
              </svg>
              {v === "list" ? t("whatsOn.list") : t("whatsOn.map")}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {problem && <Notice tone="error">{problem}</Notice>}
        {events.length && view === "map" ? (
          <EventsMapView pins={pinsFor(events)} origin={position} />
        ) : events.length ? (
          <>
            <EventList
              events={soon}
              now={new Date()}
              more={
                long
                  ? { perDay: PER_DAY, href: (d) => here({ day: d }) }
                  : undefined
              }
            />
            {soon.length < events.length && (
              <Link
                href={here({ later: true })}
                scroll={false}
                className={`${quietButtonClass} self-start`}
              >
                {t("whatsOn.later")}
              </Link>
            )}
          </>
        ) : (
          <Empty
            title={
              position || region || kind || day || when || mandirs.length
                ? t("whatsOn.noneThere")
                : t("whatsOn.noneYet")
            }
            steps={[
              // Look further afield first: the next distance up.
              ...(position && within < RADII[RADII.length - 1]
                ? [
                    {
                      href: here({
                        within: RADII.find((r) => r > within) ?? within,
                      }),
                      label: t("whatsOn.wider", {
                        miles: RADII.find((r) => r > within) ?? within,
                      }),
                    },
                  ]
                : []),
              ...(region || kind || day || when || mandirs.length
                ? [
                    {
                      href: here({
                        region: "",
                        type: "",
                        day: "",
                        when: "",
                        mandirs: "",
                      }),
                      label: t("whatsOn.everything"),
                    },
                  ]
                : []),
              ...(near
                ? [{ href: here({ near: "" }), label: t("whatsOn.allUk") }]
                : []),
            ]}
          >
            {t("whatsOn.emptyBefore")}
            <Link
              href={localePath("/mandirs")}
              className="text-peacock underline"
            >
              {t("whatsOn.emptyLink")}
            </Link>
            {t("whatsOn.emptyAfter")}
          </Empty>
        )}
        {position && <p className="text-muted text-base">{POSTCODE_CREDIT}</p>}
      </div>
    </div>
  );
}

// "Filter": the region and the language, folded behind one button so the
// events start near the top. Choosing one goes straight there.
function Filters({
  region,
  lang,
  languages,
  count,
  here,
}: {
  region: string;
  lang: string;
  // The languages events are listed in: only those are offered.
  languages: readonly EventLanguage[];
  count: number;
  here: (change: { region?: string; lang?: string }) => string;
}) {
  const t = pageT();
  const regions = REGIONS.map((r) => ({ value: r, label: t(regionKey(r)!) }));
  return (
    <details data-popover="" className="group relative shrink-0">
      <summary
        className={`${pillButtonClass} h-full min-h-[3.75rem] list-none px-5 max-sm:px-3 [&::-webkit-details-marker]:hidden`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>
        <span className="max-sm:sr-only">{t("whatsOn.filter")}</span>
        {count > 0 && (
          <span className="bg-peacock text-on-peacock rounded-full px-2 leading-6">
            {count}
          </span>
        )}
      </summary>
      <div className="pop-in border-line bg-surface shadow-lift absolute top-full right-0 z-20 mt-2 flex w-[min(32rem,calc(100vw-2rem))] flex-col gap-5 rounded-3xl border p-5">
        <Choices
          title={t("whatsOn.region")}
          all={t("whatsOn.anywhere")}
          options={regions}
          chosen={region}
          href={(value) => here({ region: value })}
        />
        {(languages.length > 0 || lang) && (
          <Choices
            title={t("whatsOn.language")}
            all={t("whatsOn.anyLanguage")}
            options={languages.map((code) => ({
              value: code,
              label: languageLabel(code),
            }))}
            chosen={lang}
            href={(value) => here({ lang: value })}
          />
        )}
      </div>
    </details>
  );
}

function Choices({
  title,
  all,
  options,
  chosen,
  href,
}: {
  title: string;
  all: string;
  options: { value: string; label: string }[];
  chosen: string;
  href: (value: string) => string;
}) {
  return (
    <nav aria-label={title} className="flex flex-col gap-2">
      <p className="font-semibold">{title}</p>
      <ul className="flex flex-wrap gap-2">
        {[{ value: "", label: all }, ...options].map((o) => {
          const here = o.value === chosen;
          return (
            <li key={o.value || "all"}>
              <Link
                href={href(o.value)}
                aria-current={here ? "page" : undefined}
                className={chipClass(here)}
              >
                {o.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
