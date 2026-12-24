-- Help during a real call, and the remarks after it. What was said is used to write the remarks and is not kept: only
-- the questions that were asked, the help that was shown and the remarks are.
-- Additive only: the version before this one keeps working on the same database.
create table calls (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  request_key  text not null,
  kind         varchar(10) not null check (kind in ('interview', 'other')),
  title        text not null,
  company      text not null default '',
  about        text not null default '',
  -- Another person may be on the call, so the person says they checked that notes or AI help are allowed.
  allowed_at   timestamptz not null default now(),
  seconds      int not null default 0 check (seconds >= 0),
  remarks      jsonb,
  remarks_by   varchar(6) check (remarks_by in ('ai', 'rules')),
  ended_at     timestamptz,
  created_at   timestamptz not null default now(),
  unique (account_id, request_key)
);
create index calls_recent on calls (account_id, created_at desc);

create table call_moments (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  call_id      uuid not null references calls(id) on delete cascade,
  request_key  text not null,
  question     text not null,
  item_id      uuid references items(id) on delete set null,
  -- Kept apart from item_id, so removing an item later does not turn a memory into a guess.
  basis        varchar(6) not null check (basis in ('memory', 'none')),
  points       jsonb not null,
  say          text not null default '',
  written_by   varchar(6) not null check (written_by in ('ai', 'rules')),
  created_at   timestamptz not null default now(),
  unique (account_id, request_key)
);
create index call_moments_call on call_moments (call_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['calls', 'call_moments'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy own_rows on %I to recall_app
         using (account_id = nullif(current_setting(''app.account_id'', true), '''')::uuid)
         with check (account_id = nullif(current_setting(''app.account_id'', true), '''')::uuid)', t);
    execute format('grant select, insert, update, delete on %I to recall_app', t);
  end loop;
end $$;

alter table usage_days drop constraint usage_days_what_check;
alter table usage_days add constraint usage_days_what_check
  check (what in ('sort', 'practice', 'answer', 'cue', 'listen', 'speak', 'call', 'help'));
alter table ai_days drop constraint ai_days_task_check;
alter table ai_days add constraint ai_days_task_check
  check (task in ('sort', 'questions', 'feedback', 'cues', 'help', 'remarks'));
