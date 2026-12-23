-- AI apps (Claude, Codex, ChatGPT) that a person lets send career memory straight to Recall.
-- Additive only: the version before this one keeps working on the same database.

create table connections (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  name          text not null check (length(name) between 1 and 60),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  -- Moves forward each time the app renews its access. A connection past this date is over.
  expires_at    timestamptz not null
);
create index connections_account on connections (account_id, created_at desc);
create index connections_expiry on connections (expires_at);

alter table connections enable row level security;
create policy own_rows on connections to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on connections to recall_app;

-- What the sign-in library keeps: codes, tokens, half-finished requests and app registrations.
-- `id_hash` is a hash of the token itself, so a copy of this table lets nobody in.
-- Removing a connection removes everything it was given.
create table connection_records (
  model          varchar(40) not null,
  id_hash        char(64) not null,
  connection_id  uuid references connections(id) on delete cascade,
  payload        jsonb not null,
  consumed_at    timestamptz,
  expires_at     timestamptz not null,
  primary key (model, id_hash)
);
create index connection_records_connection on connection_records (connection_id);
create index connection_records_expiry on connection_records (expires_at);
-- Only the server's own role touches it; the app role gets nothing, and row-level security says so twice.
alter table connection_records enable row level security;

-- A new way for history to arrive.
alter table imports drop constraint imports_kind_check,
  add constraint imports_kind_check check (kind in ('paste', 'file', 'cv', 'dosinex', 'page', 'app'));
alter table items drop constraint items_origin_check,
  add constraint items_origin_check check (origin in ('paste', 'file', 'cv', 'dosinex', 'page', 'typed', 'app'));
