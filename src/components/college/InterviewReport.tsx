import { useEffect, useRef, useState } from "react";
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
  // The version of the report this screen is editing; saving an older one is refused.
  const [version, setVersion] = useState(info.version ?? 0);

  const fill = (report: Report) => {
    setDraft(report);
    setStrengths(report.strengths.join("\n"));
    setImprovements(report.improvements.join("\n"));
  };
  // A report made elsewhere (the video analysis, another tab) appears here.
  const serverReport = JSON.stringify(info.report ?? null);
  const analysing = info.analysis === "running";
  const previous = useRef(info.analysis);
  useEffect(() => {
    const finished = previous.current === "running" && info.analysis === "done";
    previous.current = info.analysis;
    if (info.report && (!draft || finished)) {
      fill(info.report);
      setVersion(info.version ?? 0);
      setDecision((d) => d || info.decision || "");
    }
  }, [serverReport, info.analysis]);

  const player = useRef<HTMLVideoElement>(null);
  const [part, setPart] = useState(0);
  const seek = useRef(0);
  const videos = info.videos || [];
  // Signed links change on every refresh, so the player only follows the chosen part.
  const [source, setSource] = useState("");
  useEffect(() => {
    if (videos[part]) setSource(videos[part]);
  }, [part, videos.length]);
  const jump = (index: number, seconds: number) => {
    seek.current = seconds;
    if (index === part && player.current) player.current.currentTime = seconds;
    else setPart(index);
  };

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
    run(async () => setVersion((await calls.save({
      report: draft && { ...draft, strengths: lines(strengths), improvements: lines(improvements) },
      privateNotes: notes, decision, release, version,
    })).version), release ? "Feedback sent to the candidate." : "Saved.");

  return (
    <div className="space-y-3 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">Report</h2>
        <Button size="sm" disabled={busy}
          onClick={() => (!draft || window.confirm("Replace the current report with a new AI draft?")) &&
            run(async () => {
              const made = await calls.report(notes);
              fill(made.report);
              setVersion(made.version);
            }, "Draft ready. Please check it.")}>
          {busy ? "Working..." : draft ? "Write again with AI" : "Write report with AI"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{info.lines?.length || 0} parts of speech noted. AI can be wrong: check before sending.</p>

      {videos.length > 0 && (
        <div className="space-y-2">
          <video ref={player} src={source} controls playsInline className="w-full rounded-lg bg-black"
            onLoadedMetadata={(e) => { e.currentTarget.currentTime = seek.current; seek.current = 0; }} />
          <div className="flex flex-wrap items-center gap-2">
            {videos.map((_, i) => (
              <Button key={i} size="sm" variant={i === part ? "default" : "outline"} onClick={() => jump(i, 0)}>Part {i + 1}</Button>
            ))}
            <Button size="sm" variant="secondary" className="ml-auto" disabled={busy || analysing}
              onClick={() => run(() => calls.analyse(notes), "The AI is watching the video.")}>
              {analysing ? "AI is watching..." : "Analyse video"}
            </Button>
          </div>
          {analysing && <p className="text-xs text-muted-foreground">This can take a few minutes. The report appears here by itself.</p>}
          {info.analysis === "failed" && <p className="text-xs text-destructive">Video analysis failed: {info.analysisError} Try again.</p>}
        </div>
      )}

      {draft && (
        <>
          <p className="text-muted-foreground">
            {(Array.isArray(draft.scores) ? draft.scores : []).map((s) => `${s.name} ${s.score ?? "–"}/10`).join(" · ")}
          </p>
          <label className="block space-y-1">Summary for the college
            <Textarea rows={4} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
          </label>
          {([["What was said", draft.verbal], ["Way of speaking", draft.speaking], ["Body language", draft.nonverbal], ["Alerts", draft.alerts]] as const)
            .map(([title, items]) => !!items?.length && (
              <div key={title}>
                <h3 className={`font-medium ${title === "Alerts" ? "text-destructive" : ""}`}>{title}</h3>
                <ul className="list-disc pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            ))}
          {!!draft.timeline?.length && (
            <div>
              <h3 className="font-medium">Timeline (click to watch)</h3>
              {draft.timeline.map((t, i) => (
                <button key={i} type="button" className="block text-left hover:underline" onClick={() => jump(t.part - 1, t.seconds)}>
                  <b>Part {t.part}, {Math.floor(t.seconds / 60)}:{String(t.seconds % 60).padStart(2, "0")}</b> {t.note}
                </button>
              ))}
            </div>
          )}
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
