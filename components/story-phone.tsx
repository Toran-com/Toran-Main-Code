"use client";

import { createContext, type ReactNode, use } from "react";
import { LineIcon } from "@/components/line-icons";

// The phone in "See how Toran works" (components/home-story.tsx). It's drawn
// seven times over, so it's a component of the browser's: the page carries
// its words once, not the whole picture each time (speed budget).
export type PhoneWords = Record<string, string>;
const Words = createContext<PhoneWords>({});

// The phone and its six screens, one for each step. Sizes are in cqw (a
// hundredth of the phone's width), so it scales as one picture.
export function StoryPhone({
  only,
  short,
  className,
  words,
}: {
  only?: number;
  // Each step's own phone, on phones: shorter, without the empty middle.
  short?: boolean;
  className: string;
  // What it says, in the page's language (components/home-story.tsx).
  words: PhoneWords;
}) {
  const w = words;
  // One screen (each step's own phone) or all six (the one that changes).
  const show = (n: number) => only === undefined || only === n;
  const events = [
    { title: "Diwali Lakshmi puja" },
    { title: "Annakut darshan" },
    { title: "Sharad Purnima garba" },
  ];

  return (
    <Words value={words}>
      <div className={`story-phone [container-type:inline-size] ${className}`}>
        <div className="rounded-[13cqw] bg-[#0b1426] p-[2.6cqw] shadow-[0_30px_80px_rgba(20,33,61,0.35)]">
          <div
            className={`bg-bg text-ink relative ${short ? "aspect-[9/13.5]" : "aspect-[9/18.5]"} overflow-hidden rounded-[10.6cqw] text-[4.3cqw] leading-snug`}
          >
            {/* 1. What's on, near you */}
            {show(0) && (
              <Screen n={0}>
                <Bar />
                <div className="flex flex-col gap-[3.5cqw] p-[5cqw]">
                  <p className="font-display text-[8.5cqw] leading-none">
                    {w["whatsOn.title"]}
                  </p>
                  <div className="bg-surface border-line shadow-card flex items-center justify-between gap-[2cqw] rounded-full border py-[1.6cqw] pr-[1.6cqw] pl-[3.5cqw]">
                    <span className="flex items-center gap-[1.5cqw] font-semibold">
                      <LineIcon name="pin" className="size-[4.5cqw]" />
                      {w["story.mockNear"]}
                    </span>
                    <Target className="border-line rounded-full border px-[3cqw] py-[1.4cqw] font-semibold">
                      {w["story.mockFind"]}
                    </Target>
                  </div>
                  <div className="flex flex-col gap-[2.2cqw]">
                    {events.map((e, i) => (
                      <Row key={e.title} sky={i} title={e.title}>
                        Shree Sample Mandir · {w[`miles${i}`]}
                      </Row>
                    ))}
                  </div>
                </div>
              </Screen>
            )}

            {/* 2 and 3. An event: add to calendar, send on WhatsApp */}
            {[1, 2].filter(show).map((n) => (
              <Screen key={n} n={n}>
                <Bar />
                <Picture
                  n={0}
                  className="h-[52cqw] w-full object-[center_35%]"
                />
                <div className="flex flex-col gap-[2.6cqw] px-[5cqw] pt-[4cqw]">
                  <p className="text-date font-bold">{w.when}</p>
                  <p className="font-display text-[8cqw] leading-[1.02]">
                    Diwali Lakshmi puja
                  </p>
                  <p className="text-muted flex items-center gap-[1.5cqw] text-[3.8cqw]">
                    <LineIcon name="pin" className="size-[4cqw]" />
                    Shree Sample Mandir, Anytown
                  </p>
                  <MockButton target={n === 1} primary>
                    <CalendarIcon />
                    {w["story.mockCalendar"]}
                  </MockButton>
                  <MockButton target={n === 2}>WhatsApp</MockButton>
                </div>
                {n === 2 && (
                  <div className="story-bubble shadow-card absolute inset-x-[5cqw] bottom-[21cqw] flex flex-col gap-[1cqw] rounded-[4cqw] rounded-br-[1cqw] bg-[#d9fdd3] p-[3.5cqw] text-[3.6cqw] text-[#111b21]">
                    <span className="font-semibold">Diwali Lakshmi puja</span>
                    <span>{w.when}</span>
                    <span className="text-[#0b5c86] underline">
                      toran.uk/mandirs/shree-sample…
                    </span>
                    <span className="self-end text-[3.2cqw] text-[#4a5860]">
                      {w["story.mockSent"]} ✓✓
                    </span>
                  </div>
                )}
              </Screen>
            ))}

            {/* 4. A mandir: follow it */}
            {show(3) && (
              <Screen n={3}>
                <Bar />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/art/mandirs/domes-dusk.svg"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-[50cqw] w-full object-cover"
                />
                <div className="flex flex-col gap-[2.5cqw] px-[5cqw] pt-[4cqw]">
                  <p className="font-display text-[8cqw] leading-[1.02]">
                    Shree Sample Mandir
                  </p>
                  <p className="text-muted text-[3.8cqw]">Anytown</p>
                  <Target className="bg-press text-on-press flex w-fit items-center gap-[1.5cqw] rounded-full px-[4cqw] py-[1.8cqw] font-bold">
                    <span aria-hidden="true">☆</span>
                    {w["story.mockFollow"]}
                  </Target>
                </div>
                <div className="flex flex-col gap-[2.5cqw] px-[5cqw] pt-[5cqw]">
                  <p className="text-muted flex items-center gap-[1.5cqw] font-semibold">
                    <span className="text-marigold">★</span>
                    {w["story.mockYours"]}
                  </p>
                  <div className="flex flex-col gap-[2.2cqw]">
                    {events.slice(0, 2).map((e, i) => (
                      <Row key={e.title} sky={i} title={e.title}>
                        Shree Sample Mandir
                      </Row>
                    ))}
                  </div>
                </div>
              </Screen>
            )}

            {/* 5. A plan for the festival */}
            {show(4) && (
              <Screen n={4}>
                <Bar />
                <div className="flex flex-col gap-[3cqw] p-[5cqw]">
                  <p className="font-display text-[8cqw] leading-none">
                    Diwali
                  </p>
                  <div className="flex flex-col gap-[2.2cqw]">
                    {events.map((e, i) => (
                      <Row key={e.title} sky={i} title={e.title}>
                        {i === 1 ? (
                          <Target className="border-ink/80 mt-[1cqw] inline-flex rounded-full border px-[2.5cqw] py-[0.8cqw] font-semibold">
                            + {w["story.mockPlanAdd"]}
                          </Target>
                        ) : (
                          <span className="text-leaf-ink font-semibold">
                            ✓ {w["story.mockInPlan"]}
                          </span>
                        )}
                      </Row>
                    ))}
                  </div>
                </div>
                <div className="bg-night text-on-night absolute inset-x-[4cqw] bottom-[21cqw] flex items-center justify-between rounded-full px-[4.5cqw] py-[3cqw] font-semibold">
                  <span>{w.plan}</span>
                  <span className="text-night-accent">WhatsApp →</span>
                </div>
              </Screen>
            )}

            {/* 6. Seva: take a slot */}
            {show(5) && (
              <Screen n={5}>
                <Bar />
                <div className="flex flex-col gap-[3cqw] p-[5cqw]">
                  <p className="font-display text-[8cqw] leading-none">Seva</p>
                  <div className="bg-surface border-line shadow-card flex flex-col gap-[2.5cqw] rounded-[5cqw] border p-[4.5cqw]">
                    <p className="flex items-center gap-[2cqw] font-bold">
                      <LineIcon name="kitchen" className="size-[5cqw]" />
                      {w["story.mockKitchen"]}
                    </p>
                    <p className="text-muted">{w.sevaWhen}</p>
                    <div className="bg-sunk h-[2cqw] overflow-hidden rounded-full">
                      <div className="story-fill bg-marigold h-full w-1/2 rounded-full" />
                    </div>
                    <p className="text-muted text-[3.8cqw]">{w.taken}</p>
                    <MockButton target primary>
                      {w["story.mockTake"]}
                    </MockButton>
                  </div>
                </div>
              </Screen>
            )}
          </div>
        </div>
      </div>
    </Words>
  );
}

