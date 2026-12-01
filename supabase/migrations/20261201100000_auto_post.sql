-- Toran posts what its AI reads straight away when its own checks pass,
-- and learns from what committees correct (decision 0038).

-- When Toran published an AI read by itself, without a person checking it
-- first; and, for one that waits, which checks it didn't pass (shown to
-- the committee as the reason it waits).
alter table public.event_claims
  add column auto_published_at timestamptz,
  add column wait_reasons text[] not null default '{}'
    check (cardinality(wait_reasons) <= 10);

comment on column public.event_claims.auto_published_at is
  'When Toran published this AI read by itself, its checks passed (decision 0038). Null when a person published it, or it waits.';
comment on column public.event_claims.wait_reasons is
  'Which of Toran''s checks an AI read didn''t pass, so it waits for a person (lib/ai-checks.ts).';

create index event_claims_auto_idx on public.event_claims (mandir_id, auto_published_at desc)
  where auto_published_at is not null;
