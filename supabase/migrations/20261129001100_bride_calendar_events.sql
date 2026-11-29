begin;

create table if not exists public.bride_calendar_events (
  id uuid primary key default gen_random_uuid(),
  bride_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  event_date date not null,
  event_time time,
  event_type text not null default 'personal'
    check (event_type in ('wedding', 'beauty_prep', 'trial', 'personal')),
  notes text check (notes is null or length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bride_calendar_events_owner_date_idx
  on public.bride_calendar_events (bride_id, event_date);

alter table public.bride_calendar_events enable row level security;

drop policy if exists "Brides can view own calendar events" on public.bride_calendar_events;
create policy "Brides can view own calendar events"
  on public.bride_calendar_events for select to authenticated
  using (bride_id = auth.uid());

drop policy if exists "Brides can add own calendar events" on public.bride_calendar_events;
create policy "Brides can add own calendar events"
  on public.bride_calendar_events for insert to authenticated
  with check (
    bride_id = auth.uid()
    and exists (select 1 from public.bride_profiles bp where bp.id = auth.uid())
  );

drop policy if exists "Brides can update own calendar events" on public.bride_calendar_events;
create policy "Brides can update own calendar events"
  on public.bride_calendar_events for update to authenticated
  using (bride_id = auth.uid())
  with check (bride_id = auth.uid());

drop policy if exists "Brides can delete own calendar events" on public.bride_calendar_events;
create policy "Brides can delete own calendar events"
  on public.bride_calendar_events for delete to authenticated
  using (bride_id = auth.uid());

grant select, insert, update, delete on public.bride_calendar_events to authenticated;
commit;
