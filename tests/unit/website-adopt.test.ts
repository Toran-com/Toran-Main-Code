import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { adoptionPlan, adoptWebsites } from "@/lib/website-adopt";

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

  it("links a committee's website too, unless they stopped it (decision 0045)", () => {
    expect(
      adoptionPlan(
        [
          mandir("a", "https://a.example/", "claimed"),
          mandir("b", "https://b.example/", "claimed"),
        ],
        [],
        new Set(["b"]),
      ),
    ).toEqual({
      add: [{ mandir_id: "a", website: "https://a.example/" }],
      update: [],
      remove: [],
    });
  });

  it("leaves a hidden mandir, and one with no website", () => {
    expect(
      adoptionPlan(
        [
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

describe("adoptWebsites", () => {
  // A database whose mandirs can't be read, as on the live project before
  // the night jobs were granted it; it records every write it's asked for.
  function refusingDb() {
    const writes: string[] = [];
    const db = {
      from(table: string) {
        return {
          select: async () =>
            table === "mandirs"
              ? {
                  data: null,
                  error: { message: "permission denied for table mandirs" },
                }
              : {
                  data: [
                    {
                      mandir_id: "a",
                      website: "https://a.example/",
                      linked_by_toran: true,
                    },
                  ],
                  error: null,
                },
          insert: async () => writes.push(`insert ${table}`),
          update: () => ({
            eq: async () => writes.push(`update ${table}`),
          }),
          delete: () => ({
            in: () => ({ eq: async () => writes.push(`delete ${table}`) }),
          }),
        };
      },
    };
    return { db: db as unknown as SupabaseClient<Database>, writes };
  }

  it("changes nothing when the mandirs can't be read, and says why", async () => {
    const { db, writes } = refusingDb();
    expect(await adoptWebsites(db)).toEqual({
      added: 0,
      updated: 0,
      removed: 0,
      problem: "permission denied for table mandirs",
    });
    // The website Toran linked stays linked.
    expect(writes).toEqual([]);
  });
});
