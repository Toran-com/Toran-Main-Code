import { describe, expect, it } from "vitest";
import {
  costPence,
  MAX_PAGE_CHARS,
  monthStart,
  mostOneReadCosts,
  pageModel,
  pageWords,
  poundsFromPence,
  withoutContacts,
  wordsHash,
} from "@/lib/page-text";

describe("withoutContacts", () => {
  it("takes out email addresses and phone numbers", () => {
    expect(
      withoutContacts(
        "Call Mr Patel on 07700 900123 or 020 7946 0958, or email events@mandir.example.org.",
      ),
    ).toBe("Call Mr Patel on [phone] or [phone], or email [email].");
    expect(withoutContacts("+44 (0)7700 900123")).toBe("[phone]");
  });

  it("leaves dates and times alone", () => {
    expect(withoutContacts("Diwali on 8/11/2026 at 19:30, 2026-11-09")).toBe(
      "Diwali on 8/11/2026 at 19:30, 2026-11-09",
    );
  });
});

describe("pageWords", () => {
  it("keeps the page's own words, not its menus, scripts or footer", () => {
    const html = `<html><head><title>Home</title><script>var x = "8 Nov";</script></head>
      <body><nav><a href="/">Home</a><a href="/events">Events</a></nav>
      <header>Shree Mandir</header>
      <main><h1>Coming up</h1><p>Diwali on 8 November, 7pm. Annakut on 9 November.</p>
      <p>Bookings: 07700 900123</p></main>
      <footer>© 2026 · info@mandir.example.org</footer></body></html>`;
    expect(pageWords(html)).toBe(
      "Coming up Diwali on 8 November, 7pm. Annakut on 9 November. Bookings: [phone]",
    );
  });

  it("is cut to a size worth sending", () => {
    expect(pageWords(`<p>${"Navratri ".repeat(2000)}</p>`)).toHaveLength(
      MAX_PAGE_CHARS,
    );
  });
});

describe("wordsHash", () => {
  it("is the same for the same words, whatever the spacing or case", () => {
    expect(wordsHash("Diwali on 8 November")).toBe(
      wordsHash("  diwali  on 8\nNovember "),
    );
    expect(wordsHash("Diwali on 8 November")).not.toBe(
      wordsHash("Diwali on 9 November"),
    );
    expect(wordsHash("x")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("costs", () => {
  it("costs a read in pence from the model's price", () => {
    // 3,000 in and 1,000 out on the dearest model: $0.012 + $0.02 = $0.032.
    expect(
      costPence({
        model: "claude-opus-5-5",
        input_tokens: 3000,
        output_tokens: 1000,
      }),
    ).toBe(2.56);
    expect(
      costPence({
        model: "claude-haiku-5-5",
        input_tokens: 3000,
        output_tokens: 1000,
      }),
    ).toBe(0.07);
    // A model it doesn't know is costed at the dearest price.
    expect(
      costPence({
        model: "something-new",
        input_tokens: 3000,
        output_tokens: 1000,
      }),
    ).toBe(2.56);
  });

  it("knows the most one read can cost, for the cap", () => {
    expect(mostOneReadCosts("claude-opus-5-5")).toBe(14.72);
    expect(mostOneReadCosts("claude-haiku-5-5")).toBeLessThan(1);
  });

  it("writes pence as pounds", () => {
    expect(poundsFromPence(1000)).toBe("£10.00");
    expect(poundsFromPence(256.4)).toBe("£2.56");
  });
});

describe("pageModel", () => {
  it("reads with the chosen model if it's one of the three", () => {
    expect(pageModel({})).toBe("claude-opus-5-5");
    expect(pageModel({ PAGE_TEXT_MODEL: "claude-haiku-5-5" })).toBe(
      "claude-haiku-5-5",
    );
    expect(pageModel({ PAGE_TEXT_MODEL: "gpt-something" })).toBe(
      "claude-opus-5-5",
    );
  });
});

describe("monthStart", () => {
  it("is midnight on the 1st in London", () => {
    // In winter London is on UTC.
    expect(monthStart(new Date("2026-12-15T12:00:00Z"))).toBe(
      "2026-12-01T00:00:00.000Z",
    );
    // In summer, an hour ahead.
    expect(monthStart(new Date("2026-07-15T12:00:00Z"))).toBe(
      "2026-06-30T23:00:00.000Z",
    );
    // Just after midnight on the 1st in London is already the new month.
    expect(monthStart(new Date("2026-06-30T23:30:00Z"))).toBe(
      "2026-06-30T23:00:00.000Z",
    );
  });
});
