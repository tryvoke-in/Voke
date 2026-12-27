-- Batch limits, the shared code editor, candidate profiles and each interviewer's own scores.
ALTER TABLE public.human_interview_plans
  ADD COLUMN IF NOT EXISTS allowed_batches text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.human_interview_slots
  ADD COLUMN IF NOT EXISTS student_id uuid,
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS code_language text;
ALTER TABLE public.human_interview_notes
  ALTER COLUMN text SET DEFAULT '',
  ADD COLUMN IF NOT EXISTS scores jsonb,
  ADD COLUMN IF NOT EXISTS opinion text CHECK (opinion IN ('select', 'hold', 'reject'));
-- "My interviews" looks people up by email.
CREATE INDEX IF NOT EXISTS human_interview_slots_student_email_idx ON public.human_interview_slots (student_email);
CREATE INDEX IF NOT EXISTS human_interview_plans_interviewers_idx ON public.human_interview_plans USING gin (interviewer_emails);
