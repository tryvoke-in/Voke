import { supabase } from "@/integrations/supabase/client";
import { IVoiceBrain } from "./VoiceBrainInterface";

const STATIC_EMERGENCY_QUESTION =
    "could you tell me about a significant technical challenge you ve solved recently and the trade offs you considered";

const GENERIC_NON_TOPIC_WORDS = new Set([
    "about", "would", "could", "should", "which", "where", "there", "their", "these",
    "those", "being", "through", "using", "across", "before", "after", "while",
    "between", "during", "first", "explain", "describe", "imagine", "suppose",
    "interview", "candidate", "question", "questions", "answer", "platform", "student", "students",
    "thank", "thanks", "great", "solid", "wonderful", "touch", "share", "shared", "moving",
    "build", "built", "work", "works", "working", "example", "please", "really", "actually"
]);

function normalizeTextForComparison(text: string): string {
    return (text || "")
        .replace(/\[[^\]]+\]/g, " ")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

const TECH_STOP_WORDS = new Set([
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was", "one", "our", "out",
    "how", "why", "who", "what", "when", "with", "that", "this", "from", "they", "will", "have", "your",
    "into", "than", "then", "them", "some", "such", "only", "very", "also", "just", "like", "more", "most",
    "about", "would", "could", "should", "which", "where", "there", "their", "these",
    "those", "being", "through", "using", "across", "before", "after", "while",
    "between", "during", "first", "explain", "describe", "imagine", "suppose",
    "interview", "candidate", "question", "questions", "answer", "platform", "student", "students",
    "walk", "compare", "contrast", "difference", "differ", "scenario", "scenarios"
]);

function stemSimple(word: string): string {
    if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
    if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
    if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    return word;
}

function extractKeywords(text: string): string[] {
    return Array.from(
        new Set(
            text
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, " ")
                .split(/\s+/)
                .map(stemSimple)
                .filter((w) => w.length >= 3 && !TECH_STOP_WORDS.has(w))
        )
    );
}

/**
 * Extracts the core question/topic sentence from an assistant message (ignoring brief reactions)
 * to accurately detect repeated questions across turns.
 */
function extractCoreQuestionPart(text: string): string {
    const cleaned = (text || "").replace(/\[[^\]]+\]/g, " ").trim();
    const sentences = cleaned.split(/(?<=[?!.])\s+/).map(s => s.trim()).filter(Boolean);
    const qSentences = sentences.filter(s => s.includes("?"));
    if (qSentences.length > 0) {
        return qSentences[qSentences.length - 1];
    }
    return sentences[sentences.length - 1] || cleaned;
}

/**
 * Returns true if candidateResponse repeats the same question as any earlier assistant turn.
 */
export function isDuplicateAssistantQuestion(candidateResponse: string, previousAssistantMessages: string[]): boolean {
    const cleanCandidateFull = normalizeTextForComparison(candidateResponse);
    if (!cleanCandidateFull) return false;
    if (cleanCandidateFull.includes(STATIC_EMERGENCY_QUESTION)) return true;

    const candidateCore = normalizeTextForComparison(extractCoreQuestionPart(candidateResponse));
    if (candidateCore.length < 18) return false;

    const candidateTokens = candidateCore
        .split(" ")
        .map(stemSimple)
        .filter(w => w.length >= 3 && !GENERIC_NON_TOPIC_WORDS.has(w) && !TECH_STOP_WORDS.has(w));

    for (const prev of previousAssistantMessages) {
        const cleanPrevFull = normalizeTextForComparison(prev);
        if (!cleanPrevFull) continue;
        if (cleanPrevFull === cleanCandidateFull) return true;

        const prevCore = normalizeTextForComparison(extractCoreQuestionPart(prev));
        if (!prevCore) continue;
        if (prevCore === candidateCore) return true;

        // Prefix / containment check on substantial question stems
        if (candidateCore.length >= 28 && prevCore.length >= 28) {
            if (prevCore.includes(candidateCore.slice(0, 28)) || candidateCore.includes(prevCore.slice(0, 28))) {
                return true;
            }
        }

        const prevTokenSet = new Set(
            prevCore
                .split(" ")
                .map(stemSimple)
                .filter(w => w.length >= 3 && !GENERIC_NON_TOPIC_WORDS.has(w) && !TECH_STOP_WORDS.has(w))
        );
        if (candidateTokens.length >= 3 && prevTokenSet.size >= 3) {
            let intersection = 0;
            for (const tok of candidateTokens) {
                if (prevTokenSet.has(tok)) intersection++;
            }
            const union = new Set([...candidateTokens, ...prevTokenSet]).size;
            const jaccard = union > 0 ? intersection / union : 0;
            const overlapMin = intersection / Math.min(candidateTokens.length, prevTokenSet.size);
            if (jaccard >= 0.45 || overlapMin >= 0.55 || intersection >= 5) {
                return true;
            }
        }
    }

    return false;
}

