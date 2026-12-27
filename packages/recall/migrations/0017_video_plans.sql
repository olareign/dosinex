-- What each pass gives for video. Additive only: the version before this one ignores it.

-- As sold, like the hours and practices. Empty for passes sold before this, which get what their pass gives today.
alter table passes add column video_minutes integer check (video_minutes > 0);
alter table passes add column video_downloads integer check (video_downloads >= 0);
alter table passes add column video_space_mb integer check (video_space_mb > 0);

-- One row for each video a person downloaded. The same one again, on any device, is free. No pass_id: a free one.
create table video_downloads (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  video_key    uuid not null,
  pass_id      uuid references passes(id) on delete set null,
  -- Taken while nothing was counted, so it uses up nothing later.
  counted      boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (account_id, video_key)
);
create index video_downloads_pass on video_downloads (pass_id) where pass_id is not null;
alter table video_downloads enable row level security;
create policy own_rows on video_downloads to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert on video_downloads to recall_app;
