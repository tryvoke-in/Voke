-- Team hiring for Voke for Companies: shared workspace, pipeline, notes, interview rounds, scorecards, offers.
-- Run after 20261226000000_company_jobs_listing.sql, and before deploying job-apply and hire-assist.
-- Idempotent. Apply in the Supabase SQL editor (do not `db push` until the migration history is repaired).
--
-- Roles: admin (everything, manages the team), recruiter (jobs, candidates, rounds, offers),
-- hiring_manager (reads all jobs, moves candidates, approves offers sent to them),
-- interviewer (only candidates they interview; never sees offers).
-- New tables have no policies on purpose: they are reached only through the hire_* functions below.

BEGIN;

-- ───────────── Company and team ─────────────
-- Not `companies`: that table already exists and holds the interview-prep company list.
CREATE TABLE IF NOT EXISTS public.hire_companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.company_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.hire_companies(id) ON DELETE CASCADE,
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE, -- empty until the invite is accepted
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 254),
  role TEXT NOT NULL CHECK (role IN ('admin', 'recruiter', 'hiring_manager', 'interviewer')),
  invite_token UUID UNIQUE DEFAULT gen_random_uuid(),
  ref_code TEXT NOT NULL UNIQUE DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, email)
);
CREATE INDEX IF NOT EXISTS company_members_company_idx ON public.company_members (company_id);

