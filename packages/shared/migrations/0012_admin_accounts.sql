-- Separate admin accounts: who runs Dosinex, how they sign in, and a permanent record of what they change.
-- (0006 was reserved for an earlier design that was never applied; it stays unused.)
-- Additive only: the previous release ignores every table here. An admin is never a row in `users`.
-- Plain statements only: the runner splits on a semicolon at the end of a line (see src/migrate.ts).

create table admins (
  id               uuid primary key,
  email            text not null,
  name             text not null,
  role             text not null,
  status           text not null default 'invited',
  password_hash    text,
  -- The authenticator secret, encrypted with ADMIN_ENCRYPTION_KEY. Null until two-step sign-in is set up.
  totp_secret      text,
  -- The newest 30-second step whose code was accepted, so one code can never be used twice.
  totp_last_step   bigint not null default 0,
  invited_by       text not null default '',
  created_at       timestamptz not null,
  activated_at     timestamptz,
  disabled_at      timestamptz,
  last_sign_in_at  timestamptz,
  constraint admins_email_key unique (email),
  constraint admins_email_lower check (email = lower(email)),
  constraint admins_name_length check (char_length(name) between 2 and 120),
  constraint admins_role_valid check (role in ('owner', 'manager', 'support', 'finance')),
  constraint admins_status_valid check (status in ('invited', 'active', 'disabled')),
  constraint admins_active_is_protected check (status <> 'active' or password_hash is not null)
);

-- One-time links sent by email: an invitation (24 hours) or a password reset (1 hour). Only a hash is kept.
create table admin_links (
  token_hash  text primary key,
  admin_id    uuid not null references admins (id) on delete cascade,
  kind        text not null,
  created_at  timestamptz not null,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  constraint admin_links_kind_valid check (kind in ('invite', 'reset'))
);

create index admin_links_admin on admin_links (admin_id, created_at desc);

-- The step between a correct password and a session: type a code, or set two-step sign-in up. Ten minutes, one use.
create table admin_challenges (
  token_hash   text primary key,
  admin_id     uuid not null references admins (id) on delete cascade,
  purpose      text not null,
  -- For 'setup': the new authenticator secret (encrypted), kept until a code from it is confirmed.
  totp_secret  text,
  created_at   timestamptz not null,
  expires_at   timestamptz not null,
  used_at      timestamptz,
  constraint admin_challenges_purpose_valid check (purpose in ('code', 'setup'))
);

create index admin_challenges_admin on admin_challenges (admin_id);

-- A signed-in browser. Checked on every request, so ending it here signs the person out at once.
create table admin_sessions (
  token_hash  text primary key,
  admin_id    uuid not null references admins (id) on delete cascade,
  created_at  timestamptz not null,
  expires_at  timestamptz not null,
  ended_at    timestamptz
);

create index admin_sessions_admin on admin_sessions (admin_id);

-- Ten one-use codes for a lost phone. Keyed hashes: useless without ADMIN_ENCRYPTION_KEY.
create table admin_backup_codes (
  admin_id   uuid not null references admins (id) on delete cascade,
  code_hash  text not null,
  used_at    timestamptz,
  primary key (admin_id, code_hash)
);

-- Tries at a password or a code, counted by email whether or not an admin has it, so the pause gives nothing away.
create table admin_attempts (
  email         text primary key,
  failed        integer not null,
  last_at       timestamptz not null,
  locked_until  timestamptz
);

-- Everything an admin did. Names are copied in, not linked, so an entry still reads true years later.
create table admin_history (
  id           bigserial primary key,
  at           timestamptz not null,
  admin_id     uuid,
  admin_name   text not null,
  admin_email  text not null,
  action       text not null,
  detail       text not null,
  target       text not null default ''
);

create index admin_history_newest on admin_history (at desc, id desc);

-- Append-only: the database itself refuses to change or remove an entry.
create function admin_history_is_permanent() returns trigger language plpgsql as $$ begin raise exception 'Admin history cannot be changed or removed'; end $$;

create trigger admin_history_permanent before update or delete on admin_history for each statement execute function admin_history_is_permanent();
