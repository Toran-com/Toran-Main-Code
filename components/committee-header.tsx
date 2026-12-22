import Link from "next/link";
import { CommitteeBar } from "@/components/committee-bar";
import { MandirCover } from "@/components/mandir-cover";

// The top of each of a mandir's committee pages (events, seva, numbers):
// the mandir's name, a link to its public page, and the three tabs, so
// the committee always sees whose page it is and can move between them.
export function CommitteeHeader({
  mandir,
  current,
}: {
  mandir: {
    slug: string;
    name: string;
    town: string;
    tradition: string | null;
    photo_path: string | null;
  };
  current: "home" | "seva" | "numbers";
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <MandirCover
          mandir={mandir}
          eager
          sizes="7rem"
          className="size-[4.75rem] shrink-0 rounded-2xl sm:size-28 sm:rounded-3xl"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-display text-2xl leading-[1.1] sm:text-4xl">
            {mandir.name}
          </p>
          <p className="text-muted flex flex-wrap items-center gap-x-3">
            <span>{mandir.town}</span>
            {/* Not prefetched: the committee changes this page from here,
              and a background fetch at the same moment could keep the
              version from before. */}
            <Link
              href={`/mandirs/${mandir.slug}`}
              prefetch={false}
              className="text-peacock inline-block py-1 font-bold no-underline hover:underline"
            >
              See your public page<span aria-hidden="true"> ↗</span>
            </Link>
          </p>
        </div>
      </div>
      <CommitteeBar slug={mandir.slug} current={current} />
    </header>
  );
}