CREATE OR REPLACE FUNCTION public.hire_new_company(p_user UUID, p_name TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id UUID; v_user auth.users; v_name TEXT := left(coalesce(nullif(btrim(p_name), ''), 'My company'), 160);
BEGIN
  SELECT * INTO v_user FROM auth.users WHERE id = p_user;
  INSERT INTO public.hire_companies (name, slug) VALUES (v_name,
    left(coalesce(nullif(btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'company'), 50)
      || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)) RETURNING id INTO v_id;
  INSERT INTO public.company_members (company_id, user_id, email, name, role, invite_token)
  VALUES (v_id, p_user, lower(coalesce(v_user.email, p_user::text)),
    left(coalesce(nullif(btrim(v_user.raw_user_meta_data->>'full_name'), ''), v_user.email, 'Admin'), 254), 'admin', NULL);
  RETURN v_id;
END $$;

-- Existing company accounts each become a workspace with one admin.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT u.id, coalesce(
      (SELECT j.company_name FROM public.company_jobs j WHERE j.owner_id = u.id ORDER BY j.created_at DESC LIMIT 1),
      u.raw_user_meta_data->>'company_name') AS name
    FROM auth.users u
    WHERE (u.raw_user_meta_data->>'account_type' = 'company' OR EXISTS (SELECT 1 FROM public.company_jobs j WHERE j.owner_id = u.id))
      AND NOT EXISTS (SELECT 1 FROM public.company_members m WHERE m.user_id = u.id)
  LOOP PERFORM public.hire_new_company(r.id, r.name); END LOOP;
END $$;

/** The caller's own membership, or no row. */
CREATE OR REPLACE FUNCTION public.hire_me() RETURNS public.company_members
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.* FROM public.company_members m WHERE m.user_id = auth.uid()
$$;
CREATE OR REPLACE FUNCTION public.hire_company_id() RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT company_id FROM public.company_members WHERE user_id = auth.uid() $$;
CREATE OR REPLACE FUNCTION public.hire_role() RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT role FROM public.company_members WHERE user_id = auth.uid() $$;

-- ───────────── Jobs and applications belong to the company ─────────────
ALTER TABLE public.company_jobs ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.hire_companies(id) ON DELETE CASCADE;
UPDATE public.company_jobs j SET company_id = m.company_id FROM public.company_members m WHERE m.user_id = j.owner_id AND j.company_id IS NULL;
ALTER TABLE public.company_jobs
  ALTER COLUMN company_id SET DEFAULT public.hire_company_id(),
  ALTER COLUMN company_id SET NOT NULL,
  ALTER COLUMN owner_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS ai_screening BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS screening_guide TEXT NOT NULL DEFAULT '' CHECK (char_length(screening_guide) <= 2000);
-- One person leaving must not delete the team's openings.
ALTER TABLE public.company_jobs DROP CONSTRAINT IF EXISTS company_jobs_owner_id_fkey;
ALTER TABLE public.company_jobs ADD CONSTRAINT company_jobs_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS company_jobs_company_idx ON public.company_jobs (company_id, created_at DESC);

ALTER TABLE public.job_applications
  ADD COLUMN IF NOT EXISTS source TEXT CHECK (char_length(source) <= 40),
  ADD COLUMN IF NOT EXISTS referrer_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ai_score INT CHECK (ai_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS ai_report JSONB,
  ADD COLUMN IF NOT EXISTS ai_screened_at TIMESTAMPTZ;
ALTER TABLE public.job_applications DROP CONSTRAINT IF EXISTS job_applications_status_check;
ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_status_check
  CHECK (status IN ('new', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'));

CREATE TABLE IF NOT EXISTS public.application_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id UUID NOT NULL REFERENCES public.job_applications(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL, -- 'offer' events are hidden from interviewers
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_events_app_idx ON public.application_events (application_id, id DESC);

CREATE TABLE IF NOT EXISTS public.application_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.job_applications(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  mentions UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_notes_app_idx ON public.application_notes (application_id, created_at);
CREATE INDEX IF NOT EXISTS application_notes_mentions_idx ON public.application_notes USING gin (mentions);

CREATE TABLE IF NOT EXISTS public.interview_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.job_applications(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  duration_min INT NOT NULL CHECK (duration_min BETWEEN 10 AND 240),
  slots TIMESTAMPTZ[] NOT NULL CHECK (cardinality(slots) BETWEEN 1 AND 12),
  starts_at TIMESTAMPTZ,                     -- set when the candidate picks a slot
  meeting_link TEXT CHECK (char_length(meeting_link) <= 500 AND meeting_link ~ '^https://'),
  criteria TEXT[] NOT NULL CHECK (cardinality(criteria) BETWEEN 1 AND 8),
  cancelled BOOLEAN NOT NULL DEFAULT false,
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interview_rounds_app_idx ON public.interview_rounds (application_id, created_at);

-- One row per interviewer; the scorecard columns are filled in once they submit.
CREATE TABLE IF NOT EXISTS public.round_interviewers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES public.interview_rounds(id) ON DELETE CASCADE,
  member_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  verdict TEXT CHECK (verdict IN ('strong_yes', 'yes', 'no', 'strong_no')),
  ratings JSONB,
  feedback TEXT CHECK (char_length(feedback) <= 4000),
  submitted_at TIMESTAMPTZ,
  UNIQUE (round_id, member_id)
);
CREATE INDEX IF NOT EXISTS round_interviewers_member_idx ON public.round_interviewers (member_id);

-- Every revision is a new row, so it's always clear which version was signed.
CREATE TABLE IF NOT EXISTS public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.job_applications(id) ON DELETE CASCADE,
  version INT NOT NULL,
  annual_ctc NUMERIC(14, 2) NOT NULL CHECK (annual_ctc > 0),
  joining_date DATE NOT NULL,
  letter TEXT NOT NULL CHECK (char_length(letter) BETWEEN 20 AND 20000),
  approver_id UUID REFERENCES public.company_members(id) ON DELETE SET NULL,
  approver TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'returned', 'sent', 'accepted', 'declined', 'replaced')),
  comment TEXT CHECK (char_length(comment) <= 1000),
  signed_name TEXT CHECK (char_length(signed_name) <= 120),
  answered_at TIMESTAMPTZ,
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (application_id, version)
);

DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['hire_companies','company_members','application_events','application_notes','interview_rounds','round_interviewers','offers'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ───────────── Who can see what ─────────────
CREATE OR REPLACE FUNCTION public.hire_can_see(p_app UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.job_applications a
    JOIN public.company_jobs j ON j.id = a.job_id
    JOIN public.company_members m ON m.company_id = j.company_id AND m.user_id = auth.uid()
    WHERE a.id = p_app AND (m.role <> 'interviewer' OR EXISTS (
      SELECT 1 FROM public.interview_rounds r JOIN public.round_interviewers i ON i.round_id = r.id
      WHERE r.application_id = a.id AND i.member_id = m.id AND NOT r.cancelled)))
$$;
CREATE OR REPLACE FUNCTION public.hire_can_see_job(p_job UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_jobs j JOIN public.company_members m ON m.company_id = j.company_id AND m.user_id = auth.uid()
    WHERE j.id = p_job AND (m.role <> 'interviewer' OR EXISTS (
      SELECT 1 FROM public.job_applications a JOIN public.interview_rounds r ON r.application_id = a.id
      JOIN public.round_interviewers i ON i.round_id = r.id
      WHERE a.job_id = j.id AND i.member_id = m.id AND NOT r.cancelled)))
$$;

DROP POLICY IF EXISTS "Owners manage their jobs" ON public.company_jobs;
DROP POLICY IF EXISTS "Team reads jobs" ON public.company_jobs;
DROP POLICY IF EXISTS "Recruiters add jobs" ON public.company_jobs;
DROP POLICY IF EXISTS "Recruiters change jobs" ON public.company_jobs;
DROP POLICY IF EXISTS "Recruiters delete jobs" ON public.company_jobs;
-- The company check comes first so a new row can be returned to the person who just added it.
CREATE POLICY "Team reads jobs" ON public.company_jobs FOR SELECT TO authenticated
  USING (company_id = (SELECT public.hire_company_id()) AND ((SELECT public.hire_role()) <> 'interviewer' OR public.hire_can_see_job(id)));
CREATE POLICY "Recruiters add jobs" ON public.company_jobs FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.hire_company_id()) AND owner_id = auth.uid() AND (SELECT public.hire_role()) IN ('admin', 'recruiter'));
CREATE POLICY "Recruiters change jobs" ON public.company_jobs FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.hire_company_id()) AND (SELECT public.hire_role()) IN ('admin', 'recruiter'))
  WITH CHECK (company_id = (SELECT public.hire_company_id()));
