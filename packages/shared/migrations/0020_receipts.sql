-- Receipt numbers: RCT-000001 and up, one series, no gaps. A number is given in the same statement that marks a payment
-- as paid, so a payment that never went through never uses one up.
-- Additive only: the previous release ignores both, and a payment it settles simply has no number.
create table receipt_counter (
  id       integer primary key default 1,
  last_no  integer not null,
  constraint receipt_counter_one check (id = 1)
);

alter table payments add column receipt_no integer;

-- Payments already made get theirs in the order they were paid. Demo payments never take a number.
update payments p set receipt_no = n.no
  from (
    select reference, row_number() over (order by settled_at, reference) as no
      from payments where status = 'paid' and email not like '%@demo.dosinex.invalid'
  ) n
 where n.reference = p.reference;

insert into receipt_counter (id, last_no) select 1, coalesce(max(receipt_no), 0) from payments;

create unique index payments_receipt_no on payments (receipt_no);
