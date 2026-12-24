-- Emails about plans that were already sent: "your plan ends soon" to the person, "someone paid" to each Owner. The row
-- is written before the email goes, so a repeated webhook or a second run of the daily job cannot send one twice.
-- Additive only: the previous release ignores this table.
create table billing_notices (
  kind        text not null,
  -- The payment's reference, or whose plan ends, when, and which reminder it was.
  ref         text not null,
  -- Who the email goes to.
  email       text not null,
  claimed_at  timestamptz not null,
  primary key (kind, ref, email),
  constraint billing_notices_kind_valid check (kind in ('paid', 'plan_ending')),
  constraint billing_notices_email_lower check (email = lower(email))
);

create index billing_notices_email on billing_notices (email);
