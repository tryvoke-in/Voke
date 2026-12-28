import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getAdminClient, jsonResponse, rateLimit, requireUser, tooManyRequests } from "../_shared/auth.ts";
import { callGeminiPipeline } from "../_shared/gemini-pipeline.ts";
import { callGroqWithRotation } from "../_shared/groq-key-pool.ts";
import { answeredTopics, asLevel, cleanLines, cleanText, evaluate, type ModelRequest, nextTurn, toDriveScore } from "./core.ts";
import { keepDriveScore } from "../_shared/drive-score.ts";
import { GROQ_MODEL } from "../_shared/groq-model.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => jsonResponse(body, status, corsHeaders);

async function gemini({ task, system, messages, schema }: ModelRequest): Promise<string> {
  const scoring = task === "evaluate";
  const res = await callGeminiPipeline({
    systemPrompt: system,
    geminiContents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    responseSchema: schema,
    temperature: scoring ? 0.2 : 0.8,
    ...(scoring ? { wallBudgetMs: 30_000, perRequestTimeoutMs: 20_000 } : {}),
  });
  if (!res.ok || !res.aiContent) throw new Error(res.errorText || "No AI provider answered");
  return res.aiContent;
}

async function callModel(request: ModelRequest): Promise<string> {
  if (request.task === "turn") return gemini(request);
  // Scoring uses the larger model first, as the other college interviews do.
  const res = await callGroqWithRotation({
    model: GROQ_MODEL,
    messages: [{ role: "system", content: request.system }, ...request.messages],
    temperature: 0.2,
    maxTokens: 4096,
    responseFormatJson: true,
    timeoutMs: 25_000,
  });
  return res.ok && res.aiContent ? res.aiContent : gemini(request);
}

async function loadDrive(driveId: unknown) {
  const id = String(driveId ?? "");
  if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) return null;
  const { data, error } = await getAdminClient().from("waitlist").select("phone_number")
    .eq("email", `${id}@drives.voke.internal`).eq("status", "college_drive_record").maybeSingle();
  if (error) throw error;
  const drive = data ? JSON.parse((data as { phone_number: string }).phone_number) : null;
  return ["business_thinking", "job_description"].includes(drive?.interviewType) ? drive : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const auth = await requireUser(req, corsHeaders);
    if (auth.error) return auth.error;
    const body = await req.json().catch(() => null);
    const action = body?.action;
    if (action !== "turn" && action !== "evaluate") return reply({ error: "Unknown action." }, 400);
    const allowed = action === "turn"
      ? await rateLimit(`business-turn:${auth.user.id}`, 30, 60)
      : await rateLimit(`business-evaluate:${auth.user.id}`, 10, 600);
    if (!allowed) return tooManyRequests(corsHeaders);

    const drive = await loadDrive(body.driveId);
    if (!drive) return reply({ error: "Interview not found." }, 404);

    const job = drive.interviewType === "job_description"
      ? { role: cleanText(drive.targetRole, 120) || "the role described", description: cleanLines(drive.jobDescription, 6000) }
      : undefined;
    if (job && !job.description) return reply({ error: "This interview has no job description." }, 409);

    // Job description interviews made before levels existed get the middle one.
    const level = asLevel(drive.difficulty) ?? (job ? "medium" : undefined);

    if (action === "evaluate") {
      if (answeredTopics(body.messages).length === 0) return reply({ error: "There are no answers to score." }, 400);
      try {
        const review = await evaluate(body.messages, callModel, { job, level, resume: cleanLines(body.resume, 8000) });
        await keepDriveScore(getAdminClient(), String(body.driveId), auth.user.email, drive.collegeName, toDriveScore(review, job));
        return reply(review);
      } catch (err) {
        console.error("[business-interview] scoring failed:", err);
        return reply({ error: "Scoring is not available right now. Please try again.", retryable: true }, 503);
      }
    }

    return reply(await nextTurn(body.messages, {
      job,
      level,
      studentName: cleanText(body.studentName, 60) || "there",
      collegeName: cleanText(drive.collegeName, 120) || "your college",
      focus: cleanText(drive.instructions, 800),
      resume: cleanText(body.resume, 4000),
      durationSeconds: (Number(drive.durationMinutes) || 20) * 60,
      elapsedSeconds: Math.max(0, Number(body.elapsedSeconds) || 0),
      seed: `${auth.user.id}:${drive.id}`,
    }, callModel));
  } catch (err) {
    console.error("[business-interview]", err);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
});
