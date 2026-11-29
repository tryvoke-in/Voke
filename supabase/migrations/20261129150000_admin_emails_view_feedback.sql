-- Allow all configured Voke Admin emails to view user_feedback entries
DROP POLICY IF EXISTS "Admins can view feedback" ON public.user_feedback;
CREATE POLICY "Admins can view feedback"
  ON public.user_feedback FOR SELECT
  USING (
    (auth.jwt() ->> 'email') IN (
      'sharma.priyanshu3434@gmail.com',
      'nikhilbhor201@gmail.com',
      'ompawar396@gmail.com'
    )
  );
