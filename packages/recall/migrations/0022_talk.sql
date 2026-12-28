-- What was said on a call, so the person can read it again on Past calls. Additive only: the version before this one
-- ignores it. Kept apart from the call, so lists never carry it, and gone the moment the call is deleted.
create table call_talks (
  call_id     uuid primary key references calls(id) on delete cascade,
  account_id  uuid not null references accounts(id) on delete cascade,
  lines       jsonb not null,
  swapped     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index call_talks_account on call_talks (account_id);
alter table call_talks enable row level security;
create policy own_rows on call_talks to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on call_talks to recall_app;
