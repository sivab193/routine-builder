create table public.sync_records(owner_id uuid not null references auth.users on delete cascade,key text not null check(length(key) between 1 and 600),value jsonb,revision bigint not null default 1,change_seq bigint generated always as identity,updated_at timestamptz not null default now(),primary key(owner_id,key));
create table public.sync_receipts(owner_id uuid not null references auth.users on delete cascade,operation_id uuid not null,result jsonb not null,created_at timestamptz not null default now(),primary key(owner_id,operation_id));
alter table public.sync_records enable row level security;
alter table public.sync_receipts enable row level security;
create policy sync_read_own on public.sync_records for select to authenticated using(owner_id=auth.uid());
create policy receipts_read_own on public.sync_receipts for select to authenticated using(owner_id=auth.uid());
create function public.apply_sync_operation(claimed_owner uuid,operation_id uuid,record_key text,expected_revision bigint,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.sync_records;prior jsonb;result jsonb;
begin
 if auth.uid() is null or auth.uid()<>claimed_owner then raise exception 'Sync account mismatch';end if;
 select r.result into prior from public.sync_receipts r where r.owner_id=auth.uid() and r.operation_id=apply_sync_operation.operation_id;
 if prior is not null then return prior;end if;
 -- Serialize concurrent writes to this account/key, including inserts.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||record_key,0));
 select r.result into prior from public.sync_receipts r where r.owner_id=auth.uid() and r.operation_id=apply_sync_operation.operation_id;
 if prior is not null then return prior;end if;
 select * into current_row from public.sync_records where owner_id=auth.uid() and key=record_key for update;
 if coalesce(current_row.revision,0)<>expected_revision then
  result=jsonb_build_object('status','conflict','row',case when current_row.key is null then jsonb_build_object('key',record_key,'value',null,'revision',0,'change_seq',0) else jsonb_build_object('key',current_row.key,'value',current_row.value,'revision',current_row.revision,'change_seq',current_row.change_seq) end);
 else
  insert into public.sync_records(owner_id,key,value) values(auth.uid(),record_key,data) on conflict(owner_id,key) do update set value=excluded.value,revision=sync_records.revision+1,updated_at=now() returning * into current_row;
  result=jsonb_build_object('status','ok','row',jsonb_build_object('key',current_row.key,'value',current_row.value,'revision',current_row.revision,'change_seq',current_row.change_seq));
 end if;
 insert into public.sync_receipts(owner_id,operation_id,result) values(auth.uid(),operation_id,result);
 return result;
end $$;
create function public.initialize_sync(claimed_owner uuid,records jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid()<>claimed_owner then raise exception 'Sync account mismatch';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':initialize',0));
 if exists(select 1 from public.sync_records where owner_id=auth.uid()) then raise exception 'Cloud records already exist. Load cloud before syncing.';end if;
 if jsonb_typeof(records)<>'object' or not records?'settings/version' or not records?'settings/profile' then raise exception 'Invalid workspace records';end if;
 insert into public.sync_records(owner_id,key,value) select auth.uid(),key,value from jsonb_each(records);
end $$;
revoke all on function public.apply_sync_operation(uuid,uuid,text,bigint,jsonb),public.initialize_sync(uuid,jsonb) from public,anon;
grant execute on function public.apply_sync_operation(uuid,uuid,text,bigint,jsonb),public.initialize_sync(uuid,jsonb) to authenticated;
