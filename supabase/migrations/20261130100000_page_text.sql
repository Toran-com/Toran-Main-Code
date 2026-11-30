-- Reading the dates mandirs write out on their websites' pages with AI
-- (decision 0037): each page is read again only when its words change,
-- and Toran's AI spending stops at a monthly cap.

-- A page read with AI keeps a fingerprint of its words (a hash, not the
-- words), so it's only read again when they change. Posters keep none.
alter table public.website_reads
  add column text_hash text check (text_hash ~ '^[0-9a-f]{64}$');

comment on table public.website_reads is
  'Posters, patrikas and pages on mandirs'' websites already read with AI (decisions 0032, 0037): their addresses, and a hash of a page''s words. Kept a year.';

-- What each AI read cost, to keep to the monthly cap. No personal data:
-- which job, which model, how much was read and written, and the cost.
create table public.ai_spend (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  job text not null check (job in ('page_text')),
  model text not null check (length(model) <= 60),
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  -- In pence, to a hundredth of a penny.
  pence numeric(10, 2) not null check (pence >= 0)
);

create index ai_spend_at_idx on public.ai_spend (at);

comment on table public.ai_spend is
  'What each AI read cost (decision 0037), to keep to the monthly cap. No personal data.';

alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, authenticated;
grant select on public.ai_spend to authenticated;
grant select, insert, delete on public.ai_spend to service_role;

create policy "Toran admins see AI spending"
  on public.ai_spend for select to authenticated
  using (public.is_toran_admin());

-- The most Toran spends on AI reading in a calendar month, in pence. One
-- row; Toran admins change it on /ops/websites.
create table public.ai_budget (
  id boolean primary key default true check (id),
  monthly_cap_pence integer not null default 1000
    check (monthly_cap_pence between 0 and 100000),
  updated_at timestamptz not null default now()
);

insert into public.ai_budget (id) values (true);

comment on table public.ai_budget is
  'The most Toran spends on AI reading in a month, in pence (decision 0037). One row.';

alter table public.ai_budget enable row level security;
revoke all on public.ai_budget from anon, authenticated;
grant select, update (monthly_cap_pence, updated_at) on public.ai_budget to authenticated;
grant select on public.ai_budget to service_role;

create policy "Toran admins see the AI budget"
  on public.ai_budget for select to authenticated
  using (public.is_toran_admin());

create policy "Toran admins change the AI budget"
  on public.ai_budget for update to authenticated
  using (public.is_toran_admin())
  with check (public.is_toran_admin());
