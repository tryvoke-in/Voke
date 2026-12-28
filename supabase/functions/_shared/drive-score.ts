/**
 * The score of a college interview, kept on the server between scoring and saving.
 * The student's browser asks for both, so it must never be the one to say what the score was.
 * Rows are only reachable with the service role.
 */
export const SCORE_STATUS = "college_interview_score";
export const scoreKey = (driveId: string, email: string) => `${driveId}__${email.toLowerCase().trim()}@score.voke.internal`;

/** Everything in a saved result that comes from the scoring, and nothing the browser may change. */
export interface DriveScore {
  score: number;
  feedback: string;
  detailedScores: Record<string, unknown>;
  answers: unknown[];
}

export const writtenFeedback = (summary: string, strengths: string[], improvements: string[]) => [
  summary,
  strengths.length ? `What went well: ${strengths.join(" ")}` : "",
  improvements.length ? `Work on next: ${improvements.join(" ")}` : "",
].filter(Boolean).join("\n\n");

/** Throws when it cannot be saved, so the student is asked to try scoring again. */
// deno-lint-ignore no-explicit-any
export async function keepDriveScore(db: any, driveId: string, email: string | undefined, collegeName: unknown, value: DriveScore) {
  if (!email) throw new Error("The student has no email address");
  const { error } = await db.from("waitlist").upsert(
    { email: scoreKey(driveId, email), college_name: String(collegeName || ""), phone_number: JSON.stringify(value), status: SCORE_STATUS },
    { onConflict: "email" },
  );
  if (error) throw new Error(`Could not keep the score: ${error.message}`);
}
