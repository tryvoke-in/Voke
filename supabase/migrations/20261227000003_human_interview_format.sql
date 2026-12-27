-- Which kind of interview it is, and the score names its report uses.
ALTER TABLE public.human_interview_plans
  ADD COLUMN IF NOT EXISTS format text NOT NULL DEFAULT 'technical',
  ADD COLUMN IF NOT EXISTS criteria text[] NOT NULL DEFAULT '{}';
