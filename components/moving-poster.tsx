"use client";

import { useEffect, useRef, useState } from "react";
import { wantsStill } from "@/lib/display";

// A festival's poster that comes to life: kites go up, Holi's colours are
// thrown, dandiya meet, diyas are lit. The page arrives with the still
// drawing; once it's near, the same file (the phone already has it) is put
// in as live SVG, with its moving parts named by scripts/draw-art.py
// ("m-sway"). Nothing moves off screen, or for anyone who asks for less
// movement, who simply keeps the still one.

const CSS = `
.poster-live svg{position:absolute;inset:0;width:100%;height:100%}
.poster-live [class^=m-]{animation-delay:var(--d,0s)}
.poster-live[data-run=false] [class^=m-]{animation-play-state:paused}
.poster-live .m-spin{animation:m-turn 90s linear infinite}
.poster-live .m-spin-back{animation:m-turn 70s linear infinite reverse}
.poster-live .m-pulse{animation:m-pulse 2.6s ease-in-out infinite alternate}
.poster-live .m-flick{animation:m-flick 1.5s ease-in-out infinite}
.poster-live .m-twinkle{animation:m-twinkle 2.4s ease-in-out infinite alternate}
.poster-live .m-sway{animation:m-sway 3.6s ease-in-out infinite alternate}
.poster-live .m-drift{animation:m-drift 5s ease-in-out infinite alternate}
.poster-live .m-rise{animation:m-rise 3.4s ease-out infinite}
.poster-live .m-draw{animation:m-draw 3s cubic-bezier(.5,0,.3,1) infinite}
.poster-live .m-clack-left{animation:m-clack-left 1.3s cubic-bezier(.5,0,.4,1) infinite}
.poster-live .m-clack-right{animation:m-clack-right 1.3s cubic-bezier(.5,0,.4,1) infinite}
.poster-live .m-fly{animation:m-fly 1.5s cubic-bezier(.2,.75,.3,1) both}
.poster-live .m-burst{animation:m-burst .95s cubic-bezier(.15,1.2,.4,1) both}
.poster-live .m-light{animation:m-light .6s ease-out both}
.poster-live .m-drop{animation:m-drop .6s cubic-bezier(.3,1.3,.5,1) both}
.poster-live[data-entrance=false] :is(.m-fly,.m-light){animation:none}
.poster-live[data-entrance=false] :is(.m-burst,.m-drop){animation:m-stir 2.8s ease-in-out infinite alternate;animation-delay:calc(var(--d,0s)*-3)}
@keyframes m-stir{from{transform:none}to{transform:translateY(-7px) scale(1.015)}}
@keyframes m-turn{to{transform:rotate(360deg)}}
@keyframes m-pulse{from{transform:scale(.93)}to{transform:scale(1.08)}}
@keyframes m-flick{25%{transform:scale(.94,1.07) skewX(1.5deg)}50%{transform:scale(1.04,.94) skewX(-2deg)}75%{transform:scale(.97,1.04) skewX(1deg)}}
@keyframes m-twinkle{to{opacity:.3}}
@keyframes m-sway{from{transform:rotate(-4deg)}to{transform:rotate(5deg)}}
@keyframes m-drift{from{transform:translate(-16px,14px)}to{transform:translate(20px,-24px)}}
@keyframes m-rise{from{opacity:0;transform:translateY(90px)}30%{opacity:1}to{opacity:0;transform:translateY(-150px)}}
@keyframes m-draw{0%,20%{transform:none}70%,85%{transform:translateX(-46px)}100%{transform:none}}
@keyframes m-clack-left{0%,100%{transform:rotate(-7deg)}45%,55%{transform:rotate(3deg)}}
@keyframes m-clack-right{0%,100%{transform:rotate(7deg)}45%,55%{transform:rotate(-3deg)}}
@keyframes m-fly{from{transform:translate(-60px,1100px)}}
@keyframes m-burst{from{transform:scale(0)}}
@keyframes m-light{from{opacity:0;transform:scale(.2)}}
@keyframes m-drop{from{opacity:0;transform:translateY(-130px)}}
`;

const drawings = new Map<string, Promise<string | null>>();
function drawing(src: string): Promise<string | null> {
  let kept = drawings.get(src);
  if (!kept) {
    kept = fetch(src, { cache: "force-cache" })
      .then((r) => (r.ok ? r.text() : null))
      .catch(() => null);
    drawings.set(src, kept);
  }
  return kept;
}

export function MovingPoster({
  src,
  ready = true,
  play = true,
  entrance = true,
  priority = false,
  className = "",
}: {
  // The poster (lib/skies.ts, festivalPoster).
  src: string;
  // Bring the live drawing in, standing still until it plays.
  ready?: boolean;
  play?: boolean;
  // Whether things arrive (kites come up, colours are thrown) or, at the top
  // of a page where they've already been seen, only stir.
  entrance?: boolean;
  // At the top of a page, so fetched first.
  priority?: boolean;
  // The size and place of the picture. It must be positioned.
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!ready || !el || wantsStill()) return;
    let gone = false;
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        void drawing(src).then((text) => {
          // The site's own drawing, never anything a visitor sent.
          if (!gone && text?.startsWith("<svg")) setSvg(text);
        });
      },
      { rootMargin: "400px" },
    );
    const inView = new IntersectionObserver(
      ([e]) => setSeen(e.isIntersecting),
      { threshold: 0.3 },
    );
    near.observe(el);
    inView.observe(el);
    return () => {
      gone = true;
      near.disconnect();
      inView.disconnect();
      setSvg(null);
    };
  }, [src, ready]);
  return (
    <div ref={box} className={`overflow-hidden ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading={priority ? undefined : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
      {svg && (
        <>
          <style href="moving-poster" precedence="medium">
            {CSS}
          </style>
          <div
            aria-hidden="true"
            className="poster-live absolute inset-0"
            data-run={play && seen}
            data-entrance={entrance}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </>
      )}
    </div>
  );
}
