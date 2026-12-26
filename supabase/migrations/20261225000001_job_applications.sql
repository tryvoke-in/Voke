-- Public apply links and applications for company openings.
-- Candidates never touch these tables directly: the job-apply edge function (service role) reads open
-- jobs and writes applications. A company can read, and set the status of, applications to its own jobs.
-- Resumes go in their own PRIVATE bucket, at <job id>/<file>. Run after 20261225000000.
-- Idempotent. Apply in the Supabase SQL editor (do not `db push` until the migration history is repaired).

-- Random part of the public link, /jobs/<title>-<public_id>. Stays the same when the title changes.
ALTER TABLE public.company_jobs
  ADD COLUMN IF NOT EXISTS public_id TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
CREATE UNIQUE INDEX IF NOT EXISTS company_jobs_public_id_idx ON public.company_jobs (public_id);

CREATE TABLE IF NOT EXISTS public.job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.company_jobs(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  phone TEXT NOT NULL CHECK (char_length(phone) BETWEEN 7 AND 24),
  resume_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'shortlisted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, email)
);

CREATE INDEX IF NOT EXISTS job_applications_job_idx ON public.job_applications (job_id, created_at DESC);

ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_applications FROM anon, authenticated;
GRANT SELECT ON public.job_applications TO authenticated;
GRANT UPDATE (status) ON public.job_applications TO authenticated;
GRANT ALL ON public.job_applications TO service_role;

DROP POLICY IF EXISTS "Owners read applications" ON public.job_applications;
CREATE POLICY "Owners read applications" ON public.job_applications FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_jobs j WHERE j.id = job_id AND j.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owners update applications" ON public.job_applications;
CREATE POLICY "Owners update applications" ON public.job_applications FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_jobs j WHERE j.id = job_id AND j.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_jobs j WHERE j.id = job_id AND j.owner_id = auth.uid()));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('job-applications', 'job-applications', false, 5242880,
  ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Owners read applicant resumes" ON storage.objects;
CREATE POLICY "Owners read applicant resumes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'job-applications' AND EXISTS (
    SELECT 1 FROM public.company_jobs j WHERE j.id::text = split_part(objects.name, '/', 1) AND j.owner_id = auth.uid()));

-- Lets a company clear the resumes when it deletes an opening.
DROP POLICY IF EXISTS "Owners delete applicant resumes" ON storage.objects;
CREATE POLICY "Owners delete applicant resumes" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'job-applications' AND EXISTS (
    SELECT 1 FROM public.company_jobs j WHERE j.id::text = split_part(objects.name, '/', 1) AND j.owner_id = auth.uid()));

NOTIFY pgrst, 'reload schema';
