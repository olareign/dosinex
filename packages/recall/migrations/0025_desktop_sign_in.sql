-- The desktop app signing in through the person's browser. The app's challenge and state wait here until the person,
-- signed in on the website, presses Open Recall. Only the code's hash is kept, it works once and for a few minutes,
-- and it needs the app's secret too. Read and written only by the sign-in code, never by the restricted role.
create table desktop_asks (
  id            varchar(22) primary key,
  challenge     varchar(43) not null,
  state         varchar(128) not null,
  account_id    uuid references accounts(id) on delete cascade,
  code_hash     varchar(64) unique,
  approved_at   timestamptz,
  used_at       timestamptz,
  tries         smallint not null default 0,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);
create index desktop_asks_expiry on desktop_asks (expires_at);
alter table desktop_asks enable row level security;
