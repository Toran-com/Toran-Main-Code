"use client";

import { useSyncExternalStore } from "react";
import { useT } from "@/components/use-t";
import {
  type Display,
  DISPLAY_KEY,
  readDisplay,
  STANDARD,
  TEXT_SIZES,
  type TextSize,
} from "@/lib/display";
import { enDisplay } from "@/lib/i18n/client/display";

const CHANGED = "toran:display-changed";

function subscribe(update: () => void) {
  window.addEventListener(CHANGED, update);
  return () => window.removeEventListener(CHANGED, update);
}
// What's showing now, as set by the script in <head> or a choice here.
const current = () => {
  const { text, contrast, motion } = document.documentElement.dataset;
  return `${text ?? "md"}|${contrast === "high"}|${motion === "less"}`;
};
const standard = () => "md|false|false";

function choose(display: Display) {
  const html = document.documentElement;
  if (display.text === "md") delete html.dataset.text;
  else html.dataset.text = display.text;
  if (display.contrast) html.dataset.contrast = "high";
  else delete html.dataset.contrast;
  if (display.still) html.dataset.motion = "less";
  else delete html.dataset.motion;
  try {
    if (display.text === STANDARD.text && !display.contrast && !display.still) {
      localStorage.removeItem(DISPLAY_KEY);
    } else {
      localStorage.setItem(DISPLAY_KEY, JSON.stringify(display));
    }
  } catch {
    // Private browsing: it still applies to this page.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const LETTER: Record<TextSize, string> = {
  md: "text-base",
  lg: "text-xl",
  xl: "text-2xl",
};

// Bigger text, higher contrast and less movement, for anyone who finds the
// page hard to read, at the top of the menu (components/public-shell.tsx). Remembered on this phone
// only.
export function DisplayControls() {
  const t = useT(enDisplay);
  const [text, contrast, still] = useSyncExternalStore(
    subscribe,
    current,
    standard,
  ).split("|");
  const display = readDisplay(
    JSON.stringify({
      text,
      contrast: contrast === "true",
      still: still === "true",
    }),
  );
  return (
    <div className="flex flex-col gap-4 px-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-muted mb-2 text-base font-semibold">
          {t("display.size")}
        </legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2">
          {TEXT_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={display.text === size}
              onClick={() => choose({ ...display, text: size })}
              className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl border px-2 py-3 ${
                display.text === size
                  ? "border-ink bg-ink text-bg"
                  : "border-line-strong bg-surface text-ink hover:border-peacock/60"
              }`}
            >
              <span aria-hidden="true" className={`${LETTER[size]} font-bold`}>
                A
              </span>
              <span className="text-base">{t(`display.${size}`)}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {(["contrast", "still"] as const).map((what) => (
        <button
          key={what}
          type="button"
          role="switch"
          aria-checked={display[what]}
          onClick={() => choose({ ...display, [what]: !display[what] })}
          className="flex cursor-pointer items-center justify-between gap-3 py-2 text-left text-xl font-semibold"
        >
          {t(`display.${what}`)}
          <span
            aria-hidden="true"
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              display[what] ? "bg-peacock" : "bg-line-strong"
            }`}
          >
            <span
              className={`bg-surface absolute top-1 size-5 rounded-full transition-all ${
                display[what] ? "left-6" : "left-1"
              }`}
            />
          </span>
        </button>
      ))}
      <p className="text-muted text-base">{t("display.saved")}</p>
    </div>
  );
}
