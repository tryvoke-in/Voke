-- What Google Jobs and job boards require for every listing: a country, and the date it was first published.
-- Run after 20261225000001_job_applications.sql.
-- Idempotent. Apply in the Supabase SQL editor (do not `db push` until the migration history is repaired).

ALTER TABLE public.company_jobs
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'IN' CHECK (country ~ '^[A-Z]{2}$'),
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE public.company_jobs SET published_at = created_at WHERE status = 'open' AND published_at IS NULL;

-- Set once, the first time an opening goes live. Reopening keeps it: boards want the original date.
CREATE OR REPLACE FUNCTION public.set_company_job_published_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.published_at := CASE WHEN TG_OP = 'UPDATE' THEN OLD.published_at END;
  IF NEW.published_at IS NULL AND NEW.status = 'open' THEN NEW.published_at := now(); END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS company_jobs_published_at ON public.company_jobs;
CREATE TRIGGER company_jobs_published_at BEFORE INSERT OR UPDATE ON public.company_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_company_job_published_at();

CREATE INDEX IF NOT EXISTS company_jobs_open_idx ON public.company_jobs (published_at DESC) WHERE status = 'open';

NOTIFY pgrst, 'reload schema';
