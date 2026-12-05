-- Grant full Voke Admin RLS access to srivastavsrijal@gmail.com
-- Keep aligned with src/config/admin.ts (ADMIN_EMAILS)

DROP POLICY IF EXISTS "Enable read access for admin users" ON public.profiles;
CREATE POLICY "Enable read access for admin users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view feedback" ON public.user_feedback;
CREATE POLICY "Admins can view feedback"
  ON public.user_feedback FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view activities" ON public.user_activities;
CREATE POLICY "Admins can view activities"
  ON public.user_activities FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can view all interview_sessions" ON public.interview_sessions;
CREATE POLICY "Admins can view all interview_sessions"
  ON public.interview_sessions FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all video_interview_sessions" ON public.video_interview_sessions;
CREATE POLICY "Admins can view all video_interview_sessions"
  ON public.video_interview_sessions FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all peer_interview_sessions" ON public.peer_interview_sessions;
CREATE POLICY "Admins can view all peer_interview_sessions"
  ON public.peer_interview_sessions FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view all elite_prep_progress" ON public.elite_prep_progress;
CREATE POLICY "Admins can view all elite_prep_progress"
  ON public.elite_prep_progress FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view platform_interview_stats" ON public.platform_interview_stats;
CREATE POLICY "Admins can view platform_interview_stats"
  ON public.platform_interview_stats FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can upsert platform_interview_stats" ON public.platform_interview_stats;
CREATE POLICY "Admins can upsert platform_interview_stats"
  ON public.platform_interview_stats FOR ALL
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  )
  WITH CHECK (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can view waitlist" ON public.waitlist;
CREATE POLICY "Admins can view waitlist"
  ON public.waitlist FOR SELECT
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can insert monitored_locations" ON public.monitored_locations;
CREATE POLICY "Admins can insert monitored_locations"
  ON public.monitored_locations FOR INSERT
  WITH CHECK (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can update monitored_locations" ON public.monitored_locations;
CREATE POLICY "Admins can update monitored_locations"
  ON public.monitored_locations FOR UPDATE
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can delete monitored_locations" ON public.monitored_locations;
CREATE POLICY "Admins can delete monitored_locations"
  ON public.monitored_locations FOR DELETE
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admins can do everything" ON public.blogs;
CREATE POLICY "Admins can do everything"
  ON public.blogs FOR ALL
  USING (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  )
  WITH CHECK (
    lower(auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com',
      'srivastavsrijal@gmail.com'
    )
  );
