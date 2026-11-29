-- Beaura MUA cancellation debt ledger and deposit-transfer recovery.
-- This migration deliberately does not use the legacy MUA payout-request flow.

ALTER TABLE public.booking_deposit_transfers
  ADD COLUMN IF NOT EXISTS debt_deduction_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_transfer_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS debt_deduction_processed_at timestamptz;

CREATE TABLE IF NOT EXISTS public.mua_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mua_id uuid NOT NULL,
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
  original_amount numeric(12,2) NOT NULL CHECK (original_amount > 0),
  remaining_amount numeric(12,2) NOT NULL CHECK (remaining_amount >= 0),
  reason text NOT NULL DEFAULT 'MUA booking cancellation',
  status text NOT NULL DEFAULT 'outstanding'
    CHECK (status IN ('outstanding', 'partially_recovered', 'repaid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (remaining_amount <= original_amount)
);

CREATE INDEX IF NOT EXISTS mua_debts_mua_status_created_idx
  ON public.mua_debts (mua_id, status, created_at);

CREATE TABLE IF NOT EXISTS public.mua_debt_repayments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  debt_id uuid NOT NULL REFERENCES public.mua_debts(id) ON DELETE RESTRICT,
  mua_id uuid NOT NULL,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  source_transfer_id uuid REFERENCES public.booking_deposit_transfers(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  repayment_method text NOT NULL CHECK (repayment_method IN ('direct', 'deposit_transfer_deduction')),
  transfer_reference text,
  admin_user_id uuid NOT NULL,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mua_debt_repayments_mua_created_idx
  ON public.mua_debt_repayments (mua_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS mua_debt_repayments_transfer_debt_unique
  ON public.mua_debt_repayments (source_transfer_id, debt_id)
  WHERE source_transfer_id IS NOT NULL;

ALTER TABLE public.mua_debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mua_debt_repayments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "MUA and admins can read debt ledger" ON public.mua_debts;
CREATE POLICY "MUA and admins can read debt ledger"
  ON public.mua_debts FOR SELECT TO authenticated
  USING (
    mua_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "MUA and admins can read debt repayments" ON public.mua_debt_repayments;
CREATE POLICY "MUA and admins can read debt repayments"
  ON public.mua_debt_repayments FOR SELECT TO authenticated
  USING (
    mua_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.create_booking_cancellation_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_role text;
  v_actor uuid;
  v_days integer;
  v_paid numeric := 0;
  v_refund numeric := 0;
  v_repayment numeric := 0;
  v_eligible boolean := false;
  v_repayment_status text := 'not_required';
  v_refund_status text := 'not_due';
  v_request_status text := 'awaiting_admin_decision';
  v_transfer public.booking_deposit_transfers%ROWTYPE;
  v_debt_amount numeric := 0;
BEGIN
  IF NEW.status NOT LIKE 'cancelled%'
     OR OLD.status LIKE 'cancelled%' THEN
    RETURN NEW;
  END IF;

  v_actor := auth.uid();

  IF v_actor IS NOT NULL AND v_actor = NEW.bride_id THEN
    v_role := 'bride';
  ELSIF v_actor IS NOT NULL AND v_actor = NEW.mua_id THEN
    v_role := 'mua';
  ELSIF v_actor IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.admins a WHERE a.user_id = v_actor
  ) THEN
    v_role := 'admin';
  ELSE
    RAISE EXCEPTION 'Unauthorized booking cancellation actor.';
  END IF;

  v_days := NEW.booking_date::date - CURRENT_DATE;

  IF COALESCE(NEW.wallet_charged, false) THEN
    v_paid := COALESCE(NEW.wallet_credit_amount, NEW.total_price, 0);
  ELSIF COALESCE(NEW.card_paid, false)
     OR COALESCE(NEW.payment_status, '') IN ('paid', 'partially_paid') THEN
    v_paid := COALESCE(NEW.total_price, 0);
  ELSE
    v_paid := 0;
  END IF;

  IF v_role = 'bride' THEN
    -- Bride cancellations retain the deposit and never create MUA debt.
    v_eligible := false;
    v_refund := 0;
    v_repayment := 0;
    v_refund_status := 'not_due';
    v_request_status := 'closed';

  ELSIF v_role = 'mua' THEN
    -- A pending transfer has not reached the MUA: cancel it, and do not
    -- create a debt. Only money actually transferred becomes recoverable.
    SELECT *
    INTO v_transfer
    FROM public.booking_deposit_transfers
    WHERE booking_id = NEW.id
    FOR UPDATE;

    IF FOUND AND v_transfer.status = 'pending' THEN
      UPDATE public.booking_deposit_transfers
      SET status = 'cancelled',
          admin_notes = concat_ws(E'\n', NULLIF(admin_notes, ''),
            'Automatically cancelled because the MUA cancelled the booking.')
      WHERE id = v_transfer.id
        AND status = 'pending';
    ELSIF FOUND AND v_transfer.status = 'transferred' THEN
      v_debt_amount := COALESCE(v_transfer.net_transfer_amount, v_transfer.amount, 0);
      IF v_debt_amount > 0 THEN
        INSERT INTO public.mua_debts (
          mua_id, booking_id, original_amount, remaining_amount, reason, status
        )
        VALUES (
          NEW.mua_id, NEW.id, v_debt_amount, v_debt_amount,
          COALESCE(NEW.cancellation_reason, 'MUA booking cancellation'),
          'outstanding'
        )
        ON CONFLICT (booking_id) DO NOTHING;
        v_repayment := v_debt_amount;
      END IF;
    END IF;

    -- Refund eligibility is decided separately by the cancellation queue.
    v_eligible := v_paid > 0;
    v_refund := v_paid;

  ELSE
    -- Preserve the existing admin-initiated cancellation refund treatment.
    v_eligible := v_paid > 0;
    v_refund := v_paid;
  END IF;

  IF v_refund > 0 THEN
    v_refund_status := 'pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.booking_cancellation_requests
    WHERE booking_id = NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.booking_cancellation_requests (
    booking_id, requested_by, requested_by_role, reason, event_date,
    days_before_event, refund_eligible, refund_amount,
    platform_fee_refund_amount, mua_repayment_amount,
    repayment_deadline, repayment_status, refund_status, request_status
  )
  VALUES (
    NEW.id, v_actor, v_role,
    COALESCE(NEW.cancellation_reason, 'Booking cancelled'),
    NEW.booking_date::date, v_days, v_eligible, v_refund, 0,
    v_repayment,
    NULL,
    v_repayment_status, v_refund_status, v_request_status
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_record_mua_debt_repayment(
  p_debt_id uuid,
  p_amount numeric,
  p_transfer_reference text,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_debt public.mua_debts%ROWTYPE;
  v_admin uuid := auth.uid();
  v_remaining numeric(12,2);
BEGIN
  IF v_admin IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.user_id = v_admin AND a.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Only a super admin can record a direct MUA debt repayment.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Repayment amount must be greater than zero.';
  END IF;
  IF NULLIF(btrim(p_transfer_reference), '') IS NULL THEN
    RAISE EXCEPTION 'Enter the direct repayment transfer reference.';
  END IF;

  SELECT * INTO v_debt
  FROM public.mua_debts
  WHERE id = p_debt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MUA debt not found.';
  END IF;
  IF p_amount > v_debt.remaining_amount THEN
    RAISE EXCEPTION 'Repayment cannot exceed the outstanding debt.';
  END IF;

  v_remaining := v_debt.remaining_amount - p_amount;

  INSERT INTO public.mua_debt_repayments (
    debt_id, mua_id, booking_id, amount, repayment_method,
    transfer_reference, admin_user_id, admin_notes
  )
  VALUES (
    v_debt.id, v_debt.mua_id, v_debt.booking_id, p_amount, 'direct',
    btrim(p_transfer_reference), v_admin, NULLIF(btrim(p_admin_notes), '')
  );

  UPDATE public.mua_debts
  SET remaining_amount = v_remaining,
      status = CASE WHEN v_remaining = 0 THEN 'repaid'
                    WHEN v_remaining < original_amount THEN 'partially_recovered'
                    ELSE 'outstanding' END,
      updated_at = now()
  WHERE id = v_debt.id;

  RETURN jsonb_build_object(
    'success', true, 'debt_id', v_debt.id,
    'repaid_amount', p_amount, 'remaining_amount', v_remaining
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_mark_booking_deposit_transferred(
  p_transfer_id uuid,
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

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deposit transfer not found.';
  END IF;
  IF v_transfer.status <> 'pending' THEN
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

  v_net := v_transfer.amount - v_deduction;

  IF v_net > 0 AND NULLIF(btrim(p_transfer_reference), '') IS NULL THEN
    RAISE EXCEPTION 'Enter the transfer reference for the amount that will be sent to the MUA.';
  END IF;

  UPDATE public.booking_deposit_transfers
  SET status = CASE WHEN v_net > 0 THEN 'transferred' ELSE 'settled_by_debt' END,
      transfer_reference = CASE WHEN v_net > 0 THEN btrim(p_transfer_reference) ELSE NULL END,
      admin_user_id = v_admin,
      admin_notes = concat_ws(E'\n', NULLIF(admin_notes, ''), NULLIF(btrim(p_admin_notes), '')),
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

REVOKE ALL ON FUNCTION public.admin_record_mua_debt_repayment(uuid, numeric, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_mark_booking_deposit_transferred(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_record_mua_debt_repayment(uuid, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_booking_deposit_transferred(uuid, text, text) TO authenticated;

COMMENT ON TABLE public.mua_debts IS
  'Auditable MUA cancellation debts based only on deposit money actually transferred to the MUA.';
COMMENT ON TABLE public.mua_debt_repayments IS
  'Immutable repayment events, including direct repayments and deductions from later pending deposit transfers.';
