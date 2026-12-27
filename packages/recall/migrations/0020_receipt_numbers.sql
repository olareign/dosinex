-- Receipt numbers for passes: RCL-000001 and up, one series, no gaps. A number is given in the same transaction that
-- marks a pass as paid. Additive only: the version before this one ignores it.
alter table passes add column receipt_no integer unique;
create table receipt_counter (
  id       integer primary key default 1 check (id = 1),
  last_no  integer not null
);
alter table receipt_counter enable row level security;

update passes p set receipt_no = n.no
  from (select id, row_number() over (order by settled_at, id) as no from passes
         where status = 'paid' and not given and reference like 'rcl\_%') n
 where n.id = p.id;
insert into receipt_counter (last_no) select coalesce(max(receipt_no), 0) from passes;
