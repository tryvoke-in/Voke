import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Report, roomCalls, RoomInfo } from "@/services/interviewService";

interface Props {
  info: RoomInfo;
  calls: ReturnType<typeof roomCalls>;
  notes: string;
  onChange: () => unknown;
}

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** The interviewer's side: the AI draft, edits, the decision and sending it to the candidate. */
export default function InterviewReport({ info, calls, notes, onChange }: Props) {
  const [draft, setDraft] = useState<Report | null>(info.report ?? null);
  const [strengths, setStrengths] = useState((info.report?.strengths || []).join("\n"));
  const [improvements, setImprovements] = useState((info.report?.improvements || []).join("\n"));
  const [decision, setDecision] = useState(info.decision || "");
  const [busy, setBusy] = useState(false);

  const fill = (report: Report) => {
    setDraft(report);
    setStrengths(report.strengths.join("\n"));
    setImprovements(report.improvements.join("\n"));
  };
  // A report made in another tab appears here, without overwriting edits in progress.
  useEffect(() => {
    if (!draft && info.report) fill(info.report);
  }, [info.report, draft]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      await onChange();
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
  };

  const save = (release: boolean) =>
    run(() => calls.save({
      report: draft && { ...draft, strengths: lines(strengths), improvements: lines(improvements) },
      privateNotes: notes, decision, release,
    }), release ? "Feedback sent to the candidate." : "Saved.");

  return (
    <div className="space-y-3 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">Report</h2>
        <Button size="sm" disabled={busy}
          onClick={() => (!draft || window.confirm("Replace the current report with a new AI draft?")) &&
            run(async () => fill((await calls.report(notes)).report), "Draft ready. Please check it.")}>
          {busy ? "Working..." : draft ? "Write again with AI" : "Write report with AI"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{info.lines?.length || 0} parts of speech noted. AI can be wrong: check before sending.</p>

      {draft && (
        <>
          <p className="text-muted-foreground">
            Technical {draft.scores.technical ?? "–"}/10 · Problem solving {draft.scores.problemSolving ?? "–"}/10 · Communication {draft.scores.communication ?? "–"}/10
          </p>
          <label className="block space-y-1">Summary for the college
            <Textarea rows={4} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
          </label>
          {draft.questions.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Questions and answers</summary>
              {draft.questions.map((q, i) => (
                <div key={i} className="mt-2 border-t pt-2">
                  <p className="font-medium">{q.question}</p>
                  <p>{q.answer}</p>
                  <p className="text-muted-foreground">{q.comment}</p>
                </div>
              ))}
            </details>
          )}
          <label className="block space-y-1">Message to the candidate
            <Textarea rows={4} value={draft.studentSummary} onChange={(e) => setDraft({ ...draft, studentSummary: e.target.value })} />
          </label>
          <label className="block space-y-1">Strengths (one per line, candidate sees this)
            <Textarea rows={3} value={strengths} onChange={(e) => setStrengths(e.target.value)} />
          </label>
          <label className="block space-y-1">How to improve (one per line, candidate sees this)
            <Textarea rows={3} value={improvements} onChange={(e) => setImprovements(e.target.value)} />
          </label>
        </>
      )}

      {!!info.lines?.length && (
        <details>
          <summary className="cursor-pointer font-medium">Transcript</summary>
          {info.lines.map((l, i) => <p key={i}><b>{l.speaker}:</b> {l.text}</p>)}
        </details>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <select className="h-9 rounded-md border bg-background px-2" aria-label="Decision" value={decision} onChange={(e) => setDecision(e.target.value)}>
          <option value="">Decision...</option>
          <option value="select">Select</option>
          <option value="hold">Hold</option>
          <option value="reject">Reject</option>
        </select>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => save(false)}>Save</Button>
        <Button size="sm" disabled={busy || !draft || !decision}
          onClick={() => window.confirm("Send this feedback and result to the candidate?") && save(true)}>
          {info.released ? "Send update" : "Send to candidate"}
        </Button>
        {info.released && <span className="text-xs text-muted-foreground">Sent</span>}
      </div>
    </div>
  );
}
