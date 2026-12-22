import { pageT } from "@/lib/i18n/page";

// What a page shows for the moment its list is on the way: the shape of
// what's coming (cards, a map, posters) in soft grey, so the
// page doesn't jump when it arrives and it's clear something is loading.
// Screen readers hear "Loading…" once. The shimmer stops when the phone
// asks for less motion.

const block = "bg-sunk rounded-2xl animate-pulse motion-reduce:animate-none";

function Loading({ children }: { children: React.ReactNode }) {
  const t = pageT();
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">{t("shell.loading")}</span>
      <div aria-hidden="true" className="flex flex-col gap-6">
        {children}
      </div>
    </div>
  );
}

// One event's card: its picture, then its time, name and place.
function EventShape({ wide = 70 }: { wide?: number }) {
  return (
    <div className="border-line bg-surface flex items-center gap-3.5 rounded-3xl border p-3 sm:gap-4 sm:p-3.5">
      <div className={`${block} size-[5.25rem] shrink-0 sm:size-24`} />
      <div className="flex flex-1 flex-col gap-2.5">
        <div className={`${block} h-4 w-1/3`} />
        <div className={`${block} h-6`} style={{ width: `${wide}%` }} />
        <div className={`${block} h-4 w-1/2`} />
      </div>
    </div>
  );
}

function EventShapes({ count = 4 }: { count?: number }) {
  const widths = [72, 58, 80, 64, 70, 52];
  return (
    <div className="flex flex-col gap-3">
      <div className={`${block} h-8 w-48`} />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {widths.slice(0, count).map((w) => (
          <EventShape key={w} wide={w} />
        ))}
      </div>
    </div>
  );
}

// What's on: the place, the days and the kinds in rows, then events.
export function WhatsOnSkeleton() {
  return (
    <Loading>
      <div className="flex flex-col gap-4">
        <div className={`${block} h-14 max-w-xl rounded-full`} />
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className={`${block} h-16 w-16 shrink-0`} />
          ))}
        </div>
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 7 }, (_, i) => (
            <div
              key={i}
              className={`${block} h-11 w-28 shrink-0 rounded-full`}
            />
          ))}
        </div>
      </div>
      <EventShapes count={6} />
    </Loading>
  );
}

// A list of events under a day heading (festival and season pages).
export function EventListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <Loading>
      <EventShapes count={count} />
    </Loading>
  );
}

// Mandirs: the search box, the map or list switch, then the map.
export function MandirsSkeleton() {
  return (
    <Loading>
      <div className="border-line overflow-hidden rounded-2xl border lg:grid lg:h-[min(80vh,800px)] lg:min-h-[560px] lg:grid-cols-[minmax(340px,420px)_1fr]">
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <div className={`${block} h-8 w-56`} />
          <div className={`${block} h-14`} />
          <div className="flex items-center justify-between gap-3">
            <div className={`${block} h-5 w-32`} />
            <div className={`${block} h-11 w-36 rounded-full`} />
          </div>
          <div className="hidden flex-col gap-4 pt-3 lg:flex">
            {[70, 55, 80, 60].map((w) => (
              <div key={w} className="flex flex-col gap-2">
                <div className={`${block} h-5`} style={{ width: `${w}%` }} />
                <div className={`${block} h-4 w-1/3`} />
              </div>
            ))}
          </div>
        </div>
        <div className={`${block} h-[68svh] min-h-96 rounded-none lg:h-full`} />
      </div>
    </Loading>
  );
}

// Festivals: the round seasons, then a month's posters.
export function FestivalsSkeleton() {
  return (
    <Loading>
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            className={`${block} size-24 shrink-0 rounded-full sm:size-28`}
          />
        ))}
      </div>
      <div className={`${block} h-8 w-44`} />
      <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`${block} aspect-[4/5] rounded-3xl sm:w-52`}
          />
        ))}
      </div>
    </Loading>
  );
}

// Seva: cards, each a role with its slots.
export function CardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <Loading>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className="border-line flex flex-col gap-3 rounded-3xl border p-5 sm:p-7"
          >
            <div className={`${block} h-7 w-2/3`} />
            <div className={`${block} h-5 w-1/2`} />
            <div className={`${block} h-5 w-5/6`} />
            <div className={`${block} mt-2 h-11 w-40 rounded-full`} />
          </div>
        ))}
      </div>
    </Loading>
  );
}