export function extractOrderedPlan(sysPrompt: string): string[] {
    const planMatch = sysPrompt.match(
        /ORDERED QUESTION PLAN[^\n]*:\n([\s\S]*?)(?:\n\nHOW TO INTERVIEW|\n\nCRITICAL GUIDELINES|$)/
    );
    if (!planMatch) return [];
    return planMatch[1]
        .split("\n")
        .map((l) => l.trim().replace(/^\d+\.\s*/, "").trim())
        .filter(Boolean);
}

function doesMessageCoverQuestion(messageText: string, questionText: string): boolean {
    const cleanMsg = normalizeTextForComparison(messageText);
    const cleanQ = normalizeTextForComparison(questionText);
    if (!cleanMsg || !cleanQ) return false;
    if (cleanQ.length >= 22 && cleanMsg.includes(cleanQ.slice(0, 22))) return true;

    const qKeywords = extractKeywords(cleanQ);
    if (qKeywords.length === 0) return false;
    const msgWordSet = new Set(cleanMsg.split(" ").map(stemSimple));
    let matches = 0;
    for (const kw of qKeywords) {
        if (msgWordSet.has(kw)) matches++;
    }
    const minMatches = qKeywords.length <= 2 ? 1 : qKeywords.length <= 5 ? 2 : 3;
    const minRatio = qKeywords.length <= 4 ? 0.5 : 0.42;
    return matches >= minMatches && matches / qKeywords.length >= minRatio;
}

/**
 * Runtime safety check: returns true if `candidateResponse` repeats any already-asked
 * assistant message OR re-asks any planned question already covered in `askedMask`.
 */
export function isQuestionAlreadyAsked(
    candidateResponse: string,
    previousAssistantMessages: string[],
    orderedPlan: string[],
    askedMask: boolean[]
): boolean {
    if (isDuplicateAssistantQuestion(candidateResponse, previousAssistantMessages)) {
        return true;
    }

    const coreQuestion = extractCoreQuestionPart(candidateResponse);
    for (let i = 0; i < orderedPlan.length; i++) {
        if (!askedMask[i]) continue;
        const cleanPlanQ = orderedPlan[i].replace(/^\[CODING_ROUND\]\s*/i, "");
        if (
            doesMessageCoverQuestion(coreQuestion, cleanPlanQ) ||
            isDuplicateAssistantQuestion(coreQuestion, [cleanPlanQ])
        ) {
            return true;
        }
    }
    return false;
}

/**
 * Computes strictly monotonic question progress through `orderedPlan` (#1 -> #2 -> #3 -> ...),
 * never skipping ahead out-of-order and forcing advance after at most 1 follow-up probe per topic.
 */
export function computeSequentialPlanProgress(
    nonSystemMessages: { role: string; content: string }[],
    orderedPlan: string[]
): {
    askedMask: boolean[];
    answeredMask: boolean[];
    nextUnaskedIdx: number;
    remainingCount: number;
    canProbeOnce: boolean;
} {
    const n = orderedPlan.length;
    const askedMask = new Array(n).fill(false);
    const answeredMask = new Array(n).fill(false);
    if (n === 0) {
        return { askedMask, answeredMask, nextUnaskedIdx: -1, remainingCount: 0, canProbeOnce: false };
    }

    let lastUserIdx = -1;
    for (let i = nonSystemMessages.length - 1; i >= 0; i--) {
        if (nonSystemMessages[i].role === "user") {
            lastUserIdx = i;
            break;
        }
    }

    let firstAssistantSeen = false;
    let currentIdx = -1;
    let followUpsOnCurrent = 0;
    // Tracks when the previous assistant turn had already exhausted its 1 allowed follow-up
    // and was explicitly instructed to advance to `currentIdx + 1`.
    let advanceRequiredNextTurn = false;

    for (let i = 0; i < nonSystemMessages.length; i++) {
        const msg = nonSystemMessages[i];
        if (msg.role !== "assistant") continue;
        const hasUserReplyAfter = i < lastUserIdx;

        if (!firstAssistantSeen) {
            firstAssistantSeen = true;
            currentIdx = 0;
            askedMask[0] = true;
            if (hasUserReplyAfter) answeredMask[0] = true;
            followUpsOnCurrent = 0;
            advanceRequiredNextTurn = false;
            continue;
        }

        const nextTargetIdx = currentIdx + 1;
        if (nextTargetIdx < n) {
            const matchedNext = doesMessageCoverQuestion(msg.content || "", orderedPlan[nextTargetIdx]);
            if (matchedNext || advanceRequiredNextTurn) {
                // Strictly sequential: advance ONLY to nextTargetIdx (never jump out of order)
                currentIdx = nextTargetIdx;
                askedMask[nextTargetIdx] = true;
                if (hasUserReplyAfter) answeredMask[nextTargetIdx] = true;
                followUpsOnCurrent = 0;
                advanceRequiredNextTurn = false;
                continue;
            }
        }

        // Did not match nextTargetIdx yet; treat as single follow-up on currentIdx
        followUpsOnCurrent += 1;
        if (followUpsOnCurrent >= 1) {
            advanceRequiredNextTurn = true;
        }
    }

    const nextUnaskedIdx = askedMask.findIndex((asked) => !asked);
    const remainingCount = askedMask.filter((asked) => !asked).length;
    const canProbeOnce = followUpsOnCurrent === 0 && !advanceRequiredNextTurn;

    return { askedMask, answeredMask, nextUnaskedIdx, remainingCount, canProbeOnce };
}

