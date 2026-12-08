import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase, SUPABASE_URL } from "@/integrations/supabase/client";
import { LiveStatus, MessageLog } from '../types/voice';
import { toast } from 'sonner';
import { useTokenCounter } from '../contexts/TokenContext';
import { IVoiceBrain } from '../services/voice/VoiceBrainInterface';

// Unified auto-submit end-of-turn rules (auto speech submit stays the default; these
// values are shared by BOTH listening paths so they can never diverge again).
// Whatever the student says is always submitted — no filler/fragment filtering.
const AUTO_SILENCE_MS = 6000; // 6s of silence after speech -> auto-submit the answer
const IV_STATE_PREFIX = 'voke_iv_state::';
const IV_STATE_TTL_MS = 8 * 60 * 60 * 1000; // resume a broken interview for up to 8 hours

function normalizeQuestion(text: string): string {
    return (text || '')
        .toLowerCase()
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// The actual question sentence (last "?" segment) so greetings/transitions don't fool the ledger.
function questionStem(text: string): string {
    const parts = (text || '').match(/[^.?!]*\?/g);
    return normalizeQuestion(parts && parts.length > 0 ? parts[parts.length - 1] : text);
}

function isSameQuestion(a: string, b: string): boolean {
    const na = questionStem(a);
    const nb = questionStem(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const shorter = na.length < nb.length ? na : nb;
    const longer = na.length < nb.length ? nb : na;
    return shorter.length >= 20 && longer.includes(shorter);
}

// Speak long college-uploaded questions in a short spoken form; the full text stays on screen.
function shortenForSpeech(text: string): string {
    const words = (text || '').split(/\s+/).filter(Boolean);
    if (words.length <= 35) return text;
    const firstQuestion = (text || '').match(/^[^.?!]*\?/);
    if (firstQuestion && firstQuestion[0].split(/\s+/).length >= 6) {
        return firstQuestion[0].trim();
    }
    return words.slice(0, 32).join(' ') + '?';
}

function ivStateKey(): string {
    try {
        return IV_STATE_PREFIX + window.location.pathname;
    } catch {
        return '';
    }
}

export type GroqVoiceConnectOptions = string | {
    systemPrompt?: string;
    initialGreeting?: string;
    mode?: 'conversational' | 'coding_silent';
    fixedQuestions?: string[];
};

interface UseGroqVoiceReturn {
    status: LiveStatus;
    connect: (context?: GroqVoiceConnectOptions) => Promise<void>;
    disconnect: () => void;
    isUserSpeaking: boolean;
    isAiSpeaking: boolean;
    volume: number;
    logs: MessageLog[];
    errorDetails: string | null;
    sendHiddenContext: (text: string) => Promise<void>;
    sendMessage: (text: string) => Promise<void>;
    apiLabel: string;
    isSilentMode: boolean;
    setIsSilentMode: (silent: boolean) => void;
    submitCurrentSpeech: () => void;
    speakText: (text: string) => Promise<void>;
    manualSubmitMode: boolean;
    setManualSubmitMode: (manual: boolean) => void;
    speechRate: number;
    setSpeechRate: (rate: number) => void;
}

interface UseGroqVoiceProps {
    apiKey?: string;
    brain?: IVoiceBrain;
}

export function useGroqVoice(props?: UseGroqVoiceProps): UseGroqVoiceReturn {
    const { addTokens } = useTokenCounter();
    // 1. ALL useState hooks grouped at top to strictly preserve hook ordering across renders
    const [status, setStatus] = useState<LiveStatus>(LiveStatus.DISCONNECTED);
    const [isSilentMode, _setIsSilentMode] = useState<boolean>(false);
    const [errorDetails, setErrorDetails] = useState<string | null>(null);
    const [isUserSpeaking, setIsUserSpeaking] = useState(false);
    const [isAiSpeaking, setIsAiSpeaking] = useState(false);
    const [volume, setVolume] = useState(0);
    const [logs, setLogs] = useState<MessageLog[]>([]);
    const [apiLabel, setApiLabel] = useState<string>('(primary 3.1)');
    const [manualSubmitMode, _setManualSubmitMode] = useState<boolean>(false);
    const [speechRate, _setSpeechRate] = useState<number>(1.0);

    // 2. All useRef hooks
    const isSilentModeRef = useRef<boolean>(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const contextRef = useRef<string>('');
    const conversationHistoryRef = useRef<{ role: 'user' | 'assistant' | 'system'; content: string }[]>([]);
    const fixedQuestionsRef = useRef<string[] | null>(null);
    const fixedQuestionIndexRef = useRef<number>(0);
    const statusRef = useRef(status);
    const isAiSpeakingRef = useRef(isAiSpeaking);
    const isListeningRef = useRef(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
    const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);
    const startListeningRef = useRef<() => Promise<void>>();
    const preferMediaRecorderRef = useRef<boolean>(false);
    const manualSubmitRef = useRef<boolean>(false);
    const manualSubmitModeRef = useRef<boolean>(false);
    // One answer/turn: transcript accumulated across browser recognition restarts,
    // and a submit-intent flag that is true ONLY on manual Send or genuine
    // auto-silence expiry — a browser cycle ending early must never submit.
    const answerBufferRef = useRef<string>('');
    const forceSubmitRef = useRef<boolean>(false);
    // Root fix for "same question repeated again and again":
    // ledger of asked questions + persisted interview progress across reconnects.
    const askedQuestionsRef = useRef<string[]>([]);
    const interviewSigRef = useRef<string>('');
    const speechRateRef = useRef<number>(1.0);

    const setManualSubmitMode = useCallback((manual: boolean) => {
        manualSubmitModeRef.current = manual;
        _setManualSubmitMode(manual);
    }, []);

    const setSpeechRate = useCallback((rate: number) => {
        const clamped = Math.min(1.5, Math.max(0.7, rate));
        speechRateRef.current = clamped;
        _setSpeechRate(clamped);
    }, []);

    // ---------- Interview progress persistence + question ledger (root fix) ----------
    const makeInterviewSignature = (fixedQuestions: string[] | null, systemPrompt: string) =>
        `${fixedQuestions?.length || 0}|${normalizeQuestion(fixedQuestions?.[0] || '').slice(0, 40)}|${normalizeQuestion(systemPrompt).slice(0, 40)}`;

    const hasAskedQuestion = (text: string) =>
        !!questionStem(text) && askedQuestionsRef.current.some((q) => isSameQuestion(q, text));

    const saveInterviewState = () => {
        const key = ivStateKey();
        if (!key) return;
        try {
            sessionStorage.setItem(key, JSON.stringify({
                sig: interviewSigRef.current,
                index: fixedQuestionIndexRef.current,
                asked: askedQuestionsRef.current,
                // keep enough turns for context, capped to avoid storage bloat
                history: conversationHistoryRef.current.slice(-40),
                ts: Date.now()
            }));
        } catch { }
    };

    const restoreInterviewState = () => {
        const key = ivStateKey();
        if (!key) return null;
        try {
            const raw = sessionStorage.getItem(key);
            if (!raw) return null;
            const saved = JSON.parse(raw);
            if (!saved || saved.sig !== interviewSigRef.current) return null;
            if (Date.now() - Number(saved.ts || 0) > IV_STATE_TTL_MS) {
                sessionStorage.removeItem(key);
                return null;
            }
            return saved as { index: number; asked: string[]; history: { role: 'user' | 'assistant' | 'system'; content: string }[] };
        } catch {
            return null;
        }
    };

    const clearInterviewState = () => {
        const key = ivStateKey();
        if (!key) return;
        try { sessionStorage.removeItem(key); } catch { }
        askedQuestionsRef.current = [];
        fixedQuestionIndexRef.current = 0;
    };

    const markQuestionAsked = (text: string) => {
        const stem = questionStem(text);
        if (!stem) return;
        if (!askedQuestionsRef.current.some((q) => isSameQuestion(q, text))) {
            askedQuestionsRef.current = [...askedQuestionsRef.current, stem].slice(-60);
        }
        saveInterviewState();
    };

    // Sync refs with state
    useEffect(() => {
        statusRef.current = status;
        isAiSpeakingRef.current = isAiSpeaking;
        isSilentModeRef.current = isSilentMode;
    }, [status, isAiSpeaking, isSilentMode]);

    // Setter for silent mode that immediately shuts down physical audio capture/output
    const setIsSilentMode = useCallback((silent: boolean) => {
        console.log('[useGroqVoice] setIsSilentMode:', silent);
        isSilentModeRef.current = silent;
        _setIsSilentMode(silent);

        if (silent) {
            // Hard silence: Stop microphone recording, stream tracks, and speech synthesis
            isListeningRef.current = false;
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                try {
                    mediaRecorderRef.current.stop();
                } catch (e) { }
            }
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(t => t.stop());
                streamRef.current = null;
            }
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                try {
                    audioContextRef.current.close();
                } catch (e) { }
                audioContextRef.current = null;
            }
            try {
                window.speechSynthesis.cancel();
            } catch (e) { }
            setIsAiSpeaking(false);
            setIsUserSpeaking(false);
            setVolume(0);
        }
    }, []);

    // Helper to send messages to AI engine
    const sendToGroq = async (fullMessages: any[]) => {
        // If candidate is actively coding, AI must remain 100% silent
        if (isSilentModeRef.current) {
            console.log('[useGroqVoice] isSilentMode is TRUE. Candidate is coding — AI will not generate or speak responses.');
            return;
        }

        let aiText = "";

        // ================= ENGINE 0: STRICT COLLEGE FIXED QUESTION MODE (0 TOKEN CONSUMPTION) =================
        if (fixedQuestionsRef.current && fixedQuestionsRef.current.length > 0) {
            const questions = fixedQuestionsRef.current;
            let nextIndex = fixedQuestionIndexRef.current + 1;
            // Skip any question already asked (duplicate rows in uploaded data can never loop again)
            while (nextIndex < questions.length && hasAskedQuestion(questions[nextIndex])) {
                nextIndex++;
            }
            fixedQuestionIndexRef.current = nextIndex;

            if (nextIndex < questions.length) {
                const nextQ = questions[nextIndex];
                const politeTransitions = [
                    "Thank you. Next question: ",
                    "Got it. Moving on to the next question: ",
                    "Understood. Here is your next question: ",
                    "Thank you for explaining that. Next question: "
                ];
                const transition = politeTransitions[(nextIndex - 1) % politeTransitions.length];
                aiText = `${transition}${nextQ}`;
            } else {
                aiText = "Thank you for answering all questions in this placement assessment round! Please click the red End Interview button below to finish and submit your session. [INTERVIEW_COMPLETE]";
                clearInterviewState();
            }
            setApiLabel('(college uploaded questions • 0 tokens)');
            console.log(`[useGroqVoice] College Fixed Question Progression (Turn ${nextIndex + 1}/${questions.length}):`, aiText);
        }

        const sysPrompt = fullMessages.find((m: any) => m.role === 'system')?.content || contextRef.current || '';

        if (!aiText && props?.brain) {
            try {
                const response = await props.brain.generateNextQuestion(fullMessages, sysPrompt, addTokens);
                aiText = response.text;
                if (response.apiLabel) {
                    setApiLabel(response.apiLabel);
                }
            } catch (err) {
                console.error('[useGroqVoice] Brain error:', err);
                aiText = "I'm having trouble thinking right now. Let's move on.";
            }
        }

        // ================= LOOP GUARD: never speak a question already asked =================
        if (aiText && !aiText.includes('[INTERVIEW_COMPLETE]') && hasAskedQuestion(aiText)) {
            console.warn('[useGroqVoice] Duplicate question blocked:', aiText);
            const pool = fixedQuestionsRef.current;
            const unusedFromPool = pool?.find((q, i) => i > fixedQuestionIndexRef.current && !hasAskedQuestion(q));
            if (unusedFromPool && pool) {
                fixedQuestionIndexRef.current = pool.indexOf(unusedFromPool);
                aiText = unusedFromPool;
            } else {
                aiText = "Let's move to a different area. Tell me about the most technically challenging project you have built, and one important decision you made in it.";
            }
        }

        // If candidate is coding (isSilentMode is true), do NOT speak or log AI message
        if (isSilentModeRef.current) {
            console.log('[useGroqVoice] Candidate is coding (isSilentMode=true). Suppressing AI voice output.');
            return;
        }

        const aiMsg: MessageLog = {
            id: Date.now().toString() + '-ai',
            role: 'assistant',
            text: aiText,
            timestamp: new Date(),
        };
        setLogs(prev => [...prev, aiMsg]);
        conversationHistoryRef.current.push({ role: 'assistant', content: aiText });

        // Record the question so it can never be asked twice in this interview.
        markQuestionAsked(aiText);

        speakResponse(aiText);
    };

    const speakResponse = async (text: string) => {
        if (!text) return;

        // If in silent mode, do not speak
        if (isSilentModeRef.current) {
            console.log('[useGroqVoice] isSilentMode is true, skipping speakResponse');
            return;
        }

        // Strip out tokens and hidden content for speech
        let speechText = text
            .replace(/\[START_CODING\]/gi, '')
            .replace(/\[END_CODING\]/gi, '')
            .replace(/\[VERDICT:[^\]]*\]/gi, '')
            .replace(/\[REASON:[^\]]*\]/gi, '')
            .replace(/\[(?:Theoretical Concept|Coding Challenge|Coding Question)[^\]]*\]:?\s*/gi, '')
            .replace(/\[APPROACH_VERIFIED\]/gi, '')
            .replace(/\[.*?\]/g, '');

        if (speechText.includes('[DETAILED_FEEDBACK]')) {
            speechText = speechText.split('[DETAILED_FEEDBACK]')[0];
        }

        speechText = speechText.trim();
        if (!speechText || statusRef.current === LiveStatus.DISCONNECTED) {
            try {
                window.speechSynthesis.cancel();
            } catch (e) { }
            return;
        }

        try {
            // Long uploaded questions are spoken in a short form; full text stays in the chat.
            const spokenText = shortenForSpeech(speechText);
            console.log('DEBUG: Speaking AI response via Web Speech API:', spokenText);

            if (resumeTimerRef.current) {
                clearInterval(resumeTimerRef.current);
                resumeTimerRef.current = null;
            }

            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.resume();
                window.speechSynthesis.cancel();
                await new Promise(r => setTimeout(r, 60));

                setIsAiSpeaking(true);
                setVolume(0.8);

                const utterance = new SpeechSynthesisUtterance(spokenText);
                activeUtteranceRef.current = utterance;
                (window as any).__vokeUtterance = utterance;

                let voices = window.speechSynthesis.getVoices();
                if (voices.length === 0) {
                    await new Promise(resolve => {
                        const handler = () => {
                            window.speechSynthesis.removeEventListener('voiceschanged', handler);
                            resolve(null);
                        };
                        window.speechSynthesis.addEventListener('voiceschanged', handler);
                        setTimeout(resolve, 150);
                    });
                    voices = window.speechSynthesis.getVoices();
                }

                const preferredVoice = voices.find(v =>
                    (v.lang.includes('en') || v.lang.includes('EN')) &&
                    (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Neural') || v.name.includes('Samantha') || v.name.includes('Daniel') || v.name.includes('Alex'))
                ) || voices.find(v => v.lang.startsWith('en')) || (voices.length > 0 ? voices[0] : undefined);

                if (preferredVoice) {
                    utterance.voice = preferredVoice;
                    utterance.lang = preferredVoice.lang || 'en-US';
                } else {
                    utterance.lang = 'en-US';
                }

                utterance.rate = speechRateRef.current || 1.0;
                utterance.pitch = 1.0;

                resumeTimerRef.current = setInterval(() => {
                    if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
                        window.speechSynthesis.resume();
                    }
                }, 2000);

                utterance.onstart = () => {
                    console.log('DEBUG: AI speech playback started successfully.');
                    setIsAiSpeaking(true);
                    setVolume(0.8);
                };

                utterance.onend = () => {
                    console.log('DEBUG: AI speech finished.');
                    if (resumeTimerRef.current) {
                        clearInterval(resumeTimerRef.current);
                        resumeTimerRef.current = null;
                    }
                    activeUtteranceRef.current = null;
                    (window as any).__vokeUtterance = null;
                    setIsAiSpeaking(false);
                    setVolume(0);

                    // Resume candidate microphone listening ONLY if NOT in silent mode!
                    if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && startListeningRef.current) {
                        setTimeout(() => {
                            if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                                startListeningRef.current?.();
                            }
                        }, 400);
                    }
                };

                utterance.onerror = (e) => {
                    console.warn('DEBUG: Speech synthesis event note:', e);
                    if (resumeTimerRef.current) {
                        clearInterval(resumeTimerRef.current);
                        resumeTimerRef.current = null;
                    }
                    activeUtteranceRef.current = null;
                    (window as any).__vokeUtterance = null;
                    setIsAiSpeaking(false);
                    setVolume(0);

                    if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && startListeningRef.current) {
                        setTimeout(() => {
                            if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                                startListeningRef.current?.();
                            }
                        }, 400);
                    }
                };

                window.speechSynthesis.speak(utterance);
            }
        } catch (error) {
            console.error('DEBUG: Speech synthesis error:', error);
            setIsAiSpeaking(false);
            setVolume(0);
        }
    };

    const blobToBase64 = (blob: Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                const commaIdx = res.indexOf(',');
                resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    };

    const blobToWavBase64 = async (blob: Blob): Promise<string | null> => {
        try {
            const arrayBuf = await blob.arrayBuffer();
            const decodeCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const decoded = await decodeCtx.decodeAudioData(arrayBuf);
            decodeCtx.close().catch(() => { });

            const targetRate = 16000;
            const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
            const offline = new OfflineAudioContext(1, length, targetRate);
            const src = offline.createBufferSource();
            src.buffer = decoded;
            src.connect(offline.destination);
            src.start(0);
            const rendered = await offline.startRendering();
            const pcm = rendered.getChannelData(0);

            const wavBuffer = new ArrayBuffer(44 + pcm.length * 2);
            const view = new DataView(wavBuffer);
            const writeStr = (offset: number, str: string) => {
                for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
            };
            writeStr(0, 'RIFF');
            view.setUint32(4, 36 + pcm.length * 2, true);
            writeStr(8, 'WAVE');
            writeStr(12, 'fmt ');
            view.setUint32(16, 16, true);
            view.setUint16(20, 1, true);
            view.setUint16(22, 1, true);
            view.setUint32(24, targetRate, true);
            view.setUint32(28, targetRate * 2, true);
            view.setUint16(32, 2, true);
            view.setUint16(34, 16, true);
            writeStr(36, 'data');
            view.setUint32(40, pcm.length * 2, true);

            let offset = 44;
            for (let i = 0; i < pcm.length; i++) {
                const s = Math.max(-1, Math.min(1, pcm[i]));
                view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
                offset += 2;
            }

            const bytes = new Uint8Array(wavBuffer);
            let binary = '';
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
            }
            return btoa(binary);
        } catch (err) {
            console.warn('[useGroqVoice] WAV conversion skipped:', err);
            return null;
        }
    };

    const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
        const WHISPER_SILENCE_HALLUCINATIONS = new Set([
            'thank you', 'thank you.', 'thanks', 'thanks.', 'thanks for watching',
            'thank you for watching', 'thank you for watching.', 'you', 'you.',
            'bye', 'bye.', 'subtitles by', 'amara.org', '.', '..', '...'
        ]);

        const cleanTranscript = (raw: string): string => {
            const trimmed = (raw || '').trim();
            if (!trimmed || trimmed === '[SILENCE]' || trimmed === '[NO_SPEECH]' || /^\[.*\]$/.test(trimmed)) {
                return '';
            }
            const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
            if (WHISPER_SILENCE_HALLUCINATIONS.has(lower)) {
                console.log('[useGroqVoice] Filtered likely Whisper silence hallucination:', trimmed);
                return '';
            }
            return trimmed;
        };

        try {
            console.log('DEBUG: Transcribing captured candidate audio...', audioBlob.size, 'bytes');

            // Engine 1: Direct Groq Whisper if VITE_GROQ_API_KEY is configured
            const directGroqKey = import.meta.env.VITE_GROQ_API_KEY;
            if (directGroqKey) {
                try {
                    const audioFile = new File([audioBlob], 'audio.webm', { type: audioBlob.type || 'audio/webm' });
                    const formData = new FormData();
                    formData.append('file', audioFile);
                    formData.append('model', 'whisper-large-v3-turbo');
                    formData.append('language', 'en');
                    formData.append('prompt', 'Professional interview speech strictly in English.');
                    formData.append('temperature', '0');

                    const directRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${directGroqKey}` },
                        body: formData
                    });
                    if (directRes.ok) {
                        const directData = await directRes.json();
                        const text = cleanTranscript(directData.text || '');
                        if (text) return text;
                    }
                } catch (groqErr) {
                    console.warn('[useGroqVoice] Direct Groq Whisper note:', groqErr);
                }
            }

            // Engine 2: Direct Gemini audio transcription if frontend key is configured
            const directGeminiKey = import.meta.env.VITE_PRO_INTERVIEW_GEMINI_KEY || import.meta.env.VITE_GEMINI_API_KEY;
            if (directGeminiKey && directGeminiKey.startsWith('AQ.')) {
                const rawBase64 = await blobToBase64(audioBlob);
                for (const model of ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash']) {
                    try {
                        const genConfig: Record<string, any> = { temperature: 0, maxOutputTokens: 300 };
                        if (!model.includes('flash-lite')) {
                            genConfig.thinkingConfig = { thinkingBudget: 0 };
                        }
                        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${directGeminiKey}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                contents: [{
                                    role: 'user',
                                    parts: [
                                        { text: 'Transcribe the exact spoken words from this candidate audio in plain English text only. Do not add commentary or timestamps. If there is only silence or background noise, return [SILENCE].' },
                                        { inline_data: { mime_type: audioBlob.type || 'audio/webm', data: rawBase64 } }
                                    ]
                                }],
                                generationConfig: genConfig
                            })
                        });
                        if (res.ok) {
                            const json = await res.json();
                            const text = cleanTranscript(json.candidates?.[0]?.content?.parts?.[0]?.text || '');
                            console.log(`DEBUG: Gemini (${model}) STT result:`, text);
                            if (text) return text;
                            break;
                        }
                    } catch (gemErr) {
                        console.warn(`[useGroqVoice] Gemini (${model}) STT note:`, gemErr);
                    }
                }
            }

            // Engine 3: Supabase groq-proxy JSON chat completions endpoint with OpenAI-compatible WAV input_audio
            const session = await supabase.auth.getSession();
            const token = session.data.session?.access_token;
            if (token) {
                const wavBase64 = await blobToWavBase64(audioBlob);
                if (wavBase64) {
                    for (const model of ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash']) {
                        try {
                            const proxyRes = await fetch(`${SUPABASE_URL}/functions/v1/groq-proxy`, {
                                method: 'POST',
                                headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({
                                    model,
                                    temperature: 0,
                                    max_tokens: 300,
                                    messages: [{
                                        role: 'user',
                                        content: [
                                            {
                                                type: 'text',
                                                text: 'Transcribe the exact spoken English words from this candidate audio verbatim. Output ONLY the spoken words. If there is only silence or background noise, output [SILENCE].'
                                            },
                                            {
                                                type: 'input_audio',
                                                input_audio: {
                                                    data: wavBase64,
                                                    format: 'wav'
                                                }
                                            }
                                        ]
                                    }]
                                })
                            });
                            if (proxyRes.ok) {
                                const proxyData = await proxyRes.json();
                                const text = cleanTranscript(proxyData?.choices?.[0]?.message?.content || '');
                                console.log(`DEBUG: Proxy (${model}) STT result:`, text);
                                if (text) return text;
                                break;
                            }
                        } catch (proxyErr) {
                            console.warn(`[useGroqVoice] Proxy (${model}) STT note:`, proxyErr);
                        }
                    }
                }
            }

            return '';
        } catch (error) {
            console.error('DEBUG: Audio transcription error:', error);
            return '';
        }
    };

    const isGeneratingResponseRef = useRef(false);
    const lastSubmittedUserTurnRef = useRef<{ text: string; ts: number }>({ text: '', ts: 0 });

    const handleUserMessage = async (message: string) => {
        const trimmedMsg = (message || '').trim();
        if (!trimmedMsg) return;

        if (statusRef.current !== LiveStatus.CONNECTED) {
            console.log('[useGroqVoice] Ignored user message because status is not CONNECTED.');
            return;
        }

        // Prevent duplicate concurrent STT / Enter submissions within 2.5s
        const now = Date.now();
        if (isGeneratingResponseRef.current) {
            console.log('[useGroqVoice] Ignored overlapping user submission while AI response is in flight.');
            return;
        }
        if (
            lastSubmittedUserTurnRef.current.text === trimmedMsg.toLowerCase() &&
            now - lastSubmittedUserTurnRef.current.ts < 2500
        ) {
            console.log('[useGroqVoice] Ignored duplicate rapid user utterance:', trimmedMsg);
            return;
        }
        lastSubmittedUserTurnRef.current = { text: trimmedMsg.toLowerCase(), ts: now };

        // A full answer was accepted: reset the cross-cycle transcript buffer.
        answerBufferRef.current = '';
        forceSubmitRef.current = false;

        const text = trimmedMsg;
        console.log('DEBUG: User said:', text);

        // If candidate is actively coding (isSilentMode is true), do NOT call AI or log
        if (isSilentModeRef.current) {
            console.log('[useGroqVoice] Candidate is coding (isSilentMode=true). AI stays completely silent.');
            return;
        }

        const userMsg: MessageLog = {
            id: Date.now().toString() + '-user',
            role: 'user',
            text: text,
            timestamp: new Date(),
        };
        setLogs(prev => [...prev, userMsg]);
        conversationHistoryRef.current.push({ role: 'user', content: text });
        saveInterviewState();

        isGeneratingResponseRef.current = true;
        try {
            console.log('DEBUG: Sending to Groq...');

            const systemPromptContent = contextRef.current || "";
            
            const messages = [
                { role: 'system', content: systemPromptContent },
                ...conversationHistoryRef.current
            ];

            console.log('DEBUG: Full messages being sent:', JSON.stringify(messages, null, 2));
            await sendToGroq(messages);

        } catch (error: any) {
            console.error('DEBUG: Groq API Error:', error);
            const errorMessage = "I'm having trouble connecting to my brain right now.";
            speakResponse(errorMessage);
        } finally {
            isGeneratingResponseRef.current = false;
        }
    };

    const sendHiddenContext = async (text: string) => {
        console.log('DEBUG: Sending hidden context to Groq:', text);
        const contextMsg = { role: 'system' as const, content: `[HIDDEN CONTEXT]: ${text}` };
        conversationHistoryRef.current.push(contextMsg);

        try {
            const messages = [
                { role: 'system', content: contextRef.current || "" },
                ...conversationHistoryRef.current
            ];
            await sendToGroq(messages);
        } catch (e) {
            console.error('DEBUG: sendHiddenContext error:', e);
        }
    };

    const recognitionRef = useRef<any>(null);

    const submitCurrentSpeech = useCallback(() => {
        forceSubmitRef.current = true;
        if (recognitionRef.current) {
            try {
                console.log('[useGroqVoice] Manual submit: stopping recognition.');
                recognitionRef.current.stop();
            } catch (e) { }
        } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            try {
                console.log('[useGroqVoice] Manual submit: stopping mediaRecorder.');
                manualSubmitRef.current = true;
                mediaRecorderRef.current.stop();
            } catch (e) { }
        }
    }, []);

    const startMediaRecorderListening = async () => {
        if (isListeningRef.current || isAiSpeakingRef.current || isSilentModeRef.current) return;
        if (statusRef.current !== LiveStatus.CONNECTED) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
            streamRef.current = stream;

            const audioContext = new AudioContext();
            if (audioContext.state === 'suspended') {
                await audioContext.resume();
            }
            audioContextRef.current = audioContext;

            const source = audioContext.createMediaStreamSource(stream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : MediaRecorder.isTypeSupported('audio/webm')
                    ? 'audio/webm'
                    : '';
            const mediaRecorder = preferredMime
                ? new MediaRecorder(stream, { mimeType: preferredMime })
                : new MediaRecorder(stream);

            audioChunksRef.current = [];
            isListeningRef.current = true;
            manualSubmitRef.current = false;

            let speechStarted = false;
            let lastSpeechTime = Date.now();
            let silenceTimer: any = null;
            const startTime = Date.now();
            let ambientFloor = 4;
            let peakVoiceVolume = 0;

            const detectSilence = () => {
                if (!isListeningRef.current || isSilentModeRef.current) return;

                analyser.getByteFrequencyData(dataArray);

                let voiceBandSum = 0;
                const minBin = 2;
                const maxBin = Math.min(36, bufferLength);
                for (let i = minBin; i < maxBin; i++) {
                    voiceBandSum += dataArray[i];
                }
                const voiceVolume = voiceBandSum / (maxBin - minBin);
                peakVoiceVolume = Math.max(peakVoiceVolume, voiceVolume);

                setVolume(Math.min(1, voiceVolume / 55));

                const elapsed = Date.now() - startTime;
                if (elapsed < 300) {
                    ambientFloor = Math.min(12, Math.max(4, ambientFloor * 0.7 + voiceVolume * 0.3));
                }

                // High-sensitivity threshold so even quiet / tiny voices trigger reliably
                const speechThreshold = Math.max(7.5, ambientFloor + 4);

                if (voiceVolume > speechThreshold) {
                    if (!speechStarted) {
                        speechStarted = true;
                        setIsUserSpeaking(true);
                    }
                    lastSpeechTime = Date.now();
                } else if (speechStarted) {
                    const elapsedSilence = Date.now() - lastSpeechTime;
                    // Unified auto-submit silence (12s): thinking pauses inside an answer must not cut it off.
                    if (!manualSubmitModeRef.current && elapsedSilence > AUTO_SILENCE_MS) {
                        if (mediaRecorder.state === 'recording') {
                            mediaRecorder.stop();
                        }
                        return;
                    }
                } else {
                    if (!manualSubmitModeRef.current && elapsed > 14000) {
                        if (mediaRecorder.state === 'recording') {
                            mediaRecorder.stop();
                        }
                        return;
                    }
                }

                silenceTimer = requestAnimationFrame(detectSilence);
            };

            mediaRecorder.onstart = () => {
                console.log('[useGroqVoice] MediaRecorder fallback mic listening active...');
                audioChunksRef.current = [];
                detectSilence();
            };

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = async () => {
                setIsUserSpeaking(false);
                setVolume(0);
                isListeningRef.current = false;

                cancelAnimationFrame(silenceTimer);
                if (audioContext && audioContext.state !== 'closed') {
                    audioContext.close().catch(e => console.warn('AudioContext close error:', e));
                }
                stream.getTracks().forEach(track => track.stop());
                if (streamRef.current === stream) {
                    streamRef.current = null;
                }

                if (isSilentModeRef.current || statusRef.current !== LiveStatus.CONNECTED) return;

                const totalSize = audioChunksRef.current.reduce((acc, chunk) => acc + chunk.size, 0);
                const wasManual = manualSubmitRef.current;
                manualSubmitRef.current = false;
                const hadAudibleVoice = speechStarted || peakVoiceVolume > ambientFloor + 3.5;

                if ((hadAudibleVoice || (wasManual && totalSize > 1000)) && audioChunksRef.current.length > 0 && totalSize > 1200) {
                    const audioBlob = new Blob(audioChunksRef.current, { type: preferredMime || 'audio/webm' });
                    const transcription = await transcribeAudio(audioBlob);

                    if (transcription && transcription.trim().length > 0) {
                        // Keep any partial transcript captured before the STT fallback switched.
                        const merged = [answerBufferRef.current, transcription.trim()].filter(Boolean).join(' ').trim();
                        answerBufferRef.current = '';
                        await handleUserMessage(merged);
                    } else if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                        setTimeout(() => startListeningRef.current?.(), 250);
                    }
                } else {
                    if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                        setTimeout(() => startListeningRef.current?.(), 200);
                    }
                }
            };

            mediaRecorderRef.current = mediaRecorder;
            mediaRecorder.start(250);

            // Safety cap only (3 min): answers are normally ended by silence/manual above.
            // The old hard 30s stop was cutting long answers mid-speech and submitting them.
            setTimeout(() => {
                if (mediaRecorder.state === 'recording') {
                    mediaRecorder.stop();
                }
            }, 180000);

        } catch (error) {
            console.error('[useGroqVoice] MediaRecorder error:', error);
            setErrorDetails('Microphone access denied. Please allow microphone access.');
            setStatus(LiveStatus.ERROR);
        }
    };

    const startListening = async () => {
        // Strict guard: If coding or already speaking/listening, abort immediately
        if (isSilentModeRef.current) {
            console.log('[useGroqVoice] isSilentMode is true. Skipping startListening — candidate is coding.');
            return;
        }
        if (isListeningRef.current || isAiSpeakingRef.current) return;
        if (statusRef.current !== LiveStatus.CONNECTED) return;

        // A new listening turn begins: reset the submit intent (it is only ever set
        // immediately before a deliberate stop by Send or genuine auto-silence).
        forceSubmitRef.current = false;

        // If Web Speech API failed previously (e.g. Brave shield / 'network' error), go straight to MediaRecorder + AI STT
        if (preferMediaRecorderRef.current) {
            await startMediaRecorderListening();
            return;
        }

        const SpeechRecognition = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;

        if (SpeechRecognition) {
            try {
                const recognition = new SpeechRecognition();
                recognitionRef.current = recognition;
                recognition.lang = 'en-US';
                recognition.continuous = true;
                recognition.interimResults = true;
                recognition.maxAlternatives = 1;

                let speechDetected = false;
                let capturedTranscript = '';
                let errorHandled = false;
                let silenceTimer: NodeJS.Timeout | null = null;
                const bufferBeforeSession = answerBufferRef.current;
                let speechStartedAt: number | null = null;

                const resetSilenceTimer = () => {
                    if (silenceTimer) clearTimeout(silenceTimer);
                    if (manualSubmitModeRef.current) return;
                    silenceTimer = setTimeout(() => {
                        if (recognitionRef.current && isListeningRef.current && !manualSubmitModeRef.current) {
                            console.log(`[useGroqVoice] Silence detected (${AUTO_SILENCE_MS}ms). Auto-submitting answer.`);
                            forceSubmitRef.current = true;
                            try { recognitionRef.current.stop(); } catch (e) { }
                        }
                    }, AUTO_SILENCE_MS);
                };

                recognition.onstart = () => {
                    console.log('[useGroqVoice] Native SpeechRecognition active (listening)...');
                    isListeningRef.current = true;
                    setIsUserSpeaking(false);
                };

                recognition.onspeechstart = () => {
                    console.log('[useGroqVoice] Candidate speech started!');
                    speechDetected = true;
                    if (speechStartedAt === null) speechStartedAt = Date.now();
                    setIsUserSpeaking(true);
                    setVolume(0.7);
                    resetSilenceTimer();
                };

                recognition.onresult = (event: any) => {
                    let fullTranscript = '';
                    for (let i = 0; i < event.results.length; ++i) {
                        fullTranscript += event.results[i][0].transcript;
                    }
                    if (fullTranscript && fullTranscript.trim().length > 0) {
                        if (speechStartedAt === null) speechStartedAt = Date.now();
                        capturedTranscript = [bufferBeforeSession, fullTranscript.trim()].filter(Boolean).join(' ').trim();
                        setIsUserSpeaking(true);
                        setVolume(0.8);
                        resetSilenceTimer();
                    }
                };

                recognition.onspeechend = () => {
                    console.log('[useGroqVoice] Native onspeechend: Candidate stopped talking temporarily.');
                    setIsUserSpeaking(false);
                    setVolume(0);
                };

                recognition.onend = async () => {
                    if (silenceTimer) clearTimeout(silenceTimer);
                    console.log('[useGroqVoice] Native SpeechRecognition cycle complete. Captured:', capturedTranscript);
                    isListeningRef.current = false;
                    setIsUserSpeaking(false);
                    setVolume(0);
                    if (recognitionRef.current === recognition) {
                        recognitionRef.current = null;
                    }

                    // If onerror already switched to MediaRecorder fallback, do NOT loop SpeechRecognition
                    if (errorHandled || preferMediaRecorderRef.current) {
                        return;
                    }

                    const finalText = (capturedTranscript || '').trim();
                    // capturedTranscript already contains bufferBeforeSession (prepended in onresult),
                    // so never prepend it again here or words would be duplicated.
                    const bufferedText = finalText || bufferBeforeSession;
                    const submitIntent = forceSubmitRef.current;

                    const resumeListening = (delay: number) => {
                        if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                            setTimeout(() => startListeningRef.current?.(), delay);
                        }
                    };

                    if (!submitIntent) {
                        // Browser ended its own recognition cycle mid-answer: keep what was said,
                        // keep listening. Only a real silence/manual stop submits.
                        console.log('[useGroqVoice] Browser cycle ended, listening continues. Buffered:', bufferedText);
                        if (bufferedText) answerBufferRef.current = bufferedText;
                        resumeListening(200);
                        return;
                    }

                    // Submit exactly what the student said — no filtering, no word/length checks.
                    answerBufferRef.current = '';
                    forceSubmitRef.current = false;
                    if (bufferedText) {
                        await handleUserMessage(bufferedText);
                    } else {
                        resumeListening(150);
                    }
                };

                recognition.onerror = (event: any) => {
                    console.warn('[useGroqVoice] SpeechRecognition note:', event.error);
                    if (silenceTimer) clearTimeout(silenceTimer);
                    isListeningRef.current = false;
                    setIsUserSpeaking(false);
                    setVolume(0);
                    if (recognitionRef.current === recognition) {
                        recognitionRef.current = null;
                    }

                    // Brave shields & offline/restricted networks emit 'network'; switch immediately to MediaRecorder STT!
                    if (
                        event.error === 'network' ||
                        event.error === 'not-allowed' ||
                        event.error === 'service-not-allowed' ||
                        event.error === 'audio-capture' ||
                        event.error === 'aborted'
                    ) {
                        errorHandled = true;
                        preferMediaRecorderRef.current = true;
                        console.warn(`[useGroqVoice] Switching to MediaRecorder + AI STT fallback due to SpeechRecognition error: ${event.error}`);
                        try { recognition.abort(); } catch (e) { }
                        if (!isSilentModeRef.current && statusRef.current === LiveStatus.CONNECTED && !isAiSpeakingRef.current) {
                            startMediaRecorderListening();
                        }
                    }
                    // For 'no-speech', let recognition.onend handle clean single restart (no duplicate timer!)
                };

                recognition.start();
                return;
            } catch (err) {
                console.warn('[useGroqVoice] SpeechRecognition initialization error, falling back to MediaRecorder:', err);
                preferMediaRecorderRef.current = true;
            }
        }

        // Fallback to MediaRecorder + AI STT
        await startMediaRecorderListening();
    };

    useEffect(() => {
        startListeningRef.current = startListening;
    });

    // Cleanup on unmount to prevent orphaned Vite HMR listeners
    useEffect(() => {
        return () => {
            console.log('[useGroqVoice] Unmount cleanup triggered.');
            statusRef.current = LiveStatus.DISCONNECTED;
            isListeningRef.current = false;
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                try { mediaRecorderRef.current.stop(); } catch (e) { }
            }
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(t => t.stop());
                streamRef.current = null;
            }
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                try { audioContextRef.current.close(); } catch (e) { }
                audioContextRef.current = null;
            }
            try {
                window.speechSynthesis.cancel();
            } catch (e) { }
        };
    }, []);

    const connect = useCallback(async (context?: GroqVoiceConnectOptions) => {
        if (status === LiveStatus.CONNECTED) return;

        console.log('DEBUG: Connect called with options:', typeof context === 'string' ? 'string context' : context);
        preferMediaRecorderRef.current = false;
        setStatus(LiveStatus.CONNECTING);

        let initialGreetingText = '';
        let systemPromptText = '';

        if (typeof context === 'string') {
            systemPromptText = context || '';
            fixedQuestionsRef.current = null;
            fixedQuestionIndexRef.current = 0;
        } else if (context && typeof context === 'object') {
            systemPromptText = context.systemPrompt || '';
            initialGreetingText = context.initialGreeting || '';
            
            if (context.mode === 'coding_silent') {
                setIsSilentMode(true);
            }
            if (context.fixedQuestions && context.fixedQuestions.length > 0) {
                fixedQuestionsRef.current = context.fixedQuestions;
                fixedQuestionIndexRef.current = 0;
                console.log('[useGroqVoice] Initialized College Fixed Question Mode with', context.fixedQuestions.length, 'questions.');
            } else {
                fixedQuestionsRef.current = null;
                fixedQuestionIndexRef.current = 0;
            }
        } else {
            fixedQuestionsRef.current = null;
            fixedQuestionIndexRef.current = 0;
        }

        contextRef.current = systemPromptText;
        conversationHistoryRef.current = [];

        // Root fix: resume a broken/reconnected interview instead of restarting from question 1.
        interviewSigRef.current = makeInterviewSignature(fixedQuestionsRef.current, systemPromptText);
        const restored = restoreInterviewState();
        if (restored) {
            fixedQuestionIndexRef.current = Number(restored.index) || 0;
            askedQuestionsRef.current = Array.isArray(restored.asked) ? restored.asked : [];
            conversationHistoryRef.current = Array.isArray(restored.history) ? restored.history : [];
            if (!initialGreetingText) {
                const lastAssistant = [...conversationHistoryRef.current].reverse().find(m => m.role === 'assistant');
                if (lastAssistant?.content) initialGreetingText = lastAssistant.content;
            }
            console.log(`[useGroqVoice] Resumed interview at question #${fixedQuestionIndexRef.current} (asked: ${askedQuestionsRef.current.length}).`);
        } else {
            askedQuestionsRef.current = [];
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(track => track.stop());

            setStatus(LiveStatus.CONNECTED);

            // Custom initial greeting
            if (initialGreetingText) {
                console.log('DEBUG: Using custom initial greeting:', initialGreetingText);
                conversationHistoryRef.current.push({ role: 'assistant', content: initialGreetingText });
                setLogs([{
                    id: 'init',
                    role: 'assistant',
                    text: initialGreetingText,
                    timestamp: new Date()
                }]);
                markQuestionAsked(initialGreetingText);
                speakResponse(initialGreetingText);
            }

        } catch (e) {
            console.error("DEBUG: Connection failed", e);
            setErrorDetails("Failed to access microphone. Please allow microphone access.");
            setStatus(LiveStatus.ERROR);
        }
    }, [status, setIsSilentMode]);

    const disconnect = useCallback(() => {
        console.log('DEBUG: Disconnect called');
        setStatus(LiveStatus.DISCONNECTED);
        statusRef.current = LiveStatus.DISCONNECTED;
        isListeningRef.current = false;

        try {
            window.speechSynthesis.cancel();
        } catch (e) { }
        
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            } catch (e) { }
            recognitionRef.current = null;
        }

        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            try {
                mediaRecorderRef.current.stop();
            } catch (e) { }
        }
        mediaRecorderRef.current = null;

        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }

        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            try {
                audioContextRef.current.close();
            } catch (e) { }
            audioContextRef.current = null;
        }

        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.src = '';
            audioRef.current = null;
        }

        setIsUserSpeaking(false);
        setIsAiSpeaking(false);
        setVolume(0);
    }, []);

    return {
        status,
        connect,
        disconnect,
        isUserSpeaking,
        isAiSpeaking,
        volume,
        logs,
        errorDetails,
        sendHiddenContext,
        sendMessage: async (message: string) => {
            const trimmed = (message || '').trim();
            if (!trimmed || statusRef.current !== LiveStatus.CONNECTED) return;
            if (recognitionRef.current) {
                try { recognitionRef.current.abort(); } catch { }
                recognitionRef.current = null;
            }
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                try { mediaRecorderRef.current.stop(); } catch { }
            }
            isListeningRef.current = false;
            setIsUserSpeaking(false);
            setVolume(0);
            await handleUserMessage(trimmed);
        },
        apiLabel,
        isSilentMode,
        setIsSilentMode,
        submitCurrentSpeech,
        speakText: speakResponse,
        manualSubmitMode,
        setManualSubmitMode,
        speechRate,
        setSpeechRate
    };
}
