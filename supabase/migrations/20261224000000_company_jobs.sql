-- Job openings created by companies in the Voke for Companies dashboard (/hire/workspace).
-- A company account is a normal Supabase user whose metadata has account_type = 'company'.
-- Each opening belongs to the user who created it; nobody else can read or change it.
-- Idempotent. Apply in the Supabase SQL editor (do not `db push` until the migration history is repaired).

CREATE TABLE IF NOT EXISTS public.company_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL CHECK (char_length(company_name) BETWEEN 1 AND 160),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 10000),
  location TEXT CHECK (char_length(location) <= 120),
  employment_type TEXT NOT NULL DEFAULT 'full_time'
    CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'internship')),
  headcount INT NOT NULL DEFAULT 1 CHECK (headcount BETWEEN 1 AND 1000),
  must_haves JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(must_haves) = 'array' AND jsonb_array_length(must_haves) <= 20),
  interview_questions JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(interview_questions) = 'array' AND jsonb_array_length(interview_questions) <= 30),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS company_jobs_owner_idx ON public.company_jobs (owner_id, created_at DESC);

ALTER TABLE public.company_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage their jobs" ON public.company_jobs;
CREATE POLICY "Owners manage their jobs"
  ON public.company_jobs FOR ALL
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Make the API pick up the new table immediately.
NOTIFY pgrst, 'reload schema';
