create table public.public_countdowns(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,event_id text not null,title text not null check(length(title) between 1 and 300),at timestamptz not null,timezone text not null,recurrence text not null check(recurrence in ('none','weekly','monthly','yearly')),category text not null,unique(owner_id,event_id));
alter table public.public_countdowns enable row level security;
create policy public_events_read on public.public_countdowns for select to authenticated using(owner_id=auth.uid());
create policy public_events_remove on public.public_countdowns for delete to authenticated using(owner_id=auth.uid());
create function public.set_username(slug text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or slug !~ '^[a-z0-9][a-z0-9_-]{2,29}$' or slug in ('api','settings','today','routines','events','gym','meals','profile','finance','travel','circles') then raise exception 'Choose 3–30 lowercase letters, numbers, underscores or hyphens';end if;
 update public.profiles set username=slug where id=auth.uid();
end $$;
create function public.publish_countdown(event_key text,event_title text,event_at timestamptz,event_timezone text,event_recurrence text,event_category text) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and username is not null) or not exists(select 1 from pg_timezone_names where name=event_timezone) then raise exception 'Choose a username and valid event timezone first';end if;
 insert into public.public_countdowns(owner_id,event_id,title,at,timezone,recurrence,category) values(auth.uid(),event_key,event_title,event_at,event_timezone,event_recurrence,event_category) on conflict(owner_id,event_id) do update set title=excluded.title,at=excluded.at,timezone=excluded.timezone,recurrence=excluded.recurrence,category=excluded.category returning id into result;return result;
end $$;
create function public.public_profile(slug text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('username',p.username,'name',p.name,'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'at',e.at,'timezone',e.timezone,'recurrence',e.recurrence,'category',e.category) order by e.at) from public.public_countdowns e where e.owner_id=p.id),'[]'::jsonb)) from public.profiles p where p.username=slug;
$$;
create function public.set_share_grant(target_circle uuid,target_module text,access_level text,detail_level text default 'summary') returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null or not public.is_circle_member(target_circle) then raise exception 'Circle membership required';end if;
 update public.share_grants set revoked_at=now() where owner_id=auth.uid() and circle_id=target_circle and module=target_module and scope_id is null and revoked_at is null;
 if access_level<>'private' then insert into public.share_grants(owner_id,circle_id,module,level,detail) values(auth.uid(),target_circle,target_module,access_level,detail_level) returning id into result;end if;return result;
end $$;
revoke all on function public.set_username(text),public.publish_countdown(text,text,timestamptz,text,text,text),public.set_share_grant(uuid,text,text,text),public.public_profile(text) from public;
grant execute on function public.set_username(text),public.publish_countdown(text,text,timestamptz,text,text,text),public.set_share_grant(uuid,text,text,text) to authenticated;
grant execute on function public.public_profile(text) to anon,authenticated;
