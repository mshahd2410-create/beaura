begin;

-- Artists need to read the active tier rules to see their own progress and benefits.
-- Tier definitions remain writable only by authorized admins.
drop policy if exists "Authenticated users read active Beaura tier definitions"
  on public.beaura_tier_definitions;

create policy "Authenticated users read active Beaura tier definitions"
  on public.beaura_tier_definitions
  for select
  to authenticated
  using (is_active = true);

commit;
