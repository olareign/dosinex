-- Calls written down before they happen, with the questions that are likely to come up. Additive only.

-- A call with planned_for and no started_at is still ahead. Calls started on the spot have neither.
alter table calls add column planned_for timestamptz;
alter table calls add column started_at timestamptz;
-- [{ "question", "itemId" or null, "approach": [] }]
alter table calls add column likely jsonb not null default '[]';
-- Questions tried on the home page are counted too.
alter table usage_days drop constraint usage_days_what_check;
alter table usage_days add constraint usage_days_what_check
  check (what in ('sort', 'practice', 'answer', 'cue', 'listen', 'speak', 'call', 'help', 'try'));
create index calls_planned on calls (account_id, planned_for) where planned_for is not null and started_at is null;
