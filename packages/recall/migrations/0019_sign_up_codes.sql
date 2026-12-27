-- Codes emailed to someone who signs up with an email that already has a Dosinex account, so only its owner can choose a
-- Recall password for it. One for each email; a newer one replaces it. Only a keyed hash is kept. Additive only.
create table sign_up_codes (
  email       varchar(254) primary key,
  code_hash   text not null,
  tries       integer not null default 0,
  expires_at  timestamptz not null
);

-- Only the server's own role touches it.
alter table sign_up_codes enable row level security;
