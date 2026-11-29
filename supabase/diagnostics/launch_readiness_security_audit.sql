-- Beaura launch-readiness security audit (READ ONLY)
-- Run in Supabase SQL Editor against the production project.
-- This script only reads PostgreSQL catalogs and application metadata; it makes no changes.

-- 1) Confirm RLS is enabled on sensitive application tables and inspect their policies.
WITH targets(table_name) AS (
  VALUES
    ('bookings'),
    ('bride_profiles'),
    ('mua_private'),
    ('conversations'),
    ('messages'),
    ('notifications'),
    ('wallets'),
    ('wallet_transactions'),
    ('wallet_cash_requests'),
    ('booking_deposit_transfers'),
    ('mua_debts'),
    ('mua_debt_repayments'),
    ('booking_reschedule_requests'),
    ('mua_tier_change_requests'),
    ('mua_tier_evaluations'),
    ('mua_tier_downgrade_grace'),
    ('reports'),
    ('support_tickets')
)
SELECT
  t.table_name,
  (c.oid IS NOT NULL) AS table_exists,
  COALESCE(c.relrowsecurity, false) AS rls_enabled,
  COALESCE(c.relforcerowsecurity, false) AS rls_forced,
  COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'name', p.policyname,
        'command', p.cmd,
        'roles', p.roles,
        'using', p.qual,
        'with_check', p.with_check
      )
    ) FILTER (WHERE p.policyname IS NOT NULL),
    '[]'::jsonb
  ) AS policies
FROM targets t
LEFT JOIN pg_class c
  ON c.relname = t.table_name
 AND c.relnamespace = 'public'::regnamespace
 AND c.relkind IN ('r', 'p')
LEFT JOIN pg_policies p
  ON p.schemaname = 'public'
 AND p.tablename = t.table_name
GROUP BY t.table_name, c.oid, c.relrowsecurity, c.relforcerowsecurity
ORDER BY t.table_name;

-- 2) Show table-level grants to browser roles for sensitive tables.
SELECT
  table_name,
  grantee,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
  AND table_name IN (
    'bookings', 'bride_profiles', 'mua_private', 'conversations',
    'messages', 'notifications', 'wallets', 'wallet_transactions',
    'wallet_cash_requests', 'booking_deposit_transfers', 'mua_debts',
    'mua_debt_repayments', 'booking_reschedule_requests',
    'mua_tier_change_requests', 'mua_tier_evaluations',
    'mua_tier_downgrade_grace', 'reports', 'support_tickets'
  )
ORDER BY table_name, grantee, privilege_type;

-- 3) Inspect security-definer RPCs and whether anon/authenticated can execute them.
SELECT
  p.oid::regprocedure AS function_signature,
  p.prosecdef AS security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  p.proconfig AS function_settings
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'confirm_booking_and_handle_payment',
    'bride_respond_to_travel_fee_quote',
    'mua_submit_travel_fee_quote',
    'create_booking_notification',
    'create_booking_reschedule_request',
    'respond_to_booking_reschedule_request',
    'cancel_booking_reschedule_request',
    'admin_preview_booking_deposit_transfer',
    'admin_mark_booking_deposit_transferred',
    'admin_record_mua_debt_repayment',
    'admin_set_mua_tier',
    'admin_decide_mua_tier_change'
  )
ORDER BY p.proname, p.oid::regprocedure::text;

-- 4) Confirm the chat image bucket is private and inspect its upload restrictions.
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id = 'chat-images';

-- 5) Inspect triggers on booking and deposit tables that affect money or cancellation state.
SELECT
  event_object_table AS table_name,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table IN ('bookings', 'booking_deposit_transfers')
ORDER BY event_object_table, trigger_name, event_manipulation;
