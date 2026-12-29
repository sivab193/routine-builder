create table public.shared_lists(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users on delete cascade,name text not null,created_at timestamptz not null default now());
create table public.shared_items(id uuid primary key default gen_random_uuid(),list_id uuid not null references public.shared_lists on delete cascade,name text not null,quantity text not null default '1',category text not null default 'Other',checked boolean not null default false,checked_by uuid references auth.users on delete set null,revision bigint not null default 1,deleted boolean not null default false,updated_at timestamptz not null default now());
create table public.grocery_receipts(actor_id uuid not null references auth.users on delete cascade,operation_id uuid not null,result jsonb not null,primary key(actor_id,operation_id));
alter table public.shared_lists enable row level security;alter table public.shared_items enable row level security;alter table public.grocery_receipts enable row level security;
create function public.can_grocery(target uuid,editing boolean default false) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.shared_lists l where l.id=target and public.can_access(l.owner_id,'groceries',case when editing then 'edit' else 'view' end,'full',l.id)); $$;
create policy shared_lists_read on public.shared_lists for select to authenticated using(public.can_access(owner_id,'groceries','view','full',id));
create policy shared_lists_delete on public.shared_lists for delete to authenticated using(owner_id=auth.uid());
create policy shared_items_read on public.shared_items for select to authenticated using(public.can_grocery(list_id));
create policy grocery_receipts_read on public.grocery_receipts for select to authenticated using(actor_id=auth.uid());
create function public.share_grocery_list(target_circle uuid,list_name text,items jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare list_id uuid;item jsonb;
begin
 if auth.uid() is null or not public.is_circle_member(target_circle) then raise exception 'Circle membership required';end if;
 if length(trim(list_name)) not between 1 and 200 or jsonb_typeof(items)<>'array' then raise exception 'Invalid list';end if;
 insert into public.shared_lists(owner_id,name) values(auth.uid(),list_name) returning id into list_id;
 for item in select * from jsonb_array_elements(items) loop
  if length(trim(item->>'name')) not between 1 and 300 then raise exception 'Invalid item';end if;
  insert into public.shared_items(list_id,name,quantity,category,checked) values(list_id,item->>'name',coalesce(item->>'quantity','1'),coalesce(item->>'category','Other'),coalesce((item->>'checked')::boolean,false));
 end loop;
 insert into public.share_grants(owner_id,circle_id,module,level,detail,scope_id) values(auth.uid(),target_circle,'groceries','edit','full',list_id);
 return list_id;
end $$;
create function public.mutate_grocery(claimed_actor uuid,target_list uuid,item_id uuid,operation_id uuid,action text,expected_revision bigint,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare item public.shared_items;result jsonb;prior jsonb;
begin
 if auth.uid() is null or auth.uid()<>claimed_actor or not public.can_grocery(target_list,true) then raise exception 'Grocery edit permission required';end if;
 select r.result into prior from public.grocery_receipts r where r.actor_id=auth.uid() and r.operation_id=mutate_grocery.operation_id;if prior is not null then return prior;end if;
 perform pg_advisory_xact_lock(hashtextextended(target_list::text||item_id::text,0));
 select r.result into prior from public.grocery_receipts r where r.actor_id=auth.uid() and r.operation_id=mutate_grocery.operation_id;if prior is not null then return prior;end if;
 select * into item from public.shared_items where id=item_id and list_id=target_list for update;
 if coalesce(item.revision,0)<>expected_revision then result=jsonb_build_object('status','conflict','item',to_jsonb(item));
 elsif action='add' and item.id is null and length(trim(data->>'name')) between 1 and 300 then
  insert into public.shared_items(id,list_id,name,quantity,category) values(item_id,target_list,data->>'name',coalesce(data->>'quantity','1'),coalesce(data->>'category','Other')) returning * into item;
  result=jsonb_build_object('status','ok','item',to_jsonb(item));
 elsif item.id is not null and not item.deleted and action in ('check','delete','edit') then
  update public.shared_items set checked=case when action='check' then (data->>'checked')::boolean else checked end,checked_by=case when action='check' and (data->>'checked')::boolean then auth.uid() when action='check' then null else checked_by end,deleted=(action='delete'),name=case when action='edit' then coalesce(nullif(trim(data->>'name'),''),name) else name end,quantity=case when action='edit' then coalesce(data->>'quantity',quantity) else quantity end,revision=revision+1,updated_at=now() where id=item_id and list_id=target_list returning * into item;
  result=jsonb_build_object('status','ok','item',to_jsonb(item));
 else raise exception 'Invalid or deleted grocery item';end if;
 insert into public.grocery_receipts(actor_id,operation_id,result) values(auth.uid(),operation_id,result);return result;
end $$;
create function public.can_activity(target uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.activity a where a.id=target and public.can_read_activity(a.owner_id,a.circle_id,a.module,a.scope_id)); $$;
create table public.reactions(activity_id uuid references public.activity on delete cascade,user_id uuid references auth.users on delete cascade,emoji text not null check(length(emoji) between 1 and 16),created_at timestamptz default now(),primary key(activity_id,user_id));
create table public.comments(id uuid primary key default gen_random_uuid(),activity_id uuid not null references public.activity on delete cascade,user_id uuid not null references auth.users on delete cascade,body text not null check(length(trim(body)) between 1 and 1000),created_at timestamptz default now());
create table public.nudges(id uuid primary key default gen_random_uuid(),actor_id uuid not null references auth.users on delete cascade,recipient_id uuid not null references auth.users on delete cascade,circle_id uuid not null references public.circles on delete cascade,module text not null,local_date date not null,scheduled_for timestamptz not null,created_at timestamptz default now(),unique(actor_id,recipient_id,module,local_date));
alter table public.reactions enable row level security;alter table public.comments enable row level security;alter table public.nudges enable row level security;
create policy reaction_read on public.reactions for select to authenticated using(public.can_activity(activity_id));
create policy reaction_insert on public.reactions for insert to authenticated with check(user_id=auth.uid() and public.can_activity(activity_id));
create policy reaction_update on public.reactions for update to authenticated using(user_id=auth.uid() and public.can_activity(activity_id)) with check(user_id=auth.uid() and public.can_activity(activity_id));
create policy reaction_delete on public.reactions for delete to authenticated using(user_id=auth.uid());
create policy comments_read on public.comments for select to authenticated using(public.can_activity(activity_id));
create policy comments_insert on public.comments for insert to authenticated with check(user_id=auth.uid() and public.can_activity(activity_id));
create policy comments_delete on public.comments for delete to authenticated using(user_id=auth.uid());
create policy nudges_read on public.nudges for select to authenticated using(actor_id=auth.uid() or recipient_id=auth.uid());
create function public.send_nudge(target_circle uuid,recipient uuid,target_module text) returns uuid language plpgsql security definer set search_path='' as $$
declare preference public.notification_preferences;local_time time;local_day date;delivery timestamptz=now();nudge_id uuid;zone text;
begin
 if auth.uid() is null or recipient=auth.uid() or not public.is_circle_member(target_circle) or not exists(select 1 from public.share_grants g where g.owner_id=recipient and g.circle_id=target_circle and g.module=target_module and g.revoked_at is null and g.scope_id is null and g.level in ('nudge','edit')) or not exists(select 1 from public.circle_members m where m.circle_id=target_circle and m.user_id=recipient union all select 1 from public.circles c where c.id=target_circle and c.owner_id=recipient) then raise exception 'Nudge permission required';end if;
 select * into preference from public.notification_preferences where owner_id=recipient;zone=coalesce(preference.timezone,'UTC');local_day=(now() at time zone zone)::date;local_time=(now() at time zone zone)::time;
 if preference.quiet_start<>preference.quiet_end and ((preference.quiet_start<preference.quiet_end and local_time>=preference.quiet_start and local_time<preference.quiet_end) or (preference.quiet_start>preference.quiet_end and (local_time>=preference.quiet_start or local_time<preference.quiet_end))) then
 delivery=(local_day+case when preference.quiet_start>preference.quiet_end and local_time>=preference.quiet_start then 1 else 0 end+preference.quiet_end) at time zone zone;end if;
 insert into public.nudges(actor_id,recipient_id,circle_id,module,local_date,scheduled_for) values(auth.uid(),recipient,target_circle,target_module,local_day,delivery) on conflict do nothing returning id into nudge_id;
 if nudge_id is null then raise exception 'One nudge per person and module each day. Give them some room.';end if;
 return nudge_id;
end $$;
revoke all on function public.can_grocery(uuid,boolean),public.share_grocery_list(uuid,text,jsonb),public.mutate_grocery(uuid,uuid,uuid,uuid,text,bigint,jsonb),public.can_activity(uuid),public.send_nudge(uuid,uuid,text) from public,anon;
grant execute on function public.can_grocery(uuid,boolean),public.share_grocery_list(uuid,text,jsonb),public.mutate_grocery(uuid,uuid,uuid,uuid,text,bigint,jsonb),public.can_activity(uuid),public.send_nudge(uuid,uuid,text) to authenticated;
-- Safe to re-run when realtime is configured. Policies continue to filter subscribers.
do $$begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then alter publication supabase_realtime add table public.shared_items,public.activity,public.reactions,public.comments;end if;exception when duplicate_object then null;end $$;
