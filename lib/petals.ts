import { wantsStill } from "@/lib/display";

// The moment someone follows a mandir: its bell rings and marigold petals
// are thrown from the button. Fetched only on that tap, over in two
// seconds, and nothing at all for anyone who asks for less movement.
const COLOURS = ["#f7a823", "#ff8a1f", "#ffc95c", "#d6336c"];

export function celebrateFollow(button: HTMLElement) {
  if (wantsStill() || !button.animate) return;
  // Once React has drawn the button as followed.
  requestAnimationFrame(() => {
    button.querySelector("svg")?.animate(
      [0, 16, -14, 11, -8, 5, 0].map((r) => ({
        transform: `rotate(${r}deg)`,
        transformOrigin: "50% 12%",
      })),
      { duration: 1000, easing: "ease-in-out" },
    );
  });
  const { left, top, width, height } = button.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  // Clipped to the screen, so a petal never makes the page wider.
  layer.style.cssText =
    "position:fixed;inset:0;z-index:60;overflow:hidden;pointer-events:none";
  document.body.append(layer);
  const falls = Array.from({ length: 28 }, (_, i) => {
    const petal = document.createElement("i");
    petal.style.cssText = `position:absolute;left:0;top:0;width:15px;height:20px;border-radius:70% 8% 70% 30%;background:${COLOURS[i % 4]}`;
    layer.append(petal);
    const way = -Math.PI * (0.1 + 0.8 * Math.random());
    const far = 90 + Math.random() * 130;
    const px = x + Math.cos(way) * far;
    const py = y + Math.sin(way) * far;
    const turn = Math.random() * 360;
    return petal.animate(
      [
        {
          transform: `translate(${x}px,${y}px) rotate(${turn}deg) scale(.3)`,
          opacity: 1,
        },
        {
          transform: `translate(${px}px,${py}px) rotate(${turn + 200}deg)`,
          opacity: 1,
          offset: 0.3,
          easing: "ease-in",
        },
        {
          transform: `translate(${px + Math.random() * 80 - 40}px,${py + 260}px) rotate(${turn + 620}deg) scale(.8)`,
          opacity: 0.1,
        },
      ],
      {
        duration: 1400 + Math.random() * 700,
        easing: "cubic-bezier(.1,.8,.3,1)",
        fill: "forwards",
      },
    ).finished;
  });
  void Promise.allSettled(falls).then(() => layer.remove());
}
