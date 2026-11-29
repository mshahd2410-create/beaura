-- Beaura: secure two-sided booking rescheduling.
-- A booking date/time changes only after the other participant accepts.
-- No payment, deposit, refund, cancellation, or completion fields are modified.

begin;

create table if not exists public.booking_reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  requested_by uuid not null,
  requested_by_role text not null check (requested_by_role in ('bride', 'mua')),
  original_booking_date date not null,
  original_booking_time time not null,
  proposed_booking_date date not null,
  proposed_booking_time time not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  responded_by uuid,
  responded_at timestamptz,
  response_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_reschedule_requests_booking_created_idx
  on public.booking_reschedule_requests (booking_id, created_at desc);
create unique index if not exists booking_reschedule_one_pending_per_booking_idx
  on public.booking_reschedule_requests (booking_id) where status = 'pending';

alter table public.booking_reschedule_requests enable row level security;
drop policy if exists "Booking participants can view reschedule requests" on public.booking_reschedule_requests;
create policy "Booking participants can view reschedule requests"
  on public.booking_reschedule_requests for select to authenticated
  using (exists (
    select 1 from public.bookings b
    where b.id = booking_reschedule_requests.booking_id
      and auth.uid() in (b.bride_id, b.mua_id)
  ));

revoke all privileges on public.booking_reschedule_requests from public, anon, authenticated;
grant select on public.booking_reschedule_requests to authenticated;

