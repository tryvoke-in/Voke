-- Each part of a recording is analysed on its own as soon as it is saved, and tried again if the AI is busy.
CREATE TABLE IF NOT EXISTS public.human_interview_parts (
  path text PRIMARY KEY,
  slot_id uuid NOT NULL REFERENCES public.human_interview_slots(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'done')),
  attempts int NOT NULL DEFAULT 0,
  next_at timestamptz NOT NULL DEFAULT now(),
  away jsonb NOT NULL DEFAULT '[]',
  result jsonb,
  error text
);
CREATE INDEX IF NOT EXISTS human_interview_parts_slot_idx ON public.human_interview_parts (slot_id);
ALTER TABLE public.human_interview_parts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.human_interview_parts FROM anon, authenticated;

ALTER TABLE public.human_interview_slots
  ADD COLUMN IF NOT EXISTS merge_tries int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS merge_at timestamptz;

-- Every minute, but only when something is waiting, so reports finish with every page closed.
SELECT cron.schedule(
  'interview-reports',
  '* * * * *',
  $$
    SELECT net.http_post(
      url := 'https://qjytxvnszdfzvrlzcbzy.supabase.co/functions/v1/college-portal',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('action', 'interview_tick'),
      timeout_milliseconds := 10000
    )
    WHERE EXISTS (
      SELECT 1 FROM public.human_interview_slots s JOIN public.human_interview_plans p ON p.id = s.plan_id
      WHERE s.status = 'confirmed' AND s.consent_at IS NOT NULL AND s.starts_at > now() - interval '3 days'
        AND (s.analysis IS NULL OR s.analysis = 'running')
        AND (s.ended_at IS NOT NULL OR now() > s.starts_at + make_interval(mins => p.duration_min)
          OR EXISTS (SELECT 1 FROM public.human_interview_parts x WHERE x.slot_id = s.id AND x.status <> 'done' AND x.next_at <= now()))
    );
  $$
);
