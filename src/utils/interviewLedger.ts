// Pure helpers for interview progress persistence + question-repeat prevention.
// No React / browser dependencies, so this module is unit-testable in Node.

export const IV_STATE_PREFIX = 'voke_iv_state::';
export const IV_STATE_TTL_MS = 8 * 60 * 60 * 1000; // resume a broken interview for up to 8 hours

export function normalizeQuestion(text: string): string {
    return (text || '')
        .toLowerCase()
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// The actual question sentence (last "?" segment) so greetings/transitions don't fool the ledger.
export function questionStem(text: string): string {
    const parts = (text || '').match(/[^.?!]*\?/g);
    return normalizeQuestion(parts && parts.length > 0 ? parts[parts.length - 1] : text);
}

export function isSameQuestion(a: string, b: string): boolean {
    const na = questionStem(a);
    const nb = questionStem(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const shorter = na.length < nb.length ? na : nb;
    const longer = na.length < nb.length ? nb : na;
    return shorter.length >= 20 && longer.includes(shorter);
}

// Speak long college-uploaded questions in a short spoken form; the full text stays on screen.
export function shortenForSpeech(text: string): string {
    const words = (text || '').split(/\s+/).filter(Boolean);
    if (words.length <= 35) return text;
    const firstQuestion = (text || '').match(/^[^.?!]*\?/);
    if (firstQuestion && firstQuestion[0].split(/\s+/).length >= 6) {
        return firstQuestion[0].trim();
    }
    return words.slice(0, 32).join(' ') + '?';
}

export function makeInterviewSignature(fixedQuestions: string[] | null, systemPrompt: string): string {
    return `${fixedQuestions?.length || 0}|${normalizeQuestion(fixedQuestions?.[0] || '').slice(0, 40)}|${normalizeQuestion(systemPrompt).slice(0, 40)}`;
}

// Picks the next question index, skipping anything already asked (duplicate rows in uploaded data).
export function nextUnaskedIndex(questions: string[], currentIndex: number, asked: string[]): number {
    let next = currentIndex + 1;
    while (next < questions.length && asked.some((q) => isSameQuestion(q, questions[next]))) {
        next++;
    }
    return next;
}

// Deadline rule: expired only when today is strictly after the deadline date.
// Deadline day itself (and missing deadline) stays open.
export function isDriveExpired(deadlineDate: string | null | undefined, now: Date = new Date()): boolean {
    const deadlineOnly = String(deadlineDate || '').split('T')[0].trim();
    if (!deadlineOnly) return false;
    const todayOnly = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return todayOnly > deadlineOnly;
}
