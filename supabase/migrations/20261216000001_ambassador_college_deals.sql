-- Additive Migration: Campus Ambassador College B2B Deal Introductions & Commissions
-- Safe & idempotent

-- 1. Ambassador College Deals table
CREATE TABLE IF NOT EXISTS public.ambassador_college_deals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ambassador_id UUID NOT NULL REFERENCES public.campus_ambassadors(id) ON DELETE CASCADE,
  college_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_role TEXT NOT NULL DEFAULT 'Training & Placement Officer',
  contact_email TEXT,
  contact_phone TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'in_discussion', 'deal_cracked', 'not_proceeding')),
  deal_value_inr NUMERIC NOT NULL DEFAULT 0,
  commission_amount_inr NUMERIC NOT NULL DEFAULT 0,
  admin_note TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_ambassador_college_deals_ambassador_id
  ON public.ambassador_college_deals (ambassador_id);

ALTER TABLE public.ambassador_college_deals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage ambassador_college_deals" ON public.ambassador_college_deals;
CREATE POLICY "Admins can manage ambassador_college_deals"
  ON public.ambassador_college_deals FOR ALL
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

-- 2. RPC: Submit college head introduction from Ambassador Portal
CREATE OR REPLACE FUNCTION public.ambassador_submit_college_deal(
  p_ambassador_id UUID,
  p_password_hash TEXT,
  p_college_name TEXT,
  p_contact_name TEXT,
  p_contact_role TEXT,
  p_contact_email TEXT DEFAULT NULL,
  p_contact_phone TEXT DEFAULT NULL,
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

  IF trim(coalesce(p_college_name, '')) = '' OR trim(coalesce(p_contact_name, '')) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'College name and contact person name are required.');
  END IF;

  INSERT INTO public.ambassador_college_deals (
    ambassador_id, college_name, contact_name, contact_role, contact_email, contact_phone, notes, status
  )
  VALUES (
    p_ambassador_id,
    trim(p_college_name),
    trim(p_contact_name),
    coalesce(nullif(trim(p_contact_role), ''), 'Training & Placement Officer'),
    nullif(trim(coalesce(p_contact_email, '')), ''),
    nullif(trim(coalesce(p_contact_phone, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    'submitted'
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('success', true, 'deal', to_jsonb(v_row));
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_submit_college_deal(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_submit_college_deal(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- 3. RPC: List college deal introductions for an authenticated ambassador
CREATE OR REPLACE FUNCTION public.ambassador_list_college_deals(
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

  SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.created_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM public.ambassador_college_deals d
  WHERE d.ambassador_id = p_ambassador_id;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.ambassador_list_college_deals(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ambassador_list_college_deals(UUID, TEXT) TO anon, authenticated;
