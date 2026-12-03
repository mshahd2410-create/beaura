-- Beaura MUA profile sharing and 30-day referral attribution.
-- Apply this migration in Supabase before enabling the referral UI.

begin;

create table if not exists public.mua_profile_visits (
  id uuid primary key default gen_random_uuid(),
  mua_id uuid not null references public.mua_profiles(id) on delete cascade,
  visitor_id text not null,
  session_id text not null,
  is_referral_visit boolean not null default false,
  visited_at timestamptz not null default now(),
  constraint mua_profile_visits_visitor_id_length check (char_length(visitor_id) between 16 and 100),
  constraint mua_profile_visits_session_id_length check (char_length(session_id) between 16 and 100),
  constraint mua_profile_visits_mua_session_unique unique (mua_id, session_id)
);

create index if not exists mua_profile_visits_mua_visited_idx
  on public.mua_profile_visits (mua_id, visited_at desc);
create index if not exists mua_profile_visits_visitor_idx
  on public.mua_profile_visits (visitor_id, visited_at desc);

create table if not exists public.mua_referral_registrations (
  id uuid primary key default gen_random_uuid(),
  mua_id uuid not null references public.mua_profiles(id) on delete cascade,
  bride_id uuid not null unique references public.bride_profiles(id) on delete cascade,
  attributed_at timestamptz not null default now()
);

create index if not exists mua_referral_registrations_mua_attributed_idx
  on public.mua_referral_registrations (mua_id, attributed_at desc);

alter table public.mua_profile_visits enable row level security;
alter table public.mua_referral_registrations enable row level security;
revoke all on public.mua_profile_visits from anon, authenticated;
revoke all on public.mua_referral_registrations from anon, authenticated;

-- One profile view per visitor per browser session. Refreshing the page does
-- not inflate views. A referral visit is only counted when the profile's own
-- referral ID is present in the URL.
create or replace function public.record_mua_profile_visit(
  p_mua_id uuid,
  p_visitor_id text,
  p_session_id text,
  p_referral_mua_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_mua_id is null
     or p_visitor_id is null or char_length(p_visitor_id) not between 16 and 100
     or p_session_id is null or char_length(p_session_id) not between 16 and 100 then
    raise exception 'Invalid profile visit details.';
  end if;

  if auth.uid() = p_mua_id then
    return;
  end if;

  if not exists (
    select 1 from public.mua_profiles p
    where p.id = p_mua_id and p.verified = true and p.status = 'active'
  ) then
    return;
  end if;

  insert into public.mua_profile_visits (
    mua_id, visitor_id, session_id, is_referral_visit
  )
  values (
    p_mua_id, p_visitor_id, p_session_id, coalesce(p_referral_mua_id = p_mua_id, false)
  )
  on conflict (mua_id, session_id) do update
    set is_referral_visit = public.mua_profile_visits.is_referral_visit or excluded.is_referral_visit;
end;
$function$;

-- First-touch attribution: a bride can be attributed once, only after a
-- recorded referral visit in the preceding 30 days.
create or replace function public.attribute_mua_referral_registration(
  p_mua_id uuid,
  p_visitor_id text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_bride_id uuid := auth.uid();
begin
  if v_bride_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_mua_id is null or p_visitor_id is null
     or char_length(p_visitor_id) not between 16 and 100 then
    return false;
  end if;

  if not exists (select 1 from public.bride_profiles b where b.id = v_bride_id) then
    return false;
  end if;

  if not exists (
    select 1
    from public.mua_profile_visits v
    where v.mua_id = p_mua_id
      and v.visitor_id = p_visitor_id
      and v.is_referral_visit = true
      and v.visited_at >= now() - interval '30 days'
  ) then
    return false;
  end if;

  insert into public.mua_referral_registrations (mua_id, bride_id)
  values (p_mua_id, v_bride_id)
  on conflict (bride_id) do nothing;

  return found;
end;
$function$;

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
      where r.mua_id = p_mua_id and b.mua_id = p_mua_id);
end;
$function$;

create or replace function public.get_admin_mua_referral_analytics()
returns table (
  mua_id uuid,
  artist_name text,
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
  if auth.uid() is null or not exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  ) then
    raise exception 'Admin access required.';
  end if;

  return query
  select
    p.id,
    trim(concat_ws(' ', p.first_name, p.last_name)),
    (select count(*) from public.mua_profile_visits v where v.mua_id = p.id),
    (select count(distinct v.visitor_id) from public.mua_profile_visits v where v.mua_id = p.id),
    (select count(*) from public.mua_profile_visits v where v.mua_id = p.id and v.is_referral_visit),
    (select count(*) from public.mua_referral_registrations r where r.mua_id = p.id),
    (select count(*) from public.bookings b
      join public.mua_referral_registrations r on r.bride_id = b.bride_id
      where r.mua_id = p.id and b.mua_id = p.id)
  from public.mua_profiles p
  where p.verified = true and p.status = 'active'
  order by
    (select count(*) from public.mua_referral_registrations r where r.mua_id = p.id) desc,
    (select count(*) from public.mua_profile_visits v where v.mua_id = p.id and v.is_referral_visit) desc;
end;
$function$;

revoke all on function public.record_mua_profile_visit(uuid, text, text, uuid) from public;
revoke all on function public.attribute_mua_referral_registration(uuid, text) from public;
revoke all on function public.get_mua_referral_analytics(uuid) from public;
revoke all on function public.get_admin_mua_referral_analytics() from public;
grant execute on function public.record_mua_profile_visit(uuid, text, text, uuid) to anon, authenticated;
grant execute on function public.attribute_mua_referral_registration(uuid, text) to authenticated;
grant execute on function public.get_mua_referral_analytics(uuid) to authenticated;
grant execute on function public.get_admin_mua_referral_analytics() to authenticated;

commit;
