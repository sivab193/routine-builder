create function public.member_of_circle(person uuid,target uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.circles where id=target and owner_id=person) or exists(select 1 from public.circle_members where circle_id=target and user_id=person); $$;
create function public.can_deliver_job(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.reminder_jobs j where j.id=target and (j.payload->>'kind'<>'circle' or exists(select 1 from public.nudges n join public.share_grants g on g.owner_id=n.recipient_id and g.circle_id=n.circle_id and g.module=n.module and g.level in ('nudge','edit') and g.scope_id is null and g.revoked_at is null where n.id::text=j.payload->>'nudgeId' and n.recipient_id=j.owner_id and public.member_of_circle(n.actor_id,n.circle_id) and public.member_of_circle(n.recipient_id,n.circle_id))));
$$;
create or replace function public.queue_nudge_delivery() returns trigger language plpgsql security definer set search_path='' as $$
declare prefs public.notification_preferences;channel text;actor_name text;
begin
 select * into prefs from public.notification_preferences where owner_id=new.recipient_id;channel=prefs.preferences->'channels'->>0;
 if coalesce((prefs.preferences->>'circle')::boolean,false) and channel in ('email','push') then
 select coalesce(nullif(name,''),'A circle member') into actor_name from public.profiles where id=new.actor_id;
 insert into public.reminder_jobs(owner_id,scheduled_for,channel,dedupe_key,payload) values(new.recipient_id,new.scheduled_for,channel,new.recipient_id::text||':nudge:'||new.id::text,jsonb_build_object('title','A gentle nudge','body',left(coalesce(actor_name,'A circle member'),100)||' sent a little encouragement for '||new.module||'.','kind','circle','nudgeId',new.id::text,'deepLink','/?screen=circles')) on conflict do nothing;
 end if;return new;
end $$;
create function public.share_checkin(target uuid,recipients uuid[]) returns void language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.checkins where id=target and owner_id=auth.uid() and expires_at>now()) then raise exception 'An unexpired check-in owned by you is required';end if;
 foreach recipient in array recipients loop
  if recipient=auth.uid() or not exists(select 1 from public.circles c where public.member_of_circle(auth.uid(),c.id) and public.member_of_circle(recipient,c.id)) then raise exception 'Choose people from your connected circles';end if;
 end loop;
 delete from public.checkin_audience where checkin_id=target;
 insert into public.checkin_audience(checkin_id,user_id) select target,person from unnest(recipients) as person group by person;
end $$;
revoke all on function public.member_of_circle(uuid,uuid),public.can_deliver_job(uuid),public.share_checkin(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.share_checkin(uuid,uuid[]) to authenticated;
do $$begin if exists(select 1 from pg_roles where rolname='service_role') then grant execute on function public.can_deliver_job(uuid) to service_role;end if;end $$;
