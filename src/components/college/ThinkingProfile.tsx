import type { ThinkingScore } from "@/services/collegeService";

/** How the student thought, area by area. Shown for Business Thinking interviews. */
export function ThinkingProfile({ scores }: { scores?: ThinkingScore[] }) {
  if (!scores?.length) return null;
  return (
    <section className="rounded-xl border border-border bg-card p-4 text-left">
      <h3 className="text-sm font-semibold text-foreground">Thinking profile</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Scored on reasoning only. There are no correct answers, and English or accent does not affect the score.
      </p>
      <dl className="mt-3 space-y-3">
        {scores.map((item) => (
          <div key={item.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <dt className="font-medium text-foreground">{item.label}</dt>
              <dd className="font-semibold tabular-nums text-foreground">{item.score === null ? "Not seen" : `${item.score}%`}</dd>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${item.score ?? 0}%` }} />
            </div>
            {item.note && <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>}
            {item.quote && <p className="mt-0.5 text-xs italic text-muted-foreground">From the interview: “{item.quote}”</p>}
          </div>
        ))}
      </dl>
    </section>
  );
}
