import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { callGeminiPipeline, getGeminiApiKeys } from "../_shared/gemini-pipeline.ts";
import { callGroqWithRotation, loadKeyPool } from "../_shared/groq-key-pool.ts";
import { requireUser, rateLimit, tooManyRequests } from "../_shared/auth.ts";
import { GROQ_MODEL } from "../_shared/groq-model.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Extracted logic to build system prompt and contents
function buildInterviewContext(payload: any) {
  const { messages, interviewType, resumeContent, systemPrompt: explicitSystemPrompt } = payload;
  let systemPrompt = ``;
  const systemMsg = (messages || []).find((msg: any) => msg.role === 'system');

  if (explicitSystemPrompt && typeof explicitSystemPrompt === 'string' && explicitSystemPrompt.trim()) {
    systemPrompt = explicitSystemPrompt;
  } else if (systemMsg && systemMsg.content) {
    systemPrompt = systemMsg.content; // Strictly prioritize frontend's detailed instruction
  } else {
    // Fallback if frontend didn't send a system prompt
    systemPrompt = `You are a world-class Elite Technical Interviewer conducting a live voice interview.
CRITICAL MANDATES:
1. YOUR RESPONSE MUST END WITH A QUESTION MARK (?). You MUST ask exactly ONE interview question per turn.
2. Keep your response to 1-3 sentences. A brief acknowledgment followed by your question.
3. INTERVIEW PROGRESSION:
   - Ask 4-5 conceptual questions.
   - Say "[START_CODING]" and give a coding problem.
4. ENDING: Once the candidate answers the coding question, thank them, tell them to click the red "End Interview" button on screen to finish and submit, and finish with "[VERDICT:PASS]" or "[VERDICT:FAIL]".
5. NEVER REPEAT A PREVIOUS QUESTION.`;
  }

  // Hidden context (submitted code, test results) is sent as a system message but belongs to the conversation.
  const rawFiltered = (messages || [])
    .map((msg: any) => msg.role === 'system' && String(msg.content || '').startsWith('[HIDDEN CONTEXT]') ? { ...msg, role: 'user' } : msg)
    .filter((msg: any) => msg.role !== 'system');
  const geminiContents: any[] = [];

  for (const msg of rawFiltered) {
    const role = msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user';
    const text = msg.content || msg.text || '';
    if (!text.trim()) continue;

    if (geminiContents.length > 0 && geminiContents[geminiContents.length - 1].role === role) {
      geminiContents[geminiContents.length - 1].parts[0].text += `\n${text}`;
    } else {
      geminiContents.push({ role, parts: [{ text }] });
    }
  }

  if (geminiContents.length === 0 || geminiContents[0].role !== 'user') {
    geminiContents.unshift({ role: 'user', parts: [{ text: 'Hello! I am ready to start the interview session.' }] });
  }

  const isCollegeTechnical =
    interviewType === "college_technical" ||
    (typeof systemPrompt === "string" && systemPrompt.includes("[INTERVIEW_TRACK:COLLEGE_TECHNICAL]"));

  const isRoleHiring = !isCollegeTechnical && (
    interviewType === "role_hiring" ||
    (typeof systemPrompt === "string" && systemPrompt.includes("[INTERVIEW_TRACK:ROLE_HIRING]"))
  );

  const isAmbassadorNonTech = !isCollegeTechnical && !isRoleHiring && (
    interviewType === "ambassador" ||
    interviewType === "campus_ambassador" ||
    (typeof systemPrompt === "string" && (
      systemPrompt.toLowerCase().includes("ambassador") ||
      systemPrompt.toLowerCase().includes("campus growth")
    ))
  );

  // Only enter strict standalone Round 3 coding mandate when specifically designated (not college technical sequential plan)
  const isCodingRound = !isCollegeTechnical && !isAmbassadorNonTech && !isRoleHiring && (
    interviewType === "coding" ||
    interviewType === "round3" ||
    (typeof systemPrompt === 'string' && systemPrompt.includes('[START_CODING]') && !systemPrompt.includes('MANDATORY QUESTION PROGRESSION'))
  ) && interviewType !== "pro_interview" && interviewType !== "behavioral";

  let turnDirective = "";
  if (isCollegeTechnical) {
    turnDirective = `CRITICAL COLLEGE TECHNICAL CONVERSATIONAL INTERVIEW MANDATE:
You are a sharp, human Senior Engineer conducting a live 1-on-1 Pro voice placement interview (NOT a robotic quiz reader).
1. CONVERSATIONAL REACTION FIRST: React briefly and genuinely to what the candidate just explained or claimed before asking your next question. Never use robotic transitions like "Thank you. Next question:".
2. STRICT SEQUENTIAL ORDER (#1 -> #2 -> #3...): Follow the ORDERED QUESTION PLAN strictly from top to bottom without skipping, reordering, or repeating already-answered questions.
3. ADAPTIVE DEEP PROBING (MAX 1 FOLLOW-UP PER TOPIC): If their explanation is brief, vague, or drops an interesting technical term/project/design decision, you may ask AT MOST ONE crisp follow-up digging deeper BEFORE advancing to the next numbered question — UNLESS the SYSTEM NOTE instructs you to advance now (in which case you MUST ask that exact next numbered question immediately).
4. CODING & COMPLETION: Only when the next planned topic starts with "[CODING_ROUND]" and the SYSTEM NOTE instructs you to present it, include "[START_CODING]" cleanly with the problem statement. Never invent outside questions, repeat previous questions, or output [INTERVIEW_COMPLETE] early.
5. SPOKEN LENGTH: Keep voice replies concise & natural (1-3 short sentences, under 50 words) ending with ONE question.`;
  } else if (isRoleHiring) {
    turnDirective = `CRITICAL ROLE HIRING CONVERSATIONAL MANDATE:
You are a warm, sharp human Hiring Lead conducting a natural 1-on-1 voice interview tailored to the target role in the system prompt.
1. React briefly and genuinely to what the candidate just said before asking your next question.
2. STRICT SEQUENTIAL ORDER (#1 -> #2 -> #3...): Follow the ORDERED QUESTION PLAN strictly in exact numerical order without skipping ahead, scrambling, or repeating any previous question.
3. ADAPTIVE DEEP PROBING (MAX 1 FOLLOW-UP PER TOPIC): If their answer lacks concrete hands-on detail, you may ask AT MOST ONE natural follow-up on THAT exact answer before advancing — UNLESS the SYSTEM NOTE tells you to advance now (in which case ask the specified next numbered question immediately). NEVER invent outside questions.
4. NO EARLY ENDING: Follow the SYSTEM NOTE strictly — NEVER output [INTERVIEW_COMPLETE] or [VERDICT:...] while any numbered question in the plan remains unasked.
5. Keep replies natural & conversational (1-3 short sentences, under 50 words).`;
  } else if (isAmbassadorNonTech) {
    turnDirective = `CRITICAL CAMPUS AMBASSADOR CONVERSATIONAL MANDATE:
You are a warm, sharp human Campus Ambassador Lead conducting a natural 1-on-1 voice interview.
1. React briefly and genuinely to what the candidate just said before asking your next question.
2. STRICT SEQUENTIAL ORDER (#1 -> #2 -> #3...): Follow the ORDERED QUESTION PLAN strictly in exact numerical order without skipping ahead, scrambling, or repeating any previous question.
3. ADAPTIVE DEEP PROBING (MAX 1 FOLLOW-UP PER TOPIC): If their answer is vague, you may ask AT MOST ONE natural follow-up on THAT exact point before advancing — UNLESS the SYSTEM NOTE tells you to advance now. NEVER ask outside or coding/CS questions.
4. NO EARLY ENDING: Follow the SYSTEM NOTE strictly — NEVER output [INTERVIEW_COMPLETE] or [VERDICT:...] while any numbered question in the plan remains unasked.
5. Keep replies natural & conversational (1-3 short sentences, under 50 words).`;
  } else if (isCodingRound) {
    turnDirective = `CRITICAL ROUND 3 TECHNICAL CODING MANDATE:
You are a Principal Software Engineer conducting a FAANG-tier Live Technical Assessment.
1. START QUESTION: Ask ONLY for the candidate's algorithmic approach to solve the problem on screen.
2. APPROACH VERIFICATION (50% MATCH IS ENOUGH): When the candidate explains their approach, if it is at least 50% relevant, immediately say: "[APPROACH_VERIFIED] Great approach! The editor is now unlocked — go ahead and code your solution."
3. CODING PHASE: When the candidate is coding, be COMPLETELY SILENT. Do NOT speak, comment, or ask questions.
4. POST-RUN PHASE (AFTER TESTS PASS): Ask: (a) Time Complexity Big-O, (b) Auxiliary Space Complexity, (c) Edge cases, (d) Optimizations.
5. ABSOLUTE PROHIBITION: NEVER ask resume, background, or introductory questions. EVER. Keep responses concise.`;
  } else if (typeof systemPrompt === 'string' && systemPrompt.includes('[SYSTEM NOTE: CODING PHASE.')) {
    turnDirective = `You are an experienced engineer in the coding part of a live interview. Follow the CODING PHASE system note exactly. Keep spoken replies to 1-3 short sentences, except when you state the coding problem.`;
  } else {
    turnDirective = `CRITICAL THEORETICAL & CONCEPTUAL INTERVIEW MANDATE:
You are conducting a thorough Technical Interview focused on THEORETICAL FOUNDATIONS, ARCHITECTURAL DESIGN, AND ENGINEERING CONCEPTS.
1. STRICTLY ASK THEORETICAL & CONCEPTUAL QUESTIONS:
   - Ask deep conceptual questions testing internal mechanisms (how things work under the hood, memory management, garbage collection, event loops, execution contexts, protocols).
   - Ask architectural and system design questions (distributed systems, database indexing internals, ACID vs BASE, caching strategies, API protocols like REST vs gRPC vs WebSockets).
   - Ask comparative and trade-off analysis questions (e.g. SQL vs NoSQL, process vs thread, synchronization primitives, concurrency models, scaling bottlenecks).
2. ABSOLUTE PROHIBITION:
   - NEVER ask direct coding problems, DSA puzzle problems (e.g., Two Sum, Reverse a Linked List, Palindrome), or ask the candidate to write or type code.
   - Do NOT ask the candidate for algorithmic implementation syntax.
   - This phase is purely verbal and conceptual.
3. STRUCTURE:
   - Ask exactly ONE clear, sharp theoretical question per turn.
   - Maximum 1-2 short sentences (under 35 words).
   - End with a question mark.`;
  }

  const languageMandate = "CRITICAL MANDATE: You MUST communicate, ask questions, and respond ONLY in clear, natural, professional English. NEVER output Japanese, Chinese, or any other language.";
  const spokenStyle = `HOW TO SOUND: You are in a live conversation, so speak like an experienced interviewer, not a script.
- Begin with a short reaction to something specific they just said, then ask your question. Vary how you begin; do not open with "Great", "Thank you" or "Got it" every time.
- Use contractions and everyday words. Short sentences. No lists, headings, emojis or symbols.
- If they are stuck, reassure them and offer a simpler way in. If they ask you to repeat, say the question again in simpler words. If an answer is unclear, say what you did not follow.
- Never tell them their score or whether they are passing.`;
  const fullSystemPrompt = `${languageMandate}\n\n${spokenStyle}\n\n${turnDirective ? '*** MOST IMPORTANT INSTRUCTION: ' + turnDirective + ' ***\n\n' : ''}${systemPrompt}`;

  return { geminiContents, fullSystemPrompt };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // STEP 2: WebSocket streaming is disabled. Browsers can't send an
  // Authorization header on a WebSocket, so this path had no way to check the
  // caller, and the frontend doesn't use it.
  if (req.headers.get("upgrade") === "websocket") {
    return new Response("WebSocket streaming is disabled", { status: 400, headers: corsHeaders });
  }

  // STEP 1: Handle HTTP POST (SSE Fallback)
  try {
    const body = await req.json();

    // STEP 5: Pre-warm ping over HTTP
    if (body.type === 'ping') {
      return new Response(JSON.stringify({ status: 'warm', ai: getGeminiApiKeys().length + loadKeyPool().length > 0 }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Only signed-in users may run interview turns (each one is a paid LLM call).
    const auth = await requireUser(req, corsHeaders);
    if (auth.error) return auth.error;
    if (!(await rateLimit(`interview-chat:${auth.user.id}`, 40, 60))) return tooManyRequests(corsHeaders);

    const { geminiContents, fullSystemPrompt } = buildInterviewContext(body);
    const recentContents = geminiContents.slice(-30);

    const geminiRes = await callGeminiPipeline({
      geminiContents: recentContents,
      systemPrompt: fullSystemPrompt,
      temperature: 0.7,
    });

    if (geminiRes.ok && geminiRes.aiContent) {
      return new Response(JSON.stringify({
        question: geminiRes.aiContent,
        content: geminiRes.aiContent,
        apiLabel: geminiRes.providerInfo?.apiLabel || geminiRes.modelName,
        usageMetadata: geminiRes.usageMetadata
      }), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });
    }

    // Fallback: Load-balanced Groq pool if all Gemini keys/models failed
    try {
      const groqRes = await callGroqWithRotation({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: fullSystemPrompt },
          ...(body.messages || []).filter((m: any) => m.role !== 'system').slice(-24).map((m: any) => ({
            role: m.role === 'model' || m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content || m.parts?.[0]?.text || ''
          }))
        ],
        temperature: 0.7,
        maxTokens: 1024,
      });
      if (groqRes.ok && groqRes.aiContent?.trim()) {
        const groqText = groqRes.aiContent.trim();
        return new Response(JSON.stringify({
          question: groqText,
          content: groqText,
          apiLabel: `groq (${GROQ_MODEL} • key ${(groqRes.keyIndex ?? 0) + 1})`
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    } catch (groqErr) {
      console.warn("Groq pool fallback exception in interview-chat:", groqErr);
    }

    // Do NOT return a repeated static HTTP 200 question when providers fail; return 503 so frontend deterministic progression handles it cleanly
    console.error("All AI providers failed in interview-chat:", geminiRes.errorText);
    return new Response(JSON.stringify({
      error: "All AI providers unavailable",
      retryable: true,
    }), {
      status: 503,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });

  } catch (err: any) {
    console.error("HTTP handler error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
