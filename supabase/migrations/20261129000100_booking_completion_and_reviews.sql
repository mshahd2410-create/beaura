-- Beaura: independent booking completion, booking-linked reviews, and 48-hour auto-completion.
-- This migration deliberately does not modify payment splits, wallet balances,
-- payout eligibility, payout release, or any payment-related columns.

begin;

-- A review belongs to one booking, not one bride/artist pair.
alter table public.mua_reviews
  add column if not exists booking_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'mua_reviews_booking_id_fkey'
      and conrelid = 'public.mua_reviews'::regclass
  ) then
    alter table public.mua_reviews
      add constraint mua_reviews_booking_id_fkey
      foreign key (booking_id) references public.bookings(id)
      on delete set null;
  end if;
end;
$$;

create unique index if not exists mua_reviews_one_per_booking_idx
  on public.mua_reviews (booking_id)
  where booking_id is not null;

-- Bride confirmation completes the booking immediately. No payment or wallet
-- fields are changed here.
create or replace function public.bride_confirm_booking_completed(
  p_booking_id uuid,
  p_completion_photo_url text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_booking public.bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking.bride_id is distinct from auth.uid() then
    raise exception 'You are not allowed to confirm this booking.';
  end if;

  if lower(coalesce(v_booking.status, '')) like 'cancelled%'
     or lower(coalesce(v_booking.status, '')) = 'disputed' then
    raise exception 'Cancelled or disputed bookings cannot be completed.';
  end if;

  if lower(coalesce(v_booking.status, '')) not in ('confirmed', 'completed') then
    raise exception 'Only confirmed bookings can be completed.';
  end if;

  update public.bookings
  set completed_by_bride = true,
      bride_completed_at = coalesce(bride_completed_at, now()),
      status = 'completed',
      completed_at = coalesce(completed_at, now())
  where id = p_booking_id;
end;
$function$;

-- MUA confirmation is independent and no longer performs the old completion-
-- based payout freeze. The legacy RPC signature is retained for compatibility.
create or replace function public.complete_booking_and_credit_mua(
  p_booking_id uuid,
  p_completion_photo_url text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_booking public.bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking.mua_id is distinct from auth.uid() then
    raise exception 'You are not allowed to complete this booking.';
  end if;

  if lower(coalesce(v_booking.status, '')) like 'cancelled%'
     or lower(coalesce(v_booking.status, '')) = 'disputed' then
    raise exception 'Cancelled or disputed bookings cannot be completed.';
  end if;

  if lower(coalesce(v_booking.status, '')) not in ('confirmed', 'completed') then
    raise exception 'Only confirmed bookings can be completed.';
  end if;

  update public.bookings
  set completed_by_mua = true,
      mua_completed_at = coalesce(mua_completed_at, now()),
      status = 'completed',
      completed_at = coalesce(completed_at, now())
  where id = p_booking_id;
end;
$function$;

-- Reviews can only be submitted by the bride who owns a completed booking.
-- The booking_id unique index enforces one review per booking.
create or replace function public.submit_mua_booking_review(
  p_booking_id uuid,
  p_rating integer,
  p_review_text text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_booking public.bookings%rowtype;
  v_review_text text;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in.';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Please choose a rating from 1 to 5 stars.';
  end if;

  v_review_text := nullif(btrim(coalesce(p_review_text, '')), '');
  if length(coalesce(v_review_text, '')) > 1000 then
    raise exception 'Review text must be 1,000 characters or fewer.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking.bride_id is distinct from auth.uid() then
    raise exception 'Only the bride who made this booking can review it.';
  end if;

  if lower(coalesce(v_booking.status, '')) <> 'completed' then
    raise exception 'You can review this artist after the booking is completed.';
  end if;

  if exists (
    select 1 from public.mua_reviews r
    where r.booking_id = p_booking_id
  ) then
    raise exception 'A review has already been submitted for this booking.';
  end if;

  insert into public.mua_reviews (
    booking_id, mua_id, bride_id, rating, review_text
  ) values (
    p_booking_id, v_booking.mua_id, v_booking.bride_id, p_rating, v_review_text
  );
end;
$function$;

-- Mark confirmed bookings complete 48 hours after the appointment time in
-- Egypt. If no appointment time was saved, use the end of the event date.
-- This only changes completion metadata and status, never payment fields.
create or replace function public.auto_complete_due_bookings()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_completed integer := 0;
begin
  update public.bookings b
  set status = 'completed',
      completed_at = coalesce(b.completed_at, now())
  where lower(coalesce(b.status, '')) = 'confirmed'
    and coalesce(b.completed_by_bride, false) = false
    and coalesce(b.completed_by_mua, false) = false
    and b.booking_date is not null
    and (
      (
        b.booking_date::date
        + coalesce(nullif(b.booking_time::text, '')::time, time '23:59:59')
      ) at time zone 'Africa/Cairo'
    ) + interval '48 hours' <= now();

  get diagnostics v_completed = row_count;
  return v_completed;
end;
$function$;

revoke all on function public.bride_confirm_booking_completed(uuid, text) from public, anon;
grant execute on function public.bride_confirm_booking_completed(uuid, text) to authenticated;

revoke all on function public.complete_booking_and_credit_mua(uuid, text) from public, anon;
grant execute on function public.complete_booking_and_credit_mua(uuid, text) to authenticated;

revoke all on function public.submit_mua_booking_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_mua_booking_review(uuid, integer, text) to authenticated;

revoke all on function public.auto_complete_due_bookings() from public, anon, authenticated;

-- Supabase's pg_cron runs the due-booking check every 15 minutes.
create extension if not exists pg_cron with schema pg_catalog;

do $schedule$
declare
  v_job record;
begin
  for v_job in
    select jobid from cron.job
    where jobname = 'beaura-auto-complete-bookings'
  loop
    perform cron.unschedule(v_job.jobid);
  end loop;

  perform cron.schedule(
    'beaura-auto-complete-bookings',
    '*/15 * * * *',
    'select public.auto_complete_due_bookings();'
  );
end;
$schedule$;

commit;
