import Link from "next/link";
import type { ReactNode } from "react";
import { chipClass } from "@/components/ui";
import { opsTabs } from "@/lib/ops-tools";

// One admin page (inside components/ops-chrome.tsx's frame): its name
// large, a line on what it's for, any actions on the right, then the work.
export function OpsPage({
  title,
  intro,
  path,
  actions,
  children,
}: {
  title: string;
  intro?: ReactNode;
  // This page's address, when it shares its place in the menu: its tabs
  // go along the top (lib/ops-tools.ts).
  path?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const tabs = path ? opsTabs(path) : [];
  return (
    <main className="rise mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-8 sm:py-10">
      {tabs.length > 0 && (
        <nav aria-label="Pages here" className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.href === path ? "page" : undefined}
              className={chipClass(tab.href === path)}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-[2.25rem] leading-[1.05] tracking-tight sm:text-5xl">
            {title}
          </h1>
          {intro && <p className="text-muted max-w-2xl text-lg">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </header>
      {children}
    </main>
  );
}
