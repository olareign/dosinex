-- Hours of a 30-day pass given to someone else. Additive only: the version before this one ignores it.

-- One row for each person an owner shares with. The hours count as given while the link can still be used and for as long
-- as they are accepted; when sharing stops, `seconds` becomes what was used, so the rest is the owner's again.
create table shared_hours (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references accounts(id) on delete cascade,
  request_key  text not null,
  pass_id      uuid not null references passes(id) on delete cascade,
  -- When the pass ends. It never moves once bought, and it is here so a guest need not read the owner's pass.
  ends_at      timestamptz not null,
  -- Which of the four places they hold, so a person keeps their colour when another one leaves.
  place        smallint not null default 0,
  -- What the owner calls them.
  name         varchar(60) not null,
  seconds      integer not null check (seconds >= 0),
  -- The link is worked out from the id, this number and the server's secret. Only its fingerprint is kept.
  version      integer not null default 1,
  token_hash   text not null unique,
  expires_at   timestamptz not null,
  guest_id     uuid references accounts(id) on delete set null,
  accepted_at  timestamptz,
  stopped_at   timestamptz,
  stopped_by   varchar(5) check (stopped_by in ('owner', 'admin', 'guest')),
  created_at   timestamptz not null default now(),
  unique (owner_id, request_key),
  check (guest_id is null or accepted_at is not null),
  check (guest_id is distinct from owner_id),
  check ((stopped_at is null) = (stopped_by is null))
);
create index shared_hours_pass on shared_hours (pass_id);
create index shared_hours_guest on shared_hours (guest_id) where guest_id is not null;
-- One place with one owner: more time is more hours, not a second link.
create unique index shared_hours_once on shared_hours (owner_id, guest_id) where guest_id is not null and stopped_at is null;

-- Both sides may read their row. Every change takes two people's locks, so only the server's own role makes one.
alter table shared_hours enable row level security;
create policy own_rows on shared_hours for select to recall_app
  using (nullif(current_setting('app.account_id', true), '')::uuid in (owner_id, guest_id));
grant select (id, owner_id, pass_id, ends_at, place, name, seconds, expires_at, guest_id, accepted_at, stopped_at, created_at)
  on shared_hours to recall_app;

-- A guest's time belongs to the hours they were given, not to what the owner has left.
alter table pass_uses add column share_id uuid references shared_hours(id) on delete set null;
-- The last word from the call's page, so hours are not taken from someone who is talking right now.
alter table pass_uses add column seen_at timestamptz;
create index pass_uses_share on pass_uses (share_id) where share_id is not null;

-- The invitation, sent to an address the owner typed.
alter table letters drop constraint letters_kind_check;
alter table letters add constraint letters_kind_check check (kind in ('welcome', 'receipt', 'ending', 'shared'));
