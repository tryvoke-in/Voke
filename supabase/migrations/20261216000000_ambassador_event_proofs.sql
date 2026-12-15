-- Additive Migration: Campus Ambassador Event & Drive Proof Submissions
-- Safe & idempotent: run after 20261208000000 and 20261215000000

-- 1. Ambassador Event Proofs table
CREATE TABLE IF NOT EXISTS public.ambassador_event_proofs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ambassador_id UUID NOT NULL REFERENCES public.campus_ambassadors(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'workshop',
  event_date DATE NOT NULL,
  attendees_count INTEGER NOT NULL DEFAULT 0,
  drive_link TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'needs_info')),
  admin_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ambassador_event_proofs_ambassador_id
  ON public.ambassador_event_proofs (ambassador_id);

ALTER TABLE public.ambassador_event_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage ambassador_event_proofs" ON public.ambassador_event_proofs;
CREATE POLICY "Admins can manage ambassador_event_proofs"
  ON public.ambassador_event_proofs FOR ALL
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

-- 2. RPC: Submit event proof from standalone Ambassador Portal
CREATE OR REPLACE FUNCTION public.ambassador_submit_event_proof(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_title TEXT,
  p_event_type TEXT,
  p_event_date DATE,
  p_attendees_count INTEGER,
  p_drive_link TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb RECORD;
  v_row RECORD;
BEGIN
  SELECT * INTO v_amb
  FROM public.campus_ambassadors
  WHERE id = p_ambassador_id
    AND access_password_hash = p_password_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  IF trim(coalesce(p_title, '')) = '' OR trim(coalesce(p_drive_link, '')) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Event title and Drive link are required.');
  END IF;

  INSERT INTO public.ambassador_event_proofs (
    ambassador_id, title, event_type, event_date, attendees_count, drive_link, notes, status
  )
  VALUES (
    p_ambassador_id,
    trim(p_title),
    coalesce(nullif(trim(p_event_type), ''), 'workshop'),
    coalesce(p_event_date, current_date),
    greatest(0, coalesce(p_attendees_count, 0)),
    trim(p_drive_link),
    nullif(trim(coalesce(p_notes, '')), ''),
    'pending'
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success', true, 'proof', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_submit_event_proof(UUID, TEXT, TEXT, TEXT, DATE, INTEGER, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_submit_event_proof(UUID, TEXT, TEXT, TEXT, DATE, INTEGER, TEXT, TEXT) TO anon, authenticated;

-- 3. RPC: List event proofs for an authenticated ambassador
CREATE OR REPLACE FUNCTION public.ambassador_list_event_proofs(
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

  SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.event_date DESC, p.created_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM public.ambassador_event_proofs p
  WHERE p.ambassador_id = p_ambassador_id;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_list_event_proofs(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_list_event_proofs(UUID, TEXT) TO anon, authenticated;

-- 4. RPC: Delete pending event proof by ambassador
CREATE OR REPLACE FUNCTION public.ambassador_delete_event_proof(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_proof_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_ok BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.campus_ambassadors
    WHERE id = p_ambassador_id AND access_password_hash = p_password_hash
  ) INTO v_auth_ok;

  IF NOT v_auth_ok THEN
    RETURN FALSE;
  END IF;

  DELETE FROM public.ambassador_event_proofs
  WHERE id = p_proof_id
    AND ambassador_id = p_ambassador_id
    AND status = 'pending';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_delete_event_proof(UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_delete_event_proof(UUID, TEXT, UUID) TO anon, authenticated;
