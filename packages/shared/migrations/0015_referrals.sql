-- Referrals. Off until an Owner switches them on; the rules live in platform_settings, the facts live here.

-- The code each person chose to share. Always stored in lower case.
create table referral_codes (
  email       text primary key references users (email) on delete cascade,
  code        text not null,
  created_at  timestamptz not null,
  constraint referral_codes_code_key unique (code),
  constraint referral_codes_shape check (code ~ '^[a-z0-9][a-z0-9-]{2,18}[a-z0-9]$')
);

-- Who referred whom: one referrer per person, for good. `counts_on` is the rule in force when they joined, so changing
-- the rule never changes a referral already made. `referred_email` is cleared if that person deletes their account.
create table referrals (
  id              uuid primary key default gen_random_uuid(),
  referrer_email  text not null,
  referred_email  text,
  code            text not null,
  counts_on       text not null,
  created_at      timestamptz not null,
  counted_at      timestamptz,
  constraint referrals_one_referrer unique (referred_email),
  constraint referrals_not_self check (referrer_email <> referred_email),
  constraint referrals_counts_on_valid check (counts_on in ('signup', 'first_payment'))
);

create index referrals_referrer on referrals (referrer_email, created_at desc);

-- What a counted referral earned, copied at that moment so later changes to the reward never touch it.
-- cash: open until an admin pays it. credit and discount: open until used on a payment. days: given at once.
create table referral_rewards (
  id              uuid primary key default gen_random_uuid(),
  referral_id     uuid not null references referrals (id),
  referrer_email  text not null,
  kind            text not null,
  amount_kobo     integer,
  percent         integer,
  days            integer,
  status          text not null default 'open',
  payment_ref     text references payments (reference),
  created_at      timestamptz not null,
  settled_at      timestamptz,
  constraint referral_rewards_once unique (referral_id),
  constraint referral_rewards_status_valid check (status in ('open', 'paid', 'used', 'given')),
  constraint referral_rewards_value check (
    (kind in ('cash', 'credit') and amount_kobo > 0) or (kind = 'discount' and percent between 1 and 100) or (kind = 'days' and days > 0)
  )
);

create index referral_rewards_open on referral_rewards (referrer_email, status);

-- What rewards took off a checkout, and how many it is holding.
alter table payments add column discount_kobo integer not null default 0;

alter table payments add column reward_count integer not null default 0;
