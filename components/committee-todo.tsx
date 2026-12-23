import { Icon, type IconName } from "@/components/icon";
import Link from "next/link";
import {
  committeeTasks,
  setupDone,
  setupSteps,
  type CommitteeFacts,
} from "@/lib/committee-tasks";

// The committee's to-do list, near the top of its page: the setup steps
// still to do (with how far along they are), then what needs doing now.
// Each is one row to tap: a link in the page ("#details") opens that
// part's sheet (components/sheet.tsx), so it's a plain <a> that the sheet
// hears; other pages are a Link.
export function CommitteeTodo({
  facts,
  hide = [],
}: {
  facts: CommitteeFacts;
  // Steps shown elsewhere on the page (linking the website has its own
  // card): left out of the list, though still counted.
  hide?: string[];
}) {
  const tasks = committeeTasks(facts);
  const steps = setupSteps(facts);
  const settingUp = !setupDone(facts);
  const stepsDone = steps.filter((s) => s.done).length;
  const rows = [
    ...(settingUp
      ? steps.filter((s) => !s.done && !hide.includes(s.key))
      : []
    ).map((s) => ({
      key: s.key,
      title: s.title,
      detail: s.detail,
      href: s.href,
      action: "",
    })),
    ...tasks,
  ];

  if (!rows.length) {
    return (
      <p className="bg-leaf-tint text-leaf-ink rounded-2xl px-4 py-3 font-semibold">
        ✓ All up to date. Nothing needs doing just now.
      </p>
    );
  }
  return (
    <section
      aria-labelledby="todo"
      className="border-line bg-surface shadow-card flex flex-col rounded-3xl border"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 pt-4 pb-1">
        <h2 id="todo" className="font-display text-[1.375rem] leading-tight">
          To do
        </h2>
        {settingUp && (
          <span className="text-muted flex items-center gap-2 text-base">
            Set up {stepsDone} of {steps.length}
            <span
              aria-hidden="true"
              className="bg-sunk h-2 w-14 overflow-hidden rounded-full"
            >
              <span
                className="bg-press block h-full rounded-full"
                style={{ width: `${(stepsDone / steps.length) * 100}%` }}
              />
            </span>
          </span>
        )}
      </div>
      <ul className="flex flex-col px-2 pb-2">
        {rows.map((row) => {
          const setup = !row.action;
          const inner = (
            <>
              <span
                aria-hidden="true"
                className={`grid size-11 shrink-0 place-items-center rounded-2xl ${
                  setup
                    ? "border-line-strong text-muted border-2 border-dashed"
                    : "bg-press/25 text-ink"
                }`}
              >
                <Icon name={ICONS[row.key] ?? ICONS.default} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="leading-snug font-semibold">{row.title}</span>
                <span className="text-muted line-clamp-2 text-base leading-snug">
                  {row.detail}
                </span>
              </span>
              <span className="text-peacock flex shrink-0 items-center gap-1 text-base font-semibold">
                {row.action && (
                  <span className="hidden sm:inline">{row.action}</span>
                )}
                <Icon name="right" className="size-5" />
              </span>
            </>
          );
          const rowClass =
            "hover:bg-sunk text-ink flex items-center gap-3 rounded-2xl px-3 py-3 no-underline transition active:scale-[0.99]";
          return (
            <li key={row.key}>
              {row.href.startsWith("#") ? (
                <a href={row.href} className={rowClass}>
                  {inner}
                </a>
              ) : (
                <Link href={row.href} className={rowClass}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {settingUp && stepsDone > 0 && (
        <p className="text-muted border-line border-t px-5 py-3 text-base">
          <span aria-hidden="true">✓ </span>
          Done:{" "}
          {steps
            .filter((s) => s.done)
            .map((s) => s.title)
            .join(", ")}
        </p>
      )}
    </section>
  );
}

// A small picture for each kind of row.
const ICONS: Record<string, IconName> = {
  website: "website",
  details: "pin",
  event: "plus",
  colleague: "user",
  posters: "camera",
  confirm: "check",
  seva: "heart",
  festival: "festival",
  empty: "plus",
  default: "clock",
};
