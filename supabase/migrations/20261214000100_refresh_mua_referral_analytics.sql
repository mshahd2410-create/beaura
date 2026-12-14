-- Restore the MUA referral analytics RPC if the earlier migration was missed,
-- then refresh PostgREST so Supabase can resolve it immediately.
begin;
create or replace function public.get_mua_referral_analytics(p_mua_id uuid)
returns table (
  profile_views bigint,
  unique_visitors bigint,
  referral_visits bigint,
  referred_registrations bigint,
  referred_bookings bigint
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if auth.uid() is null or (
    auth.uid() <> p_mua_id
    and not exists (select 1 from public.admins a where a.user_id = auth.uid())
  ) then
    raise exception 'Not authorized.';
  end if;

  return query
  select
    (select count(*) from public.mua_profile_visits v where v.mua_id = p_mua_id),
    (select count(distinct v.visitor_id) from public.mua_profile_visits v where v.mua_id = p_mua_id),
    (select count(*) from public.mua_profile_visits v where v.mua_id = p_mua_id and v.is_referral_visit),
    (select count(*) from public.mua_referral_registrations r where r.mua_id = p_mua_id),
    (select count(*) from public.bookings b
      join public.mua_referral_registrations r on r.bride_id = b.bride_id
      where r.mua_id = p_mua_id);
end;
$function$;
revoke all on function public.get_mua_referral_analytics(uuid) from public;
grant execute on function public.get_mua_referral_analytics(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
