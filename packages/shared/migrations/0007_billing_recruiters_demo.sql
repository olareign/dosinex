-- Paid passes (Paystack), recruiter accounts with shortlists, and the demo flag.
-- Numbered 0007 so the separate-admin migration (0006_admins.sql, on its own branch) keeps its number.
-- Plain DDL only: the runner splits on a semicolon at the end of a line (see lib/db/migrate.ts).

-- A pass bought through Paystack: Pro until this time. `plan = 'pro'` (set by hand) still means Pro with no end date.
alter table users add column pro_until timestamptz;

-- Demo accounts: no password, never shown on Featured, the sitemap or to real recruiters, never charged or emailed.
alter table users add column is_demo boolean not null default false;

-- People who search for talent. A separate kind of account from a page owner: same sign-in, no page of their own.
create table recruiters (
  email        text primary key,
  name         text not null,
  company      text not null,
  created_at   timestamptz not null,
  trial_until  timestamptz not null,
  paid_until   timestamptz,
  is_demo      boolean not null default false,
  constraint recruiters_email_lower check (email = lower(email))
);

-- One row per Paystack checkout. Money is an integer in kobo. A row moves pending -> paid or failed exactly once;
-- 'review' means Paystack reported an amount or currency that does not match, so a person must look at it.
create table payments (
  reference    text primary key,
  email        text not null,
  product      text not null,
  amount_kobo  integer not null,
  currency     text not null default 'NGN',
  status       text not null default 'pending',
  provider_id  text,
  created_at   timestamptz not null,
  settled_at   timestamptz,
  constraint payments_email_lower check (email = lower(email)),
  constraint payments_amount_positive check (amount_kobo > 0),
  constraint payments_status_valid check (status in ('pending', 'paid', 'failed', 'review')),
  constraint payments_product_valid check (product in ('talent_7', 'talent_30', 'talent_90', 'recruiter_30'))
);

create index payments_email_newest on payments (email, created_at desc);

-- A recruiter's saved candidates. Removing a page removes it from every shortlist.
create table shortlist_entries (
  recruiter_email  text not null references recruiters (email) on delete cascade,
  slug             text not null references sites (slug) on delete cascade,
  note             text not null default '',
  created_at       timestamptz not null,
  primary key (recruiter_email, slug)
);

-- Pro accounts keep up to 10 tailored versions (3 on the free plan; the limit itself is enforced in the app).
alter table tailored_cvs drop constraint tailored_cvs_slot_range;

alter table tailored_cvs add constraint tailored_cvs_slot_range check (slot between 1 and 10);
