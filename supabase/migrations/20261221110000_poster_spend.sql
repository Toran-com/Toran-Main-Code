-- What reading a poster costs is kept with the rest of the AI's spending, so
-- the monthly cap (decision 0037) covers it. Only pages and daily times were
-- counted before.

alter table public.ai_spend drop constraint ai_spend_job_check;
alter table public.ai_spend
  add constraint ai_spend_job_check
  check (job in ('page_text', 'daily_times', 'poster'));
