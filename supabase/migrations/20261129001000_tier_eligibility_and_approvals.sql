-- Beaura tier eligibility, admin approvals, downgrade grace, and artist status.
-- All metrics are computed in PostgreSQL; no client-submitted metric values are trusted.
-- This migration does not touch booking prices, commissions, payments, refunds, or wallets.

begin;

alter table public.mua_tier_history
  alter column new_tier drop not null;

create table if not exists public.mua_tier_evaluations (
  mua_id uuid primary key references public.mua_profiles(id) on delete cascade,
  current_tier text,
  recommended_tier text,
  metrics_snapshot jsonb not null default '{}'::jsonb,
  evaluated_at timestamptz not null default now()
);

create table if not exists public.mua_tier_change_requests (
  id uuid primary key default gen_random_uuid(),
  mua_id uuid not null references public.mua_profiles(id) on delete cascade,
  request_type text not null check (request_type in ('assignment','upgrade','downgrade')),
  from_tier text,
  to_tier text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  metrics_snapshot jsonb not null default '{}'::jsonb,
  request_reason text not null default '',
  decision_reason text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists mua_tier_one_pending_change_idx
  on public.mua_tier_change_requests (mua_id, request_type)
  where status = 'pending';

create index if not exists mua_tier_change_requests_queue_idx
  on public.mua_tier_change_requests (status, request_type, created_at desc);

create table if not exists public.mua_tier_downgrade_grace (
  id uuid primary key default gen_random_uuid(),
  mua_id uuid not null references public.mua_profiles(id) on delete cascade,
  current_tier text not null,
  recommended_tier text,
  metrics_snapshot jsonb not null default '{}'::jsonb,
  grace_started_at timestamptz not null default now(),
  grace_ends_at timestamptz not null default (now() + interval '30 days'),
  status text not null default 'grace_period'
    check (status in ('grace_period','review_due','recovered','approved','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists mua_tier_one_active_grace_idx
  on public.mua_tier_downgrade_grace (mua_id)
  where status in ('grace_period','review_due');

alter table public.mua_tier_evaluations enable row level security;
alter table public.mua_tier_change_requests enable row level security;
alter table public.mua_tier_downgrade_grace enable row level security;

-- Explicit read/update grants; row-level policies still restrict the records.
grant select on public.beaura_tier_definitions to authenticated;
grant update (requirements, benefits, is_active, description, updated_at)
  on public.beaura_tier_definitions to authenticated;
grant select on public.mua_tier_history to authenticated;
grant select on public.mua_tier_evaluations to authenticated;
grant select on public.mua_tier_change_requests to authenticated;
grant select on public.mua_tier_downgrade_grace to authenticated;

drop policy if exists "Artists and admins read tier evaluations" on public.mua_tier_evaluations;
create policy "Artists and admins read tier evaluations"
  on public.mua_tier_evaluations for select to authenticated
  using (mua_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "Artists and admins read tier change requests" on public.mua_tier_change_requests;
create policy "Artists and admins read tier change requests"
  on public.mua_tier_change_requests for select to authenticated
  using (mua_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "Artists and admins read tier downgrade grace" on public.mua_tier_downgrade_grace;
create policy "Artists and admins read tier downgrade grace"
  on public.mua_tier_downgrade_grace for select to authenticated
  using (mua_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- The six profile fields mirror the actual MUA Settings completion checklist.
-- Cancellation attribution is sourced from the existing cancellation request
-- actor role plus the booking audit row's before-status, so pending declines
-- are not counted as cancellations of confirmed bookings.
create or replace function public.get_mua_tier_metrics(p_mua_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_profile public.mua_profiles%rowtype;
  v_phone text;
  v_completed integer := 0;
  v_reviews integer := 0;
  v_rating numeric;
  v_confirmed integer := 0;
  v_mua_cancelled integer := 0;
  v_profile_completion integer := 0;
  v_verified boolean := false;
  v_checks boolean[];
begin
  if auth.uid() is null or not (
    auth.uid() = p_mua_id
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  ) then
    raise exception 'You are not allowed to view these tier metrics.';
  end if;

  select * into v_profile
  from public.mua_profiles
  where id = p_mua_id;

  if not found then
    raise exception 'Makeup artist not found.';
  end if;

  select mp.phone into v_phone
  from public.mua_private mp
  where mp.id = p_mua_id;

  v_verified := coalesce(v_profile.verified, false);
  v_checks := array[
    nullif(btrim(coalesce(v_phone,'')), '') is not null,
    nullif(btrim(coalesce(v_profile.instagram,'')), '') is not null,
    nullif(btrim(coalesce(v_profile.bio,'')), '') is not null,
    nullif(btrim(coalesce(v_profile.experience,'')), '') is not null,
    v_profile.experience_years is not null,
    coalesce(cardinality(v_profile.cities), 0) > 0
  ];
  select round((count(*) filter (where x)::numeric / 6) * 100)::integer
    into v_profile_completion
  from unnest(v_checks) as x;

  select count(*)::integer into v_completed
  from public.bookings b
  where b.mua_id = p_mua_id
    and lower(coalesce(b.status,'')) = 'completed'
    and coalesce(b.booking_date::timestamp, b.created_at) >= now() - interval '12 months';

  select count(*)::integer, avg(r.rating)::numeric
    into v_reviews, v_rating
  from public.mua_reviews r
  join public.bookings b on b.id = r.booking_id
  where r.mua_id = p_mua_id
    and r.booking_id is not null
    and lower(coalesce(b.status,'')) = 'completed'
    and r.created_at >= now() - interval '12 months';

  select count(*)::integer into v_confirmed
  from public.bookings b
  where b.mua_id=p_mua_id
    and coalesce(b.booking_date::timestamp,b.created_at)>=now()-interval '12 months'
    and (
      lower(coalesce(b.status,'')) in ('confirmed','completed')
      or (
        lower(coalesce(b.status,'')) like 'cancelled%'
        and exists (
          select 1 from public.admin_audit_logs al
          where al.table_name='bookings' and al.record_id=b.id::text
            and al.changed_fields #>> '{status,before}' in ('confirmed','completed')
        )
      )
    );

  select count(distinct b.id)::integer into v_mua_cancelled
  from public.bookings b
  join public.booking_cancellation_requests cr on cr.booking_id = b.id
  join public.admin_audit_logs al
    on al.table_name = 'bookings'
   and al.record_id = b.id::text
   and al.changed_fields #>> '{status,before}' in ('confirmed','completed')
  where b.mua_id = p_mua_id
    and cr.requested_by_role = 'mua'
    and cr.requested_at >= now() - interval '12 months'
    and coalesce(b.booking_date::timestamp, b.created_at) >= now() - interval '12 months';

  return jsonb_build_object(
    'completed_bookings', v_completed,
    'review_count', v_reviews,
    'average_rating', v_rating,
    'confirmed_bookings', v_confirmed,
    'mua_cancellations', v_mua_cancelled,
    'cancellation_rate', case when v_confirmed > 0 then round((v_mua_cancelled::numeric / v_confirmed) * 100, 2) else null end,
    'profile_completion', v_profile_completion,
    'verified', v_verified,
    'period', 'rolling_12_months'
  );
end;
$function$;

-- Internal evaluator. It creates recommendations, never changes an artist's tier.
create or replace function public.evaluate_one_mua_tier(p_mua_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_profile public.mua_profiles%rowtype;
  v_metrics jsonb;
  v_current text;
  v_recommended text;
  v_current_rank integer := 0;
  v_recommended_rank integer := 0;
  v_active_grace public.mua_tier_downgrade_grace%rowtype;
  v_request_type text;
  v_rows integer := 0;
begin
  select * into v_profile from public.mua_profiles where id = p_mua_id;
  if not found then return jsonb_build_object('skipped', true); end if;

  -- Internal calls run under the function owner. Compute the same metrics without
  -- exposing a service-role bypass to client callers.
  v_metrics := public.compute_mua_tier_metrics_internal(p_mua_id);
  v_current := nullif(lower(coalesce(v_profile.beaura_tier,'')), '');

  select t.tier_key into v_recommended
  from public.beaura_tier_definitions t
  where t.is_active
    and (coalesce((v_metrics->>'verified')::boolean,false) or coalesce((t.requirements->>'verified')::boolean,false) = false)
    and coalesce((v_metrics->>'completed_bookings')::integer,0) >= coalesce((t.requirements->>'completed_bookings')::integer,0)
    and coalesce((v_metrics->>'review_count')::integer,0) >= coalesce((t.requirements->>'minimum_reviews')::integer,0)
    and (
      coalesce((t.requirements->>'minimum_rating')::numeric,0) = 0
      or (v_metrics->>'average_rating') is not null and (v_metrics->>'average_rating')::numeric >= (t.requirements->>'minimum_rating')::numeric
    )
    and (
      coalesce((t.requirements->>'maximum_cancellation_rate')::numeric,100) >= 100
      or (v_metrics->>'cancellation_rate') is not null and (v_metrics->>'cancellation_rate')::numeric <= (t.requirements->>'maximum_cancellation_rate')::numeric
    )
    and coalesce((v_metrics->>'profile_completion')::integer,0) >= coalesce((t.requirements->>'profile_completion')::integer,0)
  order by t.sort_order desc
  limit 1;

  select coalesce(sort_order,0) into v_current_rank
  from public.beaura_tier_definitions where tier_key = v_current;
  select coalesce(sort_order,0) into v_recommended_rank
  from public.beaura_tier_definitions where tier_key = v_recommended;
  v_current_rank := coalesce(v_current_rank,0);
  v_recommended_rank := coalesce(v_recommended_rank,0);

  insert into public.mua_tier_evaluations(mua_id,current_tier,recommended_tier,metrics_snapshot,evaluated_at)
  values (p_mua_id,v_current,v_recommended,v_metrics,now())
  on conflict (mua_id) do update
    set current_tier = excluded.current_tier,
        recommended_tier = excluded.recommended_tier,
        metrics_snapshot = excluded.metrics_snapshot,
        evaluated_at = now();

  if v_recommended_rank > v_current_rank then
    update public.mua_tier_change_requests
      set status='withdrawn', updated_at=now(),
          decision_reason='Eligibility recommendation changed before admin review.'
    where mua_id=p_mua_id and status='pending'
      and request_type in ('assignment','upgrade') and to_tier is distinct from v_recommended;

    v_request_type := case when v_current is null then 'assignment' else 'upgrade' end;
    if not exists (
      select 1 from public.mua_tier_change_requests rejected
      where rejected.mua_id=p_mua_id and rejected.request_type=v_request_type
        and rejected.status='rejected' and rejected.to_tier is not distinct from v_recommended
        and rejected.metrics_snapshot=v_metrics
    ) then
      v_rows := 0;
      if exists (select 1 from public.mua_tier_change_requests q
        where q.mua_id=p_mua_id and q.request_type=v_request_type and q.status='pending') then
        update public.mua_tier_change_requests
        set from_tier=v_current,to_tier=v_recommended,metrics_snapshot=v_metrics,updated_at=now()
        where mua_id=p_mua_id and request_type=v_request_type and status='pending';
      else
        insert into public.mua_tier_change_requests
          (mua_id,request_type,from_tier,to_tier,metrics_snapshot,request_reason)
        values (p_mua_id,v_request_type,v_current,v_recommended,v_metrics,'System eligibility recommendation')
        on conflict (mua_id,request_type) where status='pending' do nothing;
        get diagnostics v_rows = row_count;
      end if;
      if v_rows > 0 then
        insert into public.notifications(user_id,actor_id,booking_id,type,title,message,href,is_read)
        values (p_mua_id,p_mua_id,null,'admin_update','Beaura tier update',
          'You meet the requirements for ' || initcap(v_recommended) || '. Your tier is pending Beaura admin approval.',
          '/dashboard/mua',false);
      end if;
    end if;
  else
    update public.mua_tier_change_requests
      set status='withdrawn', updated_at=now(),
          decision_reason='Artist no longer meets the requested upgrade criteria.'
    where mua_id=p_mua_id and status='pending'
      and request_type in ('assignment','upgrade');
  end if;

  if v_current_rank > v_recommended_rank then
    select * into v_active_grace
    from public.mua_tier_downgrade_grace
    where mua_id=p_mua_id and status in ('grace_period','review_due')
    order by created_at desc limit 1 for update;

    if not found then
      select * into v_active_grace
      from public.mua_tier_downgrade_grace
      where mua_id=p_mua_id and status='rejected'
        and metrics_snapshot=v_metrics
      order by created_at desc limit 1;
      if not found then
        insert into public.mua_tier_downgrade_grace
          (mua_id,current_tier,recommended_tier,metrics_snapshot,grace_started_at,grace_ends_at,status)
        values (
          p_mua_id,v_current,v_recommended,v_metrics,now(),
          case when coalesce((v_metrics->>'verified')::boolean,false)=false then now() else now()+interval '30 days' end,
          case when coalesce((v_metrics->>'verified')::boolean,false)=false then 'review_due' else 'grace_period' end
        ) returning * into v_active_grace;
        insert into public.notifications(user_id,actor_id,booking_id,type,title,message,href,is_read)
        values (p_mua_id,p_mua_id,null,'admin_update','Beaura tier recovery period',
          'Your current tier is under review. You have 30 days to recover the requirements before an admin reviews the tier. Please check your Beaura dashboard.',
          '/dashboard/mua',false);
      end if;
    else
      update public.mua_tier_downgrade_grace
      set recommended_tier=v_recommended,metrics_snapshot=v_metrics,updated_at=now(),
          grace_ends_at=case when coalesce((v_metrics->>'verified')::boolean,false)=false then now() else grace_ends_at end,
          status=case when coalesce((v_metrics->>'verified')::boolean,false)=false or grace_ends_at<=now() then 'review_due' else 'grace_period' end
      where id=v_active_grace.id returning * into v_active_grace;
    end if;

    if v_active_grace.grace_ends_at <= now() then
      update public.mua_tier_downgrade_grace set status='review_due',updated_at=now()
      where id=v_active_grace.id and status='grace_period';
    end if;

    if v_active_grace.status='review_due' or v_active_grace.grace_ends_at<=now() then
      if not exists (
        select 1 from public.mua_tier_change_requests rejected
        where rejected.mua_id=p_mua_id and rejected.request_type='downgrade'
          and rejected.status='rejected' and rejected.to_tier is not distinct from v_recommended
          and rejected.metrics_snapshot=v_metrics
      ) then
        v_rows := 0;
        if exists (select 1 from public.mua_tier_change_requests q
          where q.mua_id=p_mua_id and q.request_type='downgrade' and q.status='pending') then
          update public.mua_tier_change_requests
          set from_tier=v_current,to_tier=v_recommended,metrics_snapshot=v_metrics,updated_at=now()
          where mua_id=p_mua_id and request_type='downgrade' and status='pending';
        else
          insert into public.mua_tier_change_requests
            (mua_id,request_type,from_tier,to_tier,metrics_snapshot,request_reason)
          values (p_mua_id,'downgrade',v_current,v_recommended,v_metrics,'30-day grace period elapsed or verification revoked')
          on conflict (mua_id,request_type) where status='pending' do nothing;
          get diagnostics v_rows = row_count;
        end if;
        if v_rows > 0 then
          insert into public.notifications(user_id,actor_id,booking_id,type,title,message,href,is_read)
          values (p_mua_id,p_mua_id,null,'admin_update','Beaura tier review required',
            'Your recovery period has ended. Beaura will review your tier. Your current tier remains active until an admin decision is made.',
            '/dashboard/mua',false);
        end if;
      end if;
    end if;
  else
    update public.mua_tier_downgrade_grace
    set status='recovered',updated_at=now(),review_reason='Artist recovered eligibility during the grace period.'
    where mua_id=p_mua_id and status in ('grace_period','review_due');
    update public.mua_tier_change_requests
    set status='withdrawn',updated_at=now(),decision_reason='Artist recovered eligibility before the downgrade decision.'
    where mua_id=p_mua_id and request_type='downgrade' and status='pending';
  end if;

  return jsonb_build_object('mua_id',p_mua_id,'current_tier',v_current,
    'recommended_tier',v_recommended,'metrics',v_metrics);
end;
$function$;

-- This helper is only called by the evaluator. It does not rely on auth.uid().
create or replace function public.compute_mua_tier_metrics_internal(p_mua_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_profile public.mua_profiles%rowtype;
  v_phone text;
  v_completed integer := 0;
  v_reviews integer := 0;
  v_rating numeric;
  v_confirmed integer := 0;
  v_mua_cancelled integer := 0;
  v_profile_completion integer := 0;
begin
  select * into v_profile from public.mua_profiles where id=p_mua_id;
  if not found then raise exception 'Makeup artist not found.'; end if;
  select phone into v_phone from public.mua_private where id=p_mua_id;

  -- Match the weighted profile-completion score already used on the MUA dashboard.
  v_profile_completion :=
    (case when v_profile.first_name is not null and v_profile.last_name is not null
                and nullif(btrim(coalesce(v_profile.bio,'')),'') is not null
                and nullif(btrim(coalesce(v_profile.instagram,'')),'') is not null then 20 else 0 end)
    + (case when nullif(btrim(coalesce(v_profile.experience,'')),'') is not null
                and v_profile.experience_years is not null then 10 else 0 end)
    + (case when coalesce(cardinality(v_profile.cities),0)>0 then 10 else 0 end)
    + (case when exists(select 1 from public.mua_services s where s.mua_id=p_mua_id and coalesce(s.price,0)>0 and coalesce(s.duration_minutes,0)>0) then 25 else 0 end)
    + (case when (select count(*) from public.mua_portfolio p where p.mua_id=p_mua_id)>=5 then 20 else 0 end)
    + (case when exists(select 1 from public.mua_service_locations l where l.mua_id=p_mua_id and l.is_accepted=true) then 10 else 0 end)
    + (case when nullif(btrim(coalesce(v_phone,'')),'') is not null then 5 else 0 end);

  select count(*)::integer into v_completed
  from public.bookings b
  where b.mua_id=p_mua_id and lower(coalesce(b.status,''))='completed'
    and coalesce(b.booking_date::timestamp,b.created_at)>=now()-interval '12 months';

  select count(*)::integer,avg(r.rating)::numeric into v_reviews,v_rating
  from public.mua_reviews r join public.bookings b on b.id=r.booking_id
  where r.mua_id=p_mua_id and r.booking_id is not null
    and lower(coalesce(b.status,''))='completed'
    and r.created_at>=now()-interval '12 months';

  select count(*)::integer into v_confirmed
  from public.bookings b
  where b.mua_id=p_mua_id
    and coalesce(b.booking_date::timestamp,b.created_at)>=now()-interval '12 months'
    and (
      lower(coalesce(b.status,'')) in ('confirmed','completed')
      or (lower(coalesce(b.status,'')) like 'cancelled%' and exists (
        select 1 from public.booking_cancellation_requests cr
        join public.admin_audit_logs al on al.table_name='bookings'
          and al.record_id=b.id::text
          and al.changed_fields #>> '{status,before}' in ('confirmed','completed')
        where cr.booking_id=b.id and cr.requested_by_role='mua'
          and cr.requested_at>=now()-interval '12 months'
      ))
    );

  select count(distinct b.id)::integer into v_mua_cancelled
  from public.bookings b
  join public.booking_cancellation_requests cr on cr.booking_id=b.id
  join public.admin_audit_logs al on al.table_name='bookings'
    and al.record_id=b.id::text
    and al.changed_fields #>> '{status,before}' in ('confirmed','completed')
  where b.mua_id=p_mua_id and cr.requested_by_role='mua'
    and cr.requested_at>=now()-interval '12 months'
    and coalesce(b.booking_date::timestamp,b.created_at)>=now()-interval '12 months';

  return jsonb_build_object(
    'completed_bookings',v_completed,'review_count',v_reviews,'average_rating',v_rating,
    'confirmed_bookings',v_confirmed,'mua_cancellations',v_mua_cancelled,
    'cancellation_rate',case when v_confirmed>0 then round(v_mua_cancelled::numeric/v_confirmed*100,2) else null end,
    'profile_completion',v_profile_completion,'verified',coalesce(v_profile.verified,false),
    'period','rolling_12_months'
  );
end;
$function$;

-- Keep the public metric RPC aligned with the same server-side source of truth.
create or replace function public.get_mua_tier_metrics(p_mua_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  if auth.uid() is null or not (
    auth.uid() = p_mua_id
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  ) then
    raise exception 'You are not allowed to view these tier metrics.';
  end if;
  return public.compute_mua_tier_metrics_internal(p_mua_id);
end;
$function$;

create or replace function public.admin_refresh_mua_tier_evaluations()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare r record; v_count integer:=0;
begin
  if auth.uid() is not null and not exists(select 1 from public.admins a where a.user_id=auth.uid()) then
    raise exception 'Only an authorized Beaura admin can refresh tier evaluations.';
  end if;
  for r in select id from public.mua_profiles loop
    perform public.evaluate_one_mua_tier(r.id);
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$function$;

create or replace function public.admin_decide_mua_tier_change(
  p_request_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_admin uuid:=auth.uid();
  v_req public.mua_tier_change_requests%rowtype;
  v_current text;
  v_recommended text;
  v_metrics jsonb;
  v_action text;
begin
  if v_admin is null or not exists(select 1 from public.admins a where a.user_id=v_admin) then
    raise exception 'Only an authorized Beaura admin can decide tier changes.';
  end if;
  if p_decision not in ('approve','reject') then raise exception 'Decision must be approve or reject.'; end if;
  if nullif(btrim(p_reason),'') is null then raise exception 'A decision reason is required.'; end if;

  select * into v_req from public.mua_tier_change_requests where id=p_request_id for update;
  if not found or v_req.status<>'pending' then raise exception 'This tier request is no longer pending.'; end if;

  select lower(nullif(beaura_tier,'')) into v_current
  from public.mua_profiles where id=v_req.mua_id for update;
  v_metrics:=public.compute_mua_tier_metrics_internal(v_req.mua_id);

  select t.tier_key into v_recommended
  from public.beaura_tier_definitions t
  where t.is_active
    and (coalesce((v_metrics->>'verified')::boolean,false) or coalesce((t.requirements->>'verified')::boolean,false)=false)
    and coalesce((v_metrics->>'completed_bookings')::integer,0)>=coalesce((t.requirements->>'completed_bookings')::integer,0)
    and coalesce((v_metrics->>'review_count')::integer,0)>=coalesce((t.requirements->>'minimum_reviews')::integer,0)
    and (coalesce((t.requirements->>'minimum_rating')::numeric,0)=0 or ((v_metrics->>'average_rating') is not null and (v_metrics->>'average_rating')::numeric >= (t.requirements->>'minimum_rating')::numeric))
    and (coalesce((t.requirements->>'maximum_cancellation_rate')::numeric,100)>=100 or ((v_metrics->>'cancellation_rate') is not null and (v_metrics->>'cancellation_rate')::numeric <= (t.requirements->>'maximum_cancellation_rate')::numeric))
    and coalesce((v_metrics->>'profile_completion')::integer,0)>=coalesce((t.requirements->>'profile_completion')::integer,0)
  order by t.sort_order desc limit 1;

  if p_decision='approve' then
    if v_req.request_type in ('assignment','upgrade') then
      if v_recommended is null or (
        select sort_order from public.beaura_tier_definitions where tier_key=v_recommended
      ) < (
        select sort_order from public.beaura_tier_definitions where tier_key=v_req.to_tier
      ) then
        raise exception 'The artist no longer meets the requested tier requirements. Refresh evaluations first.';
      end if;
    else
      if v_req.to_tier is distinct from v_recommended then
        raise exception 'The artist recovered or their recommended downgrade changed. Refresh evaluations first.';
      end if;
      if not exists(select 1 from public.mua_tier_downgrade_grace g where g.mua_id=v_req.mua_id and g.status='review_due') then
        raise exception 'The 30-day grace period has not elapsed.';
      end if;
    end if;

    update public.mua_profiles set beaura_tier=v_req.to_tier where id=v_req.mua_id;
    v_action:=case when v_current is null then 'assigned'
      when v_req.to_tier is null or (select sort_order from public.beaura_tier_definitions where tier_key=v_req.to_tier)
        < (select sort_order from public.beaura_tier_definitions where tier_key=v_current) then 'downgrade'
      else 'upgrade' end;

    insert into public.mua_tier_history(mua_id,previous_tier,new_tier,action,decision,admin_user_id,reason,metrics_snapshot)
    values(v_req.mua_id,v_current,v_req.to_tier,v_action,'approved',v_admin,btrim(p_reason),v_metrics);

    if v_req.request_type='downgrade' then
      update public.mua_tier_downgrade_grace set status='approved',reviewed_by=v_admin,reviewed_at=now(),review_reason=btrim(p_reason),updated_at=now()
      where mua_id=v_req.mua_id and status='review_due';
    end if;
  else
    insert into public.mua_tier_history(mua_id,previous_tier,new_tier,action,decision,admin_user_id,reason,metrics_snapshot)
    values(v_req.mua_id,v_current,v_req.to_tier,
      case when v_req.request_type='downgrade' then 'downgrade' when v_current is null then 'assigned' else 'upgrade' end,
      'rejected',v_admin,btrim(p_reason),v_metrics);
    if v_req.request_type='downgrade' then
      update public.mua_tier_downgrade_grace set status='rejected',reviewed_by=v_admin,reviewed_at=now(),review_reason=btrim(p_reason),updated_at=now()
      where mua_id=v_req.mua_id and status='review_due';
    end if;
  end if;

  update public.mua_tier_change_requests
  set status=case when p_decision='approve' then 'approved' else 'rejected' end,
      metrics_snapshot=v_metrics,decision_reason=btrim(p_reason),
      decided_by=v_admin,decided_at=now(),updated_at=now()
  where id=v_req.id;

  return jsonb_build_object('success',true,'decision',p_decision,'previous_tier',v_current,'new_tier',case when p_decision='approve' then v_req.to_tier else v_current end);
end;
$function$;

create or replace function public.admin_override_mua_tier(
  p_mua_id uuid,
  p_new_tier text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_admin uuid:=auth.uid();
  v_old text;
  v_metrics jsonb;
begin
  if v_admin is null or not exists(select 1 from public.admins a where a.user_id=v_admin) then
    raise exception 'Only an authorized Beaura admin can override an artist tier.';
  end if;
  if p_new_tier is not null and p_new_tier not in ('bronze','silver','gold','elite') then
    raise exception 'Invalid Beaura tier.';
  end if;
  if nullif(btrim(p_reason),'') is null then raise exception 'A reason is required for every override.'; end if;
  select lower(nullif(beaura_tier,'')) into v_old from public.mua_profiles where id=p_mua_id for update;
  if not found then raise exception 'Makeup artist not found.'; end if;
  v_metrics:=public.compute_mua_tier_metrics_internal(p_mua_id);
  update public.mua_profiles set beaura_tier=p_new_tier where id=p_mua_id;
  insert into public.mua_tier_history(mua_id,previous_tier,new_tier,action,decision,admin_user_id,reason,metrics_snapshot)
  values(p_mua_id,v_old,p_new_tier,'override','approved',v_admin,btrim(p_reason),v_metrics);
  update public.mua_tier_change_requests set status='withdrawn',updated_at=now(),decision_reason='Admin override superseded this recommendation.'
    where mua_id=p_mua_id and status='pending';
  update public.mua_tier_downgrade_grace set status='rejected',reviewed_by=v_admin,reviewed_at=now(),review_reason='Admin override superseded the grace review.',updated_at=now()
    where mua_id=p_mua_id and status in ('grace_period','review_due');
  return jsonb_build_object('success',true,'previous_tier',v_old,'new_tier',p_new_tier);
end;
$function$;

create or replace function public.get_my_mua_tier_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_id uuid:=auth.uid();
  v_profile public.mua_profiles%rowtype;
  v_metrics jsonb;
  v_eval public.mua_tier_evaluations%rowtype;
  v_grace public.mua_tier_downgrade_grace%rowtype;
  v_request public.mua_tier_change_requests%rowtype;
begin
  if v_id is null then raise exception 'You must be logged in.'; end if;
  select * into v_profile from public.mua_profiles where id=v_id;
  if not found then raise exception 'Makeup artist profile not found.'; end if;
  perform public.evaluate_one_mua_tier(v_id);
  v_metrics:=public.compute_mua_tier_metrics_internal(v_id);
  select * into v_eval from public.mua_tier_evaluations where mua_id=v_id;
  select * into v_grace from public.mua_tier_downgrade_grace where mua_id=v_id and status in ('grace_period','review_due') order by created_at desc limit 1;
  select * into v_request from public.mua_tier_change_requests where mua_id=v_id and status='pending' order by created_at desc limit 1;
  return jsonb_build_object(
    'current_tier',nullif(v_profile.beaura_tier,''),
    'metrics',v_metrics,
    'recommended_tier',v_eval.recommended_tier,
    'evaluated_at',v_eval.evaluated_at,
    'pending_request',case when v_request.id is null then null else to_jsonb(v_request) end,
    'downgrade_grace',case when v_grace.id is null then null else to_jsonb(v_grace) end,
    'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc),'[]'::jsonb) from (select * from public.mua_tier_history where mua_id=v_id order by created_at desc limit 10) h),
    'tiers',(select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order),'[]'::jsonb) from public.beaura_tier_definitions t where t.is_active)
  );
end;
$function$;

-- Run evaluations at least daily; the dashboard/admin refresh can also run them on demand.
create extension if not exists pg_cron with schema pg_catalog;
do $schedule$
declare j record;
begin
  for j in select jobid from cron.job where jobname='beaura-evaluate-mua-tiers' loop
    perform cron.unschedule(j.jobid);
  end loop;
  perform cron.schedule('beaura-evaluate-mua-tiers','15 2 * * *','select public.admin_refresh_mua_tier_evaluations();');
end;
$schedule$;

revoke all on function public.get_mua_tier_metrics(uuid) from public, anon;
revoke all on function public.compute_mua_tier_metrics_internal(uuid) from public, anon, authenticated;
revoke all on function public.evaluate_one_mua_tier(uuid) from public, anon, authenticated;
revoke all on function public.admin_refresh_mua_tier_evaluations() from public, anon;
revoke all on function public.admin_decide_mua_tier_change(uuid,text,text) from public, anon;
revoke all on function public.admin_override_mua_tier(uuid,text,text) from public, anon;
revoke all on function public.get_my_mua_tier_status() from public, anon;
grant execute on function public.get_mua_tier_metrics(uuid) to authenticated;
grant execute on function public.admin_refresh_mua_tier_evaluations() to authenticated;
grant execute on function public.admin_decide_mua_tier_change(uuid,text,text) to authenticated;
grant execute on function public.admin_override_mua_tier(uuid,text,text) to authenticated;
grant execute on function public.get_my_mua_tier_status() to authenticated;
revoke all on function public.admin_set_mua_tier(uuid,text,text,jsonb) from public, anon, authenticated;

commit;
