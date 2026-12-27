-- Protects reports from stale screens, records when an interview ended, and when its video was removed.
ALTER TABLE public.human_interview_slots
  ADD COLUMN IF NOT EXISTS report_version int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS booked_at timestamptz,
  ADD COLUMN IF NOT EXISTS ended_at timestamptz,
  ADD COLUMN IF NOT EXISTS videos_deleted_at timestamptz;
