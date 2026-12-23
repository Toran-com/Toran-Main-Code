"use client";

import { Icon } from "@/components/icon";
import { useEffect, useState, useSyncExternalStore } from "react";
import { actionPillClass, actionTileClass } from "@/components/ui";
import { useLocale, useT } from "@/components/use-t";
import { enRead } from "@/lib/i18n/client/read";
import { pickVoice, READ_ALOUD_ON, sentences } from "@/lib/read-aloud";

const SPEECH_LANGS = {
  en: "en-GB",
  gu: "gu-IN",
  hi: "hi-IN",
  ta: "ta-IN",
} as const;

const speech = () =>
  typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;

// Voices arrive after the page loads in some browsers.
function subscribe(update: () => void) {
  const synth = speech();
  synth?.addEventListener("voiceschanged", update);
  return () => synth?.removeEventListener("voiceschanged", update);
}

// "Read aloud": the page's main details, spoken by the phone in the
// page's language. Shown only when the phone has a voice for it, and
// while it's switched on (READ_ALOUD_ON, off for now).
export function ReadAloud({
  text,
  tile = false,
}: {
  text: string;
  // As a tile in a page's row of things to do.
  tile?: boolean;
}) {
  const t = useT(enRead);
  const lang = SPEECH_LANGS[useLocale()];
  const hasVoice = useSyncExternalStore(
    subscribe,
    () => !!pickVoice(speech()?.getVoices() ?? [], lang),
    () => false,
  );
  const [reading, setReading] = useState(false);

  // Stop when leaving the page.
  useEffect(() => () => speech()?.cancel(), []);

  if (!READ_ALOUD_ON || !hasVoice) return null;

  function start() {
    const synth = speech();
    if (!synth) return;
    synth.cancel();
    const voice = pickVoice(synth.getVoices(), lang);
    const parts = sentences(text);
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang ?? lang;
      try {
        if (voice) u.voice = voice;
      } catch {
        // An unusual voice: the language above still picks one.
      }
      // A little slower than usual, to be easy to follow.
      u.rate = 0.9;
      if (i === parts.length - 1) {
        u.onend = () => setReading(false);
        u.onerror = () => setReading(false);
      }
      synth.speak(u);
    });
    setReading(true);
  }

  function stop() {
    speech()?.cancel();
    setReading(false);
  }

  return (
    <button
      type="button"
      onClick={reading ? stop : start}
      aria-pressed={reading}
      className={tile ? actionTileClass : actionPillClass}
    >
      <Icon name={reading ? "stop" : "speaker"} className="size-5" />
      {reading ? t("read.stop") : t("read.listen")}
    </button>
  );
}
