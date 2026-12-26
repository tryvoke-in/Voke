-- Role details for company openings: designation, department, work mode, experience range,
-- mandatory skills and expected start date. Run after 20261224000000_company_jobs.sql.
-- All columns are optional or defaulted, so existing openings keep working.
-- Idempotent. Apply in the Supabase SQL editor (do not `db push` until the migration history is repaired).

ALTER TABLE public.company_jobs
  ADD COLUMN IF NOT EXISTS designation TEXT CHECK (char_length(designation) <= 120),
  ADD COLUMN IF NOT EXISTS department TEXT CHECK (char_length(department) <= 80),
  ADD COLUMN IF NOT EXISTS work_mode TEXT CHECK (work_mode IN ('on_site', 'hybrid', 'remote')),
  ADD COLUMN IF NOT EXISTS experience_min INT CHECK (experience_min BETWEEN 0 AND 50),
  ADD COLUMN IF NOT EXISTS experience_max INT CHECK (experience_max BETWEEN 0 AND 50),
  ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(skills) = 'array' AND jsonb_array_length(skills) <= 20),
  ADD COLUMN IF NOT EXISTS start_date DATE;

ALTER TABLE public.company_jobs DROP CONSTRAINT IF EXISTS company_jobs_experience_range;
ALTER TABLE public.company_jobs ADD CONSTRAINT company_jobs_experience_range
  CHECK (experience_min IS NULL OR experience_max IS NULL OR experience_min <= experience_max);

-- Make the API pick up the new columns immediately.
NOTIFY pgrst, 'reload schema';
