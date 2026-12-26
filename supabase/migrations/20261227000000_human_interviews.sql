-- Human interview booking: a college publishes time slots, students book one each.
CREATE TABLE IF NOT EXISTS public.human_interview_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id text NOT NULL,
  college_name text NOT NULL,
  role text NOT NULL,
  interviewer_name text NOT NULL,
  duration_min int NOT NULL CHECK (duration_min BETWEEN 10 AND 180),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.human_interview_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.human_interview_plans(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'free' CHECK (status IN ('free', 'requested', 'confirmed')),
  student_email text,
  student_name text,
  meeting_link text,
  CHECK ((status = 'free') = (student_email IS NULL)),
  UNIQUE (plan_id, starts_at)
);

-- One booking per student in each plan.
CREATE UNIQUE INDEX IF NOT EXISTS human_interview_one_per_student
  ON public.human_interview_slots (plan_id, student_email) WHERE student_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS human_interview_plans_college ON public.human_interview_plans (college_id);

-- No policies on purpose: only the college-portal function (service role) may touch these.
ALTER TABLE public.human_interview_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.human_interview_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.human_interview_plans, public.human_interview_slots FROM anon, authenticated;
