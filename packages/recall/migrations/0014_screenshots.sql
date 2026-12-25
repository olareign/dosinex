-- An answer to a screenshot: it says so, and may hold code. The picture itself is never stored.
-- Additive only: the version before this one keeps working on the same database.
alter table call_moments drop constraint call_moments_basis_check;
alter table call_moments add constraint call_moments_basis_check check (basis in ('memory', 'none', 'screen'));
alter table call_moments add column code jsonb;
