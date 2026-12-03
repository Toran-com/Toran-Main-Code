// Compares the three models on real websites that write their dates out
// on their pages (decision 0037), to choose PAGE_TEXT_MODEL: the cheapest
// that reads them all right. Reads each website as the nightly check does,
// sends the same words to each model, and prints what each found and what
// it cost. Saves nothing. Needs ANTHROPIC_API_KEY in the environment
// (never in the repository).
//
//   ANTHROPIC_API_KEY=… npx tsx scripts/page-text-trial.mts https://www.example-mandir.org/ …
//
// The dates each model gives are then checked against the websites by a
// person.
import { londonDate } from "../lib/london";
import { costPence, PAGE_MODELS, poundsFromPence } from "../lib/page-text";
import { readPage } from "../lib/poster-reader";
import { checkWebsite } from "../lib/website-check";

const sites = process.argv.slice(2);
if (!process.env.ANTHROPIC_API_KEY || !sites.length) {
  console.error(
    "Usage: ANTHROPIC_API_KEY=… npx tsx scripts/page-text-trial.mts <website>…",
  );
  process.exit(1);
}

const spent = Object.fromEntries(PAGE_MODELS.map((m) => [m, 0]));
const today = londonDate();
for (const site of sites) {
  const check = await checkWebsite(site);
  console.log(
    `\n== ${site}: ${check.texts.length} pages with dates written out`,
  );
  for (const text of check.texts) {
    console.log(`\n  ${text.url} (${text.words.length} characters)`);
    for (const model of PAGE_MODELS) {
      const read = await readPage(text.words, {
        mandir: site,
        today,
        url: text.url,
        model,
      });
      const pence = read.usage ? costPence(read.usage) : 0;
      spent[model] += pence;
      console.log(
        `    ${model}: ${read.ok ? `${read.events.length} events` : read.error}, ${poundsFromPence(pence)}`,
      );
      if (read.ok) {
        for (const e of read.events) {
          console.log(
            `      ${e.date}${e.until ? ` to ${e.until} daily` : ""} ${e.time || "all day"} ${e.title}${e.notes?.yearWritten === false ? " (year worked out)" : ""}`,
          );
        }
      }
    }
  }
}
console.log("\nCost of reading them all once:");
for (const model of PAGE_MODELS) {
  console.log(`  ${model}: ${poundsFromPence(spent[model])}`);
}
