-- Several interviewers per interview, each signing in with their own email.
ALTER TABLE public.human_interview_plans
  ADD COLUMN IF NOT EXISTS interviewer_emails text[] NOT NULL DEFAULT '{}';

-- Each interviewer keeps their own private notes, so nobody overwrites anybody.
CREATE TABLE IF NOT EXISTS public.human_interview_notes (
  slot_id uuid NOT NULL REFERENCES public.human_interview_slots(id) ON DELETE CASCADE,
  author text NOT NULL,
  text text NOT NULL,
  PRIMARY KEY (slot_id, author)
);
ALTER TABLE public.human_interview_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.human_interview_notes FROM anon, authenticated;
