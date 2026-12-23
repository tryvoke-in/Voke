-- Demo requests sent from the B2B page (/hire).
-- Visitors can add a request but never read, change or delete one. Voke admins can.

CREATE TABLE IF NOT EXISTS public.demo_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  work_email TEXT NOT NULL CHECK (char_length(work_email) <= 200 AND work_email ~ '^[^@\s]+@[^@\s]+$'),
  company TEXT NOT NULL CHECK (char_length(company) BETWEEN 1 AND 160),
  hiring_role TEXT CHECK (char_length(hiring_role) <= 160),
  candidate_volume TEXT NOT NULL CHECK (char_length(candidate_volume) <= 40),
  notes TEXT CHECK (char_length(notes) <= 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed'))
);

ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can request a demo" ON public.demo_requests;
CREATE POLICY "Anyone can request a demo"
  ON public.demo_requests FOR INSERT
  TO anon, authenticated
  WITH CHECK (status = 'new');

DROP POLICY IF EXISTS "Admins full access to demo requests" ON public.demo_requests;
CREATE POLICY "Admins full access to demo requests"
  ON public.demo_requests FOR ALL
  TO authenticated
  USING (public.is_voke_admin())
  WITH CHECK (public.is_voke_admin());

CREATE INDEX IF NOT EXISTS demo_requests_created_at_idx ON public.demo_requests (created_at DESC);
