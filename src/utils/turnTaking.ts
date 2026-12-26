// Pure helpers that decide when the candidate has finished talking. No React or browser
// dependencies, so the rules can be tested in Node.

/** Silence after a finished-sounding answer. */
export const TURN_END_MS = 1200;
/** Silence after a very short reply, which is often only the start of an answer. */
const SHORT_REPLY_MS = 1800;
/** Silence after words that promise more ("and", "because", "um"). */
const UNFINISHED_MS = 2800;
/** Silence after the candidate asks for time to think. */
const THINKING_MS = 9000;
/** Used when only the microphone level is known, not the words. */
export const TURN_END_BY_VOLUME_MS = 1800;
/** With no speech at all after a question, the interviewer reassures the candidate once. */
export const NUDGE_AFTER_MS = 20000;

const words = (text: string) => (text || '').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);

const UNFINISHED_ENDINGS = new Set([
    'and', 'but', 'so', 'because', 'or', 'if', 'then', 'when', 'while', 'which', 'that', 'with', 'for', 'to', 'of', 'in', 'on',
    'at', 'by', 'from', 'as', 'than', 'the', 'a', 'an', 'my', 'our', 'their', 'is', 'are', 'was', 'were', 'will', 'would',
    'can', 'could', 'should', 'like', 'um', 'umm', 'uh', 'uhh', 'hmm', 'er', 'also', 'plus', 'maybe', 'basically', 'i', 'we', 'they',
]);
const COMPLETE_SHORT = /^(yes|no|yeah|nope|ok|okay|sure|that's it|that's all|i don't know|i do not know|no idea|not sure|i'm done|skip|next question|can you repeat( that| the question)?|please repeat)$/;
const ASKS_FOR_TIME = /\b(let me think|let me see|give me (a|one|some) (moment|second|minute|sec|time)|(one|a|just a) (moment|second|minute|sec)|hold on|i need (a|some) (moment|time|minute))( please| about (it|this|that))?$/;

/** How long to wait in silence before treating what was said as a complete answer. */
export function endOfTurnDelay(transcript: string): number {
    const spoken = words(transcript);
    const text = spoken.join(' ');
    if (ASKS_FOR_TIME.test(text)) return THINKING_MS;
    if (COMPLETE_SHORT.test(text)) return TURN_END_MS;
    if (UNFINISHED_ENDINGS.has(spoken[spoken.length - 1])) return UNFINISHED_MS;
    return spoken.length <= 3 ? SHORT_REPLY_MS : TURN_END_MS;
}

/**
 * True when the candidate kept talking after their answer was sent. Speech recognition may
 * still correct a word or two of the old answer, so one extra word is not enough.
 */
export function hasContinued(sentText: string, currentText: string): boolean {
    return words(currentText).length >= words(sentText).length + 2;
}

export const sameWords = (a: string, b: string): boolean => words(a).join(' ') === words(b).join(' ');

/** Picks the most natural English voice the browser offers. */
export function pickVoice<T extends { name: string; lang: string }>(voices: T[]): T | undefined {
    const rank = (v: T) => {
        const lang = v.lang.replace('_', '-').toLowerCase();
        if (!lang.startsWith('en')) return -1;
        let score = lang === 'en-in' ? 3 : lang === 'en-gb' || lang === 'en-us' ? 2 : 0;
        if (/natural|neural/i.test(v.name)) score += 40;
        else if (/premium/i.test(v.name)) score += 35;
        else if (/enhanced|siri/i.test(v.name)) score += 30;
        else if (/google/i.test(v.name)) score += 20;
        else if (/samantha|daniel|karen|rishi|veena/i.test(v.name)) score += 10;
        return score;
    };
    const best = voices.reduce<{ voice?: T; score: number }>((top, voice) => {
        const score = rank(voice);
        return score > top.score ? { voice, score } : top;
    }, { score: -1 });
    return best.voice || voices[0];
}
