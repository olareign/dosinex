-- Passes bought for Recall, and what was used from them. Additive only: the version before this keeps working.

-- One row for each checkout. Money is an integer in kobo. A row leaves 'pending' exactly once; 'review' means the amount
-- or currency paid was not what we asked for, so a person must look. What the pass gives is copied in when it is bought,
-- so a later change never shrinks a pass someone paid for. Kept when an account closes, without saying whose it was.
create table passes (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid references accounts(id) on delete set null,
  request_key    text not null,
  reference      text not null unique,
  days           integer not null check (days in (1, 7, 30, 90)),
  amount_kobo    integer not null check (amount_kobo > 0),
  currency       varchar(3) not null default 'NGN' check (currency = 'NGN'),
  practices      integer not null check (practices >= 0),
  live_seconds   integer not null check (live_seconds >= 0),
  status         varchar(8) not null default 'pending' check (status in ('pending', 'paid', 'failed', 'review')),
  checkout_url   text,
  provider_id    text,
  starts_at      timestamptz,
  ends_at        timestamptz,
  created_at     timestamptz not null default now(),
  settled_at     timestamptz,
  -- When the Owners were told about it.
  told_at        timestamptz,
  unique (account_id, request_key),
  check (status <> 'paid' or (starts_at is not null and ends_at > starts_at))
);
create index passes_account on passes (account_id, created_at desc);
create index passes_newest on passes (created_at desc);
create index passes_untold on passes (settled_at) where status = 'paid' and told_at is null;

-- What was used. No pass_id means one of the free practices. Deleting a practice or a call never gives anything back.
create table pass_uses (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  pass_id      uuid references passes(id) on delete cascade,
  what         varchar(8) not null check (what in ('practice', 'call')),
  ref          text not null,
  seconds      integer not null default 0 check (seconds >= 0),
  created_at   timestamptz not null default now(),
  unique (account_id, what, ref),
  check (what = 'practice' or pass_id is not null)
);
create index pass_uses_pass on pass_uses (pass_id);

alter table passes enable row level security;
create policy own_passes on passes for select to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select on passes to recall_app;

alter table pass_uses enable row level security;
create policy own_rows on pass_uses to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update on pass_uses to recall_app;

-- The made-up call on the start screen: nothing is listened to, so it takes nothing from a pass.
alter table calls add column sample boolean not null default false;
