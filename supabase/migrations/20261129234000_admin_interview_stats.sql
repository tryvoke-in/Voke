-- Allow Voke Admins to read platform-wide interview counts & scores across all interview modules
-- Matches admin emails in src/config/admin.ts

DROP POLICY IF EXISTS "Admins can view all interview_sessions" ON public.interview_sessions;
CREATE POLICY "Admins can view all interview_sessions"
  ON public.interview_sessions FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all video_interview_sessions" ON public.video_interview_sessions;
CREATE POLICY "Admins can view all video_interview_sessions"
  ON public.video_interview_sessions FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all peer_interview_sessions" ON public.peer_interview_sessions;
CREATE POLICY "Admins can view all peer_interview_sessions"
  ON public.peer_interview_sessions FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all elite_prep_progress" ON public.elite_prep_progress;
CREATE POLICY "Admins can view all elite_prep_progress"
  ON public.elite_prep_progress FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );

-- Persistent daily incremental rollup cache so Admin Dashboard never recounts full DB history on every load
CREATE TABLE IF NOT EXISTS public.platform_interview_stats (
  id TEXT PRIMARY KEY DEFAULT 'global',
  total_interviews INTEGER NOT NULL DEFAULT 0,
  baseline_count INTEGER NOT NULL DEFAULT 0,
  locked_before_date DATE NOT NULL,
  first_interview_at TIMESTAMPTZ,
  daily_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  module_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  avg_ai_score NUMERIC,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.platform_interview_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view platform_interview_stats" ON public.platform_interview_stats;
CREATE POLICY "Admins can view platform_interview_stats"
  ON public.platform_interview_stats FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can upsert platform_interview_stats" ON public.platform_interview_stats;
CREATE POLICY "Admins can upsert platform_interview_stats"
  ON public.platform_interview_stats FOR ALL
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  )
  WITH CHECK (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );
