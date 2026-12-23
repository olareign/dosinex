-- One row per write the API was asked to do, so the same request arriving twice is done once and answered the same.
-- Kept for a day: long enough for any retry, short enough not to hold on to answers.
create table api_requests (
  caller      text not null,
  key         text not null,
  request     text not null,
  status      text not null default 'running',
  response    jsonb,
  created_at  timestamptz not null,
  primary key (caller, key),
  constraint api_requests_status_valid check (status in ('running', 'done'))
);

create index api_requests_age on api_requests (created_at);
