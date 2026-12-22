"use client";

import {
  type ReactNode,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type MySlot,
  readSlots,
  useMySlots,
  writeSlots,
} from "@/components/my-slots";
import { useOrigin } from "@/components/use-origin";
import { buttonClass } from "@/components/ui";
import { calendarFile, googleCalendarLink } from "@/lib/ical";
import { giveBackSlot, takeSlot, type TakeResult } from "@/lib/seva-actions";
import { useT } from "@/components/use-t";
import { enSlots } from "@/lib/i18n/client/slots";

// Takes a slot and keeps it on this phone, for buttons outside a form
// (the Seva page). Saved here, not in the button, so it's kept even if the
// shift fills and its button goes when the page refreshes.
export async function takeAndKeep(
  slug: string,
  details: Omit<MySlot, "slot">,
): Promise<TakeResult> {
  const form = new FormData();
  form.set("shift", details.shift);
  form.set("slug", slug);
  let result: TakeResult;
  try {
    result = await takeSlot(null, form);
  } catch {
    result = { ok: false, shift: details.shift, error: "failed" };
  }
  if (result?.ok)
    writeSlots([...readSlots(), { ...details, slot: result.slot }]);
  return result;
}

// A slot as a calendar entry, and as a file for Apple or Outlook.
export function calendarEntry(slot: MySlot, origin: string) {
  return {
    uid: `seva-${slot.slot}@toran`,
    title: `Seva: ${slot.role} (${slot.title})`,
    location: slot.place,
    url: `${origin}${slot.path}`,
    start: slot.starts_at,
    end: slot.ends_at,
    allDay: false,
    // Two hours before the shift.
    remind: true,
  };
}

export function downloadCalendar(entry: ReturnType<typeof calendarEntry>) {
  const blob = new Blob([calendarFile("Seva", [entry])], {
    type: "text/calendar",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "seva.ics";
  link.click();
  URL.revokeObjectURL(link.href);
}

const MESSAGES = {
  full: "slot.full",
  closed: "slot.closed",
  failed: "slot.failed",
} as const;

// "Take this slot" for one shift.
export function TakeSlot({
  slug,
  details,
  full,
}: {
  slug: string;
  details: Omit<MySlot, "slot">;
  full: boolean;
}) {
  const t = useT(enSlots);
  const mine = useMySlots().some((s) => s.shift === details.shift);
  const [state, action, pending] = useActionState(takeSlot, null);
  // Each slot is saved once, so giving it back later isn't undone when the
  // page refreshes.
  const saved = useRef<string | null>(null);

  useEffect(() => {
    if (state?.ok && saved.current !== state.slot) {
      saved.current = state.slot;
      writeSlots([...readSlots(), { ...details, slot: state.slot }]);
    }
  }, [state, details]);

  if (mine) {
    return (
      <p className="text-peacock font-semibold" role="status">
        {t("slot.youreOn")}
      </p>
    );
  }
  if (full)
    return <p className="text-muted font-semibold">{t("slot.isFull")}</p>;
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="shift" value={details.shift} />
      <input type="hidden" name="slug" value={slug} />
      <button
        type="submit"
        disabled={pending}
        aria-label={t("slot.takeLabel", {
          role: details.role,
          label: details.label,
        })}
        className={`${buttonClass} w-auto px-4 py-2 text-base`}
      >
        {pending ? t("slot.taking") : t("slot.take")}
      </button>
      {state && !state.ok && (
        <p className="text-kumkum text-base" role="alert">
          {t(MESSAGES[state.error])}
        </p>
      )}
    </form>
  );
}

// The slots this phone has taken for one event, with calendar links and
// "I can't make it".
export function MySlots({ slug, event }: { slug: string; event: string }) {
  const t = useT(enSlots);
  const slots = useMySlots().filter((s) => s.event === event);
  if (!slots.length) return null;
  return (
    <section
      aria-labelledby="my-slots"
      className="border-peacock/30 bg-peacock/5 flex flex-col gap-3 rounded-2xl border p-5"
    >
      <h2 id="my-slots" className="font-display text-3xl leading-tight">
        {t("slot.yours")}
      </h2>
      <ul className="flex flex-col gap-4">
        {slots.map((s) => (
          <MySlotItem key={s.slot} slug={slug} slot={s} />
        ))}
      </ul>
      <p className="text-muted text-base">{t("slot.onlyYourPhone")}</p>
    </section>
  );
}

export function MySlotItem({
  slug,
  slot,
  children,
}: {
  slug: string;
  slot: MySlot;
  // More about the slot, between "You're on" and the links (the Seva page
  // shows where and how soon).
  children?: ReactNode;
}) {
  const t = useT(enSlots);
  const origin = useOrigin();
  const [busy, setBusy] = useState(false);
  const entry = calendarEntry(slot, origin);

  // Give it back first, then forget it on this phone, so the rota already
  // shows the freed place when "You're on" disappears.
  async function cantMakeIt() {
    setBusy(true);
    try {
      await giveBackSlot(slot.slot, slug);
    } finally {
      writeSlots(readSlots().filter((s) => s.slot !== slot.slot));
      setBusy(false);
    }
  }

  const link = "text-peacock font-semibold underline cursor-pointer";
  return (
    <li className="flex flex-col gap-1">
      <p className="text-lg font-bold">
        {t("slot.youreOnRole", { role: slot.role, label: slot.label })}
      </p>
      {children}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-base">
        <a
          href={googleCalendarLink(entry)}
          target="_blank"
          rel="noopener"
          className={link}
        >
          {t("slot.google")}
        </a>
        <button
          type="button"
          onClick={() => downloadCalendar(entry)}
          className={link}
        >
          {t("slot.apple")}
        </button>
        <button
          type="button"
          onClick={cantMakeIt}
          disabled={busy}
          className="text-kumkum cursor-pointer font-semibold underline"
        >
          {busy ? t("slot.givingBack") : t("slot.cantMakeIt")}
        </button>
      </p>
    </li>
  );
}
