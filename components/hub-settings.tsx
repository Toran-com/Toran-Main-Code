"use client";

import { Icon } from "@/components/icon";
import { useState } from "react";
import { countFollow } from "@/components/follow";
import type { HubT } from "@/components/hub";
import {
  actionPillClass,
  cardClass,
  Notice,
  pillButtonClass,
  quietButtonClass,
} from "@/components/ui";
import { useOrigin } from "@/components/use-origin";
import { useLocale } from "@/components/use-t";
import { clearVisits } from "@/lib/event-history";
import {
  clearFollowing,
  followingSnapshot,
  parseFollowing,
} from "@/lib/follow";
import { encodeMove, hubPath, type MoveData } from "@/lib/hub";
import { readSaved, savePlace } from "@/lib/place-memory";
import { clearPlan } from "@/lib/plan";
import { turnOff } from "@/lib/push-client";
import { clearDone } from "@/lib/seva-history";
import { whatsAppLink } from "@/lib/whatsapp";

// Text size, the place for events nearby, moving to a new phone, and
// clearing everything: the end of My Toran (components/hub.tsx), fetched
// only once a phone has something saved.
export function Settings({ t, data }: { t: HubT; data: MoveData }) {
  const locale = useLocale();
  const origin = useOrigin();
  const [place, setPlace] = useState(() => readSaved());
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [cleared, setCleared] = useState(false);

  const link = `${origin}${hubPath(locale)}#move=${encodeMove(data)}`;
  const near = place && "near" in place ? place.near : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(t("hub.move.copy"), link);
    }
  }

  function clearAll() {
    void turnOff();
    for (const slug of parseFollowing(followingSnapshot())) {
      countFollow(slug, false);
    }
    clearFollowing();
    clearPlan();
    clearVisits();
    clearDone();
    savePlace(null);
    setPlace(null);
    setAsking(false);
    setCleared(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <p>{t("hub.settings.text")}</p>

      <div className="flex flex-col gap-2">
        <p>
          {near
            ? t("hub.settings.place", { place: near })
            : t("hub.settings.noPlace")}
        </p>
        {near && (
          <button
            type="button"
            onClick={() => {
              savePlace(null);
              setPlace(null);
            }}
            className={`${pillButtonClass} self-start`}
          >
            {t("hub.settings.forgetPlace")}
          </button>
        )}
      </div>

      <div className={`${cardClass} flex flex-col gap-3 p-5`}>
        <h3 className="font-display text-2xl">{t("hub.move.title")}</h3>
        <p>{t("hub.move.intro")}</p>
        <p className="flex flex-wrap items-center gap-2">
          <a
            href={whatsAppLink(t("hub.move.message"), link)}
            target="_blank"
            rel="noopener"
            className={actionPillClass}
          >
            <Icon name="whatsapp" className="size-5" />
            {t("hub.move.whatsapp")}
          </a>
          <button type="button" onClick={copy} className={actionPillClass}>
            {t("hub.move.copy")}
          </button>
          <span aria-live="polite" className="text-leaf-ink font-semibold">
            {copied ? t("hub.move.copied") : ""}
          </span>
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-2xl">{t("hub.clear.title")}</h3>
        <p>{t("hub.clear.intro")}</p>
        {cleared && <Notice tone="success">{t("hub.clear.done")}</Notice>}
        {asking ? (
          <div className="border-kumkum/40 bg-kumkum/5 flex flex-col gap-3 rounded-2xl border p-4">
            <p className="font-semibold">{t("hub.clear.sure")}</p>
            <p className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={clearAll}
                className="bg-kumkum text-on-peacock inline-flex cursor-pointer items-center rounded-full px-5 py-2 text-lg font-semibold"
              >
                {t("hub.clear.yes")}
              </button>
              <button
                type="button"
                onClick={() => setAsking(false)}
                className={`${quietButtonClass} px-5 py-2`}
              >
                {t("hub.clear.cancel")}
              </button>
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCleared(false);
              setAsking(true);
            }}
            className={`${quietButtonClass} text-kumkum self-start`}
          >
            {t("hub.clear.button")}
          </button>
        )}
      </div>
    </div>
  );
}
