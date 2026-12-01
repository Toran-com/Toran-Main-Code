import Anthropic from "@anthropic-ai/sdk";
import type { EventInput } from "@/lib/event-form";
import type { ReadNotes } from "@/lib/ai-checks";
import { EVENT_KINDS, guessKind, isEventKind } from "@/lib/event-kinds";

// Reads the events off a poster or patrika (a photo or a PDF), or out of a
// message a committee pastes (say, one forwarded on WhatsApp), with
// Claude, so nobody has to type them up. What it reads goes on the page
// straight away when Toran's own checks pass, and otherwise waits in the
// review queue for a person (lib/poster-queue.ts, decision 0038).
// The picture is sent to Anthropic to be read and isn't kept by Toran;
// Claude is told to leave out people's names and phone numbers (decision
// 0006). Off unless ANTHROPIC_API_KEY is set (docs/decisions/0018).

export const POSTER_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
] as const;
type PosterType = (typeof POSTER_TYPES)[number];

// Phone photos are shrunk in the browser first; a PDF patrika can be
// bigger. Under Vercel's 4.5 MB limit on what a page can be sent.
export const MAX_POSTER_BYTES = 4 * 1024 * 1024;

const MODEL = "claude-opus-5-5";

export function posterReadingOn(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.ANTHROPIC_API_KEY);
}

// The longest message a committee can paste in to be read.
export const MAX_MESSAGE_CHARS = 6000;

export function isPosterType(type: string): type is PosterType {
  return (POSTER_TYPES as readonly string[]).includes(type);
}

// What a read used, to know what it cost (lib/page-text.ts): the model
// that answered, and the tokens read and written.
export type Usage = {
  model: string;
  input_tokens: number;
  output_tokens: number;
};

// An event as read, with what the AI noticed about it that Toran checks
// before posting it by itself (lib/ai-checks.ts): only when it noticed
// something.
export type ReadEvent = EventInput & { notes?: ReadNotes };

// Who the reading is for: the mandir, today, and what its committee's
// corrections taught (lib/ai-lessons.ts lessonsPrompt).
export type ReadContext = { mandir: string; today: string; lessons?: string };

export type ReadResult = (
  { ok: true; events: ReadEvent[] } | { ok: false; error: "refused" | "failed" }
) & { usage?: Usage };

const SCHEMA = {
  type: "object",
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          title_gu: { type: "string" },
          date: { type: "string" },
          time: { type: "string" },
          summary: { type: "string" },
          summary_gu: { type: "string" },
          kind: { type: "string", enum: Object.keys(EVENT_KINDS) },
          weekday: { type: "string" },
          notice: { type: "string", enum: ["on", "cancelled", "changed"] },
        },
        required: [
          "title",
          "title_gu",
          "date",
          "time",
          "summary",
          "summary_gu",
          "kind",
          "weekday",
          "notice",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["events"],
  additionalProperties: false,
};

function instructions(mandir: string, today: string, lessons = ""): string {
  return `You read posters, patrikas (programmes), messages (often forwarded on WhatsApp) and the words on their own web pages from Hindu mandirs in the UK and list the events in them for Toran, a site where families find what's on at mandirs. This one is from ${mandir}. Today is ${today}.

List every event on it that has a date, one entry per event and day. For each:
- title: a short English name for the event, as families would say it (at most 80 characters). If the poster is only in Gujarati or Hindi, translate the name.
- title_gu: the name in Gujarati script if the poster gives one, otherwise "".
- date: YYYY-MM-DD. If the poster gives no year, use the next time that date comes on or after today.
- time: the start time, 24-hour HH:MM, or "" if it's all day or no time is given.
- summary: one or two plain English sentences on what happens (at most 250 characters), or "".
- summary_gu: the same in Gujarati if the poster has Gujarati text about it, otherwise "".
- kind: the closest of the listed kinds.
- weekday: the day of the week written next to its date, exactly as written ("Sunday", "Sun"), or "" if none is written. Don't work it out yourself.
- notice: "cancelled" if it says the event is cancelled or postponed, "changed" if it says the event has moved or its date or time has changed, otherwise "on".

Leave out events that are before today. Never include a private person's name, phone number, email address or home address: give the details of the event only. Names of deities, festivals and the mandir are fine. If you can't read any dated events, return an empty list.${lessons ? `\n\n${lessons}` : ""}`;
}

