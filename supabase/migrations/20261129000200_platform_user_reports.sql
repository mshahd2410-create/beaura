-- Allow authenticated brides and MUAs to submit user reports to the admin Reports queue.
-- The function validates the reporter, target, and optional booking before inserting.
create or replace function public.submit_platform_report(
  p_reported_user_id uuid,
  p_report_type text,
  p_description text,
  p_booking_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporter_id uuid := auth.uid();
  v_report_id uuid;
  v_reporter_is_member boolean;
  v_target_exists boolean;
  v_booking_matches boolean;
begin
  if v_reporter_id is null then
    raise exception 'You must be signed in to submit a report.';
  end if;

  if p_reported_user_id is null or p_reported_user_id = v_reporter_id then
    raise exception 'Please select a valid account to report.';
  end if;

  if nullif(trim(coalesce(p_report_type, '')), '') is null then
    raise exception 'Please select a report reason.';
  end if;

  if length(trim(coalesce(p_description, ''))) < 10
     or length(trim(coalesce(p_description, ''))) > 2000 then
    raise exception 'Please provide a description between 10 and 2000 characters.';
  end if;

  select exists (
    select 1 from public.bride_profiles where id = v_reporter_id
    union all
    select 1 from public.mua_profiles where id = v_reporter_id
  ) into v_reporter_is_member;

  if not v_reporter_is_member then
    raise exception 'Only bride and makeup artist accounts can submit reports.';
  end if;

  select exists (
    select 1 from public.bride_profiles where id = p_reported_user_id
    union all
    select 1 from public.mua_profiles where id = p_reported_user_id
  ) into v_target_exists;

  if not v_target_exists then
    raise exception 'The account you selected could not be found.';
  end if;

  if p_booking_id is not null then
    select exists (
      select 1
      from public.bookings b
      where b.id = p_booking_id
        and (
          (b.bride_id = v_reporter_id and b.mua_id = p_reported_user_id)
          or
          (b.mua_id = v_reporter_id and b.bride_id = p_reported_user_id)
        )
    ) into v_booking_matches;

    if not v_booking_matches then
      raise exception 'This booking is not associated with both accounts.';
    end if;
  end if;

  insert into public.reports (
    reporter_id,
    reported_user_id,
    report_type,
    description,
    booking_id,
    status
  )
  values (
    v_reporter_id,
    p_reported_user_id,
    trim(p_report_type),
    trim(p_description),
    p_booking_id,
    'open'
  )
  returning id into v_report_id;

  return v_report_id;
end;
$$;

revoke all on function public.submit_platform_report(uuid, text, text, uuid) from public, anon;
grant execute on function public.submit_platform_report(uuid, text, text, uuid) to authenticated;
