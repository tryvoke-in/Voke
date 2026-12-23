-- Migration: 20261223000000_lock_college_rows.sql
-- Purpose: college accounts, students, drives and results are no longer readable
-- or writable from the browser. They go through the `college-portal` edge function,
-- which uses the service role and checks who is asking.
--
-- Apply this only AFTER the college-portal function is deployed and the website
-- that uses it is live. Older pages read these rows directly and stop working.

DROP POLICY IF EXISTS "College rows readable (temporary)" ON public.waitlist;
DROP POLICY IF EXISTS "College rows insertable (temporary)" ON public.waitlist;
DROP POLICY IF EXISTS "College rows updatable (temporary)" ON public.waitlist;
DROP POLICY IF EXISTS "College rows deletable (temporary)" ON public.waitlist;

-- Voke admins keep full access through "Admins full access to waitlist".
