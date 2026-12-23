"use client";

import { Icon } from "@/components/icon";
import Link from "next/link";
import { usePathname } from "next/navigation";

// My Toran in the header, on a sideways tablet and up (1024px): a star in
// a bookmark, with its name from 1180px, a sideways iPad Air (just the
// star until then, so the header row fits). On a phone and an upright
// tablet it's in the bar along the bottom instead.
export function MyToranLink({ label, href }: { label: string; href: string }) {
  const here = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={here ? "page" : undefined}
      aria-label={label}
      title={label}
      className={`text-ink hover:bg-sunk hidden h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full px-2.5 whitespace-nowrap no-underline transition-colors min-[1180px]:px-4 lg:inline-flex ${here ? "bg-press/25" : ""}`}
    >
      <Icon name="bookmark" className="size-6" />
      <span
        aria-hidden="true"
        className="hidden text-lg font-semibold min-[1180px]:inline"
      >
        {label}
      </span>
    </Link>
  );
}
