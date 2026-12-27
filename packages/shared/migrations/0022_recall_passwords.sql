-- A password someone chose for Dosinex Recall that is not their Dosinex one. Most people have no row: one password opens
-- both. The Dosinex password in credentials is never changed by this. Additive only: the previous release ignores it.
create table recall_passwords (
  email          varchar(254) primary key,
  password_hash  text not null,
  updated_at     timestamptz not null default now(),
  constraint recall_passwords_email_lower check (email = lower(email))
);
