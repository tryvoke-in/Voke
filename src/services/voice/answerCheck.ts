import { supabase } from "@/integrations/supabase/client";

export type AnswerCheck = { type: "answer" | "repeat" | "wait" | "ask" | "unrelated" | "weak"; say: string };

// Side replies allowed on one question before the interview moves on anyway
export const MAX_SIDE_REPLIES = 4;

/** Returns null when the check is slow or unavailable, so the interview carries on. */
export const checkAnswer = async (question: string, reply: string): Promise<AnswerCheck | null> => {
  const request = supabase.functions
    .invoke("answer-check", { body: { question, reply } })
    .then(({ data }) => (data?.type ? (data as AnswerCheck) : null))
    .catch(() => null);
  return Promise.race([request, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
};
