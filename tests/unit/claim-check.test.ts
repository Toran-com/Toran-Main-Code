import { describe, expect, it } from "vitest";
import { emailOnWebsite } from "@/lib/claim-check";

describe("emailOnWebsite", () => {
  it("matches an email on the mandir's own web address", () => {
    expect(emailOnWebsite("sec@jalaram.org", "https://www.jalaram.org/")).toBe(
      "jalaram.org",
    );
    expect(emailOnWebsite("Sec@Jalaram.ORG", "jalaram.org")).toBe(
      "jalaram.org",
    );
    // One address inside the other.
    expect(
      emailOnWebsite("events@mail.jalaram.org", "https://jalaram.org/events"),
    ).toBe("jalaram.org");
    expect(
      emailOnWebsite("office@baps.org", "https://londonmandir.baps.org/"),
    ).toBe("londonmandir.baps.org");
  });

  it("doesn't match a different address", () => {
    expect(emailOnWebsite("sec@jalaram.co.uk", "https://jalaram.org")).toBe(
      null,
    );
    expect(emailOnWebsite("me@notjalaram.org", "https://jalaram.org")).toBe(
      null,
    );
  });

  it("never matches addresses anyone can have, or shared website builders", () => {
    expect(emailOnWebsite("mandir@gmail.com", "https://gmail.com")).toBe(null);
    expect(
      emailOnWebsite("x@wixsite.com", "https://shreemandir.wixsite.com/home"),
    ).toBe(null);
    expect(
      emailOnWebsite("someone@facebook.com", "https://facebook.com/mandir"),
    ).toBe(null);
  });

  it("needs both an email and a website", () => {
    expect(emailOnWebsite(null, "https://jalaram.org")).toBe(null);
    expect(emailOnWebsite("sec@jalaram.org", null)).toBe(null);
    expect(emailOnWebsite("not an email", "https://jalaram.org")).toBe(null);
    expect(emailOnWebsite("sec@jalaram.org", "not a website")).toBe(null);
  });
});
