import { useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EVENT_LABELS, MAX_WARNINGS, type ProctoringReport } from "@/types/proctoring";

interface Props {
  proctoring?: ProctoringReport;
  /** Older interviews only stored a count. */
  antiCheatViolations?: number;
  /** Lets the college settle an interview that ended after three warnings. */
  onDecide?: (decision: "cleared" | "disqualified") => Promise<void>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function ProctoringReview({ proctoring, antiCheatViolations, onDecide }: Props) {
  const [saving, setSaving] = useState(false);
  const count = proctoring?.warnings ?? antiCheatViolations;
  if (typeof count !== "number") return null;

  const decide = async (decision: "cleared" | "disqualified") => {
    if (!onDecide) return;
    setSaving(true);
    try {
      await onDecide(decision);
      toast.success(decision === "cleared" ? "Cleared. The interview now counts." : "The student is disqualified.");
    } catch (err) {
      toast.error((err as Error).message || "Could not save the decision. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const events = proctoring?.events || [];
  const lookedAway = events.filter((e) => e.type.startsWith("LOOK_"));
  const awaySeconds = lookedAway.reduce((sum, e) => sum + (e.durationSeconds || 0), 0);
  const review = proctoring?.review;
  const Icon = count === 0 ? ShieldCheck : ShieldAlert;

  return (
    <section className="rounded-xl border border-border bg-card text-sm">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h4 className="flex items-center gap-2 font-semibold">
          <Icon className={`h-4 w-4 ${count === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`} />
          Proctoring
        </h4>
        <span className="font-semibold tabular-nums">
          {count === 0 ? "No warnings" : proctoring ? `${count} of ${MAX_WARNINGS} warnings` : `${count} violation${count > 1 ? "s" : ""}`}
        </span>
      </div>

      {proctoring && (
        <p className="border-t border-border px-4 py-3 text-muted-foreground">
          {!proctoring.eyeTrackingWorked
            ? "Eye tracking did not run in this interview, because the camera was off or not supported."
            : lookedAway.length === 0
              ? "Eye tracking: no long looks away from the screen."
              : `Eye tracking: looked away ${lookedAway.length} time${lookedAway.length > 1 ? "s" : ""}, ${awaySeconds} seconds in total. Eye tracking can be wrong, so check the recording.`}
        </p>
      )}

      {events.length > 0 && (
        <ol className="max-h-56 divide-y divide-border overflow-y-auto border-t border-border">
          {events.map((e, idx) => (
            <li key={idx} className="flex items-baseline gap-3 px-4 py-2">
              <span className="w-16 shrink-0 tabular-nums text-muted-foreground">
                {e.offsetSeconds !== undefined
                  ? clock(e.offsetSeconds)
                  : new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="flex-1">
                {EVENT_LABELS[e.type] || e.type}
                {e.durationSeconds ? <span className="text-muted-foreground"> for {e.durationSeconds}s</span> : null}
              </span>
              {e.warning && <span className="shrink-0 font-semibold text-rose-700 dark:text-rose-400">Warning {e.warning}</span>}
            </li>
          ))}
        </ol>
      )}

      {proctoring?.endedByWarnings && (
        <div className="border-t border-border px-4 py-3">
          <p>
            {review === "cleared"
              ? "You reviewed and cleared this interview."
              : review === "disqualified"
                ? "You reviewed this interview and disqualified the student."
                : "The interview ended at the third warning. Watch the recording, then decide."}
          </p>
          {onDecide && (
            <div className="mt-3 flex flex-wrap gap-2">
              {review !== "cleared" && (
                <Button size="sm" variant="outline" disabled={saving} onClick={() => void decide("cleared")}>
                  Clear and count the interview
                </Button>
              )}
              {review !== "disqualified" && (
                <Button size="sm" variant="destructive" disabled={saving} onClick={() => void decide("disqualified")}>
                  Disqualify
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
