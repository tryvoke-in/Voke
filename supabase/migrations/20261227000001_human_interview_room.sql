-- Video room, AI notes and reports for human interviews.
ALTER TABLE public.human_interview_plans
  ADD COLUMN IF NOT EXISTS host_key uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS interviewer_email text;

ALTER TABLE public.human_interview_slots
  ADD COLUMN IF NOT EXISTS room_id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_id text,
  ADD COLUMN IF NOT EXISTS report jsonb,
  ADD COLUMN IF NOT EXISTS private_notes text,
  ADD COLUMN IF NOT EXISTS decision text CHECK (decision IN ('select', 'hold', 'reject')),
  ADD COLUMN IF NOT EXISTS released_at timestamptz;

CREATE TABLE IF NOT EXISTS public.human_interview_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES public.human_interview_slots(id) ON DELETE CASCADE,
  speaker text NOT NULL CHECK (speaker IN ('Interviewer', 'Candidate')),
  spoken_at timestamptz NOT NULL DEFAULT now(),
  text text NOT NULL
);
CREATE INDEX IF NOT EXISTS human_interview_lines_slot ON public.human_interview_lines (slot_id, spoken_at);

ALTER TABLE public.human_interview_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.human_interview_lines FROM anon, authenticated;
