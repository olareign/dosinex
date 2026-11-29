-- When the recruiter last opened Notifications: anything newer counts as unread. Additive; the previous release
-- ignores the column.

alter table recruiters add column notices_seen_at timestamptz;
