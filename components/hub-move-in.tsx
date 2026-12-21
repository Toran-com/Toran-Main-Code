"use client";

import { useEffect, useState } from "react";
import type { HubT } from "@/components/hub";
import { addSlots } from "@/components/seva-slots";
import { Notice, quietButtonClass } from "@/components/ui";
import { mergeVisits } from "@/lib/event-history";
import { mergeFollowing } from "@/lib/follow";
import { decodeMove, type MoveData } from "@/lib/hub";
import { mergePlan } from "@/lib/plan";
import { keepEnded } from "@/lib/seva-history";

// A "move to a new phone" link that has just been opened: what's in it,
// and a button to add it here.
export function MoveIn({ t }: { t: HubT }) {
  // Only drawn in the browser (after My Toran has read the phone), so the
  // address can be read straight away.
  const [offer, setOffer] = useState<MoveData | "broken" | "added" | null>(
    () => {
      const match = /^#move=(.+)$/.exec(window.location.hash);
      return match ? (decodeMove(match[1]) ?? "broken") : null;
    },
  );

  // Out of the address, so a reload doesn't ask again.
  useEffect(() => {
    if (window.location.hash.startsWith("#move=")) {
      history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  if (!offer) return null;
  if (offer === "broken")
    return <Notice tone="error">{t("hub.import.broken")}</Notice>;
  if (offer === "added")
    return <Notice tone="success">{t("hub.import.added")}</Notice>;

  function add(data: MoveData) {
    mergeFollowing(data.following);
    mergePlan(data.plan);
    mergeVisits(data.visits);
    keepEnded(data.done);
    addSlots(data.slots);
    setOffer("added");
  }

  return (
    <section
      aria-labelledby="move-in"
      className="border-peacock/40 bg-peacock/5 flex flex-col gap-3 rounded-3xl border p-5"
    >
      <h2 id="move-in" className="font-display text-3xl">
        {t("hub.import.title")}
      </h2>
      <p>
        {t("hub.import.summary", {
          mandirs: offer.following.length,
          events: offer.plan.length + offer.visits.length,
          seva: offer.done.length + offer.slots.length,
        })}
      </p>
      <p className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => add(offer)}
          className="bg-press text-on-press hover:bg-press-deep inline-flex cursor-pointer items-center rounded-full px-6 py-3 text-lg font-semibold"
        >
          {t("hub.import.add")}
        </button>
        <button
          type="button"
          onClick={() => setOffer(null)}
          className={quietButtonClass}
        >
          {t("hub.import.no")}
        </button>
      </p>
    </section>
  );
}
