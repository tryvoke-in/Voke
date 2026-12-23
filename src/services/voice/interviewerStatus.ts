import { supabase } from "@/integrations/supabase/client";

/**
 * False only when the server says no AI is configured, so an interview is never started
 * (and an attempt never used) with nobody to run it. Connection trouble does not block a start.
 */
export async function isInterviewerAvailable(): Promise<boolean> {
  const check = supabase.functions
    .invoke("interview-chat", { body: { type: "ping" } })
    .then(({ data }) => data?.ai !== false)
    .catch(() => true);
  return Promise.race([check, new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 5000))]);
}

export const INTERVIEWER_UNAVAILABLE = "The interviewer is not available right now, so your interview has not started. Please try again later.";
