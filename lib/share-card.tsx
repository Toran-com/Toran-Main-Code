import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { dateTileParts } from "@/lib/format";
import { site } from "@/lib/site";

// The picture WhatsApp, Facebook and others show under a shared link, in
// the site's look (DESIGN.md): what it is on midnight, beside its own
// picture (a festival's poster, or the mandir), with an event's date on it.

export const cardSize = { width: 1200, height: 630 };

const colour = {
  night: "#17183f",
  cream: "#fbf6ec",
  mist: "#cfcde2",
  accent: "#ffc04d",
  ink: "#18182c",
  muted: "#56566c",
  date: "#ad2160",
};

const HEADLINE = "Yrsa";
const READING = "Mukta";
// Yrsa's letters are small for their size, as on the site.
const HEADLINE_SCALE = 1.12;
const PICTURE_WIDTH = 520;

const read = (...parts: string[]) =>
  readFile(path.join(process.cwd(), ...parts));
const uri = (svg: string) =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

// Fonts and the garland are read from the repository once per server.
let assets: Promise<{
  fonts: { name: string; data: Buffer; weight: 700 }[];
  toran: string;
  wordmark: string;
}> | null = null;

function loadAssets() {
  assets ??= (async () => {
    const [headline, sans, toranSvg, wordmarkSvg] = await Promise.all([
      read("assets", "fonts", "yrsa-latin-600-normal.woff"),
      read("assets", "fonts", "mukta-latin-600-normal.woff"),
      read("public", "art", "toran-night.svg"),
      read("public", "art", "wordmark.svg"),
    ]);
    // The garland is one short length; repeat it as a pattern.
    const drop = toranSvg
      .toString("utf8")
      .replace(/^[\s\S]*?<svg[^>]*>/, "")
      .replace(/<\/svg>\s*$/, "");
    const strip = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="60" viewBox="0 0 1280 64"><defs><pattern id="d" width="160" height="64" patternUnits="userSpaceOnUse">${drop}</pattern></defs><rect width="1280" height="64" fill="url(#d)"/></svg>`;
    return {
      fonts: [
        { name: HEADLINE, data: headline, weight: 700 },
        { name: READING, data: sans, weight: 700 },
      ],
      toran: uri(strip),
      wordmark: uri(
        wordmarkSvg
          .toString("utf8")
          .replace("<path", `<path fill="${colour.cream}"`),
      ),
    };
  })();
  return assets;
}

// One of the site's own drawings ("/art/festivals/holi.svg") as data; the
// evening mandir if it can't be read.
async function drawing(src: string): Promise<string> {
  const file = src.replace(/^\/art\//, "").split("/");
  const svg = await read("public", "art", ...file).catch(() =>
    read("public", "art", "mandirs", "nagara-dusk.svg"),
  );
  const [w, h] = src.includes("/festivals/") ? [800, 1000] : [1200, 700];
  return uri(
    svg.toString("utf8").replace("<svg ", `<svg width="${w}" height="${h}" `),
  );
}

// Toran's mark and name.
function Name({ wordmark, height }: { wordmark: string; height: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: height * 0.6 }}>
      <svg width={height * 1.7} height={height * 1.7} viewBox="7 9 34 30">
        <path
          d="M9 13H39M24 13V37"
          stroke={colour.accent}
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="13.2" cy="19.2" r="2.25" fill={colour.accent} />
        <circle cx="18.2" cy="21.4" r="2.25" fill={colour.accent} />
        <circle cx="29.8" cy="21.4" r="2.25" fill={colour.accent} />
        <circle cx="34.8" cy="19.2" r="2.25" fill={colour.accent} />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
      <img
        src={wordmark}
        width={Math.round((height * 405) / 73)}
        height={height}
        alt=""
      />
    </div>
  );
}

function DateTile({ date, big }: { date: string; big: boolean }) {
  const tile = dateTileParts(date);
  const k = big ? 1 : 0.68;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: 160 * k,
        padding: `${14 * k}px 0 ${12 * k}px`,
        borderRadius: 32 * k,
        background: colour.cream,
        color: colour.ink,
        flexShrink: 0,
      }}
    >
      <span style={{ fontSize: 30 * k, letterSpacing: 2, color: colour.date }}>
        {tile.month}
      </span>
      <span
        style={{
          fontFamily: HEADLINE,
          fontSize: 88 * k * HEADLINE_SCALE,
          lineHeight: 1,
        }}
      >
        {tile.day}
      </span>
      <span style={{ fontSize: 30 * k, color: colour.muted }}>
        {tile.weekday}
      </span>
    </div>
  );
}

export async function shareCard({
  kicker,
  title,
  detail,
  date,
  photo,
  picture = "/art/mandirs/nagara-dusk.svg",
}: {
  kicker: string;
  title: string;
  detail?: string;
  // One of the site's drawings (lib/skies.ts).
  picture?: string;
  // A mandir's own photo, as data, instead.
  photo?: string;
  // A day (YYYY-MM-DD) or a moment, shown as a date tile.
  date?: string;
}): Promise<ImageResponse> {
  const { fonts, wordmark } = await loadAssets();
  const titleSize =
    title.length > 64
      ? 50
      : title.length > 40
        ? 60
        : title.length > 22
          ? 72
          : 92;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: colour.night,
        color: colour.cream,
        fontFamily: READING,
        fontWeight: 700,
      }}
    >
      <div
        style={{
          width: cardSize.width - PICTURE_WIDTH,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 48px 52px 60px",
        }}
      >
        <Name wordmark={wordmark} height={34} />
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 32, color: colour.accent }}>{kicker}</div>
          <div
            style={{
              fontFamily: HEADLINE,
              fontSize: titleSize * HEADLINE_SCALE,
              lineHeight: 1.02,
            }}
          >
            {title.length > 100 ? `${title.slice(0, 98)}…` : title}
          </div>
          {detail && (
            <div style={{ fontSize: 32, lineHeight: 1.25, color: colour.mist }}>
              {detail}
            </div>
          )}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: colour.mist }}>
          {title === site.tagline ? "toran.org.uk" : site.tagline}
        </div>
      </div>
      <div style={{ display: "flex", position: "relative" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
        <img
          src={photo ?? (await drawing(picture))}
          width={PICTURE_WIDTH}
          height={cardSize.height}
          alt=""
          style={{
            width: PICTURE_WIDTH,
            height: cardSize.height,
            objectFit: "cover",
          }}
        />
        {date && (
          <div
            style={{ display: "flex", position: "absolute", left: 32, top: 32 }}
          >
            <DateTile date={date} big />
          </div>
        )}
      </div>
    </div>,
    { ...cardSize, fonts },
  );
}

// A mandir's festival programme as a portrait picture to send on WhatsApp
// (lib/season-kit.ts): the festival's poster behind the season and mandir,
// under the garland, then each
// event with its date tile, then where to find the details.
export const posterSize = { width: 1080, height: 1350 };

export async function seasonPoster({
  kicker,
  title,
  detail,
  events,
  more,
  address,
  picture,
}: {
  kicker: string;
  title: string;
  detail: string;
  events: { date: string; time: string; title: string }[];
  // How many more events there are than fit.
  more: number;
  address: string;
  // The festival's poster ("/art/festivals/diwali.svg").
  picture: string;
}): Promise<ImageResponse> {
  const { fonts, toran, wordmark } = await loadAssets();
  const titleSize = title.length > 40 ? 64 : title.length > 26 ? 76 : 92;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        background: colour.night,
        color: colour.cream,
        fontFamily: READING,
        fontWeight: 700,
      }}
    >
      {/* The poster across the top, fading into midnight. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
      <img
        src={await drawing(picture)}
        width={1080}
        height={620}
        alt=""
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1080,
          height: 620,
          objectFit: "cover",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1080,
          height: 622,
          background:
            "linear-gradient(180deg, rgba(23,24,63,0.45) 0%, rgba(23,24,63,0.78) 55%, #17183f 100%)",
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
      <img src={toran} width={1080} height={54} alt="" />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          padding: "48px 72px 0",
        }}
      >
        <div style={{ fontSize: 38, color: colour.accent }}>{kicker}</div>
        <div
          style={{
            fontFamily: HEADLINE,
            fontSize: titleSize * HEADLINE_SCALE,
            lineHeight: 1.02,
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: 36, color: colour.mist }}>{detail}</div>
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 22,
          padding: "32px 72px",
        }}
      >
        {events.map((e, i) => {
          return (
            <div
              key={i}
              style={{ display: "flex", alignItems: "center", gap: 28 }}
            >
              <DateTile date={e.date} big={false} />
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    fontSize: (e.title.length > 44 ? 32 : 38) * HEADLINE_SCALE,
                    fontFamily: HEADLINE,
                    lineHeight: 1.15,
                    maxWidth: 800,
                  }}
                >
                  {e.title.length > 80 ? `${e.title.slice(0, 78)}…` : e.title}
                </div>
                <div style={{ fontSize: 30, color: colour.mist }}>{e.time}</div>
              </div>
            </div>
          );
        })}
        {more > 0 && (
          <div style={{ fontSize: 32, color: colour.accent }}>
            {`+ ${more} more on Toran`}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 20,
          padding: "0 72px 56px",
        }}
      >
        <div style={{ fontSize: 30, color: colour.mist }}>{address}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Name wordmark={wordmark} height={32} />
          <span
            style={{
              fontSize: 28,

              color: colour.mist,
              marginLeft: 12,
            }}
          >
            {site.tagline}
          </span>
        </div>
      </div>
    </div>,
    { ...posterSize, fonts },
  );
}
