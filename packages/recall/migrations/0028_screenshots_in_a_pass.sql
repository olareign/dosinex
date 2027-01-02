-- Free screenshot answers in a pass, and the minutes each one takes after that. Only added, so older servers go on.

-- Copied in when the pass is bought, like the hours. Null on passes from before this: nothing is counted on them.
alter table passes add column screenshots integer check (screenshots >= 0);
-- Used by everyone on the pass together: the owner and the people they share with.
alter table passes add column screenshots_used integer not null default 0 check (screenshots_used >= 0);
-- Time a call took for screenshots past the free ones, beside the time it listened.
alter table pass_uses add column extra_seconds integer not null default 0 check (extra_seconds >= 0);

-- The passes that give the signed-in person screenshots, whose own row a guest may not read. Nothing else of a pass is
-- told. `call_ref` also counts a pass that ended in the middle of that call.
create function my_screenshots(call_ref text default null)
  returns table (pass_id uuid, free integer, used integer, first boolean)
  language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select nullif(current_setting('app.account_id', true), '')::uuid as id),
  this as (select u.pass_id, u.share_id from pass_uses u, me
            where u.account_id = me.id and u.what = 'call' and u.ref = call_ref
              and u.created_at > now() - interval '6 hours')
  select p.id, p.screenshots, p.screenshots_used, exists (select 1 from this where this.pass_id = p.id)
    from passes p, me
   where p.status = 'paid' and p.starts_at <= now()
     and ((p.account_id = me.id and (p.ends_at > now() or p.id in (select this.pass_id from this)))
       or p.id in (select s.pass_id from shared_hours s where s.guest_id = me.id and s.stopped_at is null
             and (s.ends_at > now() or s.id in (select this.share_id from this))))
$$;

-- Takes one free screenshot for this call, from its own pass first. False when none is left, so time is taken instead.
-- The row is locked and looked at again, so two at the same moment never take the same last one.
create function take_screenshot(call_ref text) returns boolean
  language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from my_screenshots(call_ref) m where m.free is null) then
    return true;
  end if;
  update passes set screenshots_used = screenshots_used + 1
   where id = (select p.id from passes p join my_screenshots(call_ref) m on m.pass_id = p.id
                where p.screenshots_used < p.screenshots
                order by m.first desc, p.ends_at, p.id limit 1 for update of p);
  return found;
end $$;
revoke all on function my_screenshots(text), take_screenshot(text) from public;
grant execute on function my_screenshots(text), take_screenshot(text) to recall_app;
