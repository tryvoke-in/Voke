-- Ensure interview_sessions has video_url column and refresh get_college_candidate_transcript RPC
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS video_url TEXT;

CREATE OR REPLACE FUNCTION public.get_college_candidate_transcript(
  p_video_url TEXT DEFAULT NULL,
  p_student_email TEXT DEFAULT NULL,
  p_completed_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  session_id UUID,
  transcript JSONB,
  video_url TEXT,
  interview_type TEXT,
  role TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_uuid_text TEXT;
  v_session_uuid_text TEXT;
  v_clean_email TEXT;
  v_has_college_record BOOLEAN := false;
BEGIN
  v_clean_email := CASE
    WHEN p_student_email IS NOT NULL AND length(trim(p_student_email)) > 0
    THEN lower(trim(p_student_email))
    ELSE NULL
  END;

  -- Check whether the lookup relates to a college placement drive / ambassador assessment
  SELECT EXISTS (
    SELECT 1
    FROM public.waitlist w
    WHERE (
      w.status IN ('college_candidate_result', 'college_drive_record')
      OR (w.status = 'interview_feedback' AND w.phone_number LIKE '%collegeContext%')
    )
    AND (
      (p_video_url IS NOT NULL AND length(trim(p_video_url)) > 0 AND w.phone_number LIKE '%' || p_video_url || '%')
      OR (v_clean_email IS NOT NULL AND (lower(w.email) = v_clean_email OR lower(w.email) LIKE '%__' || v_clean_email || '@candidate.voke.internal' OR lower(w.phone_number) LIKE '%' || v_clean_email || '%'))
    )
  ) INTO v_has_college_record;

  -- 0. Try exact session ID extracted from filename .../interview-<uuid>.webm
  IF p_video_url IS NOT NULL AND length(trim(p_video_url)) > 0 THEN
    v_session_uuid_text := substring(p_video_url FROM '/interview-([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\.');
    IF v_session_uuid_text IS NOT NULL THEN
      RETURN QUERY
      SELECT
        s.id,
        COALESCE(
          CASE WHEN jsonb_typeof(s.transcript) = 'array' AND jsonb_array_length(s.transcript) > 0 THEN s.transcript ELSE NULL END,
          (
            SELECT jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'text', m.content, 'timestamp', m.created_at) ORDER BY m.created_at ASC)
            FROM public.interview_messages m
            WHERE m.session_id = s.id
          )
        ) AS transcript,
        COALESCE(s.video_url, s.analysis_result->>'video_url') AS video_url,
        s.interview_type,
        s.role,
        s.created_at
      FROM public.interview_sessions s
      WHERE s.id = v_session_uuid_text::UUID
        AND (
          s.interview_type = 'college_assessment'
          OR v_has_college_record
          OR auth.uid() = s.user_id
          OR (auth.jwt() ->> 'email') IN ('sharma.priyanshu3434@gmail.com', 'nikhilbhor201@gmail.com', 'ompawar396@gmail.com')
        )
      LIMIT 1;

      IF FOUND THEN
        RETURN;
      END IF;
    END IF;
  END IF;

  -- 1. Try exact video_url match in interview_sessions
  IF p_video_url IS NOT NULL AND length(trim(p_video_url)) > 0 THEN
    RETURN QUERY
    SELECT
      s.id,
      COALESCE(
        CASE WHEN jsonb_typeof(s.transcript) = 'array' AND jsonb_array_length(s.transcript) > 0 THEN s.transcript ELSE NULL END,
        (
          SELECT jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'text', m.content, 'timestamp', m.created_at) ORDER BY m.created_at ASC)
          FROM public.interview_messages m
          WHERE m.session_id = s.id
        )
      ) AS transcript,
      COALESCE(s.video_url, s.analysis_result->>'video_url') AS video_url,
      s.interview_type,
      s.role,
      s.created_at
    FROM public.interview_sessions s
    WHERE (s.video_url = p_video_url OR (s.analysis_result->>'video_url') = p_video_url)
      AND (
        s.interview_type = 'college_assessment'
        OR v_has_college_record
        OR auth.uid() = s.user_id
        OR (auth.jwt() ->> 'email') IN ('sharma.priyanshu3434@gmail.com', 'nikhilbhor201@gmail.com', 'ompawar396@gmail.com')
      )
    ORDER BY s.created_at DESC
    LIMIT 1;

    IF FOUND THEN
      RETURN;
    END IF;

    -- Extract auth user UUID from storage URL path .../video-interviews/<uuid>/...
    v_uuid_text := substring(p_video_url FROM 'video-interviews/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/');
    IF v_uuid_text IS NOT NULL THEN
      v_user_id := v_uuid_text::UUID;
    END IF;
  END IF;

  -- 2. Resolve user_id via student email if not extracted from storage path
  IF v_user_id IS NULL AND v_clean_email IS NOT NULL THEN
    SELECT p.id INTO v_user_id
    FROM public.profiles p
    WHERE lower(p.email) = v_clean_email
    LIMIT 1;
  END IF;

  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  -- 3. Return closest college_assessment (or college-verified) interview session with non-empty transcript
  RETURN QUERY
  SELECT
    s.id,
    COALESCE(
      CASE WHEN jsonb_typeof(s.transcript) = 'array' AND jsonb_array_length(s.transcript) > 0 THEN s.transcript ELSE NULL END,
      (
        SELECT jsonb_agg(jsonb_build_object('id', m.id, 'role', m.role, 'text', m.content, 'timestamp', m.created_at) ORDER BY m.created_at ASC)
        FROM public.interview_messages m
        WHERE m.session_id = s.id
      )
    ) AS transcript,
    COALESCE(s.video_url, s.analysis_result->>'video_url') AS video_url,
    s.interview_type,
    s.role,
    s.created_at
  FROM public.interview_sessions s
  WHERE s.user_id = v_user_id
    AND (
      s.interview_type = 'college_assessment'
      OR v_has_college_record
      OR auth.uid() = s.user_id
      OR (auth.jwt() ->> 'email') IN ('sharma.priyanshu3434@gmail.com', 'nikhilbhor201@gmail.com', 'ompawar396@gmail.com')
    )
    AND (
      (jsonb_typeof(s.transcript) = 'array' AND jsonb_array_length(s.transcript) > 0)
      OR EXISTS (SELECT 1 FROM public.interview_messages m WHERE m.session_id = s.id)
    )
  ORDER BY
    CASE WHEN s.interview_type = 'college_assessment' THEN 0 ELSE 1 END ASC,
    CASE WHEN p_completed_at IS NOT NULL THEN abs(extract(epoch FROM (s.created_at - p_completed_at))) ELSE 0 END ASC,
    s.created_at DESC
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_college_candidate_transcript(TEXT, TEXT, TIMESTAMPTZ) TO anon, authenticated;