// Which tab along the bottom each screen is on (none for Seva, which is
// in the menu).
const SCREEN_TAB = [0, 0, 0, 1, 2, -1];

function Screen({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div data-screen={n} className="story-screen absolute inset-0">
      {children}
      <Tabs active={SCREEN_TAB[n]} />
    </div>
  );
}

// The bar along the bottom, as on a phone.
function Tabs({ active }: { active: number }) {
  const w = use(Words);
  const tabs = [
    w["shell.whatsOn"],
    w["shell.mandirs"],
    w["shell.festivals"],
    w["shell.my"],
  ];
  return (
    <div className="bg-surface border-line absolute inset-x-0 bottom-0 grid grid-cols-4 border-t pt-[2.5cqw] pb-[5cqw] text-center text-[2.9cqw] leading-tight">
      {tabs.map((label, i) => (
        <span
          key={label}
          className={`flex flex-col items-center gap-[1cqw] ${i === active ? "font-bold" : "text-muted"}`}
        >
          <span
            className={`h-[5cqw] w-[11cqw] rounded-full ${i === active ? "bg-press/60" : "bg-line"}`}
          />
          {label}
        </span>
      ))}
    </div>
  );
}

// The header along the top of the phone.
function Bar() {
  return (
    <div className="bg-bg flex items-center justify-between px-[5cqw] pt-[7cqw] pb-[3cqw]">
      <span className="wordmark h-[3.6cqw]" />
      <span className="text-[4cqw]">☰</span>
    </div>
  );
}

function Row({
  sky = 0,
  title,
  children,
}: {
  // Which of the pictures it has.
  sky?: number;
  title: string;
  children: ReactNode;
}) {
  const w = use(Words);
  return (
    <div className="bg-surface border-line shadow-card flex items-center gap-[3cqw] rounded-[5cqw] border p-[2.4cqw]">
      <Picture n={sky} className="size-[17cqw] rounded-[3.6cqw]" />
      <div className="flex min-w-0 flex-col">
        <span className="text-date text-[3.4cqw] font-bold">
          {w[`time${sky}`]}
        </span>
        <span className="font-display leading-[1.12]">{title}</span>
        <span className="text-muted text-[3.5cqw]">{children}</span>
      </div>
    </div>
  );
}

// The example events' posters.
function Picture({ n, className }: { n: number; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/art/festivals/${["diwali", "annakut", "sharad-purnima"][n]}.svg`}
      alt=""
      loading="lazy"
      decoding="async"
      className={`shrink-0 object-cover ${className}`}
    />
  );
}

function MockButton({
  target = false,
  primary = false,
  children,
}: {
  target?: boolean;
  primary?: boolean;
  children: ReactNode;
}) {
  const look = `flex items-center justify-center gap-[2cqw] rounded-full py-[2.6cqw] font-semibold ${
    primary ? "bg-press text-on-press" : "border-ink/80 border-[0.5cqw]"
  }`;
  return target ? (
    <Target className={look}>{children}</Target>
  ) : (
    <span className={look}>{children}</span>
  );
}

// The button the step is about: outlined in gold, with a tap.
function Target({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span className={`story-target relative ${className}`}>{children}</span>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[4.5cqw]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}
