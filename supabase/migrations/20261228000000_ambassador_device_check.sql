-- One row per new student who arrived through an ambassador link.
-- A repeat from the same device is flagged and not counted until an admin approves it.
CREATE TABLE IF NOT EXISTS public.ambassador_device_checks (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  referral_code text NOT NULL,
  fingerprint text NOT NULL,
  device_id text NOT NULL,
  flagged boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ambassador_device_checks_device ON public.ambassador_device_checks (referral_code, device_id);
CREATE INDEX IF NOT EXISTS ambassador_device_checks_print ON public.ambassador_device_checks (referral_code, fingerprint, created_at);
CREATE INDEX IF NOT EXISTS ambassador_device_checks_review ON public.ambassador_device_checks (created_at) WHERE flagged AND NOT approved;

ALTER TABLE public.ambassador_device_checks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage device checks" ON public.ambassador_device_checks;
CREATE POLICY "Admins manage device checks" ON public.ambassador_device_checks FOR ALL
  USING (lower(auth.jwt() ->> 'email') IN ('sharma.priyanshu3434@gmail.com','nikhilbhor201@gmail.com','ompawar396@gmail.com','srivastavsrijal@gmail.com'));

-- Same browser: always a repeat. Same fingerprint only: a repeat within one hour,
-- because identical phones and lab computers share a fingerprint.
CREATE OR REPLACE FUNCTION public.record_ambassador_device(p_code text, p_fingerprint text, p_device text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u record;
  code text := lower(left(trim(p_code), 64));
BEGIN
  SELECT id, email, created_at INTO u FROM auth.users WHERE id = auth.uid();
  IF u.id IS NULL OR u.created_at < now() - interval '7 days' OR code = ''
     OR length(p_fingerprint) <> 64 OR length(p_device) NOT BETWEEN 16 AND 64 THEN
    RETURN;
  END IF;
  INSERT INTO ambassador_device_checks (user_id, email, referral_code, fingerprint, device_id, flagged)
  VALUES (u.id, u.email, code, p_fingerprint, p_device,
    EXISTS (SELECT 1 FROM ambassador_device_checks d WHERE d.referral_code = code AND d.device_id = p_device AND d.user_id <> u.id)
    OR EXISTS (SELECT 1 FROM ambassador_device_checks d WHERE d.referral_code = code AND d.fingerprint = p_fingerprint
               AND d.created_at > now() - interval '1 hour' AND d.user_id <> u.id))
  ON CONFLICT (user_id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.record_ambassador_device(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_ambassador_device(text, text, text) TO authenticated;
