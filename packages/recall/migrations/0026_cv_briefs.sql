-- What the desktop card shows about a saved CV: a summary, topics, fields and roles, worked out once and kept with the
-- CV so it is not paid for twice. Only added, so older servers keep working. The CV's own row rules still apply.
alter table cvs add column brief jsonb;
