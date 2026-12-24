-- Devices that have opened Recall as an app from its icon. Counted once each; it says nothing about who. Additive only.
create table app_installs (
  -- Made up by the device, so a report that is sent twice counts once.
  id          uuid primary key,
  device      varchar(8) not null check (device in ('iphone', 'android', 'computer')),
  created_at  timestamptz not null default now()
);

-- Only the server's own role touches it.
alter table app_installs enable row level security;
