// GET /api/cron/websites-again: the website job a second time each night
// (vercel.json), now that every listed mandir's website is read (decision
// 0042): one run reads as many as it can in its time, longest ago first,
// so a second run halves how long each website waits to be read again.
export const maxDuration = 300;
export { GET } from "../websites/route";
