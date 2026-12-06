// The outreach kit (/ops/outreach, decision 0043): each mandir's numbers on
// Toran, and a message for a Toran admin to send its committee (by
// WhatsApp, email, or on a printed sheet) showing what Toran already does
// for it, so it joins. Toran sends nothing itself. Every sentence is only
// said when it's true: no "0 events". Pure, so it's tested on its own.

export const OUTREACH_DAYS = 30;

export type OutreachMandir = {
  id: string;
  slug: string;
  name: string;
  town: string;
  region: string;
  status: string;
  website: string | null;
  committee: number;
  linked: boolean;
  hasTimes: boolean;
  upcoming: number;
  fromWebsite: number;
  views: number;
  followers: number;
  asks: number;
};

// From outreach_numbers(), whatever shape it came in.
export function readOutreach(rows: unknown): OutreachMandir[] {
  if (!Array.isArray(rows)) return [];
  const n = (v: unknown) => (typeof v === "number" ? v : 0);
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  return rows.flatMap((r) =>
    r && typeof r === "object" && s(r.slug) && s(r.name)
      ? [
          {
            id: s(r.id),
            slug: s(r.slug),
            name: s(r.name),
            town: s(r.town),
            region: s(r.region),
            status: s(r.status),
            website: s(r.website) || null,
            committee: n(r.committee),
            linked: r.linked === true,
            hasTimes: r.has_times === true,
            upcoming: n(r.upcoming),
            fromWebsite: n(r.from_website),
            views: n(r.views),
            followers: n(r.followers),
            asks: n(r.asks),
          },
        ]
      : [],
  );
}

// Who to talk to first: mandirs with no committee yet, those Toran already
// does most for (events on, people looking, families asking) first.
export function outreachOrder(
  mandirs: readonly OutreachMandir[],
  { all = false }: { all?: boolean } = {},
): OutreachMandir[] {
  return mandirs
    .filter((m) => all || m.committee === 0)
    .sort(
      (a, b) =>
        b.upcoming - a.upcoming ||
        b.views - a.views ||
        b.asks + b.followers - (a.asks + a.followers) ||
        a.name.localeCompare(b.name),
    );
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

export type Links = { page: string; join: string };

// What Toran already does for the mandir, as sentences.
export function whatToranDoes(m: OutreachMandir): string[] {
  const lines: string[] = [];
  if (m.upcoming) {
    const from = m.fromWebsite
      ? m.fromWebsite === m.upcoming
        ? ", all read from your own website"
        : `, ${m.fromWebsite} of them read from your own website`
      : "";
    lines.push(
      `Toran lists ${plural(m.upcoming, "upcoming event")} at ${m.name}${from}.`,
    );
  } else {
    lines.push(`${m.name} has its own page on Toran, ready for your events.`);
  }
  if (m.hasTimes) {
    lines.push("Your opening and aarti times are on it too.");
  }
  if (m.views) {
    lines.push(
      `In the last ${OUTREACH_DAYS} days, your page and events were looked at ${plural(m.views, "time")}.`,
    );
  }
  if (m.followers) {
    lines.push(
      `${plural(m.followers, "person follows", "people follow")} it to hear about new events.`,
    );
  }
  if (m.asks) {
    lines.push(
      `${plural(m.asks, "family has", "families have")} asked for ${m.name}'s events to be on Toran.`,
    );
  }
  return lines;
}

// What joining gives the committee.
export const WHAT_JOINING_GIVES = [
  "add events and notices in a minute, or forward a poster and Toran types it up",
  "see how many families looked, saved and shared each event",
  "check and fix anything Toran puts on for you",
];

export function whatsappMessage(m: OutreachMandir, links: Links): string {
  return [
    "Namaste,",
    `${m.name} is already on Toran, a free website that shows what's on at Hindu mandirs across the UK.`,
    whatToranDoes(m).join(" "),
    `If someone on your committee joins (it takes two minutes), you can ${WHAT_JOINING_GIVES.join(", ")}. It's free, with no adverts and no tracking.`,
    `Join here: ${links.join}`,
    `Your page: ${links.page}`,
  ].join("\n\n");
}

export function emailMessage(
  m: OutreachMandir,
  links: Links,
): { subject: string; body: string } {
  return {
    subject: m.upcoming
      ? `${m.name} is already on Toran`
      : `${m.name}'s page on Toran is ready`,
    body: [
      "Namaste,",
      `${m.name} is already on Toran (${links.page}), a free website that shows what's on at Hindu mandirs across the UK, so more families find your events.`,
      whatToranDoes(m).join(" "),
      `If someone on your committee joins, it takes two minutes, and you can:\n${WHAT_JOINING_GIVES.map((g) => `- ${g}`).join("\n")}`,
      "It's free, with no adverts and no tracking of anyone.",
      `Join here: ${links.join}`,
      "With best wishes,\nThe Toran team",
    ].join("\n\n"),
  };
}

// A link that opens WhatsApp with the message ready, to choose who it goes to.
export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function mailtoLink(email: { subject: string; body: string }): string {
  return `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
}
