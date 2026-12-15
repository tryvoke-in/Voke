-- Additive Migration: Personal Ambassador Coupons, Payout Requests, Self-Service Profile/Password, Leaderboard, Onboarding
-- Safe & idempotent: safe to run on top of 20261208000000_campus_ambassadors.sql

-- 1. Add personal coupon, onboarding flag, and updated defaults to campus_ambassadors
ALTER TABLE public.campus_ambassadors
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS coupon_discount_percent NUMERIC NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.campus_ambassadors
  ALTER COLUMN commission_value SET DEFAULT 40;

CREATE UNIQUE INDEX IF NOT EXISTS idx_campus_ambassadors_coupon_code
  ON public.campus_ambassadors (lower(coupon_code))
  WHERE coupon_code IS NOT NULL AND trim(coupon_code) <> '';

-- 2. Ambassador Payout Requests table
CREATE TABLE IF NOT EXISTS public.ambassador_payout_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ambassador_id UUID NOT NULL REFERENCES public.campus_ambassadors(id) ON DELETE CASCADE,
  amount_inr NUMERIC NOT NULL,
  upi_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'settled', 'rejected')),
  notes TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ambassador_payout_requests_ambassador_id
  ON public.ambassador_payout_requests (ambassador_id);

ALTER TABLE public.ambassador_payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage ambassador_payout_requests" ON public.ambassador_payout_requests;
CREATE POLICY "Admins can manage ambassador_payout_requests"
  ON public.ambassador_payout_requests FOR ALL
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  )
  WITH CHECK (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

-- 3. Update ambassador_login & ambassador_get_dashboard to return new fields & payoutRequests
CREATE OR REPLACE FUNCTION public.ambassador_login(
  p_identifier TEXT,
  p_password_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_clean TEXT;
BEGIN
  v_clean := lower(trim(coalesce(p_identifier, '')));
  IF v_clean = '' OR coalesce(p_password_hash, '') = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Email/referral code and password are required.');
  END IF;

  SELECT * INTO v_amb
  FROM public.campus_ambassadors
  WHERE lower(email) = v_clean OR lower(referral_code) = v_clean
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'No Campus Ambassador account found.');
  END IF;

  IF v_amb.access_password_hash <> p_password_hash THEN
    RETURN jsonb_build_object('success', false, 'error', 'Incorrect password.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'ambassador', jsonb_build_object(
      'id', v_amb.id,
      'name', v_amb.name,
      'email', v_amb.email,
      'phone', v_amb.phone,
      'college_name', v_amb.college_name,
      'referral_code', v_amb.referral_code,
      'coupon_code', v_amb.coupon_code,
      'coupon_discount_percent', v_amb.coupon_discount_percent,
      'commission_type', v_amb.commission_type,
      'commission_value', v_amb.commission_value,
      'upi_id', v_amb.upi_id,
      'status', v_amb.status,
      'notes', v_amb.notes,
      'onboarding_completed', v_amb.onboarding_completed,
      'created_at', v_amb.created_at,
      'updated_at', v_amb.updated_at
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ambassador_get_dashboard(
  p_ambassador_id UUID,
  p_password_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_refs JSONB;
  v_payouts JSONB;
  v_payout_requests JSONB;
  v_clicks INT := 0;
BEGIN
  SELECT * INTO v_amb
  FROM public.campus_ambassadors
  WHERE id = p_ambassador_id
    AND access_password_hash = p_password_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'ambassador_id', r.ambassador_id,
      'referral_code', r.referral_code,
      'referred_user_id', r.referred_user_id,
      'referred_email_masked', CASE
        WHEN r.referred_email IS NULL OR position('@' in r.referred_email) = 0 THEN 'Verified Student'
        ELSE left(split_part(r.referred_email, '@', 1), 2) || '***@' || split_part(r.referred_email, '@', 2)
      END,
      'referred_name', coalesce(r.referred_name, 'Student'),
      'status', r.status,
      'plan_name', r.plan_name,
      'billing_cycle', r.billing_cycle,
      'payment_amount_inr', r.payment_amount_inr,
      'commission_amount_inr', r.commission_amount_inr,
      'payout_status', r.payout_status,
      'paid_at', r.paid_at,
      'created_at', r.created_at
    ) ORDER BY r.created_at DESC
  ), '[]'::jsonb) INTO v_refs
  FROM public.ambassador_referrals r
  WHERE lower(r.referral_code) = lower(v_amb.referral_code);

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'ambassador_id', p.ambassador_id,
      'amount_inr', p.amount_inr,
      'payment_method', p.payment_method,
      'reference_id', p.reference_id,
      'notes', p.notes,
      'paid_at', p.paid_at,
      'created_at', p.created_at
    ) ORDER BY p.paid_at DESC
  ), '[]'::jsonb) INTO v_payouts
  FROM public.ambassador_payouts p
  WHERE p.ambassador_id = v_amb.id;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', pr.id,
      'ambassador_id', pr.ambassador_id,
      'amount_inr', pr.amount_inr,
      'upi_id', pr.upi_id,
      'status', pr.status,
      'notes', pr.notes,
      'requested_at', pr.requested_at,
      'settled_at', pr.settled_at,
      'created_at', pr.created_at
    ) ORDER BY pr.requested_at DESC
  ), '[]'::jsonb) INTO v_payout_requests
  FROM public.ambassador_payout_requests pr
  WHERE pr.ambassador_id = v_amb.id;

  SELECT coalesce(sum(
    CASE
      WHEN (w.phone_number::jsonb->>'count') ~ '^[0-9]+$' THEN (w.phone_number::jsonb->>'count')::int
      ELSE 0
    END
  ), 0) INTO v_clicks
  FROM public.waitlist w
  WHERE w.status = 'ambassador_click'
    AND lower(w.college_name) = lower(v_amb.referral_code);

  RETURN jsonb_build_object(
    'success', true,
    'ambassador', jsonb_build_object(
      'id', v_amb.id,
      'name', v_amb.name,
      'email', v_amb.email,
      'phone', v_amb.phone,
      'college_name', v_amb.college_name,
      'referral_code', v_amb.referral_code,
      'coupon_code', v_amb.coupon_code,
      'coupon_discount_percent', v_amb.coupon_discount_percent,
      'commission_type', v_amb.commission_type,
      'commission_value', v_amb.commission_value,
      'upi_id', v_amb.upi_id,
      'status', v_amb.status,
      'notes', v_amb.notes,
      'onboarding_completed', v_amb.onboarding_completed,
      'created_at', v_amb.created_at,
      'updated_at', v_amb.updated_at
    ),
    'referrals', v_refs,
    'payouts', v_payouts,
    'payoutRequests', v_payout_requests,
    'clicks', v_clicks
  );
