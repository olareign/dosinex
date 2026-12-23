-- Browser extensions a person has let in. A row starts as a one-use code, tied to the extension that asked, and
-- becomes a token when that extension swaps it. Only hashes are kept. Additive only.
create table extension_links (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references accounts(id) on delete cascade,
  browser          varchar(40) not null default '',
  code_hash        text unique,
  challenge        text,
  code_expires_at  timestamptz,
  token_hash       text unique,
  created_at       timestamptz not null default now(),
  connected_at     timestamptz,
  last_used_at     timestamptz,
  expires_at       timestamptz not null,
  -- Waiting with a code, or connected with a token; never both.
  check ((code_hash is null) = (connected_at is not null)),
  check ((token_hash is null) = (connected_at is null))
);
create index extension_links_account on extension_links (account_id);

alter table extension_links enable row level security;
create policy own_rows on extension_links to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
-- The app role never reads a hash. Swapping a code and checking a token are sign-in work, done by the server's own role.
grant select (id, account_id, browser, created_at, connected_at, last_used_at, expires_at, code_expires_at) on extension_links to recall_app;
grant insert (account_id, browser, code_hash, challenge, code_expires_at, expires_at) on extension_links to recall_app;
grant delete on extension_links to recall_app;
