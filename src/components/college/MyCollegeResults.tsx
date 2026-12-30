import { useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MyCollegeResult } from "@/services/collegeService";

const STATES: Record<MyCollegeResult["state"], string> = {
  scored: "",
  submitted: "Submitted",
  checking: "Score not ready yet",
  review: "Your college is reviewing it",
};

/** How many are listed before "Show all". */
const SHOWN = 3;

/** The AI interviews this student finished for their college, newest first, each with a way back to its report. */
export default function MyCollegeResults({ results }: { results: MyCollegeResult[] }) {
  const [all, setAll] = useState(false);
  if (!results.length) return null;
  return (
    <Card className="bg-card/50 backdrop-blur-xl border border-border/50 rounded-2xl shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
          <GraduationCap className="w-5 h-5 text-[#0F6B38] dark:text-emerald-400" />
          My college interview reports
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">The AI interviews you finished for your college.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {(all ? results : results.slice(0, SHOWN)).map((r) => (
          <div key={r.driveId} className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-secondary/10 border border-border/40">
            <div className="min-w-0">
              <p className="break-words font-bold text-sm text-foreground">{r.title}{r.collegeName ? ` · ${r.collegeName}` : ""}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {[r.completedAt && new Date(r.completedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), STATES[r.state]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {r.score !== null && <b className="text-sm tabular-nums text-foreground">{r.score}%</b>}
              <Button asChild size="sm" variant="ghost" className="h-8 text-xs text-[#0F6B38] dark:text-emerald-400 hover:text-[#0B572D] dark:hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg font-semibold">
                <Link to={`/college/assessment/${r.driveId}`}>{r.state === "review" ? "See status" : "See report"}</Link>
              </Button>
            </div>
          </div>
        ))}
        {results.length > SHOWN && (
          <Button size="sm" variant="outline" className="w-full rounded-lg text-xs font-semibold" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show less" : `Show all ${results.length}`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
