-- Migration: 20261019000000_secure_credits_to_db.sql
-- Purpose: Move credits & premium status from user_metadata (user-editable)
--          to the protected user_subscriptions table (server-only writes).
-- Safety:  ONLY adds columns to user_subscriptions. No other table is touched.
--          All new columns have safe DEFAULT values so existing rows are unaffected.
--          Existing RLS (users can SELECT own row, no user INSERT/UPDATE/DELETE) is preserved.

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 1: Add new credit columns to user_subscriptions
--         IF NOT EXISTS ensures this is idempotent — safe to run multiple times
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS credits_voice     INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS credits_video     INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS has_given_feedback BOOLEAN NOT NULL DEFAULT FALSE;

-- Note: credits_elite is intentionally NOT stored here — Elite Prep is currently
-- unlimited (999) for all users by product decision. It is derived in code.

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 2: Ensure every existing auth user has a row in user_subscriptions
--         so frontend can always do a simple SELECT without INSERT.
--         On conflict (user already has a row) → do nothing, preserve existing data.
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.user_subscriptions (user_id, is_premium, credits_voice, credits_video, has_given_feedback)
SELECT
  id          AS user_id,
  FALSE       AS is_premium,
  1           AS credits_voice,
  1           AS credits_video,
  FALSE       AS has_given_feedback
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 3: Secure Postgres RPC — grant_feedback_credits(uid)
--         Called by frontend after successful feedback submission.
--         SECURITY DEFINER runs as DB owner, bypasses RLS for the UPDATE only.
--         The function itself validates:
--           a) caller is authenticated and matches the uid they pass
--           b) feedback has NOT already been granted (idempotent — one-time only)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.grant_feedback_credits(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  already_granted BOOLEAN;
BEGIN
  -- Guard 1: Caller must be the authenticated user matching p_user_id
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Guard 2: Check if feedback credits were already granted
  SELECT has_given_feedback INTO already_granted
  FROM public.user_subscriptions
  WHERE user_id = p_user_id;

  -- If no row exists yet, create one safely
  IF NOT FOUND THEN
    INSERT INTO public.user_subscriptions (user_id, is_premium, credits_voice, credits_video, has_given_feedback)
    VALUES (p_user_id, FALSE, 3, 3, TRUE)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN TRUE;
  END IF;

  -- Guard 3: Already granted — do nothing (idempotent protection)
  IF already_granted THEN
    RETURN FALSE; -- Tells frontend: already done, no double-grant
  END IF;

  -- Grant: +2 credits to voice and video, mark feedback as given
  UPDATE public.user_subscriptions
  SET
    credits_voice      = credits_voice + 2,
    credits_video      = credits_video + 2,
    has_given_feedback = TRUE,
    updated_at         = NOW()
  WHERE user_id = p_user_id;

  RETURN TRUE;
END;
$$;

-- Revoke public access and grant only to authenticated users
REVOKE ALL ON FUNCTION public.grant_feedback_credits(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_feedback_credits(UUID) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- STEP 4: Secure Postgres RPC — consume_interview_credit(uid, credit_type)
--         Called by frontend when starting a voice/video interview.
--         Returns TRUE if credit was consumed, FALSE if no credits left.
--         SECURITY DEFINER — only the authenticated matching user can consume.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.consume_interview_credit(p_user_id UUID, p_type TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_credits INTEGER;
  is_prem         BOOLEAN;
BEGIN
  -- Guard: Caller must match p_user_id
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Fetch current state
  SELECT is_premium,
         CASE p_type
           WHEN 'voice' THEN credits_voice
           WHEN 'video' THEN credits_video
           ELSE 0
         END
  INTO is_prem, current_credits
  FROM public.user_subscriptions
  WHERE user_id = p_user_id;

  -- Premium users always pass
  IF is_prem THEN RETURN TRUE; END IF;

  -- No credits left
  IF current_credits IS NULL OR current_credits <= 0 THEN
    RETURN FALSE;
  END IF;

  -- Deduct 1 credit atomically
  IF p_type = 'voice' THEN
    UPDATE public.user_subscriptions
    SET credits_voice = credits_voice - 1, updated_at = NOW()
    WHERE user_id = p_user_id AND credits_voice > 0;
  ELSIF p_type = 'video' THEN
    UPDATE public.user_subscriptions
    SET credits_video = credits_video - 1, updated_at = NOW()
    WHERE user_id = p_user_id AND credits_video > 0;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_interview_credit(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_interview_credit(UUID, TEXT) TO authenticated;