END;
$$;

-- 4. Validate personal ambassador coupon at checkout (anon + authenticated)
CREATE OR REPLACE FUNCTION public.validate_ambassador_coupon(p_coupon_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_clean TEXT;
BEGIN
  v_clean := lower(trim(coalesce(p_coupon_code, '')));
  IF v_clean = '' THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  SELECT id, referral_code, coupon_code, coupon_discount_percent, status
  INTO v_amb
  FROM public.campus_ambassadors
  WHERE lower(coupon_code) = v_clean
    AND status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'coupon_code', v_amb.coupon_code,
    'discount_percent', coalesce(v_amb.coupon_discount_percent, 15),
    'referral_code', v_amb.referral_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_ambassador_coupon(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_ambassador_coupon(TEXT) TO anon, authenticated;

-- 5. Self-service password & profile update RPCs
CREATE OR REPLACE FUNCTION public.ambassador_update_profile(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_phone TEXT DEFAULT NULL,
  p_upi_id TEXT DEFAULT NULL,
  p_onboarding_completed BOOLEAN DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.campus_ambassadors
  SET phone = CASE WHEN p_phone IS NOT NULL THEN trim(p_phone) ELSE phone END,
      upi_id = CASE WHEN p_upi_id IS NOT NULL THEN trim(p_upi_id) ELSE upi_id END,
      onboarding_completed = CASE WHEN p_onboarding_completed IS NOT NULL THEN p_onboarding_completed ELSE onboarding_completed END,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_ambassador_id
    AND access_password_hash = p_password_hash;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_update_profile(UUID, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_update_profile(UUID, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.ambassador_change_password(
  p_ambassador_id UUID,
  p_current_password_hash TEXT,
  p_new_password_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(p_new_password_hash, '') = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE public.campus_ambassadors
  SET access_password_hash = p_new_password_hash,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_ambassador_id
    AND access_password_hash = p_current_password_hash;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_change_password(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_change_password(UUID, TEXT, TEXT) TO anon, authenticated;

-- 6. Request Payout RPC
CREATE OR REPLACE FUNCTION public.ambassador_request_payout(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_amount_inr NUMERIC,
  p_upi_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_existing INT;
  v_req RECORD;
BEGIN
  SELECT * INTO v_amb
  FROM public.campus_ambassadors
  WHERE id = p_ambassador_id
    AND access_password_hash = p_password_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  IF coalesce(p_amount_inr, 0) < 500 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Minimum payout request threshold is ₹500.');
  END IF;

  IF trim(coalesce(p_upi_id, '')) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please save your UPI ID before requesting a payout.');
  END IF;

  SELECT count(*) INTO v_existing
  FROM public.ambassador_payout_requests
  WHERE ambassador_id = p_ambassador_id
    AND status = 'requested';

  IF v_existing > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'You already have an open payout request.');
  END IF;

  INSERT INTO public.ambassador_payout_requests (ambassador_id, amount_inr, upi_id, status)
  VALUES (p_ambassador_id, round(p_amount_inr), trim(p_upi_id), 'requested')
  RETURNING * INTO v_req;

  RETURN jsonb_build_object(
    'success', true,
    'request', to_jsonb(v_req)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_request_payout(UUID, TEXT, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_request_payout(UUID, TEXT, NUMERIC, TEXT) TO anon, authenticated;

-- 7. Anonymized Campus Leaderboard RPC
CREATE OR REPLACE FUNCTION public.ambassador_get_leaderboard(
  p_ambassador_id UUID,
  p_password_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_ok BOOLEAN;
  v_rows JSONB;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.campus_ambassadors
    WHERE id = p_ambassador_id AND access_password_hash = p_password_hash
  ) INTO v_auth_ok;

  IF NOT v_auth_ok THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT
      row_number() OVER (
        ORDER BY count(r.id) FILTER (WHERE r.status = 'paid') DESC,
                 count(r.id) DESC,
                 a.created_at ASC
      ) AS rank,
      a.college_name,
      count(r.id) FILTER (WHERE r.status = 'paid')::int AS paid_count,
      count(r.id)::int AS signup_count,
      (a.id = p_ambassador_id) AS is_self
    FROM public.campus_ambassadors a
    LEFT JOIN public.ambassador_referrals r
      ON lower(r.referral_code) = lower(a.referral_code)
    WHERE a.status = 'active'
    GROUP BY a.id, a.college_name, a.created_at
    ORDER BY paid_count DESC, signup_count DESC, a.created_at ASC
    LIMIT 25
  ) t;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_get_leaderboard(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_get_leaderboard(UUID, TEXT) TO anon, authenticated;
