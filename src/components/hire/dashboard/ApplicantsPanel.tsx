import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Columns3, List, Loader2, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AiReport, ApplicationStatus, JobApplication, STAGES, hireJobsService } from "@/services/hireJobsService";
import { hireTeamService } from "@/services/hireTeamService";
import { useHireAccount } from "./HireLayout";
import { ErrorNote, SECONDARY, Spinner } from "./ui";

const VERDICT: Record<AiReport["verdict"], { label: string; style: string }> = {
  strong: { label: "Strong match", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  maybe: { label: "Needs a look", style: "bg-amber-50 text-amber-900 ring-amber-200" },
  weak: { label: "Weak match", style: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
};

export const ScoreBadge: React.FC<{ score: number | null; report: AiReport | null }> = ({ score, report }) =>
  score === null || !report ? null : (
    <span title={VERDICT[report.verdict].label} className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ${VERDICT[report.verdict].style}`}>
      <Sparkles className="h-3 w-3" aria-hidden />{score}<span className="sr-only"> out of 100, {VERDICT[report.verdict].label}</span>
    </span>
  );

export const StageSelect: React.FC<{ name: string; value: ApplicationStatus; disabled?: boolean; onChange: (s: ApplicationStatus) => void }> = ({ name, value, disabled, onChange }) => (
  <select aria-label={`Stage for ${name}`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as ApplicationStatus)}
    className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm font-medium focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-60">
    {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
  </select>
);

interface Props {
  /** Leave out to list applicants across every job. */
  jobId?: string;
  emptyHint: string;
  actionLabel: string;
  onAction: () => void;
}

/** Candidates as a list, or as a board with one column per stage. */
export const ApplicantsPanel: React.FC<Props> = ({ jobId, emptyHint, actionLabel, onAction }) => {
  const { me } = useHireAccount();
  const canMove = me.role !== "interviewer";
  const [list, setList] = useState<JobApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState(false);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<ApplicationStatus | "">("");
  const [byScore, setByScore] = useState(false);
  const [screening, setScreening] = useState<string | null>(null);

  const load = useCallback(() => hireJobsService.applications(jobId).then(setList).catch((e: Error) => setError(e.message)), [jobId]);
  useEffect(() => {
    void load();
    // Teammates move candidates too: catch up when coming back to the tab.
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  if (error) return <div className="mt-6"><ErrorNote>{error}</ErrorNote></div>;
  if (!list) return <Spinner />;
  if (list.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center">
        <p className="font-semibold">No candidates yet</p>
        <p className="mt-1 text-sm text-zinc-600">{canMove ? emptyHint : "Candidates show up here once you're added to one of their interviews."}</p>
        {canMove && <button type="button" onClick={onAction} className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#0F6B38] px-4 text-sm font-semibold text-white hover:bg-[#0B572D]">{actionLabel}</button>}
      </div>
    );
  }

  const move = async (a: JobApplication, status: ApplicationStatus) => {
    if (a.status === status) return;
    const put = (s: ApplicationStatus) => setList((l) => l && l.map((x) => (x.id === a.id ? { ...x, status: s } : x)));
    put(status);
    try { await hireJobsService.setApplicationStatus(a.id, status); }
    catch (e: any) { put(a.status); toast.error(e.message || "Could not move that candidate."); }
  };

  const unrated = list.filter((a) => a.ai_score === null && a.status === "new");
  const screenAll = async () => {
    let done = 0;
    for (const a of unrated) {
      setScreening(`Rating ${done + 1} of ${unrated.length}`);
      try { await hireTeamService.screen(a.id); done++; }
      catch (e: any) { toast.error(`${a.name}: ${e.message}`); break; }
    }
    setScreening(null);
    if (done) { toast.success(`${done} ${done === 1 ? "resume" : "resumes"} rated`); setByScore(true); }
    await load();
  };

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list
    .filter((a) => words.every((w) => `${a.name} ${a.email} ${a.phone} ${a.company_jobs?.title ?? ""} ${a.source ?? ""} ${a.ai_report?.summary ?? ""}`.toLowerCase().includes(w)))
    .filter((a) => board || !stage || a.status === stage);
  if (byScore) shown.sort((a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1));

  const meta = (a: JobApplication) => (
    <p className="flex flex-wrap gap-x-3 text-sm text-zinc-500">
      {a.company_jobs && <span className="font-medium text-zinc-700">{a.company_jobs.title}</span>}
      <span>{new Date(a.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
      {a.source && <span className="capitalize">{a.source}</span>}
    </p>
  );

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-48 flex-1 sm:max-w-xs">
          <span className="sr-only">Search candidates</span>
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search candidates"
            className="h-10 w-full rounded-xl border border-zinc-300 bg-white pl-9 pr-3 text-sm focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
        </label>
        {!board && (
          <select aria-label="Filter by stage" value={stage} onChange={(e) => setStage(e.target.value as ApplicationStatus | "")} className="h-10 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-medium">
            <option value="">All stages</option>
            {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label} ({list.filter((a) => a.status === s.value).length})</option>)}
          </select>
        )}
        <select aria-label="Sort" value={byScore ? "score" : "date"} onChange={(e) => setByScore(e.target.value === "score")} className="h-10 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-medium">
          <option value="date">Newest first</option><option value="score">Best match first</option>
        </select>
        <button type="button" onClick={() => setBoard((b) => !b)} className={SECONDARY}>
          {board ? <List className="h-4 w-4" /> : <Columns3 className="h-4 w-4" />}{board ? "List" : "Board"}
        </button>
        {canMove && jobId && unrated.length > 0 && (
          <button type="button" onClick={screenAll} disabled={!!screening} className={SECONDARY}>
            {screening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#0F6B38]" />}{screening ?? `Rate ${unrated.length} with AI`}
          </button>
        )}
      </div>

      {shown.length === 0 && !board && <p className="mt-4 rounded-2xl border border-zinc-200 bg-white px-6 py-10 text-center text-sm text-zinc-600">Nobody matches that.</p>}
      {board ? (
        <div className="mt-4 grid auto-cols-[230px] grid-flow-col gap-3 overflow-x-auto pb-3">
          {STAGES.map((s) => {
            const cards = shown.filter((a) => a.status === s.value);
            return (
              <section key={s.value} aria-label={s.label} className="min-h-64 rounded-2xl bg-zinc-100 p-2"
                onDragOver={(e) => canMove && e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const a = list.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (a && canMove) void move(a, s.value); }}>
                <h3 className="flex justify-between px-2 py-1.5 text-sm font-semibold">{s.label}<span className="tabular-nums text-zinc-500">{cards.length}</span></h3>
                <ul className="space-y-2">
                  {cards.map((a) => (
                    <li key={a.id} draggable={canMove} onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                      className={`rounded-xl border border-zinc-200 bg-white p-3 ${canMove ? "cursor-grab active:cursor-grabbing" : ""}`}>
                      <div className="flex items-start justify-between gap-2">
                        <Link draggable={false} to={`/hire/workspace/candidates/${a.id}`} className="min-w-0 break-words text-sm font-semibold hover:underline">{a.name}</Link>
                        <ScoreBadge score={a.ai_score} report={a.ai_report} />
                      </div>
                      {meta(a)}
                      {/* Dragging doesn't work on touch or with a keyboard. */}
                      <div className="mt-2"><StageSelect name={a.name} value={a.status} disabled={!canMove} onChange={(v) => move(a, v)} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : shown.length > 0 && (
        <ul className="mt-4 divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
          {shown.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <Link to={`/hire/workspace/candidates/${a.id}`} className="truncate font-semibold hover:underline">{a.name}</Link>
                  <ScoreBadge score={a.ai_score} report={a.ai_report} />
                </p>
                {meta(a)}
              </div>
              <StageSelect name={a.name} value={a.status} disabled={!canMove} onChange={(v) => move(a, v)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
