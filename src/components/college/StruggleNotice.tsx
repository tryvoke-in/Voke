import { TrendingDown } from "lucide-react";
import type { ScheduledDriveCandidate } from "@/services/collegeService";

type Result = Pick<ScheduledDriveCandidate, "answers" | "detailedScores">;
const name = (level: string) => level[0].toUpperCase() + level.slice(1);

/** "Hard to Medium" when the level was lowered for this student, otherwise nothing. */
export function loweredLevel(detailedScores: Result["detailedScores"]): string | null {
  const change = detailedScores?.levelChange;
  return change && change.from !== change.to ? `${name(change.from)} to ${name(change.to)}` : null;
}

/** Tells the college that a student got stuck, on which questions, and whether the level was lowered. */
export function StruggleNotice({ answers = [], detailedScores }: Result) {
  const lowered = loweredLevel(detailedScores);
  const stuck = answers.filter((a) => a.struggled);
  // One hard moment is normal and not worth a warning.
  if (!lowered && stuck.length < 2) return null;
  return (
    <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 sm:p-6">
      <h3 className="flex items-center gap-2 text-base font-bold">
        <TrendingDown className="h-4 w-4 text-amber-700 dark:text-amber-300" />
        {lowered ? `Struggled, so the level went from ${lowered}` : "Struggled with some questions"}
      </h3>
      {stuck.length > 0 && (
        <>
          <p className="mt-2 text-sm text-muted-foreground">Got stuck on:</p>
          <ul className="mt-1.5 space-y-2 text-sm leading-relaxed">
            {stuck.map((a, i) => (
              <li key={a.questionId || i} className="flex gap-2.5"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                <span>{a.question}{a.level && <span className="ml-1.5 whitespace-nowrap text-xs font-semibold text-muted-foreground">{name(a.level)}</span>}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
