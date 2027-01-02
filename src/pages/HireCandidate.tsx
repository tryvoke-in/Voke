import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, FileText, HelpCircle, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { InterviewsTab } from "@/components/hire/candidate/InterviewsTab";
import { NotesTab } from "@/components/hire/candidate/NotesTab";
import { OfferTab } from "@/components/hire/candidate/OfferTab";
import { ScoreBadge, StageSelect } from "@/components/hire/dashboard/ApplicantsPanel";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { CARD, ErrorNote, SECONDARY, Spinner, dayTime } from "@/components/hire/dashboard/ui";
import { ApplicationStatus, hireJobsService } from "@/services/hireJobsService";
import { Candidate, hireTeamService } from "@/services/hireTeamService";

const MET = {
  yes: { Icon: Check, label: "Shown", style: "text-[#0F6B38]" },
  unclear: { Icon: HelpCircle, label: "Not mentioned", style: "text-amber-700" },
  no: { Icon: X, label: "Missing", style: "text-rose-700" },
};
const REFRESH_MS = 20_000;

const Page: React.FC<{ id: string }> = ({ id }) => {
  const { me, team, canRecruit } = useHireAccount();
  const [data, setData] = useState<Candidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const interviewer = me.role === "interviewer";

  const load = useCallback(async () => {
    try { setData(await hireTeamService.candidate(id)); setError(null); }
    catch (e: any) { setError(e.message); }
  }, [id]);
  useEffect(() => {
    void load();
    // Several people work on one candidate: keep the page current without a reload.
    const tick = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(tick, REFRESH_MS);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, [load]);

  if (!data) return error ? <div className="mx-auto max-w-xl px-5 py-20"><ErrorNote>{error}</ErrorNote></div> : <Spinner />;

  const run = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    try { await fn(); if (done) toast.success(done); await load(); return true; }
    catch (e: any) { toast.error(e.message || "Something went wrong."); return false; }
    finally { setBusy(false); }
  };

  const a = data.application;
  const report = a.ai_report;
  const tabs = [
    { value: "overview", label: "Overview" },
    { value: "interviews", label: "Interviews", n: data.rounds.length },
    { value: "notes", label: "Notes", n: data.notes.length },
    ...(interviewer ? [] : [{ value: "offer", label: "Offer" }]),
    { value: "activity", label: "Activity" },
  ] as { value: string; label: string; n?: number }[];
  const tab = tabs.find((t) => t.value === params.get("tab"))?.value ?? "overview";

  return (
    <div className="mx-auto max-w-4xl px-5 pb-16 pt-6 sm:px-8">
      <WorkspaceSEO title={a.name} />
      <Link to={interviewer ? "/hire/workspace/applicants" : `/hire/workspace/jobs/${data.job.id}?tab=applicants`} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900">
        <ArrowLeft className="h-4 w-4" />{interviewer ? "Candidates" : data.job.title}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-3 font-serif text-4xl tracking-tight">{a.name}<span className="font-sans"><ScoreBadge score={a.ai_score} report={report} /></span></h1>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-zinc-600">
            <a href={`mailto:${a.email}`} className="break-all hover:underline">{a.email}</a>
            <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{a.phone}</a>
            <span>{a.referrer ? `Referred by ${a.referrer}` : a.source ? `From ${a.source}` : "Applied on the job page"}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={SECONDARY} onClick={async () => { try { window.location.assign(await hireJobsService.resumeUrl(a)); } catch (e: any) { toast.error(e.message); } }}><FileText className="h-4 w-4" />Resume</button>
          <StageSelect name={a.name} value={a.status} disabled={busy || interviewer} onChange={(s: ApplicationStatus) => run(() => hireJobsService.setApplicationStatus(a.id, s))} />
        </div>
      </div>

      <nav aria-label="Candidate" className="mt-6 flex gap-1 overflow-x-auto border-b border-zinc-200">
        {tabs.map((t) => (
          <button key={t.value} type="button" aria-current={tab === t.value ? "page" : undefined} onClick={() => setParams(t.value === "overview" ? {} : { tab: t.value }, { replace: true })}
            className={`shrink-0 border-b-2 px-3.5 py-2.5 text-sm font-medium ${tab === t.value ? "border-[#0F6B38] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}>
            {t.label}{t.n ? <span className="ml-1.5 tabular-nums text-zinc-500">{t.n}</span> : null}
          </button>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "overview" && (
          <section className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-[#0F6B38]" />Resume against the job</h2>
              {!interviewer && <button type="button" disabled={busy} className={SECONDARY} onClick={() => run(() => hireTeamService.screen(a.id), "Resume rated")}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{report ? "Rate again" : "Rate with AI"}</button>}
            </div>
            {report ? (
              <>
                <p className="mt-3 text-[15px] leading-relaxed">{report.summary}</p>
                <ul className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100">
                  {report.checks.map((c, i) => { const m = MET[c.met]; return (
                    <li key={i} className="flex gap-3 py-3 text-sm"><m.Icon className={`mt-0.5 h-4 w-4 shrink-0 ${m.style}`} aria-hidden />
                      <div><p className="font-medium">{c.requirement} <span className={`font-normal ${m.style}`}>{m.label}</span></p><p className="text-zinc-600">{c.evidence}</p></div></li>
                  ); })}
                </ul>
                <p className="mt-3 text-xs text-zinc-500">AI can miss things. Read the resume before you decide.</p>
              </>
            ) : <p className="mt-3 text-sm text-zinc-600">Not rated yet. AI checks the resume against each must-have and skill, and shows what it found.</p>}
          </section>
        )}
        {tab === "interviews" && <InterviewsTab data={data} team={team} meId={me.id} canRecruit={canRecruit} run={run} />}
        {tab === "notes" && <NotesTab data={data} team={team} reload={load} />}
        {tab === "offer" && <OfferTab data={data} team={team} meId={me.id} canRecruit={canRecruit} run={run} />}
        {tab === "activity" && (
          <ol className={`${CARD} space-y-4`}>
            {data.events.map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-x-4 text-sm"><span><b>{e.actor}</b> {e.detail}</span><span className="text-zinc-500">{dayTime(e.created_at)}</span></li>)}
            {data.events.length === 0 && <li className="text-sm text-zinc-600">Nothing recorded yet.</li>}
          </ol>
        )}
      </div>
    </div>
  );
};

const HireCandidate: React.FC = () => { const { id = "" } = useParams(); return <Page key={id} id={id} />; };
export default HireCandidate;
