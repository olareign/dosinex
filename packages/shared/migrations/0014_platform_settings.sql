-- Prices, plan limits and feature switches that an Owner changes in the admin console. One row; no row means the
-- defaults in code apply. `version` lets two admins editing at once be told apart instead of overwriting each other.
create table platform_settings (
  id         smallint primary key default 1 check (id = 1),
  value      jsonb not null,
  version    integer not null default 1,
  updated_at timestamptz not null
);
