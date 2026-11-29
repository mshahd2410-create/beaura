-- Beaura: auditable MUA debt repayments.
-- Existing mua_wallet_debts remains the source of outstanding debt balances.
-- This migration adds a permanent event history and an admin-only full repayment action.

begin;

create table if not exists public.mua_wallet_debt_events (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.mua_wallet_debts(id) on delete restrict,
  mua_id uuid not null,
  booking_id uuid,
  event_type text not null check (event_type in ('automatic_deduction', 'manual_repayment')),
  amount numeric(12,2) not null check (amount > 0),
  note text,
  recorded_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists mua_wallet_debt_events_debt_created_idx
  on public.mua_wallet_debt_events (debt_id, created_at desc);
create index if not exists mua_wallet_debt_events_mua_created_idx
  on public.mua_wallet_debt_events (mua_id, created_at desc);

alter table public.mua_wallet_debt_events enable row level security;

drop policy if exists "Admins can view MUA debt events" on public.mua_wallet_debt_events;
create policy "Admins can view MUA debt events"
  on public.mua_wallet_debt_events
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

drop policy if exists "MUAs can view their own debt events" on public.mua_wallet_debt_events;
create policy "MUAs can view their own debt events"
  on public.mua_wallet_debt_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.mua_wallet_debts d
      where d.id = mua_wallet_debt_events.debt_id
        and d.mua_id = (select auth.uid())
    )
  );

grant select on public.mua_wallet_debt_events to authenticated;

-- Record reductions made by the existing automatic future-earnings recovery flow.
create or replace function public.record_mua_wallet_debt_recovery_event()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if coalesce(old.remaining_amount, 0) > coalesce(new.remaining_amount, 0)
     and lower(coalesce(new.status, '')) not in ('recovered', 'repaid', 'cleared') then
    insert into public.mua_wallet_debt_events (
      debt_id, mua_id, booking_id, event_type, amount, note, recorded_by
    ) values (
      new.id,
      new.mua_id,
      new.booking_id,
      'automatic_deduction',
      old.remaining_amount - new.remaining_amount,
      'Automatically recovered from future MUA earnings',
      auth.uid()
    );
  end if;
  return new;
end;
$function$;

drop trigger if exists mua_wallet_debt_recovery_audit on public.mua_wallet_debts;
create trigger mua_wallet_debt_recovery_audit
  after update of remaining_amount on public.mua_wallet_debts
  for each row
  execute function public.record_mua_wallet_debt_recovery_event();

-- Admin records an externally received full repayment and clears the negative
-- balance while preserving the original debt and its complete repayment history.
create or replace function public.admin_mark_mua_debt_repaid(
  p_debt_id uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_debt public.mua_wallet_debts%rowtype;
  v_amount numeric(12,2);
begin
  if auth.uid() is null or not exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  ) then
    raise exception 'Admin access required.';
  end if;

  select * into v_debt
  from public.mua_wallet_debts
  where id = p_debt_id
  for update;

  if not found then
    raise exception 'MUA debt not found.';
  end if;

  v_amount := coalesce(v_debt.remaining_amount, 0);
  if v_amount <= 0 or lower(coalesce(v_debt.status, '')) in ('recovered', 'repaid', 'cleared') then
    raise exception 'This debt has already been cleared.';
  end if;

  update public.mua_wallet_debts
  set remaining_amount = 0,
      status = 'recovered'
  where id = p_debt_id;

  insert into public.mua_wallet_debt_events (
    debt_id, mua_id, booking_id, event_type, amount, note, recorded_by
  ) values (
    v_debt.id,
    v_debt.mua_id,
    v_debt.booking_id,
    'manual_repayment',
    v_amount,
    nullif(btrim(coalesce(p_note, '')), ''),
    auth.uid()
  );
end;
$function$;

revoke all on function public.record_mua_wallet_debt_recovery_event() from public, anon, authenticated;
revoke all on function public.admin_mark_mua_debt_repaid(uuid, text) from public, anon;
grant execute on function public.admin_mark_mua_debt_repaid(uuid, text) to authenticated;

commit;
