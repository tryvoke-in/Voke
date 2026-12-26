import { callGeminiPipeline } from "../_shared/gemini-pipeline.ts";
import { callGroqWithRotation } from "../_shared/groq-key-pool.ts";
import { requireUser, rateLimit, tooManyRequests, getAuthUser, clientIp } from "../_shared/auth.ts";
import { GROQ_MODEL } from "../_shared/groq-model.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Only signed-in users may spend AI credits on this endpoint.
  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  const authUser = auth.user;
  if (!(await rateLimit(`evaluate-interview:${authUser.id}`, 20, 60))) return tooManyRequests(corsHeaders);

  try {
    const { messages, interview_type } = await req.json();

    const cleanMessages = (messages || [])
      .map((m: any) => ({
        role: m?.role === "assistant" ? "assistant" : "user",
        content: String(m?.content || "").replace(/\[(?:INTERVIEW_COMPLETE|VERDICT:(?:PASS|FAIL)|START_CODING|END_CODING|DETAILED_FEEDBACK|APPROACH_VERIFIED|CODING_ROUND)\]/gi, "").trim(),
      }))
      .filter((m: any) => m.content.length > 0);

    // Check if there are any user messages
    const userMessages = cleanMessages.filter((m: any) => m.role === "user");
    const totalUserTextLength = userMessages.reduce((sum: number, m: any) => sum + m.content.length, 0);

    if (userMessages.length === 0 || totalUserTextLength === 0) {
      console.log("No user responses detected. Returning invalid attempt response.");
      return new Response(
        JSON.stringify({
          score: 0,
          feedback: "Interview attempt invalid as the candidate did not speak or participate in the conversation.",
          strengths: ["None (No candidate responses recorded)"],
          weaknesses: ["No response provided during the session"],
          metrics: {
            technical_accuracy: 0,
            communication: 0,
            problem_solving: 0
          },
          six_q_score: {
            iq: 0, eq: 0, cq: 0, aq: 0, sq: 0, mq: 0
          },
          personality_cluster: "None"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const systemPrompt = `You are an expert technical interviewer and behavioral analyst. Your task is to evaluate a candidate's performance in a ${interview_type} interview based on the provided transcript, questions, body language details, and scores.
    
    CRITICAL OBJECTIVE: You must provide a **nuanced, accurate, and EVIDENCE-BASED** final interview report.
    
    **MANDATORY INSTRUCTION: USE QUOTES.**
    When providing feedback, strengths, or weaknesses, quote the candidate's exact words (or close paraphrase) to support your claim.
    
    - **AVOID GENERIC SCORES:** Do not just give everyone 70-80. Use the full range (0-100) based on merit.
    - **DETECT NUANCE:** A short answer can still demonstrate high IQ if precise.
    - **CONTEXT MATTERS:** This is a ${interview_type} interview.
    
    **STEP 1: SANITY CHECK (Pass/Fail)**
    - FAIL if user is trolling/spamming or refusing to participate.
    - IF FAIL: Return score: 0, feedback: "Interview attempt invalid due to irrelevant or non-serious responses."

    **STEP 2: 6Q PERSONALITY FRAMEWORK (Scoring 0-100)**
    IQ, EQ, CQ, AQ, SQ, MQ.

    **STEP 3: CLUSTER ASSIGNMENT**
    Assign top personality cluster.

    **OUTPUT SCHEMA (JSON Only):**
    {
      "score": number (0-100),
      "feedback": "Detailed summary (3-4 sentences) explicitly quoting user's best/worst moments.",
      "strengths": ["Strength 1 (with quote)", "Strength 2 (with quote)", "Strength 3 (with quote)"],
      "weaknesses": ["Weakness 1 (with quote)", "Weakness 2 (with quote)", "Weakness 3 (with quote)"],
      "metrics": {
        "technical_accuracy": number (0-100),
        "communication": number (0-100),
        "problem_solving": number (0-100)
      },
      "six_q_score": {
        "iq": number, "eq": number, "cq": number, "aq": number, "sq": number, "mq": number
      },
      "personality_cluster": "Cluster Name from list"
    }`;

    const transcriptText = cleanMessages
      .map((msg: any) => `${msg.role === "assistant" ? "Interviewer" : "Candidate"}: ${msg.content}`)
      .join("\n\n");

    const geminiContents = [
      {
        role: "user",
        parts: [
          {
            text: `Evaluate the following ${interview_type || "interview"} transcript carefully and return ONLY the JSON evaluation report matching the schema.\n\n--- TRANSCRIPT START ---\n${transcriptText}\n--- TRANSCRIPT END ---`,
          },
        ],
      },
    ];

    const responseSchema = {
      type: "OBJECT",
      properties: {
        score: { type: "INTEGER" },
        feedback: { type: "STRING" },
        strengths: {
          type: "ARRAY",
          items: { type: "STRING" }
        },
        weaknesses: {
          type: "ARRAY",
          items: { type: "STRING" }
        },
        metrics: {
          type: "OBJECT",
          properties: {
            technical_accuracy: { type: "INTEGER" },
            communication: { type: "INTEGER" },
            problem_solving: { type: "INTEGER" }
          },
          required: ["technical_accuracy", "communication", "problem_solving"]
        },
        six_q_score: {
          type: "OBJECT",
          properties: {
            iq: { type: "INTEGER" },
            eq: { type: "INTEGER" },
            cq: { type: "INTEGER" },
            aq: { type: "INTEGER" },
            sq: { type: "INTEGER" },
            mq: { type: "INTEGER" }
          },
          required: ["iq", "eq", "cq", "aq", "sq", "mq"]
        },
        personality_cluster: { type: "STRING" }
      },
      required: ["score", "feedback", "strengths", "weaknesses", "metrics", "six_q_score", "personality_cluster"]
    };

    let aiContent = "";
    let success = false;
    let providerUsed = "";

    // STEP 3: Gemini Evaluation with generous wall budget for 20-50 turn transcripts
    console.log("Executing Step 3: Gemini Final Report Evaluation...");
    const geminiRes = await callGeminiPipeline({
      modelName: "gemini-3.5-flash-lite",
      geminiContents,
      systemPrompt,
      responseSchema,
      temperature: 0.3,
      wallBudgetMs: 35000,
      perRequestTimeoutMs: 10000,
    });

    if (geminiRes.ok && geminiRes.aiContent) {
      aiContent = geminiRes.aiContent;
      providerUsed = geminiRes.providerInfo?.apiLabel || geminiRes.modelName || "gemini";
      success = true;
    } else {
      console.warn("Gemini pipeline failed on all keys. Falling back to load-balanced Groq pool...");
      try {
        const groqRes = await callGroqWithRotation({
          model: GROQ_MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: geminiContents[0].parts[0].text }
          ],
          temperature: 0.3,
          responseFormatJson: true,
        });
        if (groqRes.ok && groqRes.aiContent) {
          aiContent = groqRes.aiContent;
          providerUsed = `(${GROQ_MODEL} • groq_${(groqRes.keyIndex ?? 0) + 1})`;
          success = true;
        }
      } catch (groqErr) {
        console.error("Groq pool fallback failed:", groqErr);
      }
    }

    if (!success || !aiContent) {
      throw new Error("All AI evaluation providers failed");
    }

    aiContent = aiContent.replace(/```json/g, "").replace(/```/g, "").trim();

    let result;
    try {
      result = JSON.parse(aiContent);
    } catch (parseErr) {
      console.warn("Direct JSON parsing failed, attempting brace extraction...", parseErr);
      const firstBrace = aiContent.indexOf("{");
      const lastBrace = aiContent.lastIndexOf("}");
      if (firstBrace === -1 || lastBrace === -1) {
        throw new Error("No JSON object structure found in response content");
      }
      const jsonSub = aiContent.substring(firstBrace, lastBrace + 1);
      result = JSON.parse(jsonSub);
    }

    return new Response(JSON.stringify({ ...result, apiLabel: providerUsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: any) {
    console.error("Error in evaluate-interview:", error);
    return new Response(
      JSON.stringify({ error: `AI Evaluation failed: ${error.message || '500'}` }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
