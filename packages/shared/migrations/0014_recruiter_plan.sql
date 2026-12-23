-- Which hiring plan the last payment put the account on. Null while only the free trial has run.
alter table recruiters add column paid_plan varchar(20) check (paid_plan in ('recruiter', 'business'));
-- Everyone who paid before this migration paid for the one plan that existed.
update recruiters set paid_plan = 'recruiter' where paid_until is not null;
