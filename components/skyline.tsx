"use client";

import type { CSSProperties } from "react";

// The mandirs along the foot of the home page's welcome (public/art), with
// what moves in front of them: a saffron flag on each pole, cut in strips
// that ripple one after another like cloth, and a flame on every diya. Moved
// by the page's styles alone (app/globals.css, "The home page's sky").
// Decoration. A client component only so its drawing is sent once, in the
// page, and not a second time as data.

// Where scripts/draw-art.py puts the tops of the two flagpoles, and how big
// each flag is, on the skyline's own 2400 by 670 drawing.
const FLAGS = [
  { x: 650, y: 93, size: 0.6 },
  { x: 1212, y: -119, size: 1.55 },
];
const STRIPS = 9;
const DIYAS = Array.from({ length: 17 }, (_, i) => 80 + i * 140);

type Vars = CSSProperties & Record<`--${string}`, string | number>;
const round = (v: number) => Math.round(v * 10) / 10;

export function Skyline({ below = false }: { below?: boolean }) {
  const glow = below ? "diya-glow-below" : "diya-glow";
  return (
    <div
      aria-hidden="true"
      className={`skyline ${below ? "skyline-below mt-8" : "mt-6 sm:-mt-2"}`}
    >
      <svg viewBox="0 -150 2400 670" fill="none" className="skyline-life">
        <defs>
          <radialGradient id={glow}>
            <stop stopColor="#ffcf6b" stopOpacity=".8" />
            <stop offset="1" stopColor="#ffcf6b" stopOpacity="0" />
          </radialGradient>
        </defs>
        {FLAGS.map(({ x, y, size }) =>
          Array.from({ length: STRIPS }, (_, i) => {
            const long = 66 * size;
            const tall = 32 * size;
            const from = i / STRIPS;
            // A hair of overlap, so no gap shows between strips.
            const to = Math.min(1, (i + 1.12) / STRIPS);
            return (
              <path
                key={`${x}-${i}`}
                className="flag-strip"
                style={
                  {
                    "--i": i,
                    "--wave": `${round(from * 5 * size)}px`,
                  } as Vars
                }
                fill={i % 4 === 2 ? "#f07a10" : "#ff8a1f"}
                d={`M${round(x + from * long)} ${round(y + (tall / 2) * from)}L${round(x + to * long)} ${round(y + (tall / 2) * to)}V${round(y + tall - (tall / 2) * to)}L${round(x + from * long)} ${round(y + tall - (tall / 2) * from)}z`}
              />
            );
          }),
        )}
        {/* At the foot of the page the diyas in the picture are enough. */}
        {(below ? [] : DIYAS).map((x, i) => (
          <g key={x} transform={`translate(${x} 494)`}>
            <circle
              r="34"
              cy="-10"
              className="diya-halo"
              fill={`url(#${glow})`}
              style={{ "--i": i } as Vars}
            />
            <path
              className="diya-flame"
              style={{ "--i": i } as Vars}
              d="M0-24q10 12 5 20q-5 6-10 0q-5-8 5-20z"
              fill="#ffe9ad"
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

// The sky behind them: the sun or the moon where it is at this hour
// (lib/display.ts sets --sky-at), stars at night, and birds going home.
const STARS = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 61.8) % 100,
  top: (i * 37.3) % 64,
}));

export function Sky() {
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10">
      <div className="hero-stars">
        {STARS.map((s, i) => (
          <i
            key={i}
            style={
              {
                left: `${round(s.left)}%`,
                top: `${round(s.top)}%`,
                "--i": i,
              } as Vars
            }
          />
        ))}
      </div>
      <div className="hero-orb" />
      <svg viewBox="0 0 150 60" fill="none" className="hero-birds">
        <path d="M10 40q9-13 16 0q7-13 16 0" />
        <path d="M50 24q9-13 16 0q7-13 16 0" />
        <path d="M62 52q8-11 14 0q6-11 14 0" />
        <path d="M104 36q8-11 14 0q6-11 14 0" />
      </svg>
    </div>
  );
}

// A headline whose words rise into place one after another, each from
// behind its own line.
export function RisingWords({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span className="rising-word" style={{ "--i": i } as Vars}>
        <span>{word}</span>
      </span>
    </span>
  ));
}
