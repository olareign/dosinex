-- Listening and reading aloud are counted for each person and day, like every other thing that costs money.
-- 0003 and 0004 are on their way from another branch and do not touch this table.
alter table usage_days drop constraint usage_days_what_check;
alter table usage_days add constraint usage_days_what_check
  check (what in ('sort', 'practice', 'answer', 'cue', 'listen', 'speak'));
