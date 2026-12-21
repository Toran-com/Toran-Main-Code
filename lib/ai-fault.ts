import Anthropic from "@anthropic-ai/sdk";

// Why the AI couldn't read something (decision 0051). A page it can't make
// out is one page; the account being out of credit, over its limit or
// without a working key stops every read, every night, until a person puts
// it right. Those are told apart here, so the night's jobs stop asking, and
// the morning email says what to do about it.

export type AiFaultKind =
  "credit" | "limit" | "key" | "model" | "busy" | "request" | "answer";

export type AiFault = {
  kind: AiFaultKind;
  // What the API said, cut short.
  said: string;
};

// The ones that stop every read until a person puts them right.
const STOPS: readonly AiFaultKind[] = ["credit", "limit", "key", "model"];

export function stopsReading(fault: AiFault | undefined): fault is AiFault {
  return !!fault && STOPS.includes(fault.kind);
}

export function aiFault(error: unknown): AiFault {
  const said = (error instanceof Error ? error.message : String(error)).slice(
    0,
    200,
  );
  return { kind: kindOf(error, said), said };
}

function kindOf(error: unknown, said: string): AiFaultKind {
  // No answer at all: worth trying again tomorrow. A kind of APIError, so
  // looked for first.
  if (error instanceof Anthropic.APIConnectionError) return "busy";
  // Asked before anything is sent, when there's no key at all.
  if (!(error instanceof Anthropic.APIError)) {
    return /api key|authentication/i.test(said) ? "key" : "busy";
  }
  // Out of credit has come as a 400 as well as a 402.
  if (error.status === 402 || /credit balance/i.test(said)) return "credit";
  if (
    error.errorCode === "enforced_spend_limit_reached" ||
    /usage limits?\b/i.test(said)
  ) {
    return "limit";
  }
  if (error.status === 401 || error.status === 403) return "key";
  if (error.status === 404) return "model";
  if (error.status === 429 || (error.status ?? 500) >= 500) return "busy";
  return "request";
}

// What's wrong and what to do, in plain words.
export const FAULT_WORDS: Record<AiFaultKind, string> = {
  credit:
    "the Anthropic account is out of credit. Add credit at platform.claude.com, under Billing",
  limit:
    "the Anthropic account has reached its spending limit. Raise it at platform.claude.com, under Limits",
  key: "Anthropic didn't accept Toran's key. Make a new one at platform.claude.com and put it in Vercel as ANTHROPIC_API_KEY",
  model:
    "Anthropic no longer offers the AI model Toran asks for, or not to this account. Toran's code needs a newer one",
  busy: "Anthropic was busy or couldn't be reached. Toran tries again tomorrow",
  request: "Anthropic turned the request down",
  answer: "the AI's answers couldn't be used",
};
