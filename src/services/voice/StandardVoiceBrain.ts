import { supabase } from "@/integrations/supabase/client";
import { IVoiceBrain } from "./VoiceBrainInterface";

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
        
        const isRoleHiring =
            sysPrompt.includes("[INTERVIEW_TRACK:ROLE_HIRING]") ||
            sysPrompt.toLowerCase().includes("role_hiring");

        const isAmbassadorOrNonTech = !isRoleHiring && (
            sysPrompt.toLowerCase().includes("ambassador") ||
            sysPrompt.toLowerCase().includes("campus growth") ||
            sysPrompt.toLowerCase().includes("student community") ||
            sysPrompt.toLowerCase().includes("marketing lead")
        );

        const isOpenSequential = isAmbassadorOrNonTech || isRoleHiring;

        const userTurnCount = fullMessages.filter((m: any) => m.role === 'user').length;
        const targetMatch = sysPrompt.match(/\[TARGET_QUESTIONS:(\d+)\]/);
        const targetQuestionCount = targetMatch ? Math.max(1, Math.min(15, parseInt(targetMatch[1], 10))) : 6;
        const maxTurnsWithFollowUps = targetQuestionCount + 3;

        let timeDirective = "";
        if (isOpenSequential) {
            const hardCapMinutes = isRoleHiring ? 18 : 14;
            const rolePassHint = isRoleHiring
                ? "(if practical role knowledge, real project depth & communication look strong)"
                : "(if genuine, persuasive & practical Tryvoke/Voke promotion)";

            if (userTurnCount >= maxTurnsWithFollowUps || elapsedMinutes >= hardCapMinutes) {
                timeDirective = `\n\n[SYSTEM NOTE: All ${targetQuestionCount} configured topics & follow-ups are complete (turn ${userTurnCount}/${targetQuestionCount}). End the interview warmly right now: thank the candidate genuinely for their time and thoughts, wish them well, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' ${rolePassHint} or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' (if weak/unresponsive) at the very end.]`;
            } else if (userTurnCount >= targetQuestionCount) {
                timeDirective = `\n\n[SYSTEM NOTE: Candidate has completed turn ${userTurnCount} of ${targetQuestionCount} configured topics. Review the conversation against the ORDERED QUESTION PLAN (${targetQuestionCount} questions total).
- If ALL ${targetQuestionCount} numbered topics from the plan have now been meaningfully discussed, conclude warmly like a real human interviewer (no new question!) and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' at the very end.
- If a numbered question from the plan has NOT been covered yet (because you asked earlier follow-up probes), briefly react to their last answer naturally and ask the next uncovered numbered question in exact sequence (#1 -> #2 -> #3...). ${isRoleHiring ? 'Stay strictly aligned with the target role & configured questions — NEVER ask generic DSA algorithms.' : 'NEVER ask coding or technical CS questions.'}]`;
            } else if (isRoleHiring) {
                timeDirective = `\n\n[SYSTEM NOTE: Progress = turn ${userTurnCount} of ${targetQuestionCount}. Conduct this like a REAL, attentive Lead Interviewer for the target role — NOT a robotic survey bot.
HOW TO RESPOND THIS TURN:
1. Briefly react naturally to what the candidate actually just said (show you listened; avoid robotic lines like "Thank you. Next question:").
2. DEPTH CHECK: If their last answer was vague or buzzword-only without concrete execution details, ask ONE crisp, natural follow-up probe BEFORE advancing — OR if their answer was already clear and grounded, smoothly bridge into the NEXT numbered question in exact sequence (#1 -> #2 -> #3...) from the ORDERED QUESTION PLAN.
3. Keep response natural & spoken-friendly (1-3 short sentences, max ~45 words). NEVER ask off-topic DSA LeetCode puzzles or Campus Ambassador promotion questions.]`;
            } else {
                timeDirective = `\n\n[SYSTEM NOTE: Progress = turn ${userTurnCount} of ${targetQuestionCount}. Conduct this like a REAL, attentive human Campus Ambassador Lead — NOT a robotic survey bot.
HOW TO RESPOND THIS TURN:
1. Briefly react naturally to what the candidate actually just said (show you listened; don't say robotic lines like "Thank you. Next question:").
2. FOLLOW-UP / REALITY CHECK: If their last answer was vague, generic (e.g. "I'll post on WhatsApp" without details), or you asked about Voke/Tryvoke and they seemed unsure:
   - If they didn't know Voke/Tryvoke, casually explain in 1 natural sentence ("No problem at all — Voke is an AI mock interview platform where students practice realistic voice/video interviews and get instant feedback") and immediately probe how they'd pitch it!
   - Otherwise, ask ONE sharp, natural follow-up question to test if they can really promote Voke or clearly explain how a student uses it — OR if their last answer was already strong and complete, smoothly bridge into the NEXT numbered question in exact sequence (#1 -> #2 -> #3...) from the ORDERED QUESTION PLAN.
3. Keep response natural & spoken-friendly (1-3 short sentences, under 45 words). NEVER ask coding or technical engineering questions.]`;
            }
        } else {
            if (elapsedMinutes >= 20 && elapsedMinutes < 25) {
                timeDirective = "\n\n[SYSTEM NOTE: The 20-minute theoretical portion is complete. In your next response, you MUST say '[START_CODING]' and give a standard Data Structures & Algorithms (DSA) coding problem. Provide a clear problem statement, sample input, and sample output.]";
                this.hasTriggeredCoding = true;
            } else if (elapsedMinutes >= 25) {
                timeDirective = "\n\n[SYSTEM NOTE: The interview time limit is up. You MUST end the interview NOW by saying '[VERDICT:PASS]' or '[VERDICT:FAIL]'. Do not ask any more questions.]";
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
            
            const edgePromise = supabase.functions.invoke('interview-chat', {
                body: { 
                    messages: fullMessages,
                    interviewType: isRoleHiring ? 'role_hiring' : (isAmbassadorOrNonTech ? 'ambassador' : 'pro_interview'),
                    systemPrompt: finalSysPrompt
                }
            });

            // 4-second timeout race so interview never hangs
            const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) =>
                setTimeout(() => resolve({ data: null, error: { message: "Edge Function timeout after 4s" } }), 4000)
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
                aiText = responseText.trim();
                console.log('✓ Edge Function generated question:', aiText, 'API:', detectedLabel || '(edge function)');
            } else {
                console.warn('[StandardBrain] Edge Function returned error or timed out, falling back to local engines...', edgeErr || 'empty');
            }
        } catch (edgeEx) {
            console.warn('[StandardBrain] Edge Function exception, falling back:', edgeEx);
        }

        // ================= ENGINE 2: DIRECT GEMINI DEV FALLBACK =================
        const proInterviewGeminiKey = import.meta.env.VITE_PRO_INTERVIEW_GEMINI_KEY || import.meta.env.VITE_GEMINI_API_KEY;
        if (!aiText && proInterviewGeminiKey && proInterviewGeminiKey.startsWith('AQ.')) {
            const geminiModels = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
            for (const model of geminiModels) {
                try {
                    console.log(`[StandardBrain] Local fallback with Dedicated Gemini (${model}, Turn ${turnCount + 1})...`);

                    const customMandate = isRoleHiring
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

                    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${proInterviewGeminiKey}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: contents.slice(-8),
                            systemInstruction: { parts: [{ text: finalSysPrompt + customDirective }] },
                            generationConfig: { temperature: 0.65, maxOutputTokens: 800, thinkingConfig: { thinkingBudget: 0 } }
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
                            aiText = text.trim();
                            apiLabel = `(gemini ${model.replace('gemini-', '')})`;
                            console.log(`✓ Gemini (${model}) generated:`, aiText);
                            break;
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
                            aiText = groqData.choices[0].message.content.trim();
                            apiLabel = '(groq 3.3 direct)';
                            console.log('✓ Success with Direct Groq API:', aiText);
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
            if (isRoleHiring) {
                if (userTurnCount >= targetQuestionCount || elapsedMinutes >= 16) {
                    aiText = "Thank you so much for sharing your experience and walkthroughs with me today! All questions are complete—our team will follow up with you soon. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                } else {
                    const roleFallbackQuestions = [
                        "Walk me through your core hands-on workflow and how you apply your primary skills on a day-to-day project.",
                        "Tell me about a real project or deliverable you owned from start to finish — what trade-offs or improvements did you make?",
                        "How do you handle review feedback from teammates or stakeholders and iterate quickly when requirements change?",
                        "How do you document your work, share decisions clearly with collaborators, and stay consistent with deadlines?"
                    ];
                    const unusedRoleQ = roleFallbackQuestions.find(q => !previousAssistantQuestions.includes(q));
                    aiText = unusedRoleQ || "Thank you so much for your time today! All interview questions are complete. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                }
            } else if (isAmbassadorOrNonTech) {
                if (userTurnCount >= targetQuestionCount || elapsedMinutes >= 12) {
                    aiText = "Thank you so much for sharing your ideas and enthusiasm for representing Tryvoke on campus! All questions are complete—have a great day ahead. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
                } else {
                    const ambassadorFallbackQuestions = [
                        "Tryvoke is an AI-powered mock interview and campus placement readiness platform that helps students practice real interviews. How would you promote Tryvoke on your campus to get students signing up?",
                        "Imagine a student asks you, 'How do I actually use Tryvoke and why does it help?' — how would you explain and demonstrate it to them right now?",
                        "If students say they are too busy with exams or assignments, how would you convince them to try a 10-minute mock interview on Tryvoke?",
                        "Walk me through how you would organize a 100+ student Tryvoke placement orientation workshop on campus, including getting faculty or HOD permissions.",
                        "How will you balance your semester exams and classes while still meeting your weekly Tryvoke Campus Ambassador outreach goals?"
                    ];
                    const unusedAmb = ambassadorFallbackQuestions.find(q => !previousAssistantQuestions.includes(q));
                    aiText = unusedAmb || "Thank you so much for your time today! All Campus Ambassador questions are complete. [INTERVIEW_COMPLETE] [VERDICT:PASS]";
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

        return { text: aiText, apiLabel };
    }
}
