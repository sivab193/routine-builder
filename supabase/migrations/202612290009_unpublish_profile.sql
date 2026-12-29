create function public.unpublish_profile() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 delete from public.public_countdowns where owner_id=auth.uid();
 update public.profiles set username=null where id=auth.uid();
end $$;
revoke all on function public.unpublish_profile() from public,anon;
grant execute on function public.unpublish_profile() to authenticated;
