-- When online listening turned someone away, such as when its allowance is used up, so an admin can be told and that
-- person's next call starts on their own device at once. One row a person, never anything they said. Additive only.
create table listening_trouble (
  account_id  uuid primary key references accounts(id) on delete cascade,
  why         varchar(40) not null,
  times       integer not null default 1,
  last_at     timestamptz not null default now()
);
alter table listening_trouble enable row level security;
create policy own_rows on listening_trouble to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on listening_trouble to recall_app;
