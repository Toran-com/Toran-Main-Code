import { createHash } from "node:crypto";
import { londonToUtc } from "@/lib/format";
import { londonDate } from "@/lib/london";
import { plainText } from "@/lib/website-events";

// The dates some mandirs write out on their websites' pages, for families
// to read, with no event data behind them (decision 0037). Toran reads
// those pages' words with AI, but only when nothing else on the site can
// be read, only when the words have changed since last time, and only up
// to a monthly cap. What it reads always waits for the committee to
// check. Names, email addresses and phone numbers aren't sent (decision
// 0006). Pure, so the rules are tested without the AI.

// The most of a page's words sent to be read, and pages from one site.
export const MAX_PAGE_CHARS = 8000;
export const PAGES_PER_SITE = 3;

// The parts of a page that are the same on every page (menus, headers,
// footers) or aren't words at all.
const NOT_CONTENT =
  /<(nav|header|footer|noscript|svg|template|select)\b[\s\S]*?<\/\1\s*>/gi;

// Forms (a search box, a contact form) aren't content either; but some
// sites put the whole page in one form (ASP.NET does), so a form with a
// lot of words in it is kept.
const FORM = /<form\b[\s\S]*?<\/form\s*>/gi;
const FORM_WORDS = 400;

// UK phone numbers written any of the usual ways, and email addresses.
const PHONE = /(?:\+44\s?\(?0?\)?\s?|\b0)(?:\d[\s-]?){9,10}\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// Email addresses and phone numbers out of a page's words: an event needs
// neither, and they're often a person's.
export function withoutContacts(text: string): string {
  return (
    text
      .replace(EMAIL, "[email]")
      // Keeping the space a number ends with.
      .replace(PHONE, (n) => `[phone]${/\s$/.test(n) ? " " : ""}`)
      .replace(/\s+/g, " ")
      .trim()
  );
}

// The words on a web page a family would read, without its menus, with
// no contact details, cut to a size worth sending.
export function pageWords(html: string): string {
  const body = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html)?.[1] ?? html;
  const content = body
    .replace(NOT_CONTENT, " ")
    .replace(FORM, (form) =>
      plainText(form).length > FORM_WORDS ? form : " ",
    );
  return withoutContacts(plainText(content)).slice(0, MAX_PAGE_CHARS);
}

// A fingerprint of a page's words: the same words, the same fingerprint.
// Kept instead of the words, to know when they change.
export function wordsHash(words: string): string {
  return createHash("sha256")
    .update(words.toLowerCase().replace(/\s+/g, " ").trim())
    .digest("hex");
}

// Anthropic's prices per million words-pieces (tokens) read and written,
// in US dollars (30 November 2026), and pounds to the dollar. Only used to
// keep to the cap, so a rough exchange rate is enough.
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};
const POUNDS_PER_DOLLAR = 0.8;

export const PAGE_MODELS = Object.keys(PRICES);
export const DEFAULT_PAGE_MODEL = "claude-opus-5-5";

// The model to read pages with: PAGE_TEXT_MODEL if it's one of the three
// above (set once the three are compared on real pages), otherwise the
// default.
export function pageModel(
  env: Record<string, string | undefined> = process.env,
): string {
  const chosen = env.PAGE_TEXT_MODEL?.trim() ?? "";
  return PAGE_MODELS.includes(chosen) ? chosen : DEFAULT_PAGE_MODEL;
}

// What a read cost, in pence, to a hundredth of a penny. A model not in
// the list is costed at the dearest price, to be safe.
export function costPence(usage: {
  model: string;
  input_tokens: number;
  output_tokens: number;
}): number {
  const price =
    PRICES[usage.model] ??
    PRICES[PAGE_MODELS.find((m) => usage.model.startsWith(m)) ?? ""] ??
    PRICES["claude-opus-5-5"];
  const dollars =
    (usage.input_tokens * price.input + usage.output_tokens * price.output) /
    1_000_000;
  return Math.ceil(dollars * POUNDS_PER_DOLLAR * 100 * 100) / 100;
}

// The most one read could cost, before it's made: a full page in, and a
// long answer out. A read is only started if this still fits under the
// cap, so the cap is never passed.
export function mostOneReadCosts(model: string): number {
  return costPence({ model, input_tokens: 6000, output_tokens: 8000 });
}

// The most one poster or patrika could cost: a PDF of several pages in, and
// the longest answer it's allowed (lib/poster-reader.ts) out.
export function mostOnePosterCosts(): number {
  return costPence({
    model: DEFAULT_PAGE_MODEL,
    input_tokens: 30_000,
    output_tokens: 16_000,
  });
}

// The first moment of this month in London, as an ISO time, for adding up
// this month's spending.
export function monthStart(now = new Date()): string {
  const first = `${londonDate(now).slice(0, 7)}-01`;
  return (
    londonToUtc(first, "00:00") ?? new Date(`${first}T00:00:00Z`)
  ).toISOString();
}

export function poundsFromPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
