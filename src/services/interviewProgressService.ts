import { supabase } from "@/integrations/supabase/client";
import { fromInterviewRow, fromLegacyVideoRow, fromPeerRow, type ProgressSession } from "@/lib/interviewProgress";

// analysis_result also holds transcripts and camera telemetry, so pull only the scores out of it.
const SESSION_COLUMNS = [
  "id, role, interview_type, interview_mode, created_at, total_duration_seconds",
  "overall_score, delivery_score, confidence_score",
  "metrics:analysis_result->metrics",
  "body_score:analysis_result->body_language_score",
  "body_measured:analysis_result->body_language_measured",
  "vision_score:analysis_result->visionTelemetry->overallNonVerbalScore",
].join(", ");

/** Every completed interview for a user, oldest first. */
export const fetchInterviewProgress = async (userId: string): Promise<ProgressSession[]> => {
  const [sessions, legacyVideo, peer] = await Promise.all([
    supabase.from("interview_sessions").select(SESSION_COLUMNS).eq("user_id", userId).eq("status", "completed"),
    supabase.from("video_interview_sessions").select("*").eq("user_id", userId).eq("status", "completed"),
    supabase
      .from("peer_interview_sessions")
      .select("*, peer_interview_ratings(*)")
      .or(`host_user_id.eq.${userId},guest_user_id.eq.${userId}`)
      .eq("status", "completed"),
  ]);

  // The main table has to load; the other two only add to it.
  if (sessions.error) throw sessions.error;
  if (legacyVideo.error) console.error("Error loading legacy video sessions:", legacyVideo.error);
  if (peer.error) console.error("Error loading peer sessions:", peer.error);

  return [
    ...((sessions.data || []) as any[]).map(fromInterviewRow),
    ...((legacyVideo.data || []) as any[]).map(fromLegacyVideoRow),
    ...((peer.data || []) as any[]).map((row) => fromPeerRow(row, userId)),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
};
