// Bigger text, higher contrast and less movement, chosen by the visitor and
// remembered on their phone only. Applied as data-text, data-contrast and
// data-motion on <html> (app/globals.css does the rest), before the page is
// drawn, by the small script in the root layout, so a page never jumps from
// one size to another.

export const DISPLAY_KEY = "toran:display";

export const TEXT_SIZES = ["md", "lg", "xl"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

// "still": less movement (data-motion), whatever the phone itself asks for.
export type Display = { text: TextSize; contrast: boolean; still: boolean };

export const STANDARD: Display = {
  text: "md",
  contrast: false,
  still: false,
};

export function readDisplay(value: string | null): Display {
  try {
    const parsed = JSON.parse(value ?? "{}") as Partial<Display>;
    return {
      text: TEXT_SIZES.includes(parsed.text as TextSize)
        ? (parsed.text as TextSize)
        : "md",
      contrast: parsed.contrast === true,
      still: parsed.still === true,
    };
  } catch {
    return STANDARD;
  }
}

// The same, as a script for <head>: it runs before anything is shown. It
// also says what part of the day it is (data-sky, with the hours of
// lib/skies.ts skyAt) and how far the sun or moon is across the sky
// (--sky-at, from 0 to 1), for the home page's welcome; and again each time
// the page is come back to.
export const DISPLAY_SCRIPT = `(function(){var h=document.documentElement;function s(){try{var d=new Date(),t=d.getHours(),n=t<4||t>19,m=t+d.getMinutes()/60;h.dataset.sky=n?"night":t<10?"dawn":t<16?"day":"dusk";h.style.setProperty("--sky-at",(n?(m+4)%24/8:(m-4)/16).toFixed(3))}catch(e){}}s();try{document.addEventListener("visibilitychange",s)}catch(e){}try{var d=JSON.parse(localStorage.getItem(${JSON.stringify(DISPLAY_KEY)})||"{}");if(d.text==="lg"||d.text==="xl")h.dataset.text=d.text;if(d.contrast===true)h.dataset.contrast="high";if(d.still===true)h.dataset.motion="less"}catch(e){}})()`;

// Whether this visitor wants less movement: asked of their device, or in
// Toran's own menu. For what styles alone can't stop.
export function wantsStill(): boolean {
  return (
    document.documentElement.dataset.motion === "less" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
