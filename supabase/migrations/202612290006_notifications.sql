alter table public.reminder_jobs add column attempts integer not null default 0;
alter table public.reminder_jobs add column error text;
alter table public.reminder_jobs add column claimed_at timestamptz;
alter table public.reminder_jobs add column delivery_id text;
alter table public.reminder_jobs add column initial_attempt_at timestamptz;
alter table public.reminder_jobs drop constraint reminder_jobs_status_check;
alter table public.reminder_jobs add constraint reminder_jobs_status_check check(status in ('pending','sending','sent','failed','cancelled'));
create table public.push_devices(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,expo_token text not null unique check(expo_token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$'),created_at timestamptz default now());
alter table public.push_devices enable row level security;
create policy push_owner on public.push_devices for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
-- Restrict clients to controlled queueing. They cannot mark other jobs sent or inject destinations.
drop policy owner_only on public.reminder_jobs;
create policy reminders_read on public.reminder_jobs for select to authenticated using(owner_id=auth.uid());
create policy reminders_cancel on public.reminder_jobs for delete to authenticated using(owner_id=auth.uid() and status in ('pending','failed'));
create function public.enqueue_reminder(claimed_owner uuid,reminder_key text,scheduled timestamptz,delivery_channel text,content jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare job_id uuid;
begin
 if auth.uid() is null or auth.uid()<>claimed_owner or delivery_channel not in ('email','push') then raise exception 'Invalid reminder request';end if;
 if scheduled<now()-interval '1 minute' or scheduled>now()+interval '32 days' or length(reminder_key)>500 or length(content->>'title') not between 1 and 200 or length(content->>'body')>2000 or coalesce(content->>'deepLink','') not like '/?screen=%' or (content->>'kind') not in ('routine','events','streak','groceries','circle') then raise exception 'Invalid reminder content or time';end if;
 insert into public.reminder_jobs(owner_id,scheduled_for,channel,dedupe_key,payload) values(auth.uid(),scheduled,delivery_channel,auth.uid()::text||':'||reminder_key,jsonb_build_object('title',content->>'title','body',content->>'body','deepLink',content->>'deepLink','kind',content->>'kind')) on conflict(dedupe_key) do update set scheduled_for=excluded.scheduled_for,payload=excluded.payload where reminder_jobs.status='pending' returning id into job_id;
 return job_id;
end $$;
-- Called only by a server-held service role. Uncertain sending jobs are not auto-retried.
create function public.claim_reminders(batch_size integer default 30) returns setof public.reminder_jobs language sql security definer set search_path='' as $$
 with due as (select id from public.reminder_jobs where status in ('pending','failed') and scheduled_for<=now() and attempts<4 order by scheduled_for for update skip locked limit greatest(1,least(batch_size,100))) update public.reminder_jobs set status='sending',attempts=attempts+1,initial_attempt_at=coalesce(initial_attempt_at,now()),claimed_at=now(),error=null where id in (select id from due) returning *;
$$;
revoke all on function public.enqueue_reminder(uuid,text,timestamptz,text,jsonb),public.claim_reminders(integer) from public,anon,authenticated;
grant execute on function public.enqueue_reminder(uuid,text,timestamptz,text,jsonb) to authenticated;
do $$begin if exists(select 1 from pg_roles where rolname='service_role') then grant execute on function public.claim_reminders(integer) to service_role;end if;end $$;
create function public.queue_nudge_delivery() returns trigger language plpgsql security definer set search_path='' as $$
declare prefs public.notification_preferences;channel text;actor_name text;
begin
 select * into prefs from public.notification_preferences where owner_id=new.recipient_id;
 channel=prefs.preferences->'channels'->>0;
 if coalesce((prefs.preferences->>'circle')::boolean,false) and channel in ('email','push') then
 select coalesce(nullif(name,''),'A circle member') into actor_name from public.profiles where id=new.actor_id;
 insert into public.reminder_jobs(owner_id,scheduled_for,channel,dedupe_key,payload) values(new.recipient_id,new.scheduled_for,channel,new.recipient_id::text||':nudge:'||new.id::text,jsonb_build_object('title','A gentle nudge','body',left(coalesce(actor_name,'A circle member'),100)||' sent a little encouragement for '||new.module||'.','kind','circle','deepLink','/?screen=circles')) on conflict do nothing;
 end if;return new;
end $$;
create trigger nudge_delivery after insert on public.nudges for each row execute function public.queue_nudge_delivery();
