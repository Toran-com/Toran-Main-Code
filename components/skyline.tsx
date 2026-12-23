import type { CSSProperties } from "react";

// The mandirs along the foot of the home page's welcome (public/art), with
// what moves in front of them: a saffron flag on each pole, cut in strips
// that ripple one after another like cloth, and a flame on every diya.
// Moved by the page's styles alone (app/globals.css, "The home page's
// sky"), and only by sliding or fading whole pieces, which a phone's
// graphics chip does by itself: an older phone stays free to scroll and
// answer taps. Decoration.

// Where scripts/draw-art.py puts the tops of the two flagpoles, and how big
// each flag is, on the skyline's own 2400 by 670 drawing (its top is -150).
const FLAGS = [
  { x: 650, y: 93, size: 0.6, strips: 6 },
  { x: 1212, y: -119, size: 1.55, strips: 16 },
];

type Vars = CSSProperties & Record<`--${string}`, string | number>;
const round = (v: number) => Math.round(v * 100) / 100;

export function Skyline({ below = false }: { below?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`skyline ${below ? "skyline-below mt-8" : "mt-6 sm:-mt-2"}`}
    >
      <div className="skyline-life">
        {/* At the foot of the page the flames in the picture are enough. */}
        {!below && (
          <>
            <i className="diya-light" />
            <i className="diya-flames" />
            <i className="diya-flames" />
          </>
        )}
        {FLAGS.map(({ x, y, size, strips }) => (
          <span
            key={x}
            className="flag"
            style={
              {
                left: `${round(x / 24)}%`,
                top: `${round((y + 150) / 6.7)}%`,
                "--size": size,
                "--strips": strips,
              } as Vars
            }
          >
            {Array.from({ length: strips }, (_, i) => (
              <i key={i} style={{ "--i": i } as Vars} />
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

// The sky behind them: the sun or the moon where it is at this hour
// (lib/display.ts sets --sky-at), stars at night in three groups that
// twinkle in turn, and birds going home.
const STARS = Array.from({ length: 27 }, (_, i) => ({
  left: (i * 61.8) % 100,
  top: (i * 37.3) % 64,
}));

export function Sky() {
  return (
    <div aria-hidden="true" className="hero-sky-life absolute inset-0 -z-10">
      <div className="hero-stars">
        {[0, 1, 2].map((group) => (
          <div key={group}>
            {STARS.filter((_, i) => i % 3 === group).map((s) => (
              <i
                key={s.left}
                style={{
                  left: `${round(s.left)}%`,
                  top: `${round(s.top)}%`,
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="hero-orb" />
      <div className="hero-birds">
        <i />
        <i />
        <i />
        <i />
      </div>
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
