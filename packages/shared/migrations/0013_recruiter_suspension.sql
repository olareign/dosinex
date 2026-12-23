-- An admin can pause a recruiter account. Null means active. Additive: the previous release ignores the column.
-- Plain DDL only: the runner splits on a semicolon at the end of a line (see lib/db/migrate.ts).

alter table recruiters add column suspended_at timestamptz;
