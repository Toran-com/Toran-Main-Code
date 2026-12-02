import Link from "next/link";
import { CommitteeBar } from "@/components/committee-bar";

// The top of each of a mandir's committee pages (events, seva, numbers):
// the mandir's name, a link to its public page, and the three tabs, so
// the committee always sees whose page it is and can move between them.
export function CommitteeHeader({
  mandir,
  current,
}: {
  mandir: { slug: string; name: string; town: string };
  current: "home" | "seva" | "numbers";
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-display text-3xl leading-tight sm:text-4xl">
          {mandir.name}
        </p>
        <p className="text-muted">
          {mandir.town} ·{" "}
          {/* Not prefetched: the committee changes this page from here,
              and a background fetch at the same moment could keep the
              version from before. */}
          <Link
            href={`/mandirs/${mandir.slug}`}
            prefetch={false}
            className="text-peacock font-semibold"
          >
            See your public page<span aria-hidden="true"> ↗</span>
          </Link>
        </p>
      </div>
      <CommitteeBar slug={mandir.slug} current={current} />
    </header>
  );
}
