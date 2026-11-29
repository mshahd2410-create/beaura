-- PHASE 2 (CONTRACT): run ONLY AFTER the updated application is deployed
-- and its booking, artist settings, and admin flows have been verified.
-- Phase 1 must already have run successfully.
--
-- This migration is intentionally limited to MUA profile contact data.
-- Bride profile policies are not changed by this migration.

-- Remove broad MUA reads. Artist discovery remains public, while contact
-- details are stored and accessed through public.mua_private.
drop policy if exists "Public can view MUA profiles" on public.mua_profiles;
drop policy if exists "Public can view MUAs" on public.mua_profiles;
drop policy if exists "Public read access for mua profiles" on public.mua_profiles;
drop policy if exists "Public read mua profiles" on public.mua_profiles;
drop policy if exists "public read profiles" on public.mua_profiles;
drop policy if exists "Public can view artist discovery fields" on public.mua_profiles;
drop policy if exists "MUA can read own profile" on public.mua_profiles;

create policy "Public can view artist discovery fields"
on public.mua_profiles for select to anon, authenticated
using (true);

create policy "MUA can read own profile"
on public.mua_profiles for select to authenticated
using (auth.uid() = id);

-- The application reads/writes MUA contact values through mua_private.
alter table public.mua_profiles
  drop column if exists email,
  drop column if exists phone;
