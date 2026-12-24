-- Browsers an admin asked us to remember after typing a correct code: for 30 days the password alone signs in there.
-- It never replaces the password, and risky actions still ask for a code. Only a hash of the browser's token is kept.
-- Additive only: the previous release ignores this table.
create table admin_devices (
  token_hash  text primary key,
  admin_id    uuid not null references admins (id) on delete cascade,
  created_at  timestamptz not null,
  expires_at  timestamptz not null,
  ended_at    timestamptz
);

create index admin_devices_admin on admin_devices (admin_id);
