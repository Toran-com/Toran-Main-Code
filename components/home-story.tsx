import Link from "next/link";
import { type PhoneWords, StoryPhone } from "@/components/story-phone";
import { StoryScroll } from "@/components/story-scroll";
import "./home-story.css";
import { dateTileParts, formatClock } from "@/lib/format";
import { localePath, pageT } from "@/lib/i18n/page";
import type { MessageKey } from "@/lib/i18n/en";

// "See how Toran works", on the home page. On a laptop a phone stays on
// screen beside the steps as the page scrolls at its usual speed; each
// step's words slide in as it reaches the middle, and the phone's screen
// changes to show it, with the button you'd tap outlined in gold
// (components/story-scroll.tsx marks the step in view; ./home-story.css
// does the rest). "Skip the steps" goes straight past them. On a phone the steps are cards to swipe, one at a time. The
// phone is a picture made of HTML, hidden from screen readers: each step
// says in words what the button does, with a link to try it for real.

type Step = {
  title: MessageKey;
  body: MessageKey;
  try: MessageKey;
  href: string;
};

const STEPS: Step[] = [
  {
    title: "story.findTitle",
    body: "story.findBody",
    try: "story.findTry",
    href: "/whats-on",
  },
  {
    title: "story.calendarTitle",
    body: "story.calendarBody",
    try: "story.shareTry",
    href: "/whats-on",
  },
  {
    title: "story.shareTitle",
    body: "story.shareBody",
    try: "story.shareTry",
    href: "/whats-on",
  },
  {
    title: "story.followTitle",
    body: "story.followBody",
    try: "story.followTry",
    href: "/mandirs",
  },
  {
    title: "story.planTitle",
    body: "story.planBody",
    try: "story.planTry",
    href: "/festivals",
  },
  {
    title: "story.sevaTitle",
    body: "story.sevaBody",
    try: "story.sevaTry",
    href: "/seva",
  },
];

export function HomeStory() {
  const t = pageT();
  const words = phoneWords();
  return (
    <section aria-labelledby="story" className="flex flex-col gap-10">
      <div className="reveal flex max-w-3xl flex-col gap-4">
        <p className="bg-press/20 self-start rounded-full px-4 py-1.5 text-base font-bold">
          {t("story.eyebrow")}
        </p>
        <h2
          id="story"
          className="font-display text-[2.25rem] leading-[1.05] tracking-tight sm:text-6xl"
        >
          {t("story.title")}
        </h2>
        <p className="text-muted text-lg leading-relaxed sm:text-xl">
          {t("story.intro")}
        </p>
        <a
          href="#story-end"
          className="text-peacock hidden w-fit text-base font-semibold underline decoration-2 underline-offset-4 lg:inline"
        >
          {t("story.skip")} <span aria-hidden="true">↓</span>
        </a>
      </div>

      <StoryScroll className="story grid gap-x-24 lg:grid-cols-[minmax(0,34rem)_auto] lg:justify-center">
        <div
          aria-hidden="true"
          className="story-stage sticky top-28 order-2 hidden flex-col items-center self-start lg:flex"
        >
          <StoryPhone
            words={words}
            className="w-[min(21rem,calc((100svh-12rem)*0.47))]"
          />
        </div>

        {/* On a phone the steps are cards in a row to swipe through, each
            with its own phone above its words; on a laptop they're a
            column, and the one phone beside them changes. */}
        <ol
          aria-label={t("story.title")}
          className="swipe-row-small swipe-settle -mx-4 gap-4 px-4 pb-4 sm:-mx-8 sm:px-8 lg:order-1 lg:mx-0 lg:flex lg:flex-col lg:gap-0 lg:px-0 lg:pb-0"
        >
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              data-story-step={i}
              className="story-step border-line bg-surface shadow-card relative flex w-[84vw] max-w-[24rem] flex-col items-center gap-5 rounded-3xl border p-4 pt-5 lg:min-h-[56svh] lg:w-auto lg:max-w-none lg:items-start lg:justify-center lg:gap-8 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
            >
              <div aria-hidden="true" className="lg:hidden">
                <StoryPhone
                  words={words}
                  only={i}
                  short
                  className="w-[min(44vw,10.25rem,calc((100svh-22rem)*0.66))]"
                />
              </div>
              <div className="story-words flex max-w-xl flex-col gap-2 sm:gap-4">
                {/* On a phone the number sits in the card's corner, beside
                    the picture, so the step fits on one screen. */}
                <p className="text-muted flex items-center gap-3 text-base font-semibold max-lg:absolute max-lg:top-4 max-lg:left-4">
                  <span
                    aria-hidden="true"
                    className="story-number font-display grid size-11 shrink-0 place-items-center rounded-full text-2xl"
                  >
                    {i + 1}
                  </span>
                  <span className="max-lg:sr-only">
                    {t("story.step", { n: i + 1, total: STEPS.length })}
                  </span>
                </p>
                <h3 className="font-display text-[1.625rem] leading-tight sm:text-5xl">
                  {t(step.title)}
                </h3>
                <p className="text-muted text-lg leading-normal sm:text-xl sm:leading-relaxed">
                  {t(step.body)}
                </p>
                <Link
                  href={localePath(step.href)}
                  className="text-peacock inline-flex min-h-11 w-fit items-center gap-1 text-lg font-bold no-underline hover:underline"
                >
                  {t(step.try)} <span aria-hidden="true">→</span>
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </StoryScroll>
      {/* Where "Skip the steps" goes. */}
      <span id="story-end" tabIndex={-1} className="-mt-10 scroll-mt-28" />
    </section>
  );
}

// What the phone says, in the page's language: an example event, its times
// and the buttons.
function phoneWords(): PhoneWords {
  const t = pageT();
  const date = (iso: string) => {
    const d = dateTileParts(iso);
    return `${d.weekday} ${d.day} ${d.month.charAt(0)}${d.month.slice(1).toLowerCase()}`;
  };
  return {
    ...Object.fromEntries(PHONE_KEYS.map((key) => [key, t(key)])),
    ...Object.fromEntries(
      ["0.8", "1.4", "2.1"].map((miles, i) => [
        `miles${i}`,
        t("story.mockMiles", { miles }),
      ]),
    ),
    ...Object.fromEntries(
      ["18:30", "11:00", "19:00"].map((time, i) => [
        `time${i}`,
        formatClock(time),
      ]),
    ),
    when: `${date("2026-11-08")} · ${formatClock("18:30")}`,
    sevaWhen: `${date("2026-11-07")} · ${formatClock("17:00")}–${formatClock("20:00")}`,
    plan: t("story.mockPlan", { count: 3 }),
    taken: t("story.mockTaken", { taken: 2, places: 4 }),
  };
}

const PHONE_KEYS: MessageKey[] = [
  "shell.festivals",
  "shell.mandirs",
  "shell.my",
  "shell.whatsOn",
  "story.mockCalendar",
  "story.mockFind",
  "story.mockFollow",
  "story.mockInPlan",
  "story.mockKitchen",
  "story.mockNear",
  "story.mockPlanAdd",
  "story.mockSent",
  "story.mockTake",
  "story.mockYours",
  "whatsOn.title",
];
