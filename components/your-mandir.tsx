"use client";

import Link from "next/link";
import { MandirCover } from "@/components/mandir-cover";
import { useT } from "@/components/use-t";
import type { MandirBrief } from "@/components/your-mandirs";
import { enFollow } from "@/lib/i18n/client/follow";

// One of "Your mandirs" on the home page: its picture, name and next event.
export function YourMandir({
  slug,
  mandir: m,
}: {
  slug: string;
  mandir: MandirBrief;
}) {
  const t = useT(enFollow);
  return (
    <li className="border-line bg-surface shadow-card flex items-center gap-3.5 rounded-3xl border p-3">
      <MandirCover
        mandir={{ slug, ...m }}
        sizes="6rem"
        className="size-[5.25rem] shrink-0 rounded-2xl"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={m.path}
          className="font-display text-ink hover:text-peacock text-lg leading-[1.15] no-underline"
        >
          {m.name}
        </Link>
        {m.next ? (
          <p className="leading-snug">
            <span className="text-date block font-bold">{m.next.when}</span>
            <Link href={m.next.path} className="text-peacock underline">
              {m.next.title}
            </Link>
          </p>
        ) : (
          <p className="text-muted">{t("follow.nothing")}</p>
        )}
      </div>
    </li>
  );
}
