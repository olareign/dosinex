-- Recall is open to anyone with a Dosinex account, so nobody waits to be let in any more.
-- The column and the allowed values stay: the version before this one keeps working on the same database.
update people set status = 'member' where status = 'waiting';
