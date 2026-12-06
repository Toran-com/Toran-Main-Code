import { describe, expect, it } from "vitest";
import { adoptionPlan } from "@/lib/website-adopt";

// Toran reads every listed mandir's website (decision 0042): which it links
// itself, which links follow a new address, and which go.

const mandir = (id: string, website: string | null, status = "listed") => ({
  id,
  website,
  status,
});
const link = (mandir_id: string, website: string, linked_by_toran = true) => ({
  mandir_id,
  website,
  linked_by_toran,
});

describe("adoptionPlan", () => {
  it("links the website of a mandir with no committee yet", () => {
    expect(adoptionPlan([mandir("a", "www.mandir-a.example")], [])).toEqual({
      add: [{ mandir_id: "a", website: "https://www.mandir-a.example/" }],
      update: [],
      remove: [],
    });
  });

  it("leaves a mandir with a committee, a hidden one, and one with no website", () => {
    expect(
      adoptionPlan(
        [
          mandir("a", "https://a.example/", "claimed"),
          mandir("b", "https://b.example/", "hidden"),
          mandir("c", null),
          mandir("d", "not a website"),
        ],
        [],
      ),
    ).toEqual({ add: [], update: [], remove: [] });
  });

  it("follows the mandir's new address, and unlinks when it has none", () => {
    expect(
      adoptionPlan(
        [
          mandir("a", "https://new-a.example/"),
          mandir("b", null),
          mandir("c", "https://c.example/", "hidden"),
          mandir("d", "https://d.example/", "claimed"),
        ],
        [
          link("a", "https://old-a.example/"),
          link("b", "https://b.example/"),
          link("c", "https://c.example/"),
          link("d", "https://d.example/"),
        ],
      ),
    ).toEqual({
      add: [],
      update: [{ mandir_id: "a", website: "https://new-a.example/" }],
      remove: ["b", "c"],
    });
  });

  it("never touches a website a committee linked", () => {
    expect(
      adoptionPlan(
        [mandir("a", null), mandir("b", "https://elsewhere.example/")],
        [
          link("a", "https://a.example/", false),
          link("b", "https://b.example/", false),
        ],
      ),
    ).toEqual({ add: [], update: [], remove: [] });
  });
});
