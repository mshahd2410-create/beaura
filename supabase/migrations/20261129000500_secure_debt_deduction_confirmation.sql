-- Secure two-step admin workflow for deposit transfers after MUA debt deductions.
-- Preview is read-only. Finalization locks the transfer and debt rows and verifies
-- that the amount actually sent matches the latest debt-adjusted amount.

CREATE OR REPLACE FUNCTION public.admin_preview_booking_deposit_transfer(
  p_transfer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_transfer public.booking_deposit_transfers%ROWTYPE;
  v_outstanding numeric(12,2);
  v_deduction numeric(12,2);
  v_net numeric(12,2);
BEGIN
  IF v_admin IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.user_id = v_admin AND a.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Only a super admin can preview MUA deposit transfers.';
  END IF;

  SELECT * INTO v_transfer
  FROM public.booking_deposit_transfers
  WHERE id = p_transfer_id;

  IF NOT FOUND OR v_transfer.status <> 'pending' THEN
    RAISE EXCEPTION 'This deposit transfer is not pending.';
  END IF;

  SELECT COALESCE(SUM(remaining_amount), 0)
  INTO v_outstanding
  FROM public.mua_debts
  WHERE mua_id = v_transfer.mua_id
    AND remaining_amount > 0
    AND status IN ('outstanding', 'partially_recovered');

  v_deduction := LEAST(v_transfer.amount, v_outstanding);
  v_net := v_transfer.amount - v_deduction;

  RETURN jsonb_build_object(
    'transfer_id', v_transfer.id,
    'gross_amount', v_transfer.amount,
    'outstanding_debt', v_outstanding,
    'debt_deduction_amount', v_deduction,
    'net_transfer_amount', v_net
  );
END;
$function$;

DROP FUNCTION IF EXISTS public.admin_mark_booking_deposit_transferred(uuid, text, text);

CREATE OR REPLACE FUNCTION public.admin_mark_booking_deposit_transferred(
  p_transfer_id uuid,
  p_expected_net_amount numeric,
  p_transfer_reference text DEFAULT NULL,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_transfer public.booking_deposit_transfers%ROWTYPE;
  v_debt public.mua_debts%ROWTYPE;
  v_due numeric(12,2);
  v_deduction numeric(12,2) := 0;
  v_remaining numeric(12,2);
  v_net numeric(12,2);
  v_applied numeric(12,2);
BEGIN
  IF v_admin IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.user_id = v_admin AND a.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Only a super admin can process MUA deposit transfers.';
  END IF;

  SELECT * INTO v_transfer
  FROM public.booking_deposit_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND OR v_transfer.status <> 'pending' THEN
    RAISE EXCEPTION 'This deposit transfer is no longer pending.';
  END IF;
  IF COALESCE(v_transfer.amount, 0) <= 0 THEN
    RAISE EXCEPTION 'Deposit transfer amount must be greater than zero.';
  END IF;

  v_due := v_transfer.amount;

  FOR v_debt IN
    SELECT *
    FROM public.mua_debts
    WHERE mua_id = v_transfer.mua_id
      AND remaining_amount > 0
      AND status IN ('outstanding', 'partially_recovered')
    ORDER BY created_at ASC, id ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_due <= 0;
    v_applied := LEAST(v_due, v_debt.remaining_amount);
    v_remaining := v_debt.remaining_amount - v_applied;
    v_due := v_due - v_applied;
    v_deduction := v_deduction + v_applied;
  END LOOP;

  v_net := v_transfer.amount - v_deduction;

  IF p_expected_net_amount IS NULL OR p_expected_net_amount <> v_net THEN
    RAISE EXCEPTION 'Outstanding debt changed after preview. Refresh the transfer preview before sending money.';
  END IF;
  IF v_net > 0 AND NULLIF(btrim(p_transfer_reference), '') IS NULL THEN
    RAISE EXCEPTION 'Enter the transfer reference for the amount sent to the MUA.';
  END IF;

  -- Apply the FIFO allocations only after the expected net amount is verified.
  v_due := v_transfer.amount;
  FOR v_debt IN
    SELECT *
    FROM public.mua_debts
    WHERE mua_id = v_transfer.mua_id
      AND remaining_amount > 0
      AND status IN ('outstanding', 'partially_recovered')
    ORDER BY created_at ASC, id ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_due <= 0;
    v_applied := LEAST(v_due, v_debt.remaining_amount);
    v_remaining := v_debt.remaining_amount - v_applied;
    v_due := v_due - v_applied;

    INSERT INTO public.mua_debt_repayments (
      debt_id, mua_id, booking_id, source_transfer_id, amount,
      repayment_method, transfer_reference, admin_user_id, admin_notes
    )
    VALUES (
      v_debt.id, v_debt.mua_id, v_debt.booking_id, v_transfer.id, v_applied,
      'deposit_transfer_deduction', NULLIF(btrim(p_transfer_reference), ''),
      v_admin, NULLIF(btrim(p_admin_notes), '')
    );

    UPDATE public.mua_debts
    SET remaining_amount = v_remaining,
        status = CASE WHEN v_remaining = 0 THEN 'repaid'
                      WHEN v_remaining < original_amount THEN 'partially_recovered'
                      ELSE 'outstanding' END,
        updated_at = now()
    WHERE id = v_debt.id;
  END LOOP;

  UPDATE public.booking_deposit_transfers
  SET status = CASE WHEN v_net > 0 THEN 'transferred' ELSE 'settled_by_debt' END,
      transfer_reference = CASE WHEN v_net > 0 THEN btrim(p_transfer_reference) ELSE NULL END,
      admin_user_id = v_admin,
      admin_notes = concat_ws(E'\\n', NULLIF(admin_notes, ''), NULLIF(btrim(p_admin_notes), '')),
      transferred_at = now(),
      debt_deduction_amount = v_deduction,
      net_transfer_amount = v_net,
      debt_deduction_processed_at = now(),
      updated_at = now()
  WHERE id = v_transfer.id;

  RETURN jsonb_build_object(
    'success', true,
    'transfer_id', v_transfer.id,
    'gross_amount', v_transfer.amount,
    'debt_deduction_amount', v_deduction,
    'net_transfer_amount', v_net,
    'status', CASE WHEN v_net > 0 THEN 'transferred' ELSE 'settled_by_debt' END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_preview_booking_deposit_transfer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_mark_booking_deposit_transferred(uuid, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_preview_booking_deposit_transfer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_booking_deposit_transferred(uuid, numeric, text, text) TO authenticated;
