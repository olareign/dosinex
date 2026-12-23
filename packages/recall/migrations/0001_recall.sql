-- Recall's own database. Every business table carries account_id and is protected twice: queries filter by it, and
-- row-level security confines the app role to the account named in the transaction (app.account_id).
-- The runner sends each file whole, inside one transaction.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'recall_app') then
    create role recall_app nologin;
  end if;
end $$;
grant recall_app to current_user;
grant usage on schema public to recall_app;

create table accounts (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email = lower(email)),
  name        text not null default '',
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table sessions (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references accounts(id) on delete cascade,
  token_hash  text not null unique,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index sessions_account on sessions (account_id);

-- A sign-in handed over by Dosinex works once.
create table used_handoffs (
  id          text primary key,
  used_at     timestamptz not null default now()
);

create table imports (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  kind          varchar(12) not null check (kind in ('paste', 'file', 'cv', 'dosinex', 'page')),
  label         text not null,
  content_hash  text not null,
  raw_text      text,
  status        varchar(12) not null default 'queued' check (status in ('queued', 'sorting', 'ready', 'failed')),
  attempts      integer not null default 0,
  run_after     timestamptz not null default now(),
  problem       text,
  item_count    integer not null default 0,
  created_at    timestamptz not null default now(),
  unique (account_id, content_hash),
  -- The original text is deleted once it has been sorted.
  check (status <> 'ready' or raw_text is null)
);
create index imports_waiting on imports (run_after) where status in ('queued', 'sorting');

create table shares (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  kind          varchar(8) not null check (kind in ('main', 'version', 'page')),
  ref           text not null,
  label         text not null,
  job_title     text not null default '',
  job_company   text not null default '',
  synced_at     timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (account_id, kind, ref)
);

create table items (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  import_id     uuid references imports(id) on delete set null,
  share_id      uuid references shares(id) on delete set null,
  kind          varchar(12) not null check (kind in ('role', 'project', 'skill', 'story', 'preference')),
  title         text not null check (length(title) between 1 and 200),
  body          text not null default '' check (length(body) <= 4000),
  organisation  text not null default '',
  period        text not null default '',
  origin        varchar(12) not null check (origin in ('paste', 'file', 'cv', 'dosinex', 'page', 'typed')),
  origin_label  text not null,
  certainty     varchar(10) not null check (certainty in ('told', 'seen', 'guess', 'cv')),
  check_reason  text,
  state         varchar(8) not null default 'waiting' check (state in ('waiting', 'kept', 'removed')),
  edited_at     timestamptz,
  fingerprint   text not null,
  created_at    timestamptz not null default now(),
  unique (account_id, fingerprint)
);
create index items_state on items (account_id, state, created_at desc);

create table practices (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  request_key   text not null,
  job_title     text not null,
  company       text not null default '',
  job_text      text not null default '',
  focus         varchar(10) not null check (focus in ('mixed', 'stories', 'technical')),
  written_by    varchar(6) not null check (written_by in ('ai', 'rules')),
  finished_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (account_id, request_key)
);

create table questions (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  practice_id   uuid not null references practices(id) on delete cascade,
  follows_id    uuid unique references questions(id) on delete cascade,
  position      numeric(6, 2) not null,
  text          text not null,
  item_id       uuid references items(id) on delete set null,
  approach      jsonb not null default '[]',
  unique (practice_id, position)
);

create table answers (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  question_id   uuid not null references questions(id) on delete cascade,
  request_key   text not null,
  attempt       integer not null,
  text          text not null,
  seconds       integer not null default 0 check (seconds between 0 and 3600),
  how           varchar(6) not null check (how in ('spoken', 'typed')),
  feedback      jsonb,
  feedback_by   varchar(6) check (feedback_by in ('ai', 'rules')),
  saved_at      timestamptz,
  created_at    timestamptz not null default now(),
  unique (account_id, request_key),
  unique (question_id, attempt)
);
create unique index answers_one_saved on answers (question_id) where saved_at is not null;

create table cues (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  item_id       uuid references items(id) on delete cascade,
  answer_id     uuid references answers(id) on delete cascade,
  title         text not null check (length(title) between 1 and 200),
  question      text not null default '',
  basis         varchar(8) not null check (basis in ('memory', 'none')),
  cards         jsonb not null,
  story         text not null default '',
  updated_at    timestamptz not null default now(),
  unique (account_id, item_id),
  unique (account_id, answer_id)
);

create table usage_days (
  account_id    uuid not null references accounts(id) on delete cascade,
  day           date not null,
  what          varchar(10) not null check (what in ('sort', 'practice', 'answer', 'cue')),
  used          integer not null default 0,
  primary key (account_id, day, what)
);

do $$ declare t text; begin
  foreach t in array array['imports','shares','items','practices','questions','answers','cues','usage_days'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I to recall_app using (account_id = nullif(current_setting(''app.account_id'', true), '''')::uuid) with check (account_id = nullif(current_setting(''app.account_id'', true), '''')::uuid)', t);
    execute format('grant select, insert, update, delete on %I to recall_app', t);
  end loop;
end $$;