export class StandardVoiceBrain implements IVoiceBrain {
    private sessionStartTimeMs: number | null = null;
    private hasTriggeredCoding: boolean = false;
    
    async generateNextQuestion(
        fullMessages: { role: 'user' | 'assistant' | 'system'; content: string }[],
        sysPrompt: string,
        addTokens: (promptTokens: number, completionTokens: number) => void
    ): Promise<{ text: string; apiLabel?: string }> {
        
        if (!this.sessionStartTimeMs) {
            this.sessionStartTimeMs = Date.now();
        }

        const elapsedMinutes = (Date.now() - this.sessionStartTimeMs) / 60000;
        
        const isCollegeTechnical =
            sysPrompt.includes("[INTERVIEW_TRACK:COLLEGE_TECHNICAL]") ||
            sysPrompt.toLowerCase().includes("college_technical");

        const isRoleHiring = !isCollegeTechnical && (
            sysPrompt.includes("[INTERVIEW_TRACK:ROLE_HIRING]") ||
            sysPrompt.toLowerCase().includes("role_hiring")
        );

        const isAmbassadorOrNonTech = !isCollegeTechnical && !isRoleHiring && (
            sysPrompt.toLowerCase().includes("ambassador") ||
            sysPrompt.toLowerCase().includes("campus growth") ||
            sysPrompt.toLowerCase().includes("student community") ||
            sysPrompt.toLowerCase().includes("marketing lead")
        );

        const orderedPlan = extractOrderedPlan(sysPrompt);
        const isOpenSequential = isCollegeTechnical || isAmbassadorOrNonTech || isRoleHiring || orderedPlan.length > 0;
        const nonSystemMessages = fullMessages.filter((m) => m.role !== "system");
        if (nonSystemMessages.length <= 2) {
            this.sessionStartTimeMs = Date.now();
            this.hasTriggeredCoding = false;
        }
        const userTurnCount = nonSystemMessages.filter((m) => m.role === "user").length;
        const targetMatch = sysPrompt.match(/\[TARGET_QUESTIONS:(\d+)\]/);
        const targetQuestionCount = orderedPlan.length > 0
            ? orderedPlan.length
            : (targetMatch ? Math.max(1, Math.min(25, parseInt(targetMatch[1], 10))) : 6);

        // Track strict monotonic sequential progress (#1 -> #2 -> #3...)
        const seqProgress = orderedPlan.length > 0
            ? computeSequentialPlanProgress(nonSystemMessages, orderedPlan)
            : null;

        const askedMask = seqProgress ? seqProgress.askedMask : [];
        const nextUnaskedIdx = seqProgress
            ? seqProgress.nextUnaskedIdx
            : (userTurnCount < targetQuestionCount ? userTurnCount : -1);
        const remainingCount = seqProgress
            ? seqProgress.remainingCount
            : Math.max(0, targetQuestionCount - userTurnCount);
        const lastCandidateReplyWords = (
            [...nonSystemMessages].reverse().find((m) => m.role === "user")?.content || ""
        ).trim().split(/\s+/).filter(Boolean).length;

        const maxSafetyTurns = Math.max(targetQuestionCount * 2 + 6, 14);
        const safetyValveHit = userTurnCount >= maxSafetyTurns || elapsedMinutes >= 30;

        let timeDirective = "";
        if (isOpenSequential) {
            const rolePassHint = isCollegeTechnical
                ? "(if conceptual accuracy, problem-solving depth & communication meet the bar)"
                : isRoleHiring
                ? "(if practical role knowledge, real project depth & communication look strong)"
                : "(if genuine, persuasive & practical Tryvoke/Voke promotion)";

            if (safetyValveHit || (nextUnaskedIdx === -1 && remainingCount === 0)) {
                timeDirective = `\n\n[SYSTEM NOTE: ALL ${targetQuestionCount} selected questions from the ORDERED QUESTION PLAN have now been asked AND answered. Do NOT ask any new main questions. Thank the candidate warmly for their time, explicitly tell them to click the red "End Interview" button on their screen to finish and submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' ${rolePassHint} or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' (if weak/unresponsive) at the very end.]`;
            } else {
                const nextQuestionNumber = nextUnaskedIdx + 1;
                const rawNextQuestionText = orderedPlan[nextUnaskedIdx] || `Question #${nextQuestionNumber}`;
                const isNextCodingQuestion = isCollegeTechnical && rawNextQuestionText.startsWith("[CODING_ROUND]");
                const nextQuestionText = rawNextQuestionText.replace(/^\[CODING_ROUND\]\s*/i, "");
                const remainingList = orderedPlan
                    .map((q, idx) => (!askedMask[idx] ? `#${idx + 1}. ${q.replace(/^\[CODING_ROUND\]\s*/i, "[Coding] ")}` : null))
                    .filter(Boolean)
                    .join("\n");
                const canProbeOnce = (seqProgress?.canProbeOnce ?? true) && lastCandidateReplyWords > 0;
                const codingRule = isCollegeTechnical
                    ? (isNextCodingQuestion
                        ? `THIS NEXT TOPIC (#${nextQuestionNumber}) IS A CODING CHALLENGE: if advancing to it, include the exact tag [START_CODING] followed by the problem statement so the Live Code Editor opens automatically.`
                        : `Current topic is verbal/conceptual — DO NOT output [START_CODING] or give coding puzzles yet.`)
                    : isRoleHiring
                        ? 'Stay strictly aligned with the target role & configured questions — NEVER ask DSA algorithms or Campus Ambassador questions.'
                        : 'NEVER ask coding, DSA, or technical engineering questions.';

                timeDirective = `\n\n[SYSTEM NOTE: STRICT SELECTED-QUESTIONS PROGRESS (${targetQuestionCount - remainingCount}/${targetQuestionCount} asked so far, ${remainingCount} selected question(s) STILL REMAINING):
DO NOT END THE INTERVIEW YET — ${remainingCount} selected question(s) have NOT been asked yet!
STRICTLY FORBIDDEN:
- DO NOT output '[INTERVIEW_COMPLETE]' or '[VERDICT:...]' in this response!
- DO NOT invent or ask any deselected, generic, or outside topic NOT listed below!
${remainingList ? `REMAINING SELECTED QUESTIONS TO COVER:\n${remainingList}\n` : ""}
HOW TO RESPOND THIS TURN (EXACT PRO CONVERSATIONAL STYLE):
1. Always react genuinely in 1 brief natural sentence to the candidate's actual words/point (avoid robotic phrases like "Thank you. Next question:").
2. ${canProbeOnce
    ? `DEEP-DIVE CHECK: Decide whether to probe deeper OR advance:
   - If their answer was brief (<20 words), lacked concrete examples/reasoning, OR mentioned an interesting project/tool/claim worth unpacking: ask ONE sharp follow-up question digging deeper into THAT exact point BEFORE moving to #${nextQuestionNumber}.
   - If they already explained it thoroughly and concretely: transition smoothly and ask NEXT REQUIRED SELECTED QUESTION #${nextQuestionNumber} of ${targetQuestionCount}: "${nextQuestionText}"`
    : `You already followed up on the previous answer — NOW acknowledge their follow-up briefly and ask NEXT REQUIRED SELECTED QUESTION #${nextQuestionNumber} of ${targetQuestionCount}: "${nextQuestionText}"`
}
3. ${codingRule} Keep spoken response natural & concise (under ~45 words) ending with ONE clear question.]`;
            }
        } else {
            if (elapsedMinutes >= 20 && elapsedMinutes < 25) {
                timeDirective = "\n\n[SYSTEM NOTE: The 20-minute theoretical portion is complete. In your next response, you MUST say '[START_CODING]' and give a standard Data Structures & Algorithms (DSA) coding problem. Provide a clear problem statement, sample input, and sample output.]";
                this.hasTriggeredCoding = true;
            } else if (elapsedMinutes >= 25) {
                timeDirective = "\n\n[SYSTEM NOTE: The interview time limit is up. Thank the candidate warmly, tell them to click the red \"End Interview\" button on screen to submit, and end with '[VERDICT:PASS]' or '[VERDICT:FAIL]'. Do not ask any more questions.]";
            } else if (!this.hasTriggeredCoding) {
                timeDirective = "\n\n[SYSTEM NOTE: Current Phase = THEORETICAL & ARCHITECTURAL DEPTH. You MUST ask purely theoretical, conceptual, and architectural questions about their domain, technical stack, internals, or project architecture. DO NOT ask coding problems, DSA puzzle questions, or ask the candidate to write code. Only verbal theoretical questions are allowed.]";
            }
        }

        const finalSysPrompt = sysPrompt + timeDirective;

        let aiText = "";
        let apiLabel = "";

        const previousAssistantQuestions = fullMessages
            .filter((m: any) => m.role === 'assistant')
            .map((m: any) => (m.content || '').trim())
            .filter(Boolean);

        const turnCount = previousAssistantQuestions.length;

        const antiRepetitionRule = previousAssistantQuestions.length > 0
            ? `\n\nSTRICT NO-REPEAT RULE (DO NOT REPEAT PREVIOUS QUESTIONS):\nYou have already asked the candidate the following questions in this session:\n${previousAssistantQuestions.map((q, idx) => `${idx + 1}. "${q}"`).join('\n')}\n${
                isOpenSequential
                    ? 'NEVER repeat or rephrase a question already answered above. React naturally to their latest point, ask a sharp follow-up if their explanation lacked practical depth, or advance smoothly to the next uncovered question in exact sequence.'
                    : 'YOU MUST NEVER REPEAT, REPHRASE, OR ASK SIMILAR QUESTIONS TO ANY OF THE ABOVE. Ask a new, focused question that deepens the technical discussion based on their latest answer.'
              }`
            : '';

        // Gemini contents payload
        const userLogs = fullMessages.filter((m: any) => m.role !== 'system');
        const contents: any[] = [];
        for (const m of userLogs) {
            const role = m.role === 'assistant' ? 'model' : 'user';
            const text = m.content || '';
            if (!text.trim()) continue;

            if (contents.length > 0 && contents[contents.length - 1].role === role) {
                contents[contents.length - 1].parts[0].text += `\n${text}`;
            } else {
                contents.push({ role, parts: [{ text }] });
            }
        }
        if (contents.length === 0 || contents[0].role !== 'user') {
            contents.unshift({ role: 'user', parts: [{ text: 'Hello! I am ready to continue the interview.' }] });
        }

        // ================= ENGINE 1: SECURE SUPABASE EDGE FUNCTION =================
        try {
            console.log(`[StandardBrain] Calling secure interview-chat Edge Function (Turn ${turnCount + 1})...`);
            
            const edgeMessages = [
                { role: 'system', content: finalSysPrompt + antiRepetitionRule },
                ...fullMessages.filter((m: any) => m.role !== 'system')
            ];

            const edgePromise = supabase.functions.invoke('interview-chat', {
                body: { 
                    messages: edgeMessages,
                    interviewType: isCollegeTechnical
                        ? 'college_technical'
                        : (isRoleHiring ? 'role_hiring' : (isAmbassadorOrNonTech ? 'ambassador' : 'pro_interview')),
                    systemPrompt: finalSysPrompt + antiRepetitionRule
                }
            });

            // 10-second timeout race so cold Edge Functions don't prematurely drop into static fallbacks
            const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) =>
                setTimeout(() => resolve({ data: null, error: { message: "Edge Function timeout after 10s" } }), 10000)
            );

            const { data: edgeData, error: edgeErr } = await Promise.race([edgePromise, timeoutPromise]);

            const responseText = edgeData?.question || edgeData?.content || edgeData?.response;
            const detectedLabel = edgeData?.apiLabel || edgeData?.providerInfo?.apiLabel;
            const usage = edgeData?.usageMetadata || edgeData?.providerInfo?.usageMetadata;
            if (usage) {
                addTokens(usage.promptTokenCount || 0, usage.candidatesTokenCount || 0);
            }
            if (detectedLabel) {
                apiLabel = detectedLabel;
            }

            const isErrorLeak = typeof responseText === 'string' && (
                responseText.includes('DEBUG ERROR') || 
                responseText.includes('Pipeline failed') || 
                responseText.includes('"error":') ||
                responseText.includes('UNAVAILABLE') ||
                responseText.includes('503:')
            );

            if (!edgeErr && responseText && typeof responseText === 'string' && responseText.trim().length > 0 && !isErrorLeak) {
                const trimmedEdge = responseText.trim();
                if (!isQuestionAlreadyAsked(trimmedEdge, previousAssistantQuestions, orderedPlan, askedMask)) {
                    aiText = trimmedEdge;
                    console.log('✓ Edge Function generated question:', aiText, 'API:', detectedLabel || '(edge function)');
                } else {
                    console.warn('[StandardBrain] Rejected duplicate/already-asked Edge Function response, failing over:', trimmedEdge);
                }
            } else {
                console.warn('[StandardBrain] Edge Function returned error or timed out, falling back to local engines...', edgeErr || 'empty');
            }
        } catch (edgeEx) {
            console.warn('[StandardBrain] Edge Function exception, falling back:', edgeEx);
        }

        // ================= ENGINE 2: DIRECT GEMINI DEV FALLBACK =================
        const proInterviewGeminiKey = import.meta.env.VITE_PRO_INTERVIEW_GEMINI_KEY || import.meta.env.VITE_GEMINI_API_KEY;
        if (!aiText && proInterviewGeminiKey && proInterviewGeminiKey.startsWith('AQ.')) {
            const geminiModels = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash'];
            for (const model of geminiModels) {
                try {
                    console.log(`[StandardBrain] Local fallback with Dedicated Gemini (${model}, Turn ${turnCount + 1})...`);

                    const customMandate = isCollegeTechnical
                        ? `\n\nCOLLEGE TECHNICAL REAL HUMAN INTERVIEW MANDATE:
1. NATURAL INTERVIEWER VOICE: React briefly and genuinely to what the candidate just explained before asking your next question.
2. DEEP PROBING + ORDERED PLAN: Progress through the ORDERED QUESTION PLAN (#1 -> #2 -> #3...). Probe once naturally on brief/vague answers or interesting technical claims before advancing. Include [START_CODING] only for [CODING_ROUND] topics.
3. CONCISE SPOKEN STYLE: 1 to 3 short conversational sentences (under 45 words). End with ONE clear question (unless ending with [INTERVIEW_COMPLETE]).`
                        : isRoleHiring
                        ? `\n\nROLE HIRING REAL HUMAN INTERVIEW MANDATE:
1. NATURAL INTERVIEWER VOICE: Speak warmly and naturally like a real human Hiring Lead (react briefly to what they just said, never sound like a scripted survey bot).
2. STRICT SEQUENCE + NATURAL PROBING: Progress through the ORDERED QUESTION PLAN in exact order (#1 -> #2 -> #3...). Probe once naturally if an answer is vague before advancing to the next numbered question.
3. CONCISE SPOKEN STYLE: 1 to 3 short conversational sentences (under 45 words). End with ONE clear question (unless all topics are done and ending with [INTERVIEW_COMPLETE]).
4. ROLE ALIGNED: Stay strictly aligned with the target role and configured questions (no off-topic DSA LeetCode puzzles or Campus Ambassador promotion questions).`
                        : isAmbassadorOrNonTech
                        ? `\n\nCAMPUS AMBASSADOR REAL HUMAN INTERVIEW MANDATE:
1. NATURAL INTERVIEWER VOICE: Speak warmly and naturally like a real human interviewer (react briefly to what they just said, never sound like a scripted survey bot).
2. STRICT SEQUENCE + NATURAL PROBING: Progress through the ORDERED QUESTION PLAN in exact order (#1 -> #2 -> #3...). Probe once naturally if an answer is vague before advancing to the next numbered question.
3. CONCISE SPOKEN STYLE: 1 to 3 short conversational sentences (under 45 words). End with ONE clear question (unless all topics are done and ending with [INTERVIEW_COMPLETE]).
4. STRICTLY NON-TECHNICAL: DO NOT ask coding, algorithms, or CS engineering questions.`
                        : `\n\nSTRICT CRISP QUESTION MANDATE:
1. STRICT LENGTH: Maximum 1 to 2 short sentences (under 35 words total).
2. ONE DIRECT QUESTION: Ask exactly ONE sharp, focused technical question.
3. THEORETICAL FOCUS: Ask theoretical, conceptual, and architectural questions. DO NOT ask candidate to write code or solve coding puzzles unless [START_CODING] is explicitly requested.`;

                    let customDirective = antiRepetitionRule + customMandate;

                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 4000);

                    const genConfig: Record<string, any> = { temperature: 0.65, maxOutputTokens: 800 };
                    if (!model.includes('flash-lite')) {
                        genConfig.thinkingConfig = { thinkingBudget: 0 };
                    }

                    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${proInterviewGeminiKey}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: contents.slice(-8),
                            systemInstruction: { parts: [{ text: finalSysPrompt + customDirective }] },
                            generationConfig: genConfig
                        }),
                        signal: controller.signal
                    });
                    clearTimeout(timeoutId);

                    if (res.ok) {
                        const json = await res.json();
                        const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
                        const usage = json.usageMetadata;
                        if (usage) {
                            addTokens(usage.promptTokenCount || 0, usage.candidatesTokenCount || 0);
                        }
                        if (text && text.trim().length > 0) {
                            const trimmedGem = text.trim();
                            if (!isQuestionAlreadyAsked(trimmedGem, previousAssistantQuestions, orderedPlan, askedMask)) {
                                aiText = trimmedGem;
                                apiLabel = `(gemini ${model.replace('gemini-', '')})`;
                                console.log(`✓ Gemini (${model}) generated:`, aiText);
                                break;
                            }
                            console.warn(`[StandardBrain] Rejected duplicate/already-asked Gemini (${model}) response.`);
                        }
                    }
                } catch (geminiErr) {
                    console.warn(`Gemini (${model}) exception:`, geminiErr);
                }
            }
        }

        // ================= ENGINE 3: DIRECT GROQ API =================
        if (!aiText) {
            try {
                console.log('[StandardBrain] Fallback to Direct Groq API (Llama 3.3 70B)...');
                const groqApiKey = import.meta.env.VITE_GROQ_API_KEY;
                if (groqApiKey) {
                    const groqMessages = [
                        { role: 'system', content: finalSysPrompt + antiRepetitionRule },
                        ...fullMessages.filter((m: any) => m.role !== 'system')
                    ];

                    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${groqApiKey}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            model: "llama-3.1-8b-instant",
                            messages: groqMessages.slice(-10),
                            temperature: 0.7,
                            max_tokens: 200,
                        })
                    });
                    if (res.ok) {
                        const groqData = await res.json();
                        const usage = groqData.usage;
                        if (usage) {
                            addTokens(usage.prompt_tokens || 0, usage.completion_tokens || 0);
                        }
                        if (groqData?.choices?.[0]?.message?.content) {
                            const trimmedGroq = groqData.choices[0].message.content.trim();
                            if (!isQuestionAlreadyAsked(trimmedGroq, previousAssistantQuestions, orderedPlan, askedMask)) {
                                aiText = trimmedGroq;
                                apiLabel = '(groq 3.3 direct)';
                                console.log('✓ Success with Direct Groq API:', aiText);
                            } else {
                                console.warn('[StandardBrain] Rejected duplicate/already-asked Direct Groq response.');
                            }
                        }
                    }
                }
            } catch (groqErr) {
                console.error("Groq direct exception:", groqErr);
            }
        }

        // ================= ENGINE 4: DYNAMIC NON-REPEATING PROGRESSION FALLBACK =================
        if (!aiText) {
            console.warn('[StandardBrain] Using non-repeating progressive question fallback.');
            if (isOpenSequential && orderedPlan.length > 0) {
                if (nextUnaskedIdx !== -1 && !safetyValveHit) {
                    const rawFallback = orderedPlan[nextUnaskedIdx];
                    aiText = rawFallback.startsWith("[CODING_ROUND]")
                        ? `[START_CODING] ${rawFallback.replace(/^\[CODING_ROUND\]\s*/i, "")}`
                        : rawFallback;
                } else {
                    aiText = isRoleHiring
                        ? "Thank you so much for walking through every question with me today! All questions are now complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]"
                        : "Thank you so much for sharing your ideas across all questions today! All questions are now complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                }
            } else if (isRoleHiring) {
                if (userTurnCount >= targetQuestionCount || elapsedMinutes >= 16) {
                    aiText = "Thank you so much for sharing your experience and walkthroughs with me today! All questions are complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                } else {
                    const roleFallbackQuestions = [
                        "Walk me through your core hands-on workflow and how you apply your primary skills on a day-to-day project.",
                        "Tell me about a real project or deliverable you owned from start to finish — what trade-offs or improvements did you make?",
                        "How do you handle review feedback from teammates or stakeholders and iterate quickly when requirements change?",
                        "How do you document your work, share decisions clearly with collaborators, and stay consistent with deadlines?"
                    ];
                    const unusedRoleQ = roleFallbackQuestions.find(q => !previousAssistantQuestions.includes(q));
                    aiText = unusedRoleQ || "Thank you so much for your time today! All interview questions are complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                }
            } else if (isAmbassadorOrNonTech) {
                if (userTurnCount >= targetQuestionCount || elapsedMinutes >= 12) {
                    aiText = "Thank you so much for sharing your ideas and enthusiasm for representing Tryvoke on campus! All questions are complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                } else {
                    const ambassadorFallbackQuestions = [
                        "Tryvoke is an AI-powered mock interview and campus placement readiness platform that helps students practice real interviews. How would you promote Tryvoke on your campus to get students signing up?",
                        "Imagine a student asks you, 'How do I actually use Tryvoke and why does it help?' — how would you explain and demonstrate it to them right now?",
                        "If students say they are too busy with exams or assignments, how would you convince them to try a 10-minute mock interview on Tryvoke?",
                        "Walk me through how you would organize a 100+ student Tryvoke placement orientation workshop on campus, including getting faculty or HOD permissions.",
                        "How will you balance your semester exams and classes while still meeting your weekly Tryvoke Campus Ambassador outreach goals?"
                    ];
                    const unusedAmb = ambassadorFallbackQuestions.find(q => !previousAssistantQuestions.includes(q));
                    aiText = unusedAmb || "Thank you so much for your time today! All Campus Ambassador questions are complete — please click the red End Interview button on your screen to finish and submit. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                }
            } else {
                const progressiveQuestions = [
                    "To begin, could you walk me through your technical background and your favorite recent project?",
                    "Can you explain the overall system architecture of that project and why you selected that specific tech stack?",
                    "What was the most challenging technical bottleneck or concurrency issue you encountered, and how did you resolve it?",
                    "How do you handle database indexing, caching strategies, or API rate limiting in production?",
                    "If your application suddenly experienced a 10x traffic spike, what part of the system would break first and how would you scale it?",
                    "Tell me about a time you had to make a difficult technical trade-off between speed of delivery and code maintainability.",
                    "How do you approach automated testing, continuous integration, and error monitoring for your services?",
                    "What is a recent technical skill, framework, or architectural pattern you've been learning to grow your engineering toolkit?",
                    "Thank you for sharing those insights! Where do you see your engineering career heading in the next few years?"
                ];
                const unused = progressiveQuestions.find(q => !previousAssistantQuestions.includes(q));
                aiText = unused || progressiveQuestions[turnCount % progressiveQuestions.length];
            }
        }

        // HARD RUNTIME GUARDS FOR SEQUENTIAL DRIVES:
        // 1) Never allow premature [INTERVIEW_COMPLETE] / [VERDICT:...] while selected questions remain unasked
        // 2) Never repeat an already-asked question or fail to advance when a follow-up probe was already spent
        if (isOpenSequential && orderedPlan.length > 0 && nextUnaskedIdx !== -1 && !safetyValveHit) {
            const rawNextPlanned = orderedPlan[nextUnaskedIdx];
            const cleanPlanned = rawNextPlanned.replace(/^\[CODING_ROUND\]\s*/i, "");
            const prefixedPlanned = rawNextPlanned.startsWith("[CODING_ROUND]")
                ? `[START_CODING] ${cleanPlanned}`
                : cleanPlanned;

            const hadPrematureEnd =
                aiText.includes("[INTERVIEW_COMPLETE]") ||
                /\[VERDICT:[^\]]*\]/i.test(aiText);

            if (hadPrematureEnd) {
                console.warn(
                    `[StandardBrain] Blocked premature interview completion! Still ${remainingCount} selected question(s) remaining (next: #${nextUnaskedIdx + 1}).`
                );
                aiText = aiText
                    .replace(/\[INTERVIEW_COMPLETE\]/gi, "")
                    .replace(/\[VERDICT:[^\]]*\]/gi, "")
                    .trim();
                if (!doesMessageCoverQuestion(aiText, cleanPlanned)) {
                    const bridge = aiText && !aiText.includes("?") ? `${aiText} ` : "";
                    aiText = `${bridge}${prefixedPlanned}`;
                }
            }

            const duplicateDetected = isQuestionAlreadyAsked(
                aiText,
                previousAssistantQuestions,
                orderedPlan,
                askedMask
            );
            const missingQuestionPrompt = !aiText.includes("?");
            const mustAdvanceNow = !(seqProgress?.canProbeOnce ?? true);
            const advancedToNext = doesMessageCoverQuestion(aiText, cleanPlanned);

            if (duplicateDetected || missingQuestionPrompt || (mustAdvanceNow && !advancedToNext)) {
                console.warn(
                    `[StandardBrain] Runtime blocker replacing response with next sequential question #${nextUnaskedIdx + 1} (${duplicateDetected ? "already asked/duplicate" : missingQuestionPrompt ? "no question asked" : "mandatory advance"}).`
                );
                // Preserve a short non-question acknowledgment sentence if valid; never keep a duplicated question
                const firstSentence = aiText.split(/(?<=[.!])\s+/)[0]?.trim() || "";
                const safeAck =
                    firstSentence &&
                    !firstSentence.includes("?") &&
                    !isQuestionAlreadyAsked(firstSentence, previousAssistantQuestions, orderedPlan, askedMask) &&
                    firstSentence.length <= 140
                        ? firstSentence
                        : "Got it, thank you.";
                aiText = `${safeAck} Moving to question #${nextUnaskedIdx + 1}: ${prefixedPlanned}`;
            }
        } else if (aiText && isDuplicateAssistantQuestion(aiText, previousAssistantQuestions)) {
            aiText = "Thank you for explaining that. Let's continue with your next project experience or architectural trade-off you haven't shared yet.";
        }

        return { text: aiText, apiLabel };
    }
}
