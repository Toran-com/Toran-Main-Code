"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { KindIcon } from "@/components/kind-icon";
import {
  actionPillClass,
  actionTileClass,
  buttonClass,
  quietButtonClass,
} from "@/components/ui";
import { useLocale, useT } from "@/components/use-t";
import { enPlan } from "@/lib/i18n/client/plan";
import { withLocale } from "@/lib/i18n/paths";
import {
  addAllPlanned,
  clearPlan,
  onPlanChange,
  parsePlan,
  type Planned,
  planHref,
  planSnapshot,
  setPlanned,
} from "@/lib/plan";

// A family's plan, kept on this phone (lib/plan.ts): a button on each
// event, a link to the plan, and the plan page's buttons.

export function usePlan(): Planned[] {
  const snapshot = useSyncExternalStore(
    onPlanChange,
    planSnapshot,
    // Drawn as an empty plan first, then as saved on the phone.
    () => "",
  );
  return useMemo(() => parsePlan(snapshot), [snapshot]);
}

function Check({ on }: { on: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {on ? <path d="m5 12 5 5 9-10" /> : <path d="M12 5v14M5 12h14" />}
    </svg>
  );
}

// "Add to our plan" on an event; once added, a way to the plan.
export function PlanButton({
  id,
  at,
  tile = false,
}: Planned & { tile?: boolean }) {
  const t = useT(enPlan);
  const locale = useLocale();
  const plan = usePlan();
  const on = plan.some((p) => p.id === id);
  return (
    <span
      className={
        tile ? "contents" : "inline-flex flex-wrap items-center gap-x-3 gap-y-2"
      }
    >
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setPlanned({ id, at }, !on)}
        className={
          tile
            ? `${actionTileClass} ${on ? "bg-press/30!" : ""}`
            : `${actionPillClass} ${on ? "border-peacock bg-peacock/10" : ""}`
        }
      >
        <Check on={on} />
        {on ? t("plan.added") : t("plan.add")}
      </button>
      {on && (
        <Link
          href={planHref(
            locale,
            plan.map((p) => p.id),
          )}
          className={`text-peacock inline-flex min-h-11 items-center text-base font-bold ${tile ? "order-last col-span-full" : ""}`}
        >
          {t("plan.see", { count: plan.length })} →
        </Link>
      )}
    </span>
  );
}

// "See our plan (3)", wherever events are listed, once there's a plan.
export function PlanLink() {
  const t = useT(enPlan);
  const locale = useLocale();
  const plan = usePlan();
  if (!plan.length) return null;
  return (
    <Link
      href={planHref(
        locale,
        plan.map((p) => p.id),
      )}
      className="text-peacock inline-flex min-h-11 items-center font-semibold"
    >
      {t("plan.see", { count: plan.length })} →
    </Link>
  );
}

// /plan with no events in its address: open the plan saved on this
// phone, or say how to start one.
export function PlanFromPhone() {
  const t = useT(enPlan);
  const locale = useLocale();
  const router = useRouter();
  const plan = usePlan();
  const ids = plan.map((p) => p.id).join(",");
  useEffect(() => {
    if (ids) router.replace(planHref(locale, ids.split(",")));
  }, [ids, locale, router]);
  if (ids) return <p className="text-muted">{t("plan.opening")}</p>;
  return (
    <div className="bg-sunk flex max-w-2xl flex-col items-start gap-4 rounded-3xl p-6 sm:p-8">
      <span className="flex -space-x-4" aria-hidden="true">
        {(["dawn", "day", "dusk"] as const).map((sky, i) => (
          <span
            key={sky}
            className={`sky sky-${sky} border-sunk grid size-16 place-items-center rounded-2xl border-4 text-white`}
          >
            <KindIcon
              kind={["aarti", "class", "bhajan"][i]}
              className="size-7"
            />
          </span>
        ))}
      </span>
      <p className="text-lg">{t("plan.empty")}</p>
      <Link
        href={withLocale("/whats-on", locale)}
        className={`${buttonClass} text-center no-underline sm:w-auto`}
      >
        {t("plan.find")}
      </Link>
    </div>
  );
}

// An event on the plan page, with "Take out of the plan" under it. It
// goes from the list at once, before the page is redrawn without it.
export function PlanEntry({
  id,
  shown,
  children,
}: {
  id: string;
  // Every event in this plan's address, so the page can be redrawn
  // without it.
  shown: string[];
  children: ReactNode;
}) {
  const t = useT(enPlan);
  const locale = useLocale();
  const router = useRouter();
  const plan = usePlan();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <li className="flex flex-col gap-1">
      {children}
      <button
        type="button"
        onClick={() => {
          const event = plan.find((p) => p.id === id);
          if (event) setPlanned(event, false);
          setGone(true);
          router.replace(
            planHref(
              locale,
              shown.filter((s) => s !== id),
            ),
          );
        }}
        className="text-muted min-h-11 cursor-pointer self-start px-3 text-base font-semibold underline"
      >
        {t("plan.remove")}
      </button>
    </li>
  );
}

// For a plan someone sent: save its events on this phone too. And for
// your own: start again.
export function PlanButtons({ events }: { events: Planned[] }) {
  const t = useT(enPlan);
  const locale = useLocale();
  const router = useRouter();
  const plan = usePlan();
  const missing = events.filter((e) => !plan.some((p) => p.id === e.id));
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      {missing.length > 0 ? (
        <button
          type="button"
          onClick={() => addAllPlanned(missing)}
          className={quietButtonClass}
        >
          {t("plan.addAll")}
        </button>
      ) : (
        events.length > 0 && (
          <span className="text-leaf-ink font-semibold">
            ✓ {t("plan.allAdded")}
          </span>
        )
      )}
      {plan.length > 0 && (
        <button
          type="button"
          onClick={() => {
            clearPlan();
            router.replace(withLocale("/plan", locale));
          }}
          className="text-muted cursor-pointer text-base font-semibold underline"
        >
          {t("plan.clear")}
        </button>
      )}
    </div>
  );
}
