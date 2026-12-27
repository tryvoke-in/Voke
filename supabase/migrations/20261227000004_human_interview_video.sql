-- Interview recordings (private bucket) and the state of their AI analysis.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('interview-videos', 'interview-videos', false, 52428800, ARRAY['video/webm', 'video/mp4'])
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.human_interview_slots
  ADD COLUMN IF NOT EXISTS analysis text CHECK (analysis IN ('running', 'done', 'failed')),
  ADD COLUMN IF NOT EXISTS analysis_error text,
  ADD COLUMN IF NOT EXISTS analysis_at timestamptz;
