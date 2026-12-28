/**
 * College Interview Evaluator
 *
 * Scores a whole college interview in one AI call when it ends. The rules and
 * checks are in core.ts. Requires a signed-in student.
 *
 * Request:  { driveId, answers: [{ questionId, question, studentAnswer }], submittedCode?, driveInfo }
 * Response: Evaluation in core.ts, or 503 when no AI could score it.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGroqWithRotation } from "../_shared/groq-key-pool.ts";
import { callGeminiPipeline } from "../_shared/gemini-pipeline.ts";
import { GROQ_MODEL } from "../_shared/groq-model.ts";
import { type AnswerInput, CODE_ID, type DriveInfo, evaluate, EVALUATION_SCHEMA, toDriveScore } from "./core.ts";
import { getAdminClient } from "../_shared/auth.ts";
import { keepDriveScore } from "../_shared/drive-score.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_ANSWERS = 60;
const MAX_TOTAL_CHARS = 120_000;

async function callGroq(system: string, user: string): Promise<string> {
  const res = await callGroqWithRotation({
    model: GROQ_MODEL,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    temperature: 0,
    // Room for feedback on every answer of a long interview.
    maxTokens: 8192,
    responseFormatJson: true,
    timeoutMs: 25_000,
  });
  if (!res.ok || !res.aiContent) throw new Error(`Groq: ${res.errors.join("; ")}`);
  return res.aiContent;
}

async function callGemini(system: string, user: string): Promise<string> {
  const res = await callGeminiPipeline({
    geminiContents: [{ role: "user", parts: [{ text: user }] }],
    systemPrompt: system,
    responseSchema: EVALUATION_SCHEMA,
    temperature: 0,
    wallBudgetMs: 30_000,
    perRequestTimeoutMs: 20_000,
  });
  if (!res.ok || !res.aiContent) throw new Error(res.errorText || "Gemini did not answer");
  return res.aiContent;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Only accept POST
  if (req.method !== "POST") {
    return errorResponse(405, "Method not allowed");
  }

  // ── Auth: Require valid Supabase JWT ─────────────────────────────────────
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return errorResponse(401, "Missing or invalid Authorization header");
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    console.error("[college-interview-evaluator] Auth failed:", authError?.message);
    return errorResponse(401, "Authentication required. Please log in to submit your assessment.");
  }

  // ── Parse & Validate Request Body ────────────────────────────────────────
  let answers: AnswerInput[];
  let driveInfo: DriveInfo;
  let submittedCode = "";
  let driveId = "";

  try {
    const body = await req.json();
    answers = body.answers;
    driveInfo = body.driveInfo;
    driveId = String(body.driveId ?? "");
    submittedCode = String(body.submittedCode || "").slice(0, 8000);
  } catch {
    return errorResponse(400, "Invalid JSON body");
  }

  if (!Array.isArray(answers) || answers.length === 0) {
    return errorResponse(400, "answers array is required and must not be empty");
  }

  if (answers.length > MAX_ANSWERS) {
    return errorResponse(400, `Too many answers: max ${MAX_ANSWERS} allowed`);
  }

  if (!driveInfo?.targetRole || !driveInfo?.collegeName) {
    return errorResponse(400, "driveInfo must include targetRole and collegeName");
  }

  // Validate total character length to prevent prompt injection / token overflow
  const totalChars = answers.reduce(
    (sum, a) => sum + (a.question?.length || 0) + (a.studentAnswer?.length || 0),
    0
  );
  if (totalChars > MAX_TOTAL_CHARS) {
    return errorResponse(400, `Total content exceeds ${MAX_TOTAL_CHARS} character limit`);
  }

  const exchanges = answers.map((a, idx) => ({
    questionId: String(a.questionId || `q${idx}`).slice(0, 100),
    question: String(a.question || "").slice(0, 2000),
    studentAnswer: String(a.studentAnswer || "").slice(0, 5000),
  }));
  if (submittedCode.trim()) {
    exchanges.push({ questionId: CODE_ID, question: "Code submitted for the coding question", studentAnswer: submittedCode });
  }
  // The college's own copy of the interview decides how it is scored, not the browser's.
  let saved: Record<string, unknown> | null = null;
  if (/^[A-Za-z0-9-]{1,80}$/.test(driveId)) {
    const { data, error } = await getAdminClient().from("waitlist").select("phone_number")
      .eq("email", `${driveId}@drives.voke.internal`).eq("status", "college_drive_record").maybeSingle();
    if (error) return errorResponse(503, "Scoring is not available right now. Please try again.");
    saved = data ? JSON.parse((data as { phone_number: string }).phone_number) : null;
    // These have their own scoring, and must not be scored by this one.
    if (["business_thinking", "job_description"].includes(String(saved?.interviewType))) return errorResponse(400, "This interview is scored differently.");
  }
  const drive: DriveInfo = {
    targetRole: String(saved?.targetRole || driveInfo.targetRole).slice(0, 200),
    collegeName: String(saved?.collegeName || driveInfo.collegeName).slice(0, 200),
    passingScore: Number(saved?.passingScore || driveInfo.passingScore) || 75,
  };

  try {
    const result = await evaluate(exchanges, drive, [callGroq, callGemini]);
    if (saved) await keepDriveScore(getAdminClient(), driveId, user.email, saved.collegeName, toDriveScore(result, exchanges));
    console.log(`[college-interview-evaluator] Scored ${exchanges.length} exchanges for user ${user.id}: ${result.overallScore}`);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[college-interview-evaluator] Could not score:", (err as Error).message);
    // A score is never guessed; the student can try again.
    return errorResponse(503, "Scoring is not available right now. Please try again.");
  }
});

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
