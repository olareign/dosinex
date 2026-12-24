-- The words of an answer to a question the person's memory has nothing for. Empty for every other question.
-- Additive only: the version before this one keeps working on the same database.
alter table questions add column say text not null default '';
