begin;

create table if not exists public.beaura_tier_definitions (
  tier_key text primary key check (tier_key in ('bronze','silver','gold','elite')),
  display_name text not null,
  description text not null default '',
  sort_order integer not null unique,
  requirements jsonb not null default '{}'::jsonb,
  benefits jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.beaura_tier_definitions
  (tier_key, display_name, description, sort_order, requirements, benefits)
values
  ('bronze','Bronze','Rising Artist',1,
   '{"completed_bookings":0,"minimum_rating":0,"minimum_reviews":0,"maximum_cancellation_rate":100,"profile_completion":80,"verified":true}'::jsonb,
   '["Tier badge","Standard search visibility"]'::jsonb),
  ('silver','Silver','Trusted Artist',2,
   '{"completed_bookings":10,"minimum_rating":4.5,"minimum_reviews":5,"maximum_cancellation_rate":10,"profile_completion":90,"verified":true}'::jsonb,
   '["Tier badge","Improved search visibility","Eligible for exclusive campaigns"]'::jsonb),
  ('gold','Gold','Premium Artist',3,
   '{"completed_bookings":30,"minimum_rating":4.7,"minimum_reviews":10,"maximum_cancellation_rate":7,"profile_completion":95,"verified":true}'::jsonb,
   '["Tier badge","High search visibility","Featured artist opportunities","Priority campaign opportunities"]'::jsonb),
  ('elite','Elite','Beaura Select',4,
   '{"completed_bookings":75,"minimum_rating":4.8,"minimum_reviews":20,"maximum_cancellation_rate":5,"profile_completion":100,"verified":true}'::jsonb,
   '["Tier badge","Highest search visibility","Priority featured artist opportunities","Priority exclusive campaigns"]'::jsonb)
on conflict (tier_key) do nothing;

create table if not exists public.mua_tier_history (
  id uuid primary key default gen_random_uuid(),
  mua_id uuid not null,
  previous_tier text,
  new_tier text not null check (new_tier in ('bronze','silver','gold','elite')),
  action text not null check (action in ('assigned','upgrade','downgrade','override')),
  decision text not null default 'approved' check (decision in ('approved','rejected')),
  admin_user_id uuid not null,
  reason text not null,
  metrics_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mua_tier_history_mua_created_idx
  on public.mua_tier_history (mua_id, created_at desc);

alter table public.beaura_tier_definitions enable row level security;
alter table public.mua_tier_history enable row level security;

drop policy if exists "Admins manage Beaura tier definitions" on public.beaura_tier_definitions;
create policy "Admins manage Beaura tier definitions"
  on public.beaura_tier_definitions for all to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "Admins and artists read tier history" on public.mua_tier_history;
create policy "Admins and artists read tier history"
  on public.mua_tier_history for select to authenticated
  using (
    mua_id = auth.uid()
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  );

create or replace function public.admin_set_mua_tier(
  p_mua_id uuid,
  p_new_tier text,
  p_reason text,
  p_metrics_snapshot jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_admin uuid := auth.uid();
  v_old_tier text;
  v_action text;
begin
  if v_admin is null or not exists (
    select 1 from public.admins a where a.user_id = v_admin
  ) then
    raise exception 'Only an authorized Beaura admin can change artist tiers.';
  end if;
  if p_new_tier not in ('bronze','silver','gold','elite') then
    raise exception 'Invalid Beaura tier.';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'A reason is required for every tier decision.';
  end if;
  if not exists (select 1 from public.mua_profiles where id = p_mua_id) then
    raise exception 'Makeup artist not found.';
  end if;

  select lower(nullif(beaura_tier, ''))
    into v_old_tier
  from public.mua_profiles
  where id = p_mua_id
  for update;

  if v_old_tier = p_new_tier then
    raise exception 'The artist already has this tier.';
  end if;

  v_action := case
    when v_old_tier is null or v_old_tier in ('standard','none') then 'assigned'
    when (case p_new_tier when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 else 4 end)
       > (case v_old_tier when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 when 'elite' then 4 else 0 end) then 'upgrade'
    else 'downgrade'
  end;

  update public.mua_profiles
  set beaura_tier = p_new_tier
  where id = p_mua_id;

  insert into public.mua_tier_history
    (mua_id, previous_tier, new_tier, action, admin_user_id, reason, metrics_snapshot)
  values
    (p_mua_id, v_old_tier, p_new_tier, v_action, v_admin, btrim(p_reason),
     coalesce(p_metrics_snapshot, '{}'::jsonb));

  return jsonb_build_object('success', true, 'previous_tier', v_old_tier,
    'new_tier', p_new_tier, 'action', v_action);
end;
$function$;

revoke all on function public.admin_set_mua_tier(uuid,text,text,jsonb) from public, anon;
grant execute on function public.admin_set_mua_tier(uuid,text,text,jsonb) to authenticated;

commit;
