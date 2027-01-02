import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Briefcase, Loader2 } from "lucide-react";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { OpeningComposer } from "@/components/hire/dashboard/OpeningComposer";
import { Steps } from "@/components/hire/dashboard/Steps";
import { fromJob, summary } from "@/components/hire/dashboard/jobFormModel";
import { HireJob, hireJobsService } from "@/services/hireJobsService";

const STATUS_STYLE: Record<HireJob["status"], string> = {
  open: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  draft: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  closed: "bg-rose-50 text-rose-800 ring-rose-200",
};

const VIEWS: Record<HireJob["status"], { title: string; empty: string }> = {
  open: { title: "Open jobs", empty: "No open jobs. Publish a draft to start getting applicants." },
  draft: { title: "Drafts", empty: "No drafts. Jobs you save without publishing wait here." },
  closed: { title: "Closed jobs", empty: "No closed jobs. Jobs you stop hiring for move here." },
};

const Jobs: React.FC<{ displayName: string; canRecruit: boolean }> = ({ displayName, canRecruit }) => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<HireJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [params] = useSearchParams();
  const status = params.get("status");
  const view = status && status in VIEWS ? (status as HireJob["status"]) : null;

  useEffect(() => {
    let active = true;
    hireJobsService.list()
      .then((list) => active && setJobs(list))
      .catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>
      </div>
    );
  }
  if (!jobs) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;

  const shown = view ? jobs.filter((j) => j.status === view) : jobs;

  // First visit: go straight to "Let's create your opening".
  if (jobs.length === 0 && !view && canRecruit) {
    return (
      <div className="mx-auto max-w-2xl px-5 pb-20 pt-12 sm:pt-16">
        <div className="mb-8 flex justify-center"><Steps current="Describe" /></div>
        <h1 className="text-center font-serif text-4xl tracking-tight sm:text-5xl">
          Let's create your <span className="italic text-[#0F6B38]">opening</span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-relaxed text-zinc-600">
          Welcome, {displayName.split(" ")[0]}. Paste a job description or attach one. AI fills in the role details, you add the rest.
        </p>
        <div className="mt-8">
          <OpeningComposer
            onCreate={(prompt) => navigate("/hire/workspace/jobs/new", { state: { prompt } })}
            onManual={() => navigate("/hire/workspace/jobs/new", { state: { manual: true } })}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">{view ? VIEWS[view].title : "All jobs"}</h1>
          <p className="mt-1 text-sm text-zinc-600">{shown.length} {shown.length === 1 ? "opening" : "openings"}</p>
        </div>
      </div>
      {view && shown.length === 0 && <p className="mt-6 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center text-sm text-zinc-600">{VIEWS[view].empty}</p>}
      <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
        {shown.map((job) => (
          <li key={job.id}>
            <Link to={`/hire/workspace/jobs/${job.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-[#0F6B38]/50 hover:bg-emerald-50/30">
              <div className="flex min-w-0 items-center gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#0F6B38]"><Briefcase className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{job.title}</p>
                  <p className="truncate text-sm text-zinc-500">
                    {summary(fromJob(job))}
                  </p>
                </div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${STATUS_STYLE[job.status]}`}>{job.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};

const HireWorkspace: React.FC = () => {
  const { displayName, canRecruit, me } = useHireAccount();
  if (me.role === "interviewer") return <Navigate to="/hire/workspace/home" replace />;
  return <><WorkspaceSEO title="Jobs" /><Jobs displayName={displayName} canRecruit={canRecruit} /></>;
};

export default HireWorkspace;
