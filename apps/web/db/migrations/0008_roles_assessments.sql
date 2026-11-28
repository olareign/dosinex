-- Recruiter roles with a hiring pipeline, and assessments sent to people in a role (docs/assessments.md, Phase A).
-- Plain DDL only: the runner splits on a semicolon at the end of a line (see lib/db/migrate.ts).
-- Every table is reached through the recruiter's email; the app checks ownership on every read and write.

-- A role is a brief plus its pipeline.
create table roles (
  id               uuid primary key,
  recruiter_email  text not null references recruiters (email) on delete cascade,
  title            text not null,
  place            text not null default '',
  brief            text not null default '',
  created_at       timestamptz not null,
  closed_at        timestamptz,
  constraint roles_title_length check (char_length(title) between 1 and 120)
);

create index roles_owner_newest on roles (recruiter_email, created_at desc);

-- A person in a role and where they are. Only the recruiter moves them.
create table role_members (
  role_id    uuid not null references roles (id) on delete cascade,
  slug       text not null references sites (slug) on delete cascade,
  stage      text not null default 'saved',
  note       text not null default '',
  added_at   timestamptz not null,
  stage_at   timestamptz not null,
  primary key (role_id, slug),
  constraint role_members_stage_valid check (stage in ('saved', 'contacted', 'replied', 'interviewing', 'offer', 'hired', 'not_a_fit'))
);

-- Every stage change, kept as history (append-only).
create table role_events (
  id          bigserial primary key,
  role_id     uuid not null references roles (id) on delete cascade,
  slug        text not null,
  from_stage  text,
  to_stage    text not null,
  at          timestamptz not null
);

create index role_events_role on role_events (role_id, at desc);

-- An assessment belongs to one role. Items are its questions and tasks.
create table assessments (
  id               uuid primary key,
  role_id          uuid not null references roles (id) on delete cascade,
  recruiter_email  text not null references recruiters (email) on delete cascade,
  title            text not null,
  instructions     text not null default '',
  time_limit_min   integer not null default 45,
  pass_mark        integer,
  one_per_screen   boolean not null default true,
  opens_at         timestamptz,
  closes_at        timestamptz,
  created_at       timestamptz not null,
  updated_at       timestamptz not null,
  constraint assessments_time_limit check (time_limit_min between 5 and 240),
  constraint assessments_title_length check (char_length(title) between 1 and 160)
);

create index assessments_role on assessments (role_id, created_at desc);

create table assessment_items (
  id             uuid primary key,
  assessment_id  uuid not null references assessments (id) on delete cascade,
  position       integer not null,
  section        text not null default '',
  kind           text not null,
  prompt         text not null,
  options        jsonb not null default '[]',
  answer_key     jsonb,
  guide          jsonb not null default '[]',
  points         integer not null default 1,
  constraint assessment_items_kind_valid check (kind in ('single', 'multi', 'truefalse', 'gap', 'number', 'short', 'long', 'file', 'review')),
  constraint assessment_items_points check (points between 0 and 100)
);

create index assessment_items_order on assessment_items (assessment_id, position);

-- One invitation per person per assessment. Status moves forward only; "expired" is worked out when read.
create table assessment_invites (
  id              uuid primary key,
  assessment_id   uuid not null references assessments (id) on delete cascade,
  recruiter_email text not null,
  slug            text not null references sites (slug) on delete cascade,
  status          text not null default 'invited',
  sent_at         timestamptz not null,
  responded_at    timestamptz,
  started_at      timestamptz,
  submitted_at    timestamptz,
  extra_minutes   integer not null default 0,
  extra_reason    text not null default '',
  alerted_at      timestamptz,
  rating          integer,
  rating_note     text not null default '',
  candidate_note  text not null default '',
  unique (assessment_id, slug),
  constraint assessment_invites_status_valid check (status in ('invited', 'accepted', 'declined', 'in_progress', 'submitted')),
  constraint assessment_invites_rating check (rating is null or rating between 1 and 5),
  constraint assessment_invites_extra check (extra_minutes between 0 and 240)
);

create index assessment_invites_owner_sent on assessment_invites (recruiter_email, sent_at);

create index assessment_invites_slug on assessment_invites (slug, sent_at desc);

-- The latest answer to each item. Saved as the person types; locked once submitted.
create table assessment_answers (
  invite_id   uuid not null references assessment_invites (id) on delete cascade,
  item_id     uuid not null references assessment_items (id) on delete cascade,
  value       jsonb not null,
  updated_at  timestamptz not null,
  primary key (invite_id, item_id)
);

-- Marks are evidence: a new row each time (automatic, AI suggestion or the recruiter). The latest recruiter or
-- automatic mark counts; an AI suggestion never does.
create table assessment_marks (
  id          bigserial primary key,
  invite_id   uuid not null references assessment_invites (id) on delete cascade,
  item_id     uuid not null references assessment_items (id) on delete cascade,
  points      numeric(6, 2) not null,
  source      text not null,
  comment     text not null default '',
  quote       text not null default '',
  confidence  text not null default '',
  at          timestamptz not null,
  constraint assessment_marks_source_valid check (source in ('auto', 'ai', 'recruiter'))
);

create index assessment_marks_invite on assessment_marks (invite_id, item_id, at desc);

-- What happened during an attempt: leaving the window, leaving full screen, paste attempts, start and submit.
create table assessment_events (
  id         bigserial primary key,
  invite_id  uuid not null references assessment_invites (id) on delete cascade,
  kind       text not null,
  detail     text not null default '',
  at         timestamptz not null,
  constraint assessment_events_kind_valid check (kind in ('started', 'blur', 'fullscreen_exit', 'paste', 'large_input', 'offline', 'submitted', 'auto_submitted'))
);

create index assessment_events_invite on assessment_events (invite_id, at);

-- Files: a recruiter's attachment to an item, or a candidate's upload for a file task. Kept in the database so they
-- are only ever served through a route that checks who is asking.
create table assessment_files (
  id          uuid primary key,
  item_id     uuid not null references assessment_items (id) on delete cascade,
  invite_id   uuid references assessment_invites (id) on delete cascade,
  name        text not null,
  mime        text not null,
  size        integer not null,
  bytes       bytea not null,
  created_at  timestamptz not null,
  constraint assessment_files_size check (size between 1 and 4194304)
);

create index assessment_files_item on assessment_files (item_id, invite_id);
