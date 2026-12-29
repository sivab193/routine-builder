-- Private by default. Deploy with `supabase db push` after linking a project.
create extension if not exists pgcrypto;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null default '', username text unique,
 timezone text not null default 'UTC', day_boundary smallint not null default 4 check(day_boundary between 0 and 6),
 units text not null default 'kg' check(units in ('kg','lb')), enabled_modules text[] not null default array['gym','meals','groceries','wardrobe','events','finance','travel','custom'],
 created_at timestamptz not null default now()
);
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profiles(id,name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict do nothing;return new;end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create table public.circles(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,name text not null,created_at timestamptz not null default now());
create table public.circle_members(circle_id uuid references public.circles on delete cascade,user_id uuid references auth.users on delete cascade,role text not null default 'member' check(role in ('owner','admin','member')),primary key(circle_id,user_id));
create table public.share_grants(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,circle_id uuid not null references public.circles on delete cascade,module text not null check(module in ('gym','meals','groceries','wardrobe','events','finance','travel','custom')),level text not null check(level in ('view','nudge','edit')),detail text not null default 'summary' check(detail in ('summary','full')),scope_id uuid,created_at timestamptz not null default now(),revoked_at timestamptz);
create index grants_lookup on public.share_grants(owner_id,module,circle_id) where revoked_at is null;
create function public.is_circle_member(target uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.circle_members where circle_id=target and user_id=auth.uid()) or exists(select 1 from public.circles where id=target and owner_id=auth.uid());
$$;
create function public.is_circle_admin(target uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.circles where id=target and owner_id=auth.uid()) or exists(select 1 from public.circle_members where circle_id=target and user_id=auth.uid() and role='admin');
$$;
-- Scope-specific grants never grant bulk access. Feed callers supply the concrete scope.
create function public.can_access(target_owner uuid,target_module text,required_level text default 'view',required_detail text default 'summary',target_scope uuid default null) returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid()=target_owner or exists(
 select 1 from public.share_grants g
 where g.owner_id=target_owner and g.module=target_module and g.revoked_at is null
 and (g.scope_id is null or g.scope_id=target_scope)
 and (required_detail='summary' or g.detail='full')
 and (case g.level when 'view' then 1 when 'nudge' then 2 when 'edit' then 3 end)>=(case required_level when 'view' then 1 when 'nudge' then 2 when 'edit' then 3 else 99 end)
 and public.is_circle_member(g.circle_id)
 and exists(select 1 from public.circle_members grantor where grantor.circle_id=g.circle_id and grantor.user_id=g.owner_id union all select 1 from public.circles c where c.id=g.circle_id and c.owner_id=g.owner_id)
 );
$$;
create function public.can_view(target_owner uuid,target_module text) returns boolean language sql stable security definer set search_path = '' as $$ select public.can_access(target_owner,target_module); $$;
create function public.can_read_activity(target_owner uuid,target_circle uuid,target_module text,target_scope uuid) returns boolean language sql stable security definer set search_path = '' as $$
select auth.uid()=target_owner or (public.is_circle_member(target_circle) and exists(select 1 from public.share_grants g where g.owner_id=target_owner and g.circle_id=target_circle and g.module=target_module and g.revoked_at is null and (g.scope_id is null or g.scope_id=target_scope) and exists(select 1 from public.circle_members m where m.circle_id=target_circle and m.user_id=target_owner union all select 1 from public.circles c where c.id=target_circle and c.owner_id=target_owner)));
$$;
create table public.routines(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,name text not null,blocks jsonb not null default '[]',rest_days smallint[] not null default '{}',updated_at timestamptz not null default now());
create table public.day_instances(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,local_date date not null,snapshot jsonb not null,frozen boolean not null default false,repaired boolean not null default false,unique(owner_id,local_date));
-- Snapshot storage is owner-only even when individual modules are shared.
create table public.workspaces(owner_id uuid primary key references auth.users on delete cascade,payload jsonb not null,revision bigint not null default 1,updated_at timestamptz not null default now(),device_id text not null);
create table public.trackers(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,name text not null,fields jsonb not null,goal jsonb,updated_at timestamptz not null default now());
create table public.tracker_entries(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,tracker_id uuid not null references public.trackers on delete cascade,local_date date not null,values jsonb not null,updated_at timestamptz not null default now());
create table public.module_records(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,module text not null check(module in ('gym','meals','groceries','wardrobe','events','finance','travel','custom')),kind text not null,scope_id uuid,payload jsonb not null,updated_at timestamptz not null default now(),device_id text not null);
create table public.activity(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,circle_id uuid not null references public.circles on delete cascade,module text not null,scope_id uuid,summary jsonb not null,created_at timestamptz not null default now());
create table public.checkins(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,precision text not null check(precision in ('exact','area','label')),place_label text not null,note text,lat double precision,lng double precision,expires_at timestamptz not null,created_at timestamptz not null default now(),check(precision!='label' or (lat is null and lng is null)),check(lat between -90 and 90),check(lng between -180 and 180));
create table public.checkin_audience(checkin_id uuid references public.checkins on delete cascade,user_id uuid references auth.users on delete cascade,primary key(checkin_id,user_id));
create function public.owns_checkin(target uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.checkins where id=target and owner_id=auth.uid()); $$;
create function public.is_checkin_recipient(target uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.checkin_audience where checkin_id=target and user_id=auth.uid()); $$;
create table public.notification_preferences(owner_id uuid primary key references auth.users on delete cascade,timezone text not null default 'UTC',quiet_start time default '22:00',quiet_end time default '08:00',preferences jsonb not null default '{}');
create table public.reminder_jobs(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,record_id uuid references public.module_records on delete cascade,scheduled_for timestamptz not null,channel text not null check(channel in ('push','email')),dedupe_key text not null unique,payload jsonb not null,status text not null default 'pending' check(status in ('pending','sending','sent','failed')),sent_at timestamptz);
create table public.external_links(owner_id uuid references auth.users on delete cascade,provider text not null,external_user_id text not null,primary key(owner_id,provider));
-- Server-side compare-and-swap. No cross-account reads and no silent overwrites.
create function public.save_workspace(data jsonb,expected_revision bigint,device text) returns bigint language plpgsql security invoker set search_path = '' as $$
declare next_revision bigint;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if expected_revision=0 then
  insert into public.workspaces(owner_id,payload,revision,device_id) values(auth.uid(),data,1,device) on conflict do nothing returning revision into next_revision;
 else
  update public.workspaces set payload=data,revision=revision+1,updated_at=now(),device_id=device where owner_id=auth.uid() and revision=expected_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'SYNC_CONFLICT' using errcode='40001';end if;
 return next_revision;
end $$;

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.share_grants enable row level security;
alter table public.module_records enable row level security;
alter table public.activity enable row level security;
alter table public.checkins enable row level security;
alter table public.checkin_audience enable row level security;
create policy profiles_private on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy circles_read on public.circles for select to authenticated using(public.is_circle_member(id));
create policy circles_create on public.circles for insert to authenticated with check(owner_id=auth.uid());
create policy circles_update on public.circles for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy circles_delete on public.circles for delete to authenticated using(owner_id=auth.uid());
create policy members_read on public.circle_members for select to authenticated using(public.is_circle_member(circle_id));
-- Membership changes belong to owner/admin RPCs; users may only leave themselves.
create policy members_insert on public.circle_members for insert to authenticated with check(public.is_circle_admin(circle_id) and role='member');
create policy members_delete on public.circle_members for delete to authenticated using(user_id=auth.uid() or public.is_circle_admin(circle_id));
create policy grants_owner on public.share_grants for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid() and public.is_circle_member(circle_id));
create policy records_read on public.module_records for select to authenticated using(public.can_access(owner_id,module,'view','full',scope_id));
create policy records_insert on public.module_records for insert to authenticated with check(owner_id=auth.uid());
-- Collaborators cannot mutate ownership, module or scope through a broad UPDATE.
create policy records_update on public.module_records for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy records_delete on public.module_records for delete to authenticated using(owner_id=auth.uid());
create policy activity_read on public.activity for select to authenticated using(public.can_read_activity(owner_id,circle_id,module,scope_id));
-- Summary generation must be trusted, not arbitrary full diary data supplied by client.
create policy activity_owner_delete on public.activity for delete to authenticated using(owner_id=auth.uid());
create policy checkins_read on public.checkins for select to authenticated using(owner_id=auth.uid() or (expires_at>now() and public.is_checkin_recipient(id)));
create policy checkins_owner_insert on public.checkins for insert to authenticated with check(owner_id=auth.uid());
create policy checkins_owner_update on public.checkins for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy checkins_owner_delete on public.checkins for delete to authenticated using(owner_id=auth.uid());
create policy audience_read on public.checkin_audience for select to authenticated using(user_id=auth.uid() or public.owns_checkin(checkin_id));
create policy audience_owner on public.checkin_audience for insert to authenticated with check(public.owns_checkin(checkin_id));
create policy audience_remove on public.checkin_audience for delete to authenticated using(public.owns_checkin(checkin_id));
do $$ declare t text;begin foreach t in array array['routines','day_instances','workspaces','trackers','tracker_entries','notification_preferences','reminder_jobs','external_links'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy owner_only on public.%I for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid())',t);
end loop;end $$;
-- Never expose helper definer functions to anonymous callers.
revoke all on function public.is_circle_member(uuid),public.is_circle_admin(uuid),public.can_access(uuid,text,text,text,uuid),public.can_view(uuid,text),public.owns_checkin(uuid),public.is_checkin_recipient(uuid),public.save_workspace(jsonb,bigint,text) from public,anon;
grant execute on function public.is_circle_member(uuid),public.is_circle_admin(uuid),public.can_access(uuid,text,text,text,uuid),public.can_view(uuid,text),public.owns_checkin(uuid),public.is_checkin_recipient(uuid),public.save_workspace(jsonb,bigint,text) to authenticated;
revoke all on function public.can_read_activity(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.can_read_activity(uuid,uuid,text,uuid) to authenticated;
