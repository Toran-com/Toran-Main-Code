import type { Saved } from "./scrub";

// One mandir website as it was on a day (decision 0035): every address
// Toran asked for, and what came back, cut down to event data
// (tests/accuracy/scrub.ts).
export type SavedSite = {
  slug: string;
  website: string;
  // When it was saved: the test reads it as if it were then.
  savedAt: string;
  responses: Record<string, Saved>;
};

// A fetch that answers from a saved site, and "not found" for anything
// else, so the test never goes online.
export function savedFetch(site: SavedSite): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const saved = site.responses[url];
    if (!saved) return new Response("", { status: 404 });
    const headers = new Headers();
    if (saved.location) headers.set("location", saved.location);
    if (saved.type) headers.set("content-type", saved.type);
    return new Response(
      saved.status >= 200 && saved.status < 300 ? (saved.body ?? "") : null,
      { status: saved.status, headers },
    );
  }) as typeof fetch;
}
