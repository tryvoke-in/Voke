-- Students a college lets in by email, for those without a college email or a place on the Students list.
ALTER TABLE public.human_interview_plans
  ADD COLUMN IF NOT EXISTS allowed_emails text[] NOT NULL DEFAULT '{}';
