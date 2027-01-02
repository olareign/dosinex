-- What a person last filled in on the desktop card for a call, so the next call starts with it on any computer.
-- One row each. The company is never kept: an answer must not name the last one. Only added, so older servers go on.
create table call_details (
  account_id  uuid primary key references accounts(id) on delete cascade,
  details     jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table call_details enable row level security;
create policy own_rows on call_details to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on call_details to recall_app;