CREATE POLICY "Recruiters delete jobs" ON public.company_jobs FOR DELETE TO authenticated
  USING (company_id = (SELECT public.hire_company_id()) AND (SELECT public.hire_role()) IN ('admin', 'recruiter'));

DROP POLICY IF EXISTS "Owners read applications" ON public.job_applications;
DROP POLICY IF EXISTS "Owners update applications" ON public.job_applications;
DROP POLICY IF EXISTS "Team reads applications" ON public.job_applications;
DROP POLICY IF EXISTS "Team moves applications" ON public.job_applications;
CREATE POLICY "Team reads applications" ON public.job_applications FOR SELECT TO authenticated USING (public.hire_can_see(id));
CREATE POLICY "Team moves applications" ON public.job_applications FOR UPDATE TO authenticated
  USING ((SELECT public.hire_role()) <> 'interviewer' AND public.hire_can_see(id))
  WITH CHECK ((SELECT public.hire_role()) <> 'interviewer' AND public.hire_can_see(id));

CREATE OR REPLACE FUNCTION public.hire_can_read_resume(p_path TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.job_applications a WHERE a.resume_path = p_path AND public.hire_can_see(a.id))
$$;
CREATE INDEX IF NOT EXISTS job_applications_resume_idx ON public.job_applications (resume_path);
DROP POLICY IF EXISTS "Owners read applicant resumes" ON storage.objects;
DROP POLICY IF EXISTS "Owners delete applicant resumes" ON storage.objects;
DROP POLICY IF EXISTS "Team reads applicant resumes" ON storage.objects;
DROP POLICY IF EXISTS "Recruiters delete applicant resumes" ON storage.objects;
CREATE POLICY "Team reads applicant resumes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'job-applications' AND public.hire_can_read_resume(name));
CREATE POLICY "Recruiters delete applicant resumes" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'job-applications' AND (SELECT public.hire_role()) IN ('admin', 'recruiter') AND public.hire_can_read_resume(name));

-- ───────────── History, written by the database so nothing is missed ─────────────
CREATE OR REPLACE FUNCTION public.hire_log(p_app UUID, p_kind TEXT, p_detail TEXT, p_actor TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.application_events (application_id, actor, kind, detail)
  VALUES (p_app, coalesce(p_actor, (SELECT name FROM public.company_members WHERE user_id = auth.uid()), 'Voke'), p_kind, p_detail)
$$;

CREATE OR REPLACE FUNCTION public.hire_application_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.hire_log(NEW.id, 'applied', 'applied' || CASE
      WHEN NEW.referrer_id IS NOT NULL THEN ', referred by ' || (SELECT name FROM public.company_members WHERE id = NEW.referrer_id)
      WHEN NEW.source IS NOT NULL THEN ' from ' || NEW.source ELSE '' END, NEW.name);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.hire_log(NEW.id, 'stage', 'moved from ' || OLD.status || ' to ' || NEW.status);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS job_applications_history ON public.job_applications;
CREATE TRIGGER job_applications_history AFTER INSERT OR UPDATE OF status ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.hire_application_changed();

/** 'ref-<code>' in a link credits the colleague who shared it, if they work at this company. */
CREATE OR REPLACE FUNCTION public.hire_application_source() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.source LIKE 'ref-%' THEN
    SELECT m.id INTO NEW.referrer_id FROM public.company_members m JOIN public.company_jobs j ON j.company_id = m.company_id
    WHERE j.id = NEW.job_id AND m.ref_code = substr(NEW.source, 5);
    NEW.source := CASE WHEN NEW.referrer_id IS NULL THEN NULL ELSE 'referral' END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS job_applications_source ON public.job_applications;
CREATE TRIGGER job_applications_source BEFORE INSERT ON public.job_applications FOR EACH ROW EXECUTE FUNCTION public.hire_application_source();

/** Keeps every workspace with an admin; the last person leaving removes the workspace and its data. */
CREATE OR REPLACE FUNCTION public.hire_member_left() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.hire_companies WHERE id = OLD.company_id) THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = OLD.company_id AND user_id IS NOT NULL) THEN
    DELETE FROM public.hire_companies WHERE id = OLD.company_id;
  ELSIF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = OLD.company_id AND user_id IS NOT NULL AND role = 'admin') THEN
    UPDATE public.company_members SET role = 'admin' WHERE id = (
      SELECT id FROM public.company_members WHERE company_id = OLD.company_id AND user_id IS NOT NULL ORDER BY created_at LIMIT 1);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS company_members_left ON public.company_members;
CREATE TRIGGER company_members_left AFTER DELETE ON public.company_members FOR EACH ROW EXECUTE FUNCTION public.hire_member_left();

