-- Emails to people: welcome, receipt, and "your pass ends soon". Additive only: the version before this ignores it.

-- One row for each email. It is written with the change it is about, before anything is sent, so a crash loses nothing
-- and a repeat adds nothing. The id goes with the email, and the email service takes each id once.
create table letters (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  kind          varchar(8) not null check (kind in ('welcome', 'receipt', 'ending')),
  -- What it is about, so there is only ever one: the payment's reference, or the moment the pass ends.
  ref           text not null default '',
  -- The figures and dates in it, fixed when it was written, so a second try says the same thing.
  facts         jsonb not null default '{}',
  state         varchar(8) not null default 'waiting' check (state in ('waiting', 'sent', 'failed')),
  -- refused: the email service said no. off: email is switched off. unsure: no answer for so long that we stopped asking.
  why           varchar(8) check (why in ('refused', 'off', 'unsure')),
  created_at    timestamptz not null default now(),
  first_try_at  timestamptz,
  last_try_at   timestamptz,
  done_at       timestamptz,
  unique (account_id, kind, ref),
  check ((state = 'failed') = (why is not null)),
  check ((state = 'waiting') = (done_at is null))
);
create index letters_waiting on letters (created_at) where state = 'waiting';
create index letters_failed on letters (created_at) where state = 'failed';
create index letters_newest on letters (created_at desc, id);

-- Only the server's own role touches it.
alter table letters enable row level security;