create or replace function public.create_booking_reschedule_request(
  p_booking_id uuid,
  p_proposed_booking_date date,
  p_proposed_booking_time time
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_booking public.bookings%rowtype;
  v_actor uuid := auth.uid();
  v_role text;
  v_recipient uuid;
  v_new_start timestamptz;
  v_new_end timestamptz;
  v_duration integer;
  v_request_id uuid;
begin
  if v_actor is null then raise exception 'Please sign in to request a new appointment time.'; end if;
  if p_proposed_booking_date is null or p_proposed_booking_time is null then
    raise exception 'Choose both a new date and time.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found.'; end if;

  if v_actor = v_booking.bride_id then
    v_role := 'bride'; v_recipient := v_booking.mua_id;
  elsif v_actor = v_booking.mua_id then
    v_role := 'mua'; v_recipient := v_booking.bride_id;
  else
    raise exception 'You are not a participant in this booking.';
  end if;

  if lower(coalesce(v_booking.status, '')) <> 'confirmed' then
    raise exception 'Only confirmed bookings can be rescheduled.';
  end if;
  if v_booking.booking_date is null or nullif(v_booking.booking_time::text, '') is null then
    raise exception 'This booking does not have a confirmed appointment date and time.';
  end if;
  if coalesce(v_booking.start_time,
      (v_booking.booking_date::date + v_booking.booking_time::time) at time zone 'Africa/Cairo') <= now() then
    raise exception 'Only upcoming appointments can be rescheduled.';
  end if;

  -- Serialize reschedule checks for this artist so two requests cannot claim overlapping slots.
  perform 1 from public.mua_profiles where id = v_booking.mua_id for update;

  v_new_start := (p_proposed_booking_date + p_proposed_booking_time) at time zone 'Africa/Cairo';
  if v_new_start <= now() then raise exception 'Choose a future date and time.'; end if;

  v_duration := greatest(coalesce(
    nullif(to_jsonb(v_booking)->>'service_duration_minutes', '')::integer,
    (select s.duration_minutes from public.mua_services s where s.id = v_booking.service_id),
    60
  ), 15);
  v_new_end := v_new_start + make_interval(mins => v_duration);

  if exists (
    select 1 from public.bookings b
    where b.mua_id = v_booking.mua_id
      and b.id <> v_booking.id
      and lower(coalesce(b.status, '')) in ('pending', 'confirmed', 'confirmed_payment_pending', 'paid', 'accepted')
      and (
        (b.start_time is not null and b.end_time is not null
          and b.start_time < v_new_end and b.end_time > v_new_start)
        or ((b.start_time is null or b.end_time is null) and b.booking_date::date = p_proposed_booking_date)
      )
  ) then
    raise exception 'The makeup artist already has another booking during that time.';
  end if;

  if exists (
    select 1 from public.mua_calendar_events e
    where e.mua_id = v_booking.mua_id
      and e.start_time < v_new_end and e.end_time > v_new_start
  ) then
    raise exception 'The makeup artist has a calendar event during that time.';
  end if;

  insert into public.booking_reschedule_requests (
    booking_id, requested_by, requested_by_role,
    original_booking_date, original_booking_time,
    proposed_booking_date, proposed_booking_time
  ) values (
    v_booking.id, v_actor, v_role,
    v_booking.booking_date::date, v_booking.booking_time::time,
    p_proposed_booking_date, p_proposed_booking_time
  ) returning id into v_request_id;

  insert into public.notifications (user_id, actor_id, booking_id, type, title, message, href)
  values (
    v_recipient, v_actor, v_booking.id, 'reschedule_requested',
    'New reschedule request',
    case when v_role = 'bride'
      then 'The bride requested a new appointment date or time. Review the request in your bookings.'
      else 'Your makeup artist proposed a new appointment date or time. Review the request in your bookings.'
    end,
    case when v_role = 'bride' then '/dashboard/mua/bookings' else '/bride/bookings' end
  );

  return v_request_id;
end;
$function$;

create or replace function public.respond_to_booking_reschedule_request(
  p_request_id uuid,
  p_accept boolean,
  p_response_note text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_request public.booking_reschedule_requests%rowtype;
  v_booking public.bookings%rowtype;
  v_actor uuid := auth.uid();
  v_duration integer;
  v_new_start timestamptz;
  v_new_end timestamptz;
  v_note text := nullif(btrim(coalesce(p_response_note, '')), '');
begin
  if v_actor is null then raise exception 'Please sign in to respond to this request.'; end if;
  if v_note is not null and length(v_note) > 500 then
    raise exception 'The response note must be 500 characters or fewer.';
  end if;

  select * into v_request from public.booking_reschedule_requests where id = p_request_id;
  if not found then raise exception 'Reschedule request not found.'; end if;

  select * into v_booking from public.bookings where id = v_request.booking_id for update;
  if not found then raise exception 'Booking not found.'; end if;

  select * into v_request from public.booking_reschedule_requests where id = p_request_id for update;
  if v_request.status <> 'pending' then raise exception 'This reschedule request has already been answered.'; end if;
  if v_actor not in (v_booking.bride_id, v_booking.mua_id) or v_actor = v_request.requested_by then
    raise exception 'Only the other booking participant can respond to this request.';
  end if;
  if lower(coalesce(v_booking.status, '')) <> 'confirmed' then
    raise exception 'This booking is no longer eligible for rescheduling.';
  end if;
  if v_booking.booking_date::date is distinct from v_request.original_booking_date
     or v_booking.booking_time::time is distinct from v_request.original_booking_time then
    raise exception 'The appointment has changed since this request was made. Please create a new request.';
  end if;

  if p_accept then
    -- Serialize acceptance checks for this artist to prevent concurrent overlap.
    perform 1 from public.mua_profiles where id = v_booking.mua_id for update;

    v_new_start := (v_request.proposed_booking_date + v_request.proposed_booking_time) at time zone 'Africa/Cairo';
    if v_new_start <= now() then raise exception 'The proposed appointment time has passed. Ask for a new time.'; end if;
    v_duration := greatest(coalesce(
      nullif(to_jsonb(v_booking)->>'service_duration_minutes', '')::integer,
      (select s.duration_minutes from public.mua_services s where s.id = v_booking.service_id),
      60
    ), 15);
    v_new_end := v_new_start + make_interval(mins => v_duration);

    if exists (
      select 1 from public.bookings b
      where b.mua_id = v_booking.mua_id
        and b.id <> v_booking.id
        and lower(coalesce(b.status, '')) in ('pending', 'confirmed', 'confirmed_payment_pending', 'paid', 'accepted')
        and (
          (b.start_time is not null and b.end_time is not null
            and b.start_time < v_new_end and b.end_time > v_new_start)
          or ((b.start_time is null or b.end_time is null) and b.booking_date::date = v_request.proposed_booking_date)
        )
    ) then
      raise exception 'The makeup artist already has another booking during that time.';
    end if;
    if exists (
      select 1 from public.mua_calendar_events e
      where e.mua_id = v_booking.mua_id
        and e.start_time < v_new_end and e.end_time > v_new_start
    ) then
      raise exception 'The makeup artist has a calendar event during that time.';
    end if;

    update public.bookings
    set booking_date = v_request.proposed_booking_date,
        booking_time = (jsonb_populate_record(null::public.bookings, jsonb_build_object('booking_time', v_request.proposed_booking_time::text))).booking_time,
        start_time = v_new_start,
        end_time = v_new_end
    where id = v_booking.id;

    update public.booking_reschedule_requests
    set status = 'accepted', responded_by = v_actor, responded_at = now(),
        response_note = v_note, updated_at = now()
    where id = p_request_id;
  else
    update public.booking_reschedule_requests
    set status = 'declined', responded_by = v_actor, responded_at = now(),
        response_note = v_note, updated_at = now()
    where id = p_request_id;
  end if;

  insert into public.notifications (user_id, actor_id, booking_id, type, title, message, href)
  values (
    v_request.requested_by, v_actor, v_booking.id,
    case when p_accept then 'reschedule_accepted' else 'reschedule_declined' end,
    case when p_accept then 'Reschedule accepted' else 'Reschedule declined' end,
    case when p_accept
      then 'Your proposed appointment date and time were accepted. The booking has been updated.'
      else 'Your reschedule request was declined. The original appointment date and time remain unchanged.'
    end,
    case when v_request.requested_by_role = 'bride' then '/bride/bookings' else '/dashboard/mua/bookings' end
  );
end;
$function$;

create or replace function public.cancel_booking_reschedule_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_request public.booking_reschedule_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'Please sign in to cancel this request.'; end if;
  select * into v_request from public.booking_reschedule_requests where id = p_request_id for update;
  if not found then raise exception 'Reschedule request not found.'; end if;
  if v_request.requested_by <> auth.uid() then raise exception 'Only the person who made this request can cancel it.'; end if;
  if v_request.status <> 'pending' then raise exception 'Only pending requests can be cancelled.'; end if;
  update public.booking_reschedule_requests
  set status = 'cancelled', responded_by = auth.uid(), responded_at = now(), updated_at = now()
  where id = p_request_id;
end;
$function$;

revoke all on function public.create_booking_reschedule_request(uuid, date, time) from public, anon;
grant execute on function public.create_booking_reschedule_request(uuid, date, time) to authenticated;
revoke all on function public.respond_to_booking_reschedule_request(uuid, boolean, text) from public, anon;
grant execute on function public.respond_to_booking_reschedule_request(uuid, boolean, text) to authenticated;
revoke all on function public.cancel_booking_reschedule_request(uuid) from public, anon;
grant execute on function public.cancel_booking_reschedule_request(uuid) to authenticated;

commit;