-- ───────────── Checks used by the functions below ─────────────
/** The caller, if they hold one of these roles. Raises otherwise. */
CREATE OR REPLACE FUNCTION public.hire_require(VARIADIC p_roles TEXT[]) RETURNS public.company_members
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members;
BEGIN
  SELECT * INTO v FROM public.company_members WHERE user_id = auth.uid();
  IF v.id IS NULL OR NOT v.role = ANY (p_roles) THEN RAISE EXCEPTION 'Your role doesn''t allow this. Ask an admin on your team.'; END IF;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION public.hire_require_app(p_app UUID) RETURNS VOID
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN IF NOT public.hire_can_see(p_app) THEN RAISE EXCEPTION 'Candidate not found.'; END IF; END $$;

-- ───────────── Workspace ─────────────
CREATE OR REPLACE FUNCTION public.hire_workspace(p_name TEXT DEFAULT NULL) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  SELECT * INTO v FROM public.company_members WHERE user_id = auth.uid();
  IF v.id IS NULL THEN
    IF nullif(btrim(p_name), '') IS NULL THEN RETURN NULL; END IF;
    BEGIN PERFORM public.hire_new_company(auth.uid(), p_name);
    EXCEPTION WHEN unique_violation THEN NULL; -- opened in two tabs at once
    END;
    SELECT * INTO v FROM public.company_members WHERE user_id = auth.uid();
  END IF;
  RETURN jsonb_build_object(
    'me', jsonb_build_object('id', v.id, 'name', v.name, 'role', v.role, 'ref_code', v.ref_code),
    'company', (SELECT jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug) FROM public.hire_companies c WHERE c.id = v.company_id),
    'team', (SELECT jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'email', m.email, 'role', m.role, 'joined', m.user_id IS NOT NULL,
        'invite_token', CASE WHEN v.role = 'admin' AND m.user_id IS NULL THEN m.invite_token END) ORDER BY m.created_at)
      FROM public.company_members m WHERE m.company_id = v.company_id));
END $$;