// Claude's answer, checked and turned into what the poster form would
// send. Anything malformed is dropped rather than guessed at.
export function toEventInputs(raw: unknown, today: string): ReadEvent[] {
  if (!raw || typeof raw !== "object" || !("events" in raw)) return [];
  const events = (raw as { events: unknown }).events;
  if (!Array.isArray(events)) return [];
  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";
  return events.flatMap((e): ReadEvent[] => {
    if (!e || typeof e !== "object") return [];
    const r = e as Record<string, unknown>;
    const title = text(r.title, 120);
    const date = text(r.date, 10);
    const time = text(r.time, 5);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) {
      return [];
    }
    const summary = text(r.summary, 280);
    const kind = text(r.kind, 20);
    return [
      {
        title,
        date,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "",
        summary,
        repeat: "none",
        until: "",
        title_gu: text(r.title_gu, 120),
        summary_gu: text(r.summary_gu, 280),
        kind: isEventKind(kind) ? kind : guessKind(`${title} ${summary}`),
        ...notesOf(r),
      },
    ];
  });
}

// What the AI noticed, kept only when it noticed something.
function notesOf(r: Record<string, unknown>): { notes?: ReadNotes } {
  const weekday =
    typeof r.weekday === "string" ? r.weekday.trim().slice(0, 20) : "";
  const notice =
    r.notice === "cancelled" || r.notice === "changed" ? r.notice : undefined;
  if (!weekday && !notice) return {};
  return {
    notes: { ...(weekday && { weekday }), ...(notice && { notice }) },
  };
}

export async function readPoster(
  file: { data: Buffer; type: PosterType },
  context: ReadContext,
  client: Pick<Anthropic, "beta"> = new Anthropic(),
): Promise<ReadResult> {
  const data = file.data.toString("base64");
  const picture: Anthropic.Beta.BetaContentBlockParam =
    file.type === "application/pdf"
      ? {
          type: "document",
          source: { type: "base64", media_type: file.type, data },
        }
      : {
          type: "image",
          source: { type: "base64", media_type: file.type, data },
        };
  return read(
    [picture, { type: "text", text: "List the events on this poster." }],
    context,
    client,
  );
}

// A message pasted in by a committee: the same reading, from its text.
export async function readMessage(
  text: string,
  context: ReadContext,
  client: Pick<Anthropic, "beta"> = new Anthropic(),
): Promise<ReadResult> {
  return read(
    [
      {
        type: "text",
        text: `List the events in this message:\n\n${text.slice(0, MAX_MESSAGE_CHARS)}`,
      },
    ],
    context,
    client,
  );
}

// The words on a page of the mandir's own website (lib/page-text.ts), with
// the model chosen for pages, and a shorter answer allowed, so one read's
// cost stays within what the monthly cap allows for.
export const PAGE_ANSWER_TOKENS = 8000;

export async function readPage(
  words: string,
  context: ReadContext & { url: string; model: string },
  client: Pick<Anthropic, "beta"> = new Anthropic(),
): Promise<ReadResult> {
  return read(
    [
      {
        type: "text",
        text: `These are the words on a page of the mandir's own website (${context.url}). List the events in them:\n\n${words}`,
      },
    ],
    context,
    client,
    { model: context.model, maxTokens: PAGE_ANSWER_TOKENS },
  );
}

async function read(
  content: Anthropic.Beta.BetaContentBlockParam[],
  context: ReadContext,
  client: Pick<Anthropic, "beta">,
  {
    model = MODEL,
    maxTokens = 16000,
  }: { model?: string; maxTokens?: number } = {},
): Promise<ReadResult> {
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model,
      max_tokens: maxTokens,
      // If a safety check declines the picture, the API tries the
      // fallback model it picks for that case before giving up.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: SCHEMA },
      },
      system: instructions(context.mandir, context.today, context.lessons),
      messages: [{ role: "user", content }],
    });
  } catch (error) {
    console.error("Reading a poster or message failed", error);
    return { ok: false, error: "failed" };
  }
  const usage: Usage | undefined = response.usage && {
    model: response.model,
    input_tokens:
      response.usage.input_tokens +
      (response.usage.cache_creation_input_tokens ?? 0) +
      (response.usage.cache_read_input_tokens ?? 0),
    output_tokens: response.usage.output_tokens,
  };
  // What it used, when the answer says.
  const used = usage ? { usage } : {};
  if (response.stop_reason === "refusal")
    return { ok: false, error: "refused", ...used };
  const answer = response.content.find((block) => block.type === "text");
  if (!answer || answer.type !== "text") {
    return { ok: false, error: "failed", ...used };
  }
  try {
    return {
      ok: true,
      events: toEventInputs(JSON.parse(answer.text), context.today),
      ...used,
    };
  } catch {
    return { ok: false, error: "failed", ...used };
  }
}
