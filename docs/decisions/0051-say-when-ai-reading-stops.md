# 0051. Say when AI reading stops, and why

Date: 2026-12-21
Status: Accepted

## Context

From the night of 15 December every AI read failed: posters, pages and
daily times. The month's AI spending stayed at exactly £3.38 for five
nights. The morning email kept saying posters and pages had been "read",
because a read was counted before it was tried, and the reason was only in
the server's log. "The AI couldn't read 10 of the 12 websites" was the only
sign, and it didn't say what to do.

Some failures are one page's (it's a muddle, or Anthropic is busy). Others
are the account's (no credit, over its spending limit, a key that doesn't
work, a model no longer offered) and stop every read until a person acts.

## Decision

`lib/ai-fault.ts` sorts every failed read into those kinds from the error
Anthropic sends.

- A read counts as read only when the AI answered.
- When the fault is the account's, the night's job stops asking, and
  mandirs waiting for their daily times keep their place in the line.
- The morning email and /ops/autopilot say it first, once, with what to do:
  "AI reading has stopped: the Anthropic account is out of credit. Add
  credit at platform.claude.com, under Billing."
- Any other fault is reported when most of a night's reads failed, with
  what Anthropic said.

## Consequences

An outage like this is known the next morning instead of after a week.
Nothing is lost during one: unread posters and changed pages are read once
the account works again. The wording Anthropic uses for "out of credit" can
change; if it does, the email still reports the failures, with its words.