CREATE OR REPLACE FUNCTION public.hire_update_settings(p_company TEXT, p_name TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter', 'hiring_manager', 'interviewer');
BEGIN
  IF nullif(btrim(p_name), '') IS NOT NULL THEN UPDATE public.company_members SET name = btrim(p_name) WHERE id = v.id; END IF;
  IF v.role = 'admin' AND nullif(btrim(p_company), '') IS NOT NULL THEN UPDATE public.hire_companies SET name = btrim(p_company) WHERE id = v.company_id; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.hire_invite(p_email TEXT, p_name TEXT, p_role TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin'); v_id UUID; v_email TEXT := lower(btrim(p_email));
BEGIN
  IF v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN RAISE EXCEPTION 'Enter a valid email address.'; END IF;
  IF (SELECT count(*) FROM public.company_members WHERE company_id = v.company_id) >= 200 THEN RAISE EXCEPTION 'Your team is full. Remove someone first.'; END IF;
  INSERT INTO public.company_members (company_id, email, name, role)
  VALUES (v.company_id, v_email, coalesce(nullif(btrim(p_name), ''), split_part(v_email, '@', 1)), p_role) RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'That person is already on your team.';
END $$;

CREATE OR REPLACE FUNCTION public.hire_set_role(p_member UUID, p_role TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin');
BEGIN
  IF p_member = v.id THEN RAISE EXCEPTION 'You can''t change your own role. Ask another admin.'; END IF;
  UPDATE public.company_members SET role = p_role WHERE id = p_member AND company_id = v.company_id;
END $$;

CREATE OR REPLACE FUNCTION public.hire_remove_member(p_member UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin');
BEGIN
  IF p_member = v.id THEN RAISE EXCEPTION 'You can''t remove yourself. Ask another admin.'; END IF;
  DELETE FROM public.company_members WHERE id = p_member AND company_id = v.company_id;
END $$;

/** What the invite page shows. The token is the secret. */
CREATE OR REPLACE FUNCTION public.hire_invite_info(p_token UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('company', c.name, 'email', m.email, 'role', m.role)
  FROM public.company_members m JOIN public.hire_companies c ON c.id = m.company_id WHERE m.invite_token = p_token AND m.user_id IS NULL
$$;

/** Needs both the secret link and an account with the invited email. */
CREATE OR REPLACE FUNCTION public.hire_join(p_token UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members; v_old public.company_members; v_user auth.users;
BEGIN
  SELECT * INTO v_user FROM auth.users WHERE id = auth.uid();
  IF v_user.id IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  SELECT * INTO v FROM public.company_members WHERE invite_token = p_token AND user_id IS NULL FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'This invite has been used or withdrawn.'; END IF;
  IF v.email <> lower(v_user.email) THEN RAISE EXCEPTION 'This invite is for %. Sign in with that email.', v.email; END IF;
  SELECT * INTO v_old FROM public.company_members WHERE user_id = v_user.id;
  IF v_old.id IS NOT NULL THEN
    -- Signing up makes an empty workspace; that one can go. A workspace in use can't.
    IF EXISTS (SELECT 1 FROM public.company_jobs WHERE company_id = v_old.company_id)
      OR (SELECT count(*) FROM public.company_members WHERE company_id = v_old.company_id) > 1 THEN
      RAISE EXCEPTION 'This account already belongs to another company on Voke.';
    END IF;
    DELETE FROM public.hire_companies WHERE id = v_old.company_id;
  END IF;
  UPDATE public.company_members SET user_id = v_user.id, invite_token = NULL,
    name = coalesce(nullif(btrim(v_user.raw_user_meta_data->>'full_name'), ''), name) WHERE id = v.id;
END $$;

-- ───────────── Home: what is waiting for me ─────────────
CREATE OR REPLACE FUNCTION public.hire_home() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter', 'hiring_manager', 'interviewer');
BEGIN
  RETURN jsonb_build_object(
    'approvals', coalesce((SELECT jsonb_agg(jsonb_build_object('application_id', a.id, 'candidate', a.name, 'job', j.title, 'ctc', o.annual_ctc) ORDER BY o.created_at)
      FROM public.offers o JOIN public.job_applications a ON a.id = o.application_id JOIN public.company_jobs j ON j.id = a.job_id
      WHERE o.status = 'pending' AND o.approver_id = v.id AND v.role <> 'interviewer'), '[]'),
    'interviews', coalesce((SELECT jsonb_agg(jsonb_build_object('application_id', a.id, 'candidate', a.name, 'job', j.title, 'round', r.name,
        'starts_at', r.starts_at, 'duration_min', r.duration_min, 'meeting_link', r.meeting_link) ORDER BY r.starts_at)
      FROM public.round_interviewers i JOIN public.interview_rounds r ON r.id = i.round_id
      JOIN public.job_applications a ON a.id = r.application_id JOIN public.company_jobs j ON j.id = a.job_id
      WHERE i.member_id = v.id AND i.submitted_at IS NULL AND NOT r.cancelled AND r.starts_at IS NOT NULL), '[]'),
    'mentions', coalesce((SELECT jsonb_agg(x) FROM (
      SELECT a.id AS application_id, a.name AS candidate, j.title AS job, n.author, n.body, n.created_at
      FROM public.application_notes n JOIN public.job_applications a ON a.id = n.application_id JOIN public.company_jobs j ON j.id = a.job_id
      WHERE v.id = ANY (n.mentions) AND n.created_at > now() - interval '14 days' AND public.hire_can_see(a.id)
      ORDER BY n.created_at DESC LIMIT 20) x), '[]'),
    'funnel', CASE WHEN v.role = 'interviewer' THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(x) FROM (
      SELECT j.id AS job_id, j.title, count(a.id) AS total,
        count(a.id) FILTER (WHERE a.status = 'new') AS "new", count(a.id) FILTER (WHERE a.status = 'shortlisted') AS shortlisted,
        count(a.id) FILTER (WHERE a.status = 'interview') AS interview, count(a.id) FILTER (WHERE a.status = 'offer') AS offer,
        count(a.id) FILTER (WHERE a.status = 'hired') AS hired
      FROM public.company_jobs j LEFT JOIN public.job_applications a ON a.job_id = j.id
      WHERE j.company_id = v.company_id AND j.status = 'open' GROUP BY j.id ORDER BY j.created_at DESC) x), '[]') END,
    'sources', CASE WHEN v.role = 'interviewer' THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(x) FROM (
      SELECT CASE WHEN a.referrer_id IS NOT NULL THEN 'Referred by ' || m.name ELSE coalesce(a.source, 'direct') END AS source,
        count(*) AS total, count(*) FILTER (WHERE a.status = 'hired') AS hired
      FROM public.job_applications a JOIN public.company_jobs j ON j.id = a.job_id LEFT JOIN public.company_members m ON m.id = a.referrer_id
      WHERE j.company_id = v.company_id GROUP BY 1 ORDER BY 2 DESC LIMIT 12) x), '[]') END);
END $$;

-- ───────────── One candidate, everything on one page ─────────────
CREATE OR REPLACE FUNCTION public.hire_candidate(p_app UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter', 'hiring_manager', 'interviewer');
BEGIN
  PERFORM public.hire_require_app(p_app);
  RETURN (SELECT jsonb_build_object(
    'application', to_jsonb(a) || jsonb_build_object('referrer', (SELECT name FROM public.company_members WHERE id = a.referrer_id)),
    'job', jsonb_build_object('id', j.id, 'title', j.title, 'company_name', j.company_name),
    'notes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', n.id, 'author', n.author, 'body', n.body, 'created_at', n.created_at, 'mine', n.author_id = v.id) ORDER BY n.created_at)
      FROM public.application_notes n WHERE n.application_id = a.id), '[]'),
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'actor', e.actor, 'kind', e.kind, 'detail', e.detail, 'created_at', e.created_at) ORDER BY e.id DESC)
      FROM public.application_events e WHERE e.application_id = a.id AND (v.role <> 'interviewer' OR e.kind <> 'offer')), '[]'),
    'rounds', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'duration_min', r.duration_min, 'slots', r.slots,
        'starts_at', r.starts_at, 'meeting_link', r.meeting_link, 'criteria', r.criteria,
        'token', CASE WHEN v.role IN ('admin', 'recruiter') THEN r.token END,
        'panel', (SELECT jsonb_agg(CASE
            -- Interviewers give their own verdict before they see anyone else's.
            WHEN v.role IN ('admin', 'recruiter') OR i.member_id = v.id OR mine.waiting IS NOT TRUE THEN
              jsonb_build_object('member_id', i.member_id, 'name', i.name, 'submitted', i.submitted_at IS NOT NULL, 'verdict', i.verdict, 'ratings', i.ratings, 'feedback', i.feedback)
            ELSE jsonb_build_object('member_id', i.member_id, 'name', i.name, 'submitted', i.submitted_at IS NOT NULL, 'hidden', true) END ORDER BY i.name)
          FROM public.round_interviewers i WHERE i.round_id = r.id)) ORDER BY r.created_at)
      FROM public.interview_rounds r
      LEFT JOIN LATERAL (SELECT i.submitted_at IS NULL AS waiting FROM public.round_interviewers i WHERE i.round_id = r.id AND i.member_id = v.id) mine ON true
      WHERE r.application_id = a.id AND NOT r.cancelled), '[]'),
    'offers', CASE WHEN v.role = 'interviewer' THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(
        (to_jsonb(o) - 'token') || jsonb_build_object('token', CASE WHEN v.role IN ('admin', 'recruiter') AND o.status = 'sent' THEN o.token END) ORDER BY o.version DESC)
      FROM public.offers o WHERE o.application_id = a.id), '[]') END)
  FROM public.job_applications a JOIN public.company_jobs j ON j.id = a.job_id WHERE a.id = p_app);
