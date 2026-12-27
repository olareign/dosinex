-- A pass an admin gives, with its own length, hours and practices. Nobody pays for it, so it is in no income figure.
-- Additive only: the version before this one ignores it.
alter table passes add column given boolean not null default false;
-- Why, in the admin's words. Shown to admins only.
alter table passes add column given_note varchar(200) not null default '';
-- When an admin ended it before its time.
alter table passes add column stopped_at timestamptz;
alter table passes drop constraint passes_amount_kobo_check;
alter table passes add constraint passes_amount_kobo_check
  check ((given and amount_kobo = 0) or (not given and amount_kobo > 0));
