// Saves mandirs' websites for the accuracy test set (decision 0035):
// reads each one as the nightly check does, and keeps every answer, cut
// down to event data with no names, email addresses or phone numbers
// (tests/accuracy/scrub.ts).
//
// Usage: pnpm tsx scripts/accuracy-capture.mts <sites.tsv> <out-dir> [raw-dir]
//   sites.tsv: one "slug<TAB>website" a line.
//   raw-dir:   also keep the answers as they came, to check the cut-down
//              copy reads the same (never commit these).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { londonDate } from "../lib/london";
import { checkWebsite } from "../lib/website-check";
import { emailMask, scrub, type Saved } from "../tests/accuracy/scrub";
import type { SavedSite } from "../tests/accuracy/sites";

const [list, outDir, rawDir] = process.argv.slice(2);
if (!list || !outDir) {
  console.error(
    "Usage: pnpm tsx scripts/accuracy-capture.mts <sites.tsv> <out-dir> [raw-dir]",
  );
  process.exit(1);
}
const realFetch = globalThis.fetch;
mkdirSync(outDir, { recursive: true });
if (rawDir) mkdirSync(rawDir, { recursive: true });

const sites = readFileSync(list, "utf8")
  .split("\n")
  .map((line) => line.trim().split("\t"))
  .filter(([slug, website]) => slug && website);

for (const [slug, website] of sites) {
  const responses: Record<string, Saved> = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await realFetch(input, init);
    const url = input instanceof URL ? input.toString() : String(input);
    const saved: Saved = { status: response.status };
    const location = response.headers.get("location");
    if (location) saved.location = location;
    const type = response.headers.get("content-type");
    if (type) saved.type = type.split(";")[0].trim().toLowerCase();
    if (response.ok) saved.body = await response.clone().text();
    responses[url] = saved;
    return response;
  }) as typeof fetch;
  const now = new Date();
  const result = await checkWebsite(website, now);
  globalThis.fetch = realFetch;

  const savedAt = now.toISOString();
  const today = londonDate(now);
  const mask = emailMask();
  const site: SavedSite = {
    slug,
    website: mask(website),
    savedAt,
    responses: Object.fromEntries(
      Object.entries(responses).map(([url, saved]) => [
        mask(url),
        scrub(
          saved.location ? { ...saved, location: mask(saved.location) } : saved,
          url,
          today,
          mask,
        ),
      ]),
    ),
  };
  writeFileSync(
    join(outDir, `${slug}.json`),
    `${JSON.stringify(site, null, 1)}\n`,
  );
  if (rawDir) {
    writeFileSync(
      join(rawDir, `${slug}.json`),
      JSON.stringify({ slug, website, savedAt, responses }),
    );
  }
  console.log(`${slug}: ${result.outcome}, ${result.events.length} events`);
}
