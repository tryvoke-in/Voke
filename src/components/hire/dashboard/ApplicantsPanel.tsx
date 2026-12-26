import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApplicationStatus, JobApplication, hireJobsService } from "@/services/hireJobsService";

const STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: "new", label: "New" }, { value: "shortlisted", label: "Shortlisted" }, { value: "rejected", label: "Rejected" },
];

interface Props {
  /** Leave out to list applicants across every job. */
  jobId?: string;
  emptyHint: string;
  actionLabel: string;
  onAction: () => void;
}

/** People who applied through a public job page. */
export const ApplicantsPanel: React.FC<Props> = ({ jobId, emptyHint, actionLabel, onAction }) => {
  const [list, setList] = useState<JobApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    hireJobsService.applications(jobId)
      .then((l) => active && setList(l))
      .catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, [jobId]);

  if (error) return <p role="alert" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>;
  if (!list) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;
  if (list.length === 0) {
    return (
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center">
        <p className="font-semibold">No applicants yet</p>
        <p className="mt-1 text-sm text-zinc-600">{emptyHint}</p>
        <button type="button" onClick={onAction} className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#0F6B38] px-4 text-sm font-semibold text-white hover:bg-[#0B572D]">{actionLabel}</button>
      </div>
    );
  }

  const setStatus = async (a: JobApplication, status: ApplicationStatus) => {
    const put = (s: ApplicationStatus) => setList((l) => l && l.map((x) => (x.id === a.id ? { ...x, status: s } : x)));
    put(status);
    try { await hireJobsService.setApplicationStatus(a.id, status); }
    catch (e: any) { put(a.status); toast.error(e.message || "Could not update that applicant."); }
  };

  const openResume = async (a: JobApplication) => {
    try { window.location.assign(await hireJobsService.resumeUrl(a)); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <section className="mt-6">
      <p className="text-sm text-zinc-600">{list.length} {list.length === 1 ? "applicant" : "applicants"}</p>
      <ul className="mt-3 divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
        {list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
            <div className="min-w-0">
              <p className="truncate font-semibold">{a.name}</p>
              <p className="flex flex-wrap gap-x-3 text-sm text-zinc-600">
                <a href={`mailto:${a.email}`} className="break-all hover:underline">{a.email}</a>
                <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{a.phone}</a>
                {a.company_jobs && <Link to={`/hire/workspace/jobs/${a.company_jobs.id}?tab=applicants`} className="font-medium text-[#0F6B38] hover:underline">{a.company_jobs.title}</Link>}
                <span className="text-zinc-500">Applied {new Date(a.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => openResume(a)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-50">
                <FileText className="h-4 w-4" />Resume
              </button>
              <select aria-label={`Status for ${a.name}`} value={a.status} onChange={(e) => setStatus(a, e.target.value as ApplicationStatus)}
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm font-medium focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30">
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
