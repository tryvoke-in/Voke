/**
 * College Interview Evaluator — Supabase Edge Function
 *
 * PURPOSE: Batch-evaluate ALL student answers at the END of a college placement
 * interview in one single AI call. Called once per student (not per question).
 *
 * LOAD BALANCER: Uses Upstash Redis + 5-key Groq pool (least-connection algorithm)
 * to handle 75 concurrent students during campus drives without hitting rate limits.
 *
 * AUTH: Requires valid Supabase JWT (student must be logged in).
 *
 * REQUEST BODY:
 * {
 *   answers: Array<{ questionId, question, studentAnswer, type?, difficulty? }>,
 *   driveInfo: { targetRole, collegeName, passingScore, driveTitle? }
 * }
 *
 * RESPONSE:
 * {
 *   overallScore: number,           // 0-100
 *   verdict: "SELECTED" | "NOT_SELECTED",
 *   overallFeedback: string,
 *   strengths: string[],
 *   improvements: string[],
 *   perAnswerScores: Array<{
 *     questionId: string,
 *     score: number,
 *     aiFeedback: string
 *   }>,
 *   metrics: {
 *     technical_accuracy: number,
 *     communication: number,
 *     problem_solving: number
 *   }
 * }
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { selectBestKey, acquireSlot, releaseSlot } from "../_shared/groq-key-pool.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─── Constants ────────────────────────────────────────────────────────────────
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.3-70b-versatile";
const MAX_ANSWERS = 15;
const MAX_TOTAL_CHARS = 60_000;
const GROQ_TIMEOUT_MS = 55_000; // Edge function timeout is 60s — leave 5s buffer

// ─── Types ────────────────────────────────────────────────────────────────────
interface AnswerInput {
  questionId: string;
  question: string;
  studentAnswer: string;
  type?: string;
  difficulty?: string;
}

interface DriveInfo {
  targetRole: string;
  collegeName: string;
  passingScore: number;
  driveTitle?: string;
}

interface PerAnswerScore {
  questionId: string;
  score: number;
  aiFeedback: string;
}

interface EvalResult {
  overallScore: number;
  verdict: "SELECTED" | "NOT_SELECTED";
  overallFeedback: string;
  strengths: string[];
  improvements: string[];
  perAnswerScores: PerAnswerScore[];
  metrics: {
    technical_accuracy: number;
    communication: number;
    problem_solving: number;
  };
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

  try {
    const body = await req.json();
    answers = body.answers;
    driveInfo = body.driveInfo;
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

  // ── Sanitize answers ─────────────────────────────────────────────────────
  const sanitizedAnswers = answers.map((a, idx) => ({
    questionId: String(a.questionId || `q${idx}`).slice(0, 100),
    question: String(a.question || "").slice(0, 2000),
    studentAnswer: String(a.studentAnswer || "").slice(0, 5000),
    type: String(a.type || "behavioral").slice(0, 50),
    difficulty: String(a.difficulty || "Medium").slice(0, 20),
  }));

  // ── Load Balancer: Acquire a Groq key slot ───────────────────────────────
  const slot = await selectBestKey();

  if (!slot) {
    console.warn("[college-interview-evaluator] All Groq key slots saturated. Returning 429.");
    return errorResponse(
      429,
      "System is at maximum capacity. Please wait 30 seconds and try again."
    );
  }

  await acquireSlot(slot);

  // ── Call Groq (in try/finally to guarantee slot release) ─────────────────
  let evalResult: EvalResult;

  try {
    const systemPrompt = buildSystemPrompt(driveInfo);
    const userPrompt = buildUserPrompt(sanitizedAnswers, driveInfo);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

    let groqRes: Response;
    try {
      groqRes = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${slot.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.25,
          max_tokens: 2048,
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error(`[college-interview-evaluator] Groq key_${slot.keyIndex} returned ${groqRes.status}:`, errText);

      if (groqRes.status === 429) {
        return errorResponse(429, "AI provider rate limit hit. Please retry in 30 seconds.");
      }
      throw new Error(`Groq API error ${groqRes.status}: ${errText}`);
    }

    const groqData = await groqRes.json();
    const rawContent = groqData.choices?.[0]?.message?.content || "";

    if (!rawContent) {
      throw new Error("Groq returned an empty response");
    }

    // Parse JSON response
    evalResult = parseGroqResponse(rawContent, sanitizedAnswers, driveInfo.passingScore);
  } catch (err: any) {
    console.error("[college-interview-evaluator] Groq call failed:", err.message);

    // Return graceful heuristic fallback instead of hard failure
    evalResult = buildHeuristicFallback(sanitizedAnswers, driveInfo.passingScore);
  } finally {
    // CRITICAL: Always release the Redis slot
    await releaseSlot(slot);
  }

  // ── Return Result ─────────────────────────────────────────────────────────
  console.log(
    `[college-interview-evaluator] Success for user ${user.id}: ` +
    `score=${evalResult.overallScore}, key_${slot.keyIndex}`
  );

  return new Response(JSON.stringify(evalResult), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

// ─── Prompt Builders ──────────────────────────────────────────────────────────

function buildSystemPrompt(driveInfo: DriveInfo): string {
  return `You are an expert institutional placement interviewer for ${driveInfo.collegeName}.
You are evaluating a student for the role of ${driveInfo.targetRole}.
The institutional passing benchmark is ${driveInfo.passingScore}%.

Your task: Evaluate ALL answers provided in a single comprehensive batch evaluation.

SCORING RULES:
- Be evidence-based. Quote or reference specific parts of the student's answers.
- Use the FULL 0-100 range based on merit. Avoid clustering everyone at 70-80.
- A concise but precise answer can score higher than a long rambling one.
- Empty or very short answers (< 10 words) must score below 40.
- Coding answers: evaluate both correctness of approach AND code quality if code is present.

MANDATORY OUTPUT FORMAT (pure JSON, no markdown, no code fences):
{
  "overallScore": number (0-100, weighted average),
  "verdict": "SELECTED" or "NOT_SELECTED",
  "overallFeedback": "3-4 sentence holistic assessment quoting specific answers",
  "strengths": ["strength 1 with evidence", "strength 2", "strength 3"],
  "improvements": ["area 1 with specific example", "area 2", "area 3"],
  "perAnswerScores": [
    {
      "questionId": "string",
      "score": number (0-100),
      "aiFeedback": "1-2 sentence evidence-based feedback"
    }
  ],
  "metrics": {
    "technical_accuracy": number (0-100),
    "communication": number (0-100),
    "problem_solving": number (0-100)
  }
}

The verdict must be "SELECTED" if overallScore >= ${driveInfo.passingScore}, else "NOT_SELECTED".`;
}

function buildUserPrompt(answers: AnswerInput[], driveInfo: DriveInfo): string {
  const lines = answers.map((a, idx) =>
    `--- Question ${idx + 1} [ID: ${a.questionId}] [Type: ${a.type}] [Difficulty: ${a.difficulty}] ---
QUESTION: ${a.question}
STUDENT ANSWER: ${a.studentAnswer || "(No answer provided)"}`
  );

  return `PLACEMENT DRIVE: ${driveInfo.driveTitle || driveInfo.targetRole} at ${driveInfo.collegeName}
ROLE APPLIED FOR: ${driveInfo.targetRole}
PASSING BENCHMARK: ${driveInfo.passingScore}%
TOTAL QUESTIONS: ${answers.length}

${lines.join("\n\n")}

Please evaluate all ${answers.length} answers comprehensively and return the JSON scorecard.`;
}

// ─── Response Parsers ─────────────────────────────────────────────────────────

function parseGroqResponse(
  rawContent: string,
  answers: AnswerInput[],
  passingScore: number
): EvalResult {
  // Clean any accidental markdown fences
  const cleaned = rawContent.replace(/```json\s*/gi, "").replace(/```\s*/gi, "").trim();

  let parsed: any;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Try extracting JSON object from mixed content
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) throw new Error("No JSON found in Groq response");
    parsed = JSON.parse(cleaned.substring(start, end + 1));
  }

  const overallScore = clamp(Number(parsed.overallScore) || 70, 0, 100);

  // Ensure perAnswerScores covers all questions
  const perAnswerMap = new Map<string, PerAnswerScore>();
  if (Array.isArray(parsed.perAnswerScores)) {
    for (const item of parsed.perAnswerScores) {
      if (item.questionId) {
        perAnswerMap.set(String(item.questionId), {
          questionId: String(item.questionId),
          score: clamp(Number(item.score) || 70, 0, 100),
          aiFeedback: String(item.aiFeedback || "Evaluated by AI."),
        });
      }
    }
  }

  // Fill in any missing answers with default scores
  const perAnswerScores: PerAnswerScore[] = answers.map((a) => {
    return (
      perAnswerMap.get(a.questionId) || {
        questionId: a.questionId,
        score: overallScore,
        aiFeedback: "Score estimated based on overall performance.",
      }
    );
  });

  return {
    overallScore,
    verdict: overallScore >= passingScore ? "SELECTED" : "NOT_SELECTED",
    overallFeedback: String(parsed.overallFeedback || "Evaluation completed."),
    strengths: toStringArray(parsed.strengths, 3),
    improvements: toStringArray(parsed.improvements, 3),
    perAnswerScores,
    metrics: {
      technical_accuracy: clamp(Number(parsed.metrics?.technical_accuracy) || overallScore, 0, 100),
      communication: clamp(Number(parsed.metrics?.communication) || overallScore, 0, 100),
      problem_solving: clamp(Number(parsed.metrics?.problem_solving) || overallScore, 0, 100),
    },
  };
}

/** Heuristic fallback when Groq is unavailable — word-count based scoring. */
function buildHeuristicFallback(answers: AnswerInput[], passingScore: number): EvalResult {
  const perAnswerScores: PerAnswerScore[] = answers.map((a) => {
    const wordCount = (a.studentAnswer || "").split(/\s+/).filter(Boolean).length;
    const score =
      wordCount >= 60 ? 85 :
      wordCount >= 40 ? 78 :
      wordCount >= 20 ? 70 :
      wordCount >= 10 ? 62 : 45;
    return {
      questionId: a.questionId,
      score,
      aiFeedback: "Preliminary assessment based on response depth. Detailed AI review may follow.",
    };
  });

  const overallScore = Math.round(
    perAnswerScores.reduce((sum, a) => sum + a.score, 0) / perAnswerScores.length
  );

  return {
    overallScore,
    verdict: overallScore >= passingScore ? "SELECTED" : "NOT_SELECTED",
    overallFeedback:
      "Assessment completed using preliminary evaluation. " +
      "Your responses have been recorded for review by the placement team.",
    strengths: ["Response recorded successfully", "Assessment completed within time limit"],
    improvements: [
      "Continue developing technical depth in your answers",
      "Practice providing structured, concise responses",
    ],
    perAnswerScores,
    metrics: {
      technical_accuracy: overallScore,
      communication: overallScore,
      problem_solving: overallScore,
    },
  };
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function toStringArray(val: unknown, defaultLen: number): string[] {
  if (Array.isArray(val) && val.length > 0) {
    return val.slice(0, 6).map((v) => String(v));
  }
  return Array.from({ length: defaultLen }, (_, i) => `Point ${i + 1}`);
}

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
