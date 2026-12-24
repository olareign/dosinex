-- Sign-in and sign-up tries, so passwords cannot be guessed. Only a hash of the email or address is kept, for an hour.
-- Additive only: the version before this one keeps working on the same database.
create table door_attempts (
  key  text not null,
  at   timestamptz not null default now()
);
create index door_attempts_key on door_attempts (key, at);

-- Only the server's own role touches it.
alter table door_attempts enable row level security;