END $$;

CREATE OR REPLACE FUNCTION public.hire_add_note(p_app UUID, p_body TEXT, p_mentions UUID[] DEFAULT '{}') RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter', 'hiring_manager', 'interviewer');
BEGIN
  PERFORM public.hire_require_app(p_app);
  INSERT INTO public.application_notes (application_id, author_id, author, body, mentions)
  VALUES (p_app, v.id, v.name, btrim(p_body), ARRAY(SELECT id FROM public.company_members WHERE company_id = v.company_id AND id = ANY (p_mentions)));
END $$;

CREATE OR REPLACE FUNCTION public.hire_delete_note(p_note UUID) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.application_notes WHERE id = p_note AND author_id = (SELECT id FROM public.company_members WHERE user_id = auth.uid())
$$;

-- ───────────── Interview rounds and scorecards ─────────────
CREATE OR REPLACE FUNCTION public.hire_add_round(p_app UUID, p_name TEXT, p_duration INT, p_slots TIMESTAMPTZ[], p_interviewers UUID[], p_criteria TEXT[], p_link TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter'); v_id UUID; v_n INT;
BEGIN
  PERFORM public.hire_require_app(p_app);
  IF EXISTS (SELECT 1 FROM unnest(p_slots) s WHERE s < now()) THEN RAISE EXCEPTION 'Pick times in the future.'; END IF;
  INSERT INTO public.interview_rounds (application_id, name, duration_min, slots, criteria, meeting_link)
  VALUES (p_app, btrim(p_name), p_duration, ARRAY(SELECT DISTINCT s FROM unnest(p_slots) s ORDER BY s), p_criteria, nullif(btrim(p_link), '')) RETURNING id INTO v_id;
  INSERT INTO public.round_interviewers (round_id, member_id, name)
  SELECT v_id, id, name FROM public.company_members WHERE company_id = v.company_id AND id = ANY (p_interviewers);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'Choose at least one interviewer.'; END IF;
  PERFORM public.hire_log(p_app, 'round', 'set up ' || btrim(p_name));
  UPDATE public.job_applications SET status = 'interview' WHERE id = p_app AND status IN ('new', 'shortlisted');
  RETURN v_id;
END $$;

/** New times: the candidate chooses again with the same link. */
CREATE OR REPLACE FUNCTION public.hire_reschedule_round(p_round UUID, p_slots TIMESTAMPTZ[]) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.interview_rounds;
BEGIN
  PERFORM public.hire_require('admin', 'recruiter');
  SELECT * INTO r FROM public.interview_rounds WHERE id = p_round;
  PERFORM public.hire_require_app(r.application_id);
  IF EXISTS (SELECT 1 FROM unnest(p_slots) s WHERE s < now()) THEN RAISE EXCEPTION 'Pick times in the future.'; END IF;
  UPDATE public.interview_rounds SET slots = ARRAY(SELECT DISTINCT s FROM unnest(p_slots) s ORDER BY s), starts_at = NULL WHERE id = p_round;
  PERFORM public.hire_log(r.application_id, 'round', 'offered new times for ' || r.name);
END $$;

CREATE OR REPLACE FUNCTION public.hire_cancel_round(p_round UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.interview_rounds;
BEGIN
  PERFORM public.hire_require('admin', 'recruiter');
  SELECT * INTO r FROM public.interview_rounds WHERE id = p_round;
  PERFORM public.hire_require_app(r.application_id);
  UPDATE public.interview_rounds SET cancelled = true WHERE id = p_round;
  PERFORM public.hire_log(r.application_id, 'round', 'cancelled ' || r.name);
END $$;

CREATE OR REPLACE FUNCTION public.hire_submit_scorecard(p_round UUID, p_verdict TEXT, p_ratings JSONB, p_feedback TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter', 'hiring_manager', 'interviewer'); r public.interview_rounds; c TEXT;
BEGIN
  SELECT * INTO r FROM public.interview_rounds WHERE id = p_round AND NOT cancelled;
  IF NOT EXISTS (SELECT 1 FROM public.round_interviewers WHERE round_id = r.id AND member_id = v.id) THEN RAISE EXCEPTION 'You''re not on this interview.'; END IF;
  FOREACH c IN ARRAY r.criteria LOOP
    IF coalesce(p_ratings->>c, '') !~ '^[1-5]$' THEN RAISE EXCEPTION 'Rate every skill from 1 to 5.'; END IF;
  END LOOP;
  IF p_verdict IS NULL THEN RAISE EXCEPTION 'Choose a verdict.'; END IF;
  UPDATE public.round_interviewers SET verdict = p_verdict, feedback = btrim(p_feedback), submitted_at = now(),
    ratings = (SELECT jsonb_object_agg(k, (p_ratings->>k)::int) FROM unnest(r.criteria) k)
  WHERE round_id = r.id AND member_id = v.id;
  PERFORM public.hire_log(r.application_id, 'round', 'submitted a scorecard for ' || r.name);
END $$;

-- ───────────── Offers ─────────────
CREATE OR REPLACE FUNCTION public.hire_save_offer(p_app UUID, p_ctc NUMERIC, p_joining DATE, p_letter TEXT, p_approver UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'recruiter'); a public.company_members; v_version INT;
BEGIN
  PERFORM public.hire_require_app(p_app);
  PERFORM 1 FROM public.job_applications WHERE id = p_app FOR UPDATE; -- one new version at a time
  SELECT * INTO a FROM public.company_members WHERE id = p_approver AND company_id = v.company_id AND user_id IS NOT NULL AND role IN ('admin', 'hiring_manager');
  IF a.id IS NULL THEN RAISE EXCEPTION 'Choose an admin or hiring manager to approve this.'; END IF;
  IF EXISTS (SELECT 1 FROM public.offers WHERE application_id = p_app AND status = 'accepted') THEN RAISE EXCEPTION 'The candidate has already accepted an offer.'; END IF;
  UPDATE public.offers SET status = 'replaced' WHERE application_id = p_app AND status IN ('pending', 'approved', 'returned', 'sent');
  SELECT coalesce(max(version), 0) + 1 INTO v_version FROM public.offers WHERE application_id = p_app;
  INSERT INTO public.offers (application_id, version, annual_ctc, joining_date, letter, approver_id, approver)
  VALUES (p_app, v_version, p_ctc, p_joining, btrim(p_letter), a.id, a.name);
  PERFORM public.hire_log(p_app, 'offer', 'wrote offer version ' || v_version || ' and asked ' || a.name || ' to approve it');
  UPDATE public.job_applications SET status = 'offer' WHERE id = p_app AND status IN ('new', 'shortlisted', 'interview');
END $$;

CREATE OR REPLACE FUNCTION public.hire_decide_offer(p_offer UUID, p_approve BOOLEAN, p_comment TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.company_members := public.hire_require('admin', 'hiring_manager'); o public.offers;
BEGIN
  UPDATE public.offers SET status = CASE WHEN p_approve THEN 'approved' ELSE 'returned' END, comment = nullif(btrim(p_comment), '')
  WHERE id = p_offer AND status = 'pending' AND approver_id = v.id RETURNING * INTO o;
  IF o.id IS NULL THEN RAISE EXCEPTION 'This offer isn''t waiting for your approval.'; END IF;
  PERFORM public.hire_log(o.application_id, 'offer', CASE WHEN p_approve THEN 'approved' ELSE 'sent back' END || ' offer version ' || o.version);
END $$;

CREATE OR REPLACE FUNCTION public.hire_send_offer(p_offer UUID) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.offers;
BEGIN
  PERFORM public.hire_require('admin', 'recruiter');
  SELECT * INTO o FROM public.offers WHERE id = p_offer;
  PERFORM public.hire_require_app(o.application_id);
  UPDATE public.offers SET status = 'sent' WHERE id = p_offer AND status = 'approved';
  IF NOT FOUND THEN RAISE EXCEPTION 'An offer has to be approved before it goes out.'; END IF;
  PERFORM public.hire_log(o.application_id, 'offer', 'sent offer version ' || o.version);
  RETURN o.token;
END $$;

-- ───────────── Candidate links (signed out; the token is the secret) ─────────────
CREATE OR REPLACE FUNCTION public.hire_public_round(p_token UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('candidate', a.name, 'company', j.company_name, 'job', j.title, 'round', r.name, 'duration_min', r.duration_min,
    'slots', ARRAY(SELECT s FROM unnest(r.slots) s WHERE s > now() ORDER BY s), 'starts_at', r.starts_at,
    'meeting_link', CASE WHEN r.starts_at IS NOT NULL THEN r.meeting_link END)
  FROM public.interview_rounds r JOIN public.job_applications a ON a.id = r.application_id JOIN public.company_jobs j ON j.id = a.job_id
  WHERE r.token = p_token AND NOT r.cancelled AND a.status <> 'rejected'
$$;

CREATE OR REPLACE FUNCTION public.hire_pick_slot(p_token UUID, p_slot TIMESTAMPTZ) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.interview_rounds; v_name TEXT;
BEGIN
  SELECT * INTO r FROM public.interview_rounds WHERE token = p_token AND NOT cancelled FOR UPDATE;
  SELECT name INTO v_name FROM public.job_applications WHERE id = r.application_id AND status <> 'rejected';
  IF v_name IS NULL THEN RAISE EXCEPTION 'This interview is no longer available.'; END IF;
  IF r.starts_at IS NOT NULL THEN RAISE EXCEPTION 'You''ve already picked a time. Contact the company to change it.'; END IF;
  IF p_slot <= now() OR NOT p_slot = ANY (r.slots) THEN RAISE EXCEPTION 'That time is no longer available. Pick another.'; END IF;
  -- The same person can't be in two interviews at once.
  PERFORM 1 FROM public.company_members WHERE id IN (SELECT member_id FROM public.round_interviewers WHERE round_id = r.id) ORDER BY id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.interview_rounds o JOIN public.round_interviewers i ON i.round_id = o.id
    WHERE o.id <> r.id AND NOT o.cancelled AND o.starts_at IS NOT NULL
      AND i.member_id IN (SELECT member_id FROM public.round_interviewers WHERE round_id = r.id)
      AND o.starts_at < p_slot + make_interval(mins => r.duration_min) AND p_slot < o.starts_at + make_interval(mins => o.duration_min)
  ) THEN RAISE EXCEPTION 'That time was just taken. Pick another.'; END IF;
  UPDATE public.interview_rounds SET starts_at = p_slot WHERE id = r.id;
  PERFORM public.hire_log(r.application_id, 'round', 'picked a time for ' || r.name, v_name);
END $$;

CREATE OR REPLACE FUNCTION public.hire_public_offer(p_token UUID) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('candidate', a.name, 'company', j.company_name, 'job', j.title, 'letter', o.letter, 'annual_ctc', o.annual_ctc,
    'joining_date', o.joining_date, 'status', o.status, 'signed_name', o.signed_name, 'answered_at', o.answered_at)
  FROM public.offers o JOIN public.job_applications a ON a.id = o.application_id JOIN public.company_jobs j ON j.id = a.job_id
  WHERE o.token = p_token AND o.status IN ('sent', 'accepted', 'declined')
$$;

CREATE OR REPLACE FUNCTION public.hire_answer_offer(p_token UUID, p_accept BOOLEAN, p_name TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.offers; v_name TEXT;
BEGIN
  IF p_accept AND char_length(btrim(coalesce(p_name, ''))) < 2 THEN RAISE EXCEPTION 'Type your full name to accept.'; END IF;
  UPDATE public.offers SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
    signed_name = CASE WHEN p_accept THEN btrim(p_name) END, answered_at = now()
  WHERE token = p_token AND status = 'sent' RETURNING * INTO o;
  IF o.id IS NULL THEN RAISE EXCEPTION 'This offer is no longer open.'; END IF;
  SELECT name INTO v_name FROM public.job_applications WHERE id = o.application_id;
  PERFORM public.hire_log(o.application_id, 'offer', CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END || ' offer version ' || o.version, v_name);
END $$;

CREATE OR REPLACE FUNCTION public.hire_careers(p_slug TEXT) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('company', c.name, 'jobs', coalesce((
    SELECT jsonb_agg(jsonb_build_object('public_id', j.public_id, 'title', j.title, 'department', j.department, 'location', j.location,
      'work_mode', j.work_mode, 'employment_type', j.employment_type) ORDER BY j.published_at DESC)
    FROM public.company_jobs j WHERE j.company_id = c.id AND j.status = 'open'), '[]'))
  FROM public.hire_companies c WHERE c.slug = p_slug
$$;

-- ───────────── Who may call what. Postgres lets everyone call new functions, so close that first. ─────────────
DO $$ DECLARE f RECORD; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname LIKE 'hire\_%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
    IF f.proname NOT IN ('hire_new_company', 'hire_log', 'hire_require', 'hire_require_app', 'hire_application_changed', 'hire_application_source', 'hire_member_left') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
    IF f.proname IN ('hire_public_round', 'hire_pick_slot', 'hire_public_offer', 'hire_answer_offer', 'hire_careers', 'hire_invite_info') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f.sig);
    END IF;
  END LOOP;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
