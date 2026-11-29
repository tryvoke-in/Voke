-- Allow all Admin emails (matching src/config/admin.ts) to read user_activities
DROP POLICY IF EXISTS "Admins can view activities" ON public.user_activities;
CREATE POLICY "Admins can view activities"
  ON public.user_activities FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    ) OR
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );
