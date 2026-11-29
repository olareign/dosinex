-- A message from the recruiter shown with the invitation, and a reminder before the assessment closes (canvas: Schedule).
-- Plain DDL only: the runner splits on a semicolon at the end of a line (see lib/db/migrate.ts).
-- Additive: the previous release ignores both columns and keeps working.

alter table assessments add column invite_message text not null default '';

alter table assessments add column reminder_hours integer not null default 24;

alter table assessments add constraint assessments_reminder_valid check (reminder_hours between 0 and 168);

alter table assessments add constraint assessments_message_length check (char_length(invite_message) <= 600);

-- When the reminder was claimed for this person. Set before the email is sent, so a retry never sends it twice.
alter table assessment_invites add column reminded_at timestamptz;
