-- The CVs a person uploaded, and the one they chose for a call. Additive only: the version before this one ignores it.
-- Only the words are kept, not the file. A deleted CV leaves its calls as they are, without a CV.
create table cvs (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts(id) on delete cascade,
  name          varchar(200) not null,
  words         text not null,
  content_hash  varchar(64) not null,
  created_at    timestamptz not null default now(),
  unique (account_id, content_hash)
);
alter table cvs enable row level security;
create policy own_rows on cvs to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on cvs to recall_app;

alter table calls add column cv_id uuid references cvs(id) on delete set null;
create index calls_cv on calls (cv_id) where cv_id is not null;

-- Help can come from that CV.
alter table call_moments drop constraint call_moments_basis_check;
alter table call_moments add constraint call_moments_basis_check check (basis in ('memory', 'none', 'screen', 'cv'));
