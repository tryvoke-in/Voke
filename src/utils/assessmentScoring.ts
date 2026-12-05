export interface CandidateResponseAnalysis {
  totalResponses: number;
  dontKnowCount: number;
  shortResponseCount: number;
  substantiveCount: number;
  isSevereFailure: boolean;
  baselineScore: number;
}

const STANDALONE_REFUSALS = new Set([
  "skip",
  "skip it",
  "skip this",
  "skip question",
  "pass",
  "pass it",
  "pass on this",
  "idk",
  "don't know",
  "dont know",
  "i don't know",
  "i dont know",
  "no idea",
  "have no idea",
  "i have no idea",
  "not sure",
  "i'm not sure",
  "im not sure",
  "no clue",
  "haven't studied",
  "havent studied",
  "haven't prepared",
  "havent prepared",
  "don't remember",
  "dont remember",
  "cannot answer",
  "can't answer",
  "cant answer",
  "no answer",
  "leave this",
  "leave it",
  "next question",
  "none",
  "nothing",
  "na",
  "n/a",
]);

const EXPLICIT_REFUSAL_REGEX =
  /\b(i\s+(?:really\s+)?don'?t\s+know|have\s+no\s+idea|no\s+clue\s+(?:about|at\s+all)|haven'?t\s+(?:studied|prepared)|can'?t\s+answer|cannot\s+answer|skip\s+this\s+question|pass\s+on\s+this\s+question|leave\s+this\s+question)\b/i;

/**
 * Returns true ONLY when the candidate genuinely skipped or refused to answer,
 * avoiding substring false positives on technical terms such as "password",
 * "bypass", "passing", "passed", "passport", or "skipping".
 */
export function isNonAnswerOrRefusal(response: string): boolean {
  const normalized = (response || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return true;

  const cleanedNoPunct = normalized.replace(/[^a-z0-9'\s/]/g, "").trim();
  const words = cleanedNoPunct.split(/\s+/).filter(Boolean);

  if (words.length <= 5 && STANDALONE_REFUSALS.has(cleanedNoPunct)) {
    return true;
  }

  // Only treat longer turns as a refusal if explicit refusal wording appears without real explanation
  if (words.length <= 16 && EXPLICIT_REFUSAL_REGEX.test(normalized)) {
    return true;
  }

  return false;
}

/**
 * Summarizes candidate conversational turns accurately without penalizing valid technical vocabulary.
 */
export function analyzeCandidateResponses(userResponses: string[]): CandidateResponseAnalysis {
  let dontKnowCount = 0;
  let shortResponseCount = 0;
  let substantiveCount = 0;

  for (const raw of userResponses) {
    const resp = (raw || "").trim();
    const words = resp.split(/\s+/).filter(Boolean);
    if (isNonAnswerOrRefusal(resp)) {
      dontKnowCount++;
    } else if (words.length <= 4 || resp.length < 15) {
      shortResponseCount++;
    } else {
      substantiveCount++;
    }
  }

  const totalResponses = userResponses.length;
  const isSevereFailure =
    totalResponses === 0 ||
    substantiveCount === 0 ||
    (dontKnowCount >= Math.max(2, Math.ceil(totalResponses * 0.5)) &&
      substantiveCount < Math.ceil(totalResponses * 0.4));

  let baselineScore = 0;
  if (totalResponses === 0) {
    baselineScore = 0;
  } else if (isSevereFailure) {
    baselineScore = Math.min(28, Math.max(5, Math.round(15 - dontKnowCount * 3 + substantiveCount * 4)));
  } else if (dontKnowCount > 0) {
    baselineScore = Math.min(82, Math.max(35, Math.round(62 + (substantiveCount - dontKnowCount * 2) * 3)));
  } else {
    baselineScore = Math.min(88, Math.max(58, 62 + substantiveCount * 4));
  }

  return {
    totalResponses,
    dontKnowCount,
    shortResponseCount,
    substantiveCount,
    isSevereFailure,
    baselineScore,
  };
}

/**
 * Enforces integrity caps strictly for severe non-attempts and confirmed anti-cheat strikes,
 * preserving full merit-based AI scores for genuine interviewees.
 */
export function finalizeAssessmentScore(params: {
  rawScore: number;
  isSevereFailure: boolean;
  antiCheatViolations: number;
  benchmark: number;
}): { score: number; passed: boolean } {
  let score = Math.round(params.rawScore);
  if (params.isSevereFailure) {
    score = Math.min(score, 28);
  }
  if (params.antiCheatViolations >= 3) {
    score = Math.min(20, score);
  } else if (params.antiCheatViolations > 0) {
    score = Math.max(10, score - params.antiCheatViolations * 12);
  }
  score = Math.min(100, Math.max(0, Math.round(score)));
  const passed =
    !params.isSevereFailure &&
    params.antiCheatViolations < 3 &&
    score >= params.benchmark;

  return { score, passed };
}
