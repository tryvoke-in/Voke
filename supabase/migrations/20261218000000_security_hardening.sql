-- Migration: 20261218000000_security_hardening.sql
-- Purpose: close holes found in the December 2026 security review.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Referral events: only the server may record a PAID conversion.
--    Before this, anon/authenticated callers could pass p_event_status = 'paid'
--    with any amount and create commission for any ambassador.
--    Signed-in users may still record their own 'signed_up' event.
-- ─────────────────────────────────────────────────────────────────────────────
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
  v_is_service BOOLEAN := coalesce(auth.jwt() ->> 'role', '') = 'service_role';
BEGIN
  v_code := lower(trim(coalesce(p_referral_code, '')));
  IF v_code = '' OR p_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Non-service callers may only record a sign-up, and only for themselves.
  IF NOT v_is_service THEN
    IF p_event_status <> 'signed_up' OR auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
      RETURN FALSE;
    END IF;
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

REVOKE ALL ON FUNCTION public.record_ambassador_referral_event(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_ambassador_referral_event(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Credits: every user gets a protected user_subscriptions row at sign-up.
--    The frontend no longer reads credits or premium from user_metadata
--    (which users can edit), so the row must always exist.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.ensure_user_subscription_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_subscriptions (user_id, is_premium, credits_voice, credits_video, has_given_feedback)
  VALUES (NEW.id, FALSE, 1, 1, FALSE)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_subscription ON auth.users;
CREATE TRIGGER on_auth_user_created_subscription
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.ensure_user_subscription_row();

INSERT INTO public.user_subscriptions (user_id, is_premium, credits_voice, credits_video, has_given_feedback)
SELECT id, FALSE, 1, 1, FALSE FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- One-time carry-over: until now credits lived in user_metadata, so copy each
-- user's balance across instead of resetting everyone to 1. Metadata was
-- user-editable, so values are clamped to the most a free user could hold (3).
-- Only rows still at the column defaults are touched, so re-running is harmless.
UPDATE public.user_subscriptions s
SET
  credits_voice = CASE WHEN u.raw_user_meta_data->>'credits_voice' ~ '^-?[0-9]+$'
                       THEN LEAST(GREATEST((u.raw_user_meta_data->>'credits_voice')::int, 0), 3)
                       ELSE s.credits_voice END,
  credits_video = CASE WHEN u.raw_user_meta_data->>'credits_video' ~ '^-?[0-9]+$'
                       THEN LEAST(GREATEST((u.raw_user_meta_data->>'credits_video')::int, 0), 3)
                       ELSE s.credits_video END,
  has_given_feedback = COALESCE((u.raw_user_meta_data->>'has_given_feedback') = 'true', FALSE)
FROM auth.users u
WHERE u.id = s.user_id
  AND s.credits_voice = 1 AND s.credits_video = 1 AND s.has_given_feedback = FALSE
  AND (u.raw_user_meta_data ? 'credits_voice'
       OR u.raw_user_meta_data ? 'credits_video'
       OR u.raw_user_meta_data ? 'has_given_feedback');

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Admin check used by the policies below.
--    Keep in sync with src/config/admin.ts (ADMIN_EMAILS). Longer term, replace
--    this list with a user_roles table or a custom JWT claim.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_voke_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) IN (
    'sharma.priyanshu3434@gmail.com',
    'nikhilbhor201@gmail.com',
    'ompawar396@gmail.com',
    'srivastavsrijal@gmail.com'
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. waitlist: replace "anyone can read / update / delete every row".
--
--    The table is used as a generic store for several kinds of rows, told
--    apart by `status`. After this migration:
--      • admins: full access to every row;
--      • waitlist sign-ups ('pending') and 'interview_feedback': anyone may
--        INSERT, only admins can read them;
--      • ambassador_click: anyone may read/insert/update (anonymous referral
--        click counter, holds no personal data);
--      • ambassador_* records, platform_daily_stats and everything else:
--        admins only. The ambassador portal reads these through the
--        ambassador-portal edge function (service role), so it is unaffected.
--      • college_* and registered_student rows stay open for now, because the
--        college admin portal still runs its login and data sync in the
--        browser. TEMPORARY: move the college portal to server-side auth and
--        then remove the "college rows" policies below.
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Anyone can view waitlist" ON public.waitlist;
DROP POLICY IF EXISTS "Anyone can update waitlist" ON public.waitlist;
DROP POLICY IF EXISTS "Anyone can delete from waitlist" ON public.waitlist;
DROP POLICY IF EXISTS "Anyone can insert into waitlist" ON public.waitlist;
DROP POLICY IF EXISTS "Admins can view waitlist" ON public.waitlist;

CREATE POLICY "Admins full access to waitlist"
  ON public.waitlist FOR ALL
  USING (public.is_voke_admin())
  WITH CHECK (public.is_voke_admin());

CREATE POLICY "Anyone can join waitlist or leave feedback"
  ON public.waitlist FOR INSERT
  WITH CHECK (status IN ('pending', 'interview_feedback'));

CREATE POLICY "Anyone can count referral clicks"
  ON public.waitlist FOR SELECT
  USING (status = 'ambassador_click');
CREATE POLICY "Anyone can insert referral clicks"
  ON public.waitlist FOR INSERT
  WITH CHECK (status = 'ambassador_click');
CREATE POLICY "Anyone can update referral clicks"
  ON public.waitlist FOR UPDATE
  USING (status = 'ambassador_click')
  WITH CHECK (status = 'ambassador_click');

-- TEMPORARY (see note above): college portal rows.
CREATE POLICY "College rows readable (temporary)"
  ON public.waitlist FOR SELECT
  USING (status LIKE 'college\_%' OR status = 'registered_student');
CREATE POLICY "College rows insertable (temporary)"
  ON public.waitlist FOR INSERT
  WITH CHECK (status LIKE 'college\_%' OR status = 'registered_student');
CREATE POLICY "College rows updatable (temporary)"
  ON public.waitlist FOR UPDATE
  USING (status LIKE 'college\_%' OR status = 'registered_student')
  WITH CHECK (status LIKE 'college\_%' OR status = 'registered_student');
CREATE POLICY "College rows deletable (temporary)"
  ON public.waitlist FOR DELETE
  USING (status LIKE 'college\_%' OR status = 'registered_student');

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Candidate transcripts: no longer callable from the browser. Anyone who
--    knew a student's email could read their interview transcripts. The
--    frontend does not call this function; server code can still use it.
-- ─────────────────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.get_college_candidate_transcript(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_college_candidate_transcript(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
