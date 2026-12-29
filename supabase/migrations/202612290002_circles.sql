create table public.circle_invites(id uuid primary key default gen_random_uuid(),circle_id uuid not null references public.circles on delete cascade,created_by uuid not null references auth.users on delete cascade,expires_at timestamptz not null default now()+interval '7 days',uses_remaining integer not null default 10 check(uses_remaining>=0),revoked_at timestamptz);
alter table public.circle_invites enable row level security;
create policy invite_admin_read on public.circle_invites for select to authenticated using(public.is_circle_admin(circle_id));
create policy invite_admin_insert on public.circle_invites for insert to authenticated with check(public.is_circle_admin(circle_id) and created_by=auth.uid());
create policy invite_admin_update on public.circle_invites for update to authenticated using(public.is_circle_admin(circle_id)) with check(public.is_circle_admin(circle_id) and created_by=auth.uid());
create function public.join_circle(invite uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare target public.circle_invites;
begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 select * into target from public.circle_invites where id=invite and expires_at>now() and revoked_at is null and uses_remaining>0 for update;
 if target is null then raise exception 'Invite expired or unavailable';end if;
 if not public.is_circle_member(target.circle_id) then
  insert into public.circle_members(circle_id,user_id,role) values(target.circle_id,auth.uid(),'member');
  update public.circle_invites set uses_remaining=uses_remaining-1 where id=invite;
 end if;
 return target.circle_id;
end $$;
create function public.circle_people(target uuid) returns table(user_id uuid,name text,role text) language sql stable security definer set search_path='' as $$
 select c.owner_id,p.name,'owner'::text from public.circles c join public.profiles p on p.id=c.owner_id where c.id=target and public.is_circle_member(target)
 union select m.user_id,p.name,m.role from public.circle_members m join public.profiles p on p.id=m.user_id where m.circle_id=target and public.is_circle_member(target);
$$;
create function public.revoke_departed_grants() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.share_grants set revoked_at=now() where circle_id=old.circle_id and owner_id=old.user_id and revoked_at is null;return old;end $$;
create trigger revoke_on_leave after delete on public.circle_members for each row execute function public.revoke_departed_grants();
create function public.publish_workout(record uuid,target_circle uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare workout public.module_records;published uuid;
begin
 select * into workout from public.module_records where id=record and owner_id=auth.uid() and module='gym' and kind='workout';
 if workout is null or not public.is_circle_member(target_circle) then raise exception 'Workout or circle unavailable';end if;
 if not exists(select 1 from public.share_grants where owner_id=auth.uid() and circle_id=target_circle and module='gym' and revoked_at is null and (scope_id is null or scope_id=record)) then raise exception 'Choose a Gym share grant first';end if;
 insert into public.activity(owner_id,circle_id,module,scope_id,summary) values(auth.uid(),target_circle,'gym',record,jsonb_build_object('title',left(workout.payload->>'name',120),'kind','workout','exercises',jsonb_array_length(coalesce(workout.payload->'exercises','[]')),'date',workout.payload->>'date')) returning id into published;
 return published;
end $$;
revoke all on function public.join_circle(uuid),public.circle_people(uuid),public.publish_workout(uuid,uuid) from public,anon;
grant execute on function public.join_circle(uuid),public.circle_people(uuid),public.publish_workout(uuid,uuid) to authenticated;
