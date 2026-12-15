-- Campus Ambassador Program Schema, Admin RLS, Secure Portal RPCs, and Backfill
-- Safe & idempotent migration: can be run before or after adding ambassadors.

-- 1. Campus Ambassadors table
CREATE TABLE IF NOT EXISTS public.campus_ambassadors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  college_name TEXT NOT NULL,
  referral_code TEXT NOT NULL UNIQUE,
  access_password_hash TEXT NOT NULL,
  commission_type TEXT NOT NULL DEFAULT 'percentage' CHECK (commission_type IN ('percentage', 'flat')),
  commission_value NUMERIC NOT NULL DEFAULT 40,
  upi_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_campus_ambassadors_referral_code
  ON public.campus_ambassadors (lower(referral_code));

-- 2. Ambassador Referrals & Conversions table
CREATE TABLE IF NOT EXISTS public.ambassador_referrals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ambassador_id UUID REFERENCES public.campus_ambassadors(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  referred_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  referred_email TEXT,
  referred_name TEXT,
  status TEXT NOT NULL DEFAULT 'signed_up' CHECK (status IN ('clicked', 'signed_up', 'paid')),
  plan_name TEXT,
  billing_cycle TEXT,
  payment_amount_inr NUMERIC NOT NULL DEFAULT 0,
  commission_amount_inr NUMERIC NOT NULL DEFAULT 0,
  payout_status TEXT NOT NULL DEFAULT 'n_a' CHECK (payout_status IN ('n_a', 'pending', 'paid')),
  payment_id TEXT,
  order_id TEXT,
  paid_at TIMESTAMPTZ,
  paid_out_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ambassador_referrals_code
  ON public.ambassador_referrals (lower(referral_code));

CREATE INDEX IF NOT EXISTS idx_ambassador_referrals_ambassador_id
  ON public.ambassador_referrals (ambassador_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ambassador_referrals_unique_user
  ON public.ambassador_referrals (lower(referral_code), referred_user_id)
  WHERE referred_user_id IS NOT NULL;

-- 3. Ambassador Payouts ledger
CREATE TABLE IF NOT EXISTS public.ambassador_payouts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ambassador_id UUID NOT NULL REFERENCES public.campus_ambassadors(id) ON DELETE CASCADE,
  amount_inr NUMERIC NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  reference_id TEXT,
  notes TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE public.campus_ambassadors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambassador_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambassador_payouts ENABLE ROW LEVEL SECURITY;

-- Admin full access policies (keep aligned with src/config/admin.ts)
DROP POLICY IF EXISTS "Admins can manage campus_ambassadors" ON public.campus_ambassadors;
CREATE POLICY "Admins can manage campus_ambassadors"
  ON public.campus_ambassadors FOR ALL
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

DROP POLICY IF EXISTS "Admins can manage ambassador_referrals" ON public.ambassador_referrals;
CREATE POLICY "Admins can manage ambassador_referrals"
  ON public.ambassador_referrals FOR ALL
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

DROP POLICY IF EXISTS "Admins can manage ambassador_payouts" ON public.ambassador_payouts;
CREATE POLICY "Admins can manage ambassador_payouts"
  ON public.ambassador_payouts FOR ALL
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

-- Allow Voke Admins to read user_subscriptions so Admin Dashboard can see paid conversions
DROP POLICY IF EXISTS "Admins can view all user_subscriptions" ON public.user_subscriptions;
CREATE POLICY "Admins can view all user_subscriptions"
  ON public.user_subscriptions FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

-- 4. Secure RPCs for standalone Campus Ambassador Portal & Event Attribution
--    (Works immediately after running this SQL, even without Edge Function redeploy)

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
      'commission_type', v_amb.commission_type,
      'commission_value', v_amb.commission_value,
      'upi_id', v_amb.upi_id,
      'status', v_amb.status,
      'notes', v_amb.notes,
      'created_at', v_amb.created_at,
      'updated_at', v_amb.updated_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_login(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.ambassador_update_upi(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_upi_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.campus_ambassadors
  SET upi_id = trim(coalesce(p_upi_id, '')),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_ambassador_id
    AND access_password_hash = p_password_hash;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_update_upi(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_update_upi(UUID, TEXT, TEXT) TO anon, authenticated;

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
      'commission_type', v_amb.commission_type,
      'commission_value', v_amb.commission_value,
      'upi_id', v_amb.upi_id,
      'status', v_amb.status,
      'notes', v_amb.notes,
      'created_at', v_amb.created_at,
      'updated_at', v_amb.updated_at
    ),
    'referrals', v_refs,
    'payouts', v_payouts,
    'clicks', v_clicks
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_get_dashboard(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_get_dashboard(UUID, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_ambassador_referral_event(
  p_referral_code TEXT,
  p_user_id UUID,
  p_email TEXT,
  p_name TEXT,
  p_event_status TEXT,
  p_plan_name TEXT DEFAULT NULL,
  p_billing_cycle TEXT DEFAULT NULL,
  p_amount_inr NUMERIC DEFAULT 0,
  p_payment_id TEXT DEFAULT NULL,
  p_order_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_code TEXT;
  v_comm NUMERIC := 0;
BEGIN
  v_code := lower(trim(coalesce(p_referral_code, '')));
  IF v_code = '' THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_amb
  FROM public.campus_ambassadors
  WHERE lower(referral_code) = v_code
  LIMIT 1;

  IF NOT FOUND OR v_amb.status = 'paused' THEN
    RETURN FALSE;
  END IF;

  IF p_event_status = 'paid' THEN
    IF v_amb.commission_type = 'flat' THEN
      v_comm := greatest(0, round(v_amb.commission_value));
    ELSE
      v_comm := greatest(0, round((coalesce(p_amount_inr, 0) * v_amb.commission_value) / 100.0));
    END IF;

    INSERT INTO public.ambassador_referrals (
      ambassador_id, referral_code, referred_user_id, referred_email, referred_name,
      status, plan_name, billing_cycle, payment_amount_inr, commission_amount_inr,
      payout_status, payment_id, order_id, paid_at, updated_at
    )
    VALUES (
      v_amb.id, v_code, p_user_id, p_email, p_name,
      'paid', p_plan_name, p_billing_cycle, coalesce(p_amount_inr, 0), v_comm,
      'pending', p_payment_id, p_order_id, timezone('utc'::text, now()), timezone('utc'::text, now())
    )
    ON CONFLICT (lower(referral_code), referred_user_id) WHERE referred_user_id IS NOT NULL
    DO UPDATE SET
      status = 'paid',
      plan_name = EXCLUDED.plan_name,
      billing_cycle = EXCLUDED.billing_cycle,
      payment_amount_inr = EXCLUDED.payment_amount_inr,
      commission_amount_inr = EXCLUDED.commission_amount_inr,
      payout_status = CASE WHEN public.ambassador_referrals.payout_status = 'paid' THEN 'paid' ELSE 'pending' END,
      payment_id = coalesce(EXCLUDED.payment_id, public.ambassador_referrals.payment_id),
      order_id = coalesce(EXCLUDED.order_id, public.ambassador_referrals.order_id),
      paid_at = coalesce(public.ambassador_referrals.paid_at, EXCLUDED.paid_at),
      updated_at = timezone('utc'::text, now());
  ELSE
    INSERT INTO public.ambassador_referrals (
      ambassador_id, referral_code, referred_user_id, referred_email, referred_name,
      status, payment_amount_inr, commission_amount_inr, payout_status
    )
    VALUES (
      v_amb.id, v_code, p_user_id, p_email, p_name,
      'signed_up', 0, 0, 'n_a'
    )
    ON CONFLICT (lower(referral_code), referred_user_id) WHERE referred_user_id IS NOT NULL
    DO NOTHING;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.record_ambassador_referral_event(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ambassador_referral_event(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO anon, authenticated;

-- 5. Idempotent Backfill: automatically migrate any ambassadors/referrals/payouts
--    that were added via the waitlist fallback before running this migration.
INSERT INTO public.campus_ambassadors (
  id, name, email, phone, college_name, referral_code, access_password_hash,
  commission_type, commission_value, upi_id, status, notes, created_at, updated_at
)
SELECT
  CASE
    WHEN (w.phone_number::jsonb->>'id') ~ '^[0-9a-fA-F-]{36}$' THEN (w.phone_number::jsonb->>'id')::uuid
    ELSE gen_random_uuid()
  END,
  coalesce(w.phone_number::jsonb->>'name', 'Ambassador'),
  lower(w.phone_number::jsonb->>'email'),
  nullif(w.phone_number::jsonb->>'phone', ''),
  coalesce(w.phone_number::jsonb->>'college_name', w.college_name, 'Campus'),
  lower(w.phone_number::jsonb->>'referral_code'),
  coalesce(w.phone_number::jsonb->>'access_password_hash', ''),
  CASE WHEN (w.phone_number::jsonb->>'commission_type') = 'flat' THEN 'flat' ELSE 'percentage' END,
  coalesce(nullif(w.phone_number::jsonb->>'commission_value', '')::numeric, 40),
  nullif(w.phone_number::jsonb->>'upi_id', ''),
  CASE WHEN (w.phone_number::jsonb->>'status') = 'paused' THEN 'paused' ELSE 'active' END,
  nullif(w.phone_number::jsonb->>'notes', ''),
  coalesce(nullif(w.phone_number::jsonb->>'created_at', '')::timestamptz, w.created_at),
  coalesce(nullif(w.phone_number::jsonb->>'updated_at', '')::timestamptz, w.created_at)
FROM public.waitlist w
WHERE w.status = 'ambassador_profile'
  AND w.phone_number IS NOT NULL
  AND (w.phone_number::jsonb->>'email') IS NOT NULL
  AND (w.phone_number::jsonb->>'referral_code') IS NOT NULL
ON CONFLICT (referral_code) DO NOTHING;

INSERT INTO public.ambassador_referrals (
  ambassador_id, referral_code, referred_user_id, referred_email, referred_name,
  status, plan_name, billing_cycle, payment_amount_inr, commission_amount_inr,
  payout_status, payment_id, order_id, paid_at, paid_out_at, created_at, updated_at
)
SELECT
  a.id,
  lower(w.phone_number::jsonb->>'referral_code'),
  CASE
    WHEN (w.phone_number::jsonb->>'referred_user_id') ~ '^[0-9a-fA-F-]{36}$' THEN (w.phone_number::jsonb->>'referred_user_id')::uuid
    ELSE NULL
  END,
  nullif(w.phone_number::jsonb->>'referred_email', ''),
  nullif(w.phone_number::jsonb->>'referred_name', ''),
  CASE WHEN (w.phone_number::jsonb->>'status') = 'paid' THEN 'paid' ELSE 'signed_up' END,
  nullif(w.phone_number::jsonb->>'plan_name', ''),
  nullif(w.phone_number::jsonb->>'billing_cycle', ''),
  coalesce(nullif(w.phone_number::jsonb->>'payment_amount_inr', '')::numeric, 0),
  coalesce(nullif(w.phone_number::jsonb->>'commission_amount_inr', '')::numeric, 0),
  CASE
    WHEN (w.phone_number::jsonb->>'payout_status') IN ('n_a', 'pending', 'paid') THEN w.phone_number::jsonb->>'payout_status'
    ELSE 'n_a'
  END,
  nullif(w.phone_number::jsonb->>'payment_id', ''),
  nullif(w.phone_number::jsonb->>'order_id', ''),
  nullif(w.phone_number::jsonb->>'paid_at', '')::timestamptz,
  nullif(w.phone_number::jsonb->>'paid_out_at', '')::timestamptz,
  coalesce(nullif(w.phone_number::jsonb->>'created_at', '')::timestamptz, w.created_at),
  coalesce(nullif(w.phone_number::jsonb->>'updated_at', '')::timestamptz, w.created_at)
FROM public.waitlist w
JOIN public.campus_ambassadors a
  ON lower(a.referral_code) = lower(w.phone_number::jsonb->>'referral_code')
WHERE w.status = 'ambassador_referral'
  AND w.phone_number IS NOT NULL
  AND (w.phone_number::jsonb->>'referral_code') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.ambassador_payouts (
  id, ambassador_id, amount_inr, payment_method, reference_id, notes, paid_at, created_at
)
SELECT
  CASE
    WHEN (w.phone_number::jsonb->>'id') ~ '^[0-9a-fA-F-]{36}$' THEN (w.phone_number::jsonb->>'id')::uuid
    ELSE gen_random_uuid()
  END,
  a.id,
  coalesce(nullif(w.phone_number::jsonb->>'amount_inr', '')::numeric, 0),
  coalesce(nullif(w.phone_number::jsonb->>'payment_method', ''), 'UPI'),
  nullif(w.phone_number::jsonb->>'reference_id', ''),
  nullif(w.phone_number::jsonb->>'notes', ''),
  coalesce(nullif(w.phone_number::jsonb->>'paid_at', '')::timestamptz, w.created_at),
  coalesce(nullif(w.phone_number::jsonb->>'created_at', '')::timestamptz, w.created_at)
FROM public.waitlist w
JOIN public.campus_ambassadors a
  ON a.id::text = coalesce(w.phone_number::jsonb->>'ambassador_id', w.college_name)
WHERE w.status = 'ambassador_payout'
  AND w.phone_number IS NOT NULL
ON CONFLICT (id) DO NOTHING;
