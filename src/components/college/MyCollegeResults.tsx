import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { MyCollegeResult } from "@/services/collegeService";

const STATES: Record<MyCollegeResult["state"], string> = {
  scored: "",
  submitted: "Submitted",
  checking: "Score not ready yet",
  review: "Your college is reviewing it",
};

/** The AI interviews this student finished for their college, each with a way back to its report. */
export default function MyCollegeResults({ results }: { results: MyCollegeResult[] }) {
  if (!results.length) return null;
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5" aria-label="My college interview reports">
      <h2 className="font-semibold">My college interview reports</h2>
      {results.map((r) => (
        <div key={r.driveId} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          <div className="min-w-0">
            <p className="break-words font-medium">{r.title}{r.collegeName ? ` · ${r.collegeName}` : ""}</p>
            <p className="text-muted-foreground">
              {[r.completedAt && new Date(r.completedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), STATES[r.state]].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {r.score !== null && <b className="text-lg tabular-nums">{r.score}%</b>}
            <Button asChild size="sm"><Link to={`/college/assessment/${r.driveId}`}>{r.state === "review" ? "See status" : "See report"}</Link></Button>
          </div>
        </div>
      ))}
    </section>
  );
}
