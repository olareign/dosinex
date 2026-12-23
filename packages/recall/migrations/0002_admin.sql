-- What the Dosinex admin dashboard manages for Recall: who may come in, the settings, and what Claude costs.
-- Additive only: the version before this one keeps working on the same database.

-- Everyone who was invited, asked for access, or came in. The setup list (RECALL_TESTERS) is added at start-up.
create table people (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email = lower(email)),
  name        text not null default '',
  -- waiting: asked for access. free: an admin let them in. member: came in while Recall was open to everyone.
  status      varchar(8) not null check (status in ('waiting', 'free', 'member', 'removed')),
  asked_at    timestamptz,
  created_at  timestamptz not null default now()
);
create index people_status on people (status, created_at desc);
insert into people (email, name, status, created_at)
  select email, name, 'member', created_at from accounts where not is_demo;

alter table accounts add column last_seen_at timestamptz;

-- One row, replaced as a whole. No row yet means the settings Recall ships with.
create table settings (
  id          smallint primary key default 1 check (id = 1),
  value       jsonb not null,
  version     integer not null,
  updated_at  timestamptz not null default now()
);
grant select on settings to recall_app;

-- Millionths of a dollar, so a single short answer is still a whole number. Kept when someone closes their account,
-- without saying whose it was.
create table ai_days (
  day            date not null,
  task           varchar(10) not null check (task in ('sort', 'questions', 'feedback', 'cues')),
  account_id     uuid references accounts(id) on delete set null,
  calls          integer not null default 0,
  input_tokens   bigint not null default 0,
  output_tokens  bigint not null default 0,
  cost_micros    bigint not null default 0,
  last_at        timestamptz not null default now(),
  unique (day, task, account_id)
);
create index ai_days_account on ai_days (account_id, day);

-- Only the server's own role touches these two; the app role gets nothing, and row-level security says so twice.
alter table people enable row level security;
alter table ai_days enable row level security;
