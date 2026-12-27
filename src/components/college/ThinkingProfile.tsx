import { Brain } from "lucide-react";
import type { ThinkingScore } from "@/services/collegeService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { scoreColor } from "@/components/college/scoreStyle";

/** Area by area scores: how the student thought, or how well they match the job for job description interviews. */
export function ThinkingProfile({ scores, forJob = false }: { scores?: ThinkingScore[]; forJob?: boolean }) {
  if (!scores?.length) return null;
  return (
    <Card className="bg-card dark:bg-card/30 backdrop-blur-xl border-border dark:border-border/50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Brain className="w-5 h-5 text-sky-700 dark:text-sky-500" />
          {forJob ? "Match with the job" : "Thinking Profile"}
        </CardTitle>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {forJob
            ? `${scores.some((s) => s.label === "Resume match") ? "The interview counts for 80% of the score and the resume for 20%." : "Scored against the job description."} English or accent does not affect the score.`
            : "Scored on reasoning only. There are no correct answers, and English or accent does not affect the score."}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {scores.map((item) => (
          <div key={item.label} className="space-y-2">
            <div className="flex items-end justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
              {item.score === null ? (
                <span className="text-xs text-muted-foreground">Not seen</span>
              ) : (
                <span className="text-sm">
                  <span className={`text-2xl font-bold ${scoreColor(item.score)}`}>{item.score}</span>
                  <span className="text-xs text-muted-foreground">/100</span>
                </span>
              )}
            </div>
            <Progress value={item.score ?? 0} className="h-2 bg-muted" />
            {item.note && <p className="text-sm text-muted-foreground leading-relaxed">{item.note}</p>}
            {item.quote && (
              <p className="border-l-2 border-border pl-3 text-xs italic text-muted-foreground">“{item.quote}”</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
