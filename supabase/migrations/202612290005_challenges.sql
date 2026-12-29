create table public.challenges(id uuid primary key default gen_random_uuid(),circle_id uuid not null references public.circles on delete cascade,creator_id uuid not null references auth.users on delete cascade,title text not null check(length(title) between 1 and 200),module text not null check(module in ('gym','meals','custom','finance')),target numeric not null check(target>0),starts_on date not null,ends_on date not null,check(ends_on>=starts_on),check(module<>'finance' or target=100));
create table public.challenge_members(challenge_id uuid references public.challenges on delete cascade,user_id uuid references auth.users on delete cascade,progress numeric not null default 0 check(progress>=0),updated_at timestamptz default now(),primary key(challenge_id,user_id));
alter table public.challenges enable row level security;alter table public.challenge_members enable row level security;
create function public.can_challenge(target uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.challenges c where c.id=can_challenge.target and public.is_circle_member(c.circle_id)); $$;
create policy challenges_read on public.challenges for select to authenticated using(public.is_circle_member(circle_id));
create policy challenges_create on public.challenges for insert to authenticated with check(creator_id=auth.uid() and public.is_circle_member(circle_id));
create policy challenges_remove on public.challenges for delete to authenticated using(creator_id=auth.uid() or public.is_circle_admin(circle_id));
create policy participants_read on public.challenge_members for select to authenticated using(public.can_challenge(challenge_id));
create policy participants_join on public.challenge_members for insert to authenticated with check(user_id=auth.uid() and progress=0 and public.can_challenge(challenge_id));
create policy participants_leave on public.challenge_members for delete to authenticated using(user_id=auth.uid());
create function public.update_challenge(target uuid,progress_value numeric) returns void language plpgsql security definer set search_path='' as $$
declare challenge public.challenges;
begin
 select * into challenge from public.challenges where id=update_challenge.target;
 if auth.uid() is null or not public.can_challenge(target) or progress_value<0 or progress_value>challenge.target then raise exception 'Invalid challenge progress or membership';end if;
 update public.challenge_members set progress=progress_value,updated_at=now() where challenge_id=target and user_id=auth.uid();
 if not found then raise exception 'Join the challenge before sharing progress';end if;
end $$;
revoke all on function public.can_challenge(uuid),public.update_challenge(uuid,numeric) from public,anon;
grant execute on function public.can_challenge(uuid),public.update_challenge(uuid,numeric) to authenticated;
