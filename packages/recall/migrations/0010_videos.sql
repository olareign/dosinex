-- Videos people choose to keep online. The file is in private storage; this is the record of it.
-- Additive only: the version before this one keeps working on the same database.
create table videos (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references accounts(id) on delete cascade,
  request_key  uuid not null,
  title        text not null,
  seconds      real not null check (seconds >= 0),
  bytes        bigint not null check (bytes > 0),
  type         varchar(10) not null check (type in ('video/mp4', 'video/webm')),
  -- sending: an address was given out and the file has not been seen yet.
  state        varchar(7) not null default 'sending' check (state in ('sending', 'kept')),
  created_at   timestamptz not null default now(),
  unique (account_id, request_key)
);

alter table videos enable row level security;
create policy own_rows on videos to recall_app
  using (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
  with check (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
grant select, insert, update, delete on videos to recall_app;

-- Files still to delete from storage. Filled by the database itself, so a video can never lose its record and keep its
-- file, however the record went: one delete, or a whole account closing.
create table video_trash (
  object_key    text primary key,
  remove_after  timestamptz not null
);
alter table video_trash enable row level security;

create function bin_video() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into video_trash (object_key, remove_after)
  -- A file that is still being sent could arrive after we delete it, so that one waits until its address has expired.
  values ('videos/' || old.account_id || '/' || old.id,
          case when old.state = 'sending' then now() + interval '2 hours' else now() end)
  on conflict (object_key) do nothing;
  return old;
end $$;
revoke all on function bin_video() from public;
create trigger videos_binned after delete on videos for each row execute function bin_video();
