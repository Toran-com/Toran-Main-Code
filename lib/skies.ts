import { londonTime } from "@/lib/format";

// "Aarti skies" (DESIGN.md): the light of each part of the day, as the
// aartis mark it. An event takes the sky of the hour it starts, a mandir's
// cover is drawn in the style its tradition builds in, and a festival has a
// poster of its own. All of it is decoration: every fact is in words too.
// Pure, so it's tested on its own.

export type Sky = "dawn" | "day" | "dusk" | "night" | "festival";
export type MandirStyle = "nagara" | "dravida" | "domes" | "hall";

// A clock's sky ("06:30"): the hours of the mangla, rajbhog, sandhya and
// shayan aartis, near enough.
export function skyAt(clock: string): Exclude<Sky, "festival"> {
  const hour = Number(clock.slice(0, 2));
  if (hour < 4) return "night";
  if (hour < 10) return "dawn";
  if (hour < 16) return "day";
  if (hour < 20) return "dusk";
  return "night";
}

// An event's sky: the hour it starts, or a festival's own colours when it's
// a festival, or all day.
export function eventSky(e: {
  at: string;
  all_day: boolean;
  kind: string;
}): Sky {
  if (e.kind === "festival") return "festival";
  return e.all_day ? "day" : skyAt(londonTime(new Date(e.at)));
}

// The thing drawn beside an event in a list (public/art/things): a bell, a
// dholak, a slate. A marigold for anything else.
const THINGS = new Set([
  "aarti",
  "bhajan",
  "class",
  "community",
  "festival",
  "katha",
  "seva",
  "youth",
]);

export function thingFor(kind: string): string {
  return `/art/things/${THINGS.has(kind) ? kind : "other"}.svg`;
}

// How a mandir's cover is drawn: the south's gopuram, the domes and
// pillars of Swaminarayan and Vaishnava mandirs, or the north's shikhara.
// One that calls itself a centre, a society or an association is often in
// a hall on an ordinary street, so it gets that.
export function mandirStyle(mandir: {
  name: string;
  tradition?: string | null;
}): MandirStyle {
  const all = `${mandir.tradition ?? ""} ${mandir.name}`;
  if (
    /south indian|murugan|amman|ayyappan|venkates|balaji|perumal|pillaiyar|vinayagar|ganapathy|mahalakshmi|sivan|kovil|srinivasa|padmavathi|thevasthanam|devasthanam/i.test(
      all,
    )
  ) {
    return "dravida";
  }
  if (/swaminarayan|baps|isso|pushtimarg|haveli|jalaram/i.test(all)) {
    return "domes";
  }
  if (
    /iskcon|temple|mandir|bhavan|bhawan|manor/i.test(mandir.name) &&
    !/cent(re|er)|society|association|samaj|trust/i.test(mandir.name)
  ) {
    return "nagara";
  }
  return "hall";
}

// Its cover's sky, always the same for the same mandir, so a page of them
// is as varied as the day.
export function mandirSky(slug: string): Exclude<Sky, "festival"> {
  let n = 7;
  for (const c of slug) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return (["dusk", "dawn", "day", "night"] as const)[n % 4];
}

export function mandirCover(mandir: {
  slug: string;
  name: string;
  tradition?: string | null;
}): string {
  return `/art/mandirs/${mandirStyle(mandir)}-${mandirSky(mandir.slug)}.svg`;
}

// The picture at the top of an event's page: its festival's poster, or its
// mandir under the sky of the hour it starts.
export function eventCover(
  mandir: { name: string; tradition?: string | null },
  e: { title: string; at: string; all_day: boolean; kind: string },
): string {
  const sky = eventSky(e);
  return (
    posterNamed(e.title) ??
    `/art/mandirs/${mandirStyle(mandir)}-${sky === "festival" ? "dusk" : sky}.svg`
  );
}

const POSTERS = new Set([
  "annakut",
  "bhai-dooj",
  "dev-diwali",
  "dhanteras",
  "diwali",
  "dussehra",
  "ganesh-chaturthi",
  "guru-purnima",
  "hanuman-jayanti",
  "holi",
  "holika-dahan",
  "janmashtami",
  "labh-pancham",
  "maha-shivaratri",
  "navratri",
  "raksha-bandhan",
  "ram-navami",
  "sharad-purnima",
  "uttarayan",
  "vasant-panchami",
]);

export function festivalPoster(slug: string): string {
  return `/art/festivals/${POSTERS.has(slug) ? slug : "festival"}.svg`;
}

// The poster for an event that names a festival ("Holi celebrations"),
// however it's spelt; null when it names none.
const NAMED: [string, RegExp][] = [
  ["holika-dahan", /holika/i],
  ["holi", /\bholi\b/i],
  ["diwali", /di[wv]ali|deepa?vali|lakshmi (puja|pooja)/i],
  ["dhanteras", /dhan ?teras/i],
  ["annakut", /annaku?t|annakoot|govardhan/i],
  ["navratri", /na[vw]a?ra(tri|thri)|garba|dandiya|raas\b/i],
  ["dussehra", /dussehra|dasara|vijaya ?dashami/i],
  ["maha-shivaratri", /(maha )?shi?va ?ra(tri|thri)/i],
  ["janmashtami", /janma?s?h?tami|gokulashtami|krishna jayanth?i/i],
  ["ganesh-chaturthi", /gane?sh(a)? (chaturthi|utsav|visarjan)|vinayaka? ch/i],
  ["ram-navami", /ram(a)? ?navami/i],
  ["hanuman-jayanti", /hanuman (jayanth?i|janm)/i],
  ["raksha-bandhan", /raksha ?bandhan|rakhi/i],
  ["guru-purnima", /guru (purnima|poornima)|vyasa/i],
  ["sharad-purnima", /sharad|sarad/i],
  ["uttarayan", /uttarayan|makar ?a? ?sankranth?i|pongal|lohri|kite/i],
  ["vasant-panchami", /vas(ant|anta) ?panchami|saraswath?i/i],
  ["bhai-dooj", /bhai ?(dooj|bij|beej)/i],
  ["dev-diwali", /dev (diwali|deepa)/i],
];

export function posterNamed(title: string): string | null {
  // "Dev Diwali" and "Holika Dahan" before the names inside them.
  if (/dev (di[wv]ali|deepa)/i.test(title)) return festivalPoster("dev-diwali");
  const found = NAMED.find(([, words]) => words.test(title));
  return found ? festivalPoster(found[0]) : null;
}
