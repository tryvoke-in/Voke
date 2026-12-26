import { Loader2, Mic, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { scoreColor } from "@/components/college/scoreStyle";

function scoreGradient(score: number) {
  if (score >= 80) return "from-green-500 to-emerald-500";
  if (score >= 60) return "from-yellow-500 to-orange-500";
  return "from-red-500 to-pink-500";
}

interface ScoreCardProps {
  score: number;
  title: string;
  date?: string;
  syncing?: boolean;
  /** Hide the number (tracks that are not scored). */
  showScore?: boolean;
}

/** Score card, same look as the regular voice-interview results page. */
export function ScoreCard({ score, title, date, syncing, showScore = true }: ScoreCardProps) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <Card className="bg-card dark:bg-card/30 backdrop-blur-xl border-border dark:border-border/50 shadow-sm overflow-hidden relative">
      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-blue-500/5" />
      <CardContent className="pt-8 pb-8 text-center relative z-10">
        <h3 className="text-lg font-medium text-muted-foreground mb-6">{title}</h3>
        {showScore && (
          <div className="relative w-40 h-40 mx-auto mb-6 flex items-center justify-center">
            <div className={`absolute inset-0 rounded-full opacity-20 bg-gradient-to-br ${scoreGradient(pct)} blur-xl`} />
            <div className="w-full h-full rounded-full border-4 border-muted flex items-center justify-center bg-background/50 backdrop-blur-sm relative">
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className={`text-transparent stroke-current ${scoreColor(pct)}`}
                  strokeDasharray={`${pct * 2.89} 289`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="text-center">
                <span className={`text-4xl font-bold block ${scoreColor(pct)}`}>{pct}</span>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">Score</span>
              </div>
            </div>
          </div>
        )}
        <div className="flex justify-center gap-2 flex-wrap">
          <span className="px-3 py-1 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-500 text-xs font-medium border border-sky-500/20">
            Assessment Submitted
          </span>
          <span className="px-3 py-1 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-500 text-xs font-medium border border-blue-500/20">
            {date || new Date().toLocaleDateString()}
          </span>
        </div>
        {syncing && (
          <p className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Finalizing video upload — keep this tab open
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Small /100 metric card, same as Communication / Content Quality on the regular page. */
export function MetricCard({ label, value, kind }: { label: string; value: number; kind: "communication" | "problem" }) {
  const Icon = kind === "communication" ? Mic : TrendingUp;
  return (
    <Card className="bg-card dark:bg-card/30 backdrop-blur-xl border-border dark:border-border/50 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400" />
          <span className="text-xs font-semibold uppercase tracking-wider">{label}</span>
        </div>
        <div className="flex items-end gap-2 mb-2">
          <span className={`text-3xl font-bold ${scoreColor(value)}`}>{value}</span>
          <span className="text-xs text-muted-foreground mb-1">/100</span>
        </div>
        <Progress value={value} className="h-2 bg-muted" />
      </CardContent>
    </Card>
  );
}
