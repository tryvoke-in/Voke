/**
 * One place that knows how to read an interview's scores.
 *
 * Every current interview type saves to `interview_sessions`, but the columns do
 * not mean the same thing everywhere (`confidence_score` holds problem solving
 * for Pro, and held the technical score for older Elite rows). The evaluator's
 * own numbers in `analysis_result.metrics` are unambiguous, so they win.
 * `video_interview_sessions` is legacy: still read, no longer written.
 */

export type ProgressKind = "Text" | "Adaptive" | "Pro" | "Elite" | "College" | "Video" | "Peer";

export const KIND_LABELS: Record<ProgressKind, string> = {
  Text: "Text Interview",
  Adaptive: "Adaptive Interview",
  Pro: "Pro Interview",
  Elite: "Elite Prep",
  College: "College Assessment",
  Video: "Video Practice",
  Peer: "Peer Interview",
};

export type SkillKey = "technical" | "communication" | "problemSolving" | "bodyLanguage";
export type Skills = Record<SkillKey, number | null>;

export const SKILLS: { key: SkillKey; label: string; practice: { label: string; path: string } }[] = [
  { key: "technical", label: "Technical Accuracy", practice: { label: "Practise questions", path: "/question-practice" } },
  { key: "communication", label: "Communication", practice: { label: "Practise out loud", path: "/voice-assistant" } },
  { key: "problemSolving", label: "Problem Solving", practice: { label: "Solve today's challenge", path: "/daily-challenge" } },
  { key: "bodyLanguage", label: "Body Language", practice: { label: "Practise on camera", path: "/voice-assistant" } },
];

export interface ProgressSession {
  id: string;
  kind: ProgressKind;
  title: string;
  date: string;
  /** null means the interview was never scored, which is not the same as 0. */
  score: number | null;
  skills: Skills;
  durationSeconds: number | null;
  resultPath: string | null;
}

type Row = Record<string, any>;

const toScore = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
};

/** Score columns were saved as 0 when there was nothing to save. */
const positive = (value: unknown): number | null => toScore(value) || null;

export const getKind = (row: Row): ProgressKind => {
  if (row.interview_type === "elite_interview") return "Elite";
  if (row.interview_type === "college_assessment") return "College";
  if (row.interview_type === "pro_interview" || row.interview_mode === "voice") return "Pro";
  if (row.interview_type === "timed_video") return "Video";
  // Only Adaptive sets interview_mode to "text".
  return row.interview_mode === "text" ? "Adaptive" : "Text";
};

export const getResultPath = (id: string, kind: ProgressKind): string | null => {
  switch (kind) {
    case "Text":
    case "Adaptive":
      return `/interview/results/${id}`;
    case "Pro":
      return `/voice-interview/results/${id}`;
    case "Elite":
      return `/voice-interview/results/${id}?from=elite`;
    case "Video":
      return `/video-interview/results/${id}`;
    // Colleges decide what candidates see, and peer sessions have no results page.
    default:
      return null;
  }
};

export const fromInterviewRow = (row: Row): ProgressSession => {
  const kind = getKind(row);
  const analysis: Row = row.analysis_result || {};
  const metrics: Row | null = row.metrics ?? analysis.metrics ?? null;
  const visionScore = row.vision_score ?? analysis.visionTelemetry?.overallNonVerbalScore;
  const bodyScore = row.body_score ?? analysis.body_language_score;
  const bodyMeasured = row.body_measured ?? analysis.body_language_measured;

  // Elite used to invent a body language score when no camera data existed.
  const bodyLanguage = kind === "Elite" && !bodyMeasured ? positive(visionScore) : positive(bodyScore);

  return {
    id: row.id,
    kind,
    title: row.role && row.role !== "General" ? row.role : KIND_LABELS[kind],
    date: row.created_at,
    score: positive(row.overall_score),
    skills: {
      technical: toScore(metrics?.technical_accuracy) ?? (kind === "Elite" ? positive(row.confidence_score) : null),
      communication: toScore(metrics?.communication) ?? positive(row.delivery_score),
      problemSolving:
        toScore(metrics?.problem_solving) ?? (kind === "Elite" ? null : positive(row.confidence_score)),
      bodyLanguage,
    },
    durationSeconds: Number(row.total_duration_seconds) || null,
    resultPath: kind === "Video" ? `/timed-interview/results/${row.id}` : getResultPath(row.id, kind),
  };
};

export const fromLegacyVideoRow = (row: Row): ProgressSession => ({
  id: row.id,
  kind: "Video",
  title: row.question || row.role || KIND_LABELS.Video,
  date: row.created_at,
  score: positive(row.overall_score),
  skills: {
    technical: null,
    communication: positive(row.delivery_score),
    problemSolving: null,
    bodyLanguage: positive(row.body_language_score),
  },
  durationSeconds: Number(row.duration_seconds) || null,
  resultPath: getResultPath(row.id, "Video"),
});

/** Peer ratings are 1-5, so they are scaled to match everything else. */
export const fromPeerRow = (row: Row, userId: string): ProgressSession => {
  const rating: Row | undefined = row.peer_interview_ratings?.find((r: Row) => r.rated_user_id === userId);
  const scale = (value: unknown) => positive(Number(value) * 20);
  return {
    id: row.id,
    kind: "Peer",
    title: row.title || KIND_LABELS.Peer,
    date: row.scheduled_at || row.created_at,
    score: scale(rating?.overall_score),
    skills: {
      technical: scale(rating?.technical_score),
      communication: scale(rating?.communication_score),
      problemSolving: scale(rating?.problem_solving_score),
      bodyLanguage: null,
    },
    durationSeconds: Number(row.duration_minutes) * 60 || null,
    resultPath: null,
  };
};

const average = (values: number[]): number | null =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

export interface ProgressSummary {
  total: number;
  averageScore: number | null;
  bestScore: number | null;
  /** Recent average minus early average, up to 3 interviews each side. */
  improvement: number | null;
  skills: Skills;
  weakest: SkillKey | null;
}

/** Expects sessions oldest first. */
export const summarize = (sessions: ProgressSession[]): ProgressSummary => {
  const scores = sessions.map((s) => s.score).filter((s): s is number => s !== null);
  const span = Math.min(3, Math.floor(scores.length / 2));

  const skills = {} as Skills;
  for (const { key } of SKILLS) {
    skills[key] = average(sessions.map((s) => s.skills[key]).filter((v): v is number => v !== null));
  }
  const measured = SKILLS.filter(({ key }) => skills[key] !== null);
  const weakest = measured.length > 1 ? measured.reduce((a, b) => (skills[b.key]! < skills[a.key]! ? b : a)).key : null;

  return {
    total: sessions.length,
    averageScore: average(scores),
    bestScore: scores.length ? Math.max(...scores) : null,
    improvement: span ? average(scores.slice(-span))! - average(scores.slice(0, span))! : null,
    skills,
    weakest,
  };
};
