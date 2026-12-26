-- Emails that could not go out at once because the daily limits were reached. They wait here, encrypted, and are sent
-- later. An email that went straight out is never kept, only counted. Additive only: the previous release ignores it all.
create table outgoing_emails (
  id          uuid primary key,
  -- Names one email, so asking for the same one twice keeps it once.
  email_key   varchar(200) unique,
  to_email    varchar(254) not null,
  subject     varchar(500) not null,
  -- The words of the email, encrypted. Emptied once it is sent or removed.
  body        text,
  state       varchar(10) not null default 'waiting'
              check (state in ('waiting', 'sending', 'sent', 'failed', 'unsure', 'removed')),
  via         varchar(8) check (via in ('resend', 'gmail')),
  why         varchar(12) check (why in ('limit', 'gmail_login', 'refused', 'no_answer', 'too_old', 'unreadable')),
  tries       integer not null default 0,
  created_at  timestamptz not null default now(),
  next_at     timestamptz not null default now(),
  claimed_at  timestamptz,
  done_at     timestamptz,
  constraint outgoing_emails_body check (body is not null or state in ('sent', 'removed'))
);
create index outgoing_emails_due on outgoing_emails (next_at) where state = 'waiting';
create index outgoing_emails_newest on outgoing_emails (created_at desc, id desc);

-- How many emails each service sent on each day. Days are UTC, because that is when the limit starts again.
create table email_counts (
  day   date not null,
  via   varchar(8) not null check (via in ('resend', 'gmail')),
  sent  integer not null default 0,
  primary key (day, via)
);

create table email_settings (
  id          integer primary key default 1 check (id = 1),
  gmail_on    boolean not null default true,
  updated_at  timestamptz not null default now()
);
insert into email_settings (id) values (1);
