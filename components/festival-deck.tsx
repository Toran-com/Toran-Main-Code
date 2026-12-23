"use client";

import Link from "next/link";
import { type PointerEvent, useRef, useState } from "react";
import { Countdown } from "@/components/countdown";
import { Icon } from "@/components/icon";
import { MovingPoster } from "@/components/moving-poster";

export type DeckFestival = {
  slug: string;
  name: string;
  // Its picture (lib/skies.ts, festivalPoster).
  poster: string;
  when: string;
  // The day to count down to (YYYY-MM-DD).
  date: string;
  href: string;
};

// The next festivals as a small stack of posters to flick through: the one
// in front moves (components/moving-poster.tsx). Swipe it either way, or use
// the buttons; from laptop size up the festivals are listed beside it too.
// Only the front one can be tapped or is read out.
const DEEP = 3;
const TILT = [0, 5, -5, 9];

export function FestivalDeck({
  festivals,
  previous,
  next,
}: {
  festivals: DeckFestival[];
  // The buttons' names.
  previous: string;
  next: string;
}) {
  const [front, setFront] = useState(0);
  // Where the poster in front has been dragged to, and which way it went.
  const [drag, setDrag] = useState<number | null>(null);
  const [thrown, setThrown] = useState(0);
  const start = useRef<{ x: number; moved: boolean } | null>(null);
  const count = festivals.length;
  const show = (i: number) => {
    setThrown(0);
    setFront((i + count) % count);
  };
  // Off to one side, then to the back of the stack.
  const throwAway = (way: number) => {
    setDrag(null);
    setThrown(way);
    window.setTimeout(() => {
      setThrown(0);
      setFront((f) => (f + 1) % count);
    }, 200);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || count < 2) return;
    start.current = { x: e.clientX, moved: false };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!start.current) return;
    const by = e.clientX - start.current.x;
    if (!start.current.moved && Math.abs(by) < 8) return;
    if (!start.current.moved) {
      start.current.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDrag(by);
  };
  const up = () => {
    if (!start.current?.moved) {
      start.current = null;
      return;
    }
    // Kept until the click that follows has been stopped.
    window.setTimeout(() => (start.current = null), 0);
    if (Math.abs(drag ?? 0) > 70) throwAway(Math.sign(drag!));
    else setDrag(null);
  };
  return (
    <div className="grid items-center gap-x-16 gap-y-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="-mx-4 flex flex-col items-center gap-8 overflow-x-clip px-4 pt-3">
        <ul className="relative mx-auto aspect-[4/5] w-full max-w-[19.5rem] touch-pan-y select-none lg:max-w-[21rem]">
          {festivals.map((f, i) => {
            const place = (i - front + count) % count;
            const first = place === 0;
            const depth = Math.min(place, DEEP);
            const moved = first ? (drag ?? 0) : 0;
            return (
              <li
                key={f.slug}
                aria-hidden={!first}
                inert={!first}
                onPointerDown={first ? down : undefined}
                onPointerMove={first ? move : undefined}
                onPointerUp={first ? up : undefined}
                onPointerCancel={first ? up : undefined}
                onClickCapture={(e) => {
                  if (start.current?.moved) e.preventDefault();
                }}
                className={`shadow-card absolute inset-0 overflow-hidden rounded-2xl ${
                  drag === null || !first
                    ? "transition-[transform,opacity] duration-300 ease-out"
                    : "cursor-grabbing"
                } ${place > DEEP ? "invisible opacity-0" : ""}`}
                style={{
                  zIndex: count - place,
                  transform:
                    first && thrown
                      ? `translateX(${thrown * 130}%) rotate(${thrown * 16}deg)`
                      : first && moved
                        ? `translateX(${moved}px) rotate(${moved / 16}deg)`
                        : `scale(${1 - depth * 0.03}) rotate(${TILT[depth]}deg)`,
                }}
              >
                <div className="on-picture has-card-link flex h-full flex-col justify-end text-white">
                  {place <= DEEP && (
                    <MovingPoster
                      src={f.poster}
                      ready={place < 2}
                      play={first}
                      className="absolute inset-0"
                    />
                  )}
                  <div className="relative flex flex-col items-start gap-1 bg-linear-to-t from-[#150a2b] from-30% via-[#150a2b]/80 to-transparent px-5 pt-16 pb-5">
                    <span className="-ml-1">
                      <Countdown date={f.date} night />
                    </span>
                    <h3 className="font-display text-3xl leading-[1.05]">
                      <Link
                        href={f.href}
                        draggable={false}
                        className="card-link text-white no-underline"
                      >
                        {f.name}
                      </Link>
                    </h3>
                    <p className="font-semibold text-white/90">{f.when}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {count > 1 && (
          <div className="flex items-center gap-3">
            {(
              [
                [previous, "left", () => show(front - 1)],
                [next, "right", () => throwAway(-1)],
              ] as const
            ).map(([label, icon, go]) => (
              <button
                key={icon}
                type="button"
                onClick={go}
                aria-label={label}
                className="border-line-strong bg-surface hover:border-ink grid size-12 cursor-pointer place-items-center rounded-full border transition active:scale-95"
              >
                <Icon name={icon} className="size-5" />
              </button>
            ))}
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {festivals[front].name}
        </p>
      </div>
      <ol className="hidden lg:block">
        {festivals.map((f, i) => (
          <li key={f.slug} className="border-line border-t">
            <Link
              href={f.href}
              onMouseEnter={() => show(i)}
              onFocus={() => show(i)}
              className={`flex items-baseline justify-between gap-6 py-3.5 no-underline transition-colors ${
                i === front ? "text-ink" : "text-muted hover:text-ink"
              }`}
            >
              <span className="font-display text-[1.75rem] leading-tight">
                {f.name}
              </span>
              <span className="shrink-0 font-semibold">{f.when}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
