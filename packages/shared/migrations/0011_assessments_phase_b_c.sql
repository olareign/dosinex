-- Phase B and C of assessments (docs/assessments.md): coding, front-end, design, system design and recorded answers;
-- strict checks (camera snapshots and screen share), recruiter pins, several reviewers, "Skill checked" badges and
-- practice tests. Additive only: the previous release ignores every new column and table.

-- Per-question settings for the new kinds (tests and starter code, the design frame, the parts palette, recording
-- length). Older kinds keep '{}'.
alter table assessment_items add column config jsonb not null default '{}';

alter table assessment_items drop constraint assessment_items_kind_valid;

alter table assessment_items add constraint assessment_items_kind_valid check (kind in ('single', 'multi', 'truefalse', 'gap', 'number', 'short', 'long', 'file', 'review', 'code', 'frontend', 'design', 'system', 'recording'));

-- Strict checks the person agrees to before starting ({"camera": true, "screen": true}), and the skill a passing
-- result lets them show on their page ('' for none).
alter table assessments add column strict jsonb not null default '{}';

alter table assessments add column badge_skill text not null default '';

-- Which reviewer gave a mark. '' is the assessment's owner (every mark before this release).
alter table assessment_marks add column reviewer_email text not null default '';

-- Recordings (video or voice answers), camera snapshots and screen snapshots. Served only through routes that check
-- who is asking. Snapshots are deleted after 90 days (purge_after); recordings stay with the answer.
create table assessment_media (
  id           uuid primary key,
  invite_id    uuid not null references assessment_invites (id) on delete cascade,
  item_id      uuid references assessment_items (id) on delete cascade,
  kind         text not null,
  mime         text not null,
  size         integer not null,
  seconds      integer not null default 0,
  bytes        bytea not null,
  transcript   text not null default '',
  transcript_source text not null default '',
  flags        jsonb not null default '[]',
  created_at   timestamptz not null,
  purge_after  timestamptz,
  constraint assessment_media_kind_valid check (kind in ('recording', 'camera', 'screen')),
  constraint assessment_media_size check (size between 1 and 12582912)
);

create index assessment_media_invite on assessment_media (invite_id, kind, created_at);

create index assessment_media_purge on assessment_media (purge_after);

-- Notes a reviewer pins on a design answer (x and y are fractions of the frame, 0 to 1). Append-only.
create table assessment_pins (
  id            uuid primary key,
  invite_id     uuid not null references assessment_invites (id) on delete cascade,
  item_id       uuid not null references assessment_items (id) on delete cascade,
  author_email  text not null,
  x             numeric(6, 4) not null,
  y             numeric(6, 4) not null,
  note          text not null,
  at            timestamptz not null,
  constraint assessment_pins_xy check (x between 0 and 1 and y between 0 and 1),
  constraint assessment_pins_note check (char_length(note) between 1 and 500)
);

create index assessment_pins_answer on assessment_pins (invite_id, item_id, at);

-- Other recruiters the owner asked to mark an assessment. They see its results and give their own marks.
create table assessment_reviewers (
  assessment_id  uuid not null references assessments (id) on delete cascade,
  email          text not null references recruiters (email) on delete cascade,
  added_at       timestamptz not null,
  primary key (assessment_id, email)
);

create index assessment_reviewers_email on assessment_reviewers (email);

-- "Skill checked": earned by passing a recruiter's assessment that names a skill. Hidden until the person shows it.
create table candidate_badges (
  invite_id   uuid primary key references assessment_invites (id) on delete cascade,
  slug        text not null references sites (slug) on delete cascade,
  skill       text not null,
  company     text not null default '',
  score_pct   integer not null,
  shown       boolean not null default false,
  earned_at   timestamptz not null,
  constraint candidate_badges_pct check (score_pct between 0 and 100)
);

create index candidate_badges_slug on candidate_badges (slug, earned_at desc);

-- Practice tests a person takes on their own. Private to them; never shown to recruiters.
create table practice_attempts (
  id           uuid primary key,
  slug         text not null references sites (slug) on delete cascade,
  template_id  text not null,
  score        numeric(6, 2) not null,
  max          integer not null,
  at           timestamptz not null
);

create index practice_attempts_slug on practice_attempts (slug, at desc);

-- Strict checks add two events: the camera or the screen share stopped during the attempt.
alter table assessment_events drop constraint assessment_events_kind_valid;

alter table assessment_events add constraint assessment_events_kind_valid check (kind in ('started', 'blur', 'fullscreen_exit', 'paste', 'large_input', 'offline', 'submitted', 'auto_submitted', 'camera_off', 'screen_off'));
