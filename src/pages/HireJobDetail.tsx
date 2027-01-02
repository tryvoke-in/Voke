import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { ApplicantsPanel } from "@/components/hire/dashboard/ApplicantsPanel";
import { JobMarkdown } from "@/components/hire/dashboard/JobMarkdown";
import { ScreeningSettings } from "@/components/hire/dashboard/ScreeningSettings";
import { SharePanel } from "@/components/hire/dashboard/SharePanel";
import { JobForm } from "@/components/hire/dashboard/JobForm";
import { JobFormValues, fromJob, startDateLabel, summary, toInput, validate } from "@/components/hire/dashboard/jobFormModel";
import { HireJob, JobStatus, hireJobsService } from "@/services/hireJobsService";

const STATUSES: { value: JobStatus; label: string }[] = [
  { value: "draft", label: "Draft" }, { value: "open", label: "Open" }, { value: "closed", label: "Closed" },
];

const TABS = [
  { value: "details", label: "Details" }, { value: "applicants", label: "Candidates" }, { value: "share", label: "Share" },
] as const;

const Detail: React.FC = () => {
  const { companyName, canRecruit, me } = useHireAccount();
  const { jobId = "" } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState<HireJob | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<JobFormValues | null>(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "details";

  useEffect(() => {
    let active = true;
    hireJobsService.get(jobId)
      .then((j) => active && setJob(j))
      .catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, [jobId]);

  if (error) return <div className="mx-auto max-w-xl px-5 py-20 text-center"><p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{error}</p></div>;
  if (job === undefined) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;
  if (job === null) return (
    <div className="mx-auto max-w-xl px-5 py-20 text-center">
      <p className="font-semibold">Opening not found</p>
      <button type="button" onClick={() => navigate("/hire/workspace")} className="mt-3 text-sm font-medium text-[#0F6B38] underline underline-offset-2">Back to jobs</button>
    </div>
  );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast.error(e.message || "Something went wrong."); } finally { setBusy(false); }
  };

  const changeStatus = (status: JobStatus) => {
    if (status === "open") {
      const problem = validate(fromJob(job), true);
      if (problem) { toast.error(problem); return; }
    }
    void run(async () => { setJob(await hireJobsService.update(job.id, { status })); toast.success("Status updated"); });
  };

  const saveEdit = () => {
    if (!form) return;
    const problem = validate(form, job.status === "open");
    if (problem) { toast.error(problem); return; }
    void run(async () => {
      setJob(await hireJobsService.update(job.id, toInput(form, companyName, job.status)));
      setEditing(false);
      toast.success("Changes saved");
    });
  };

  const remove = () => {
    if (!window.confirm(`Delete "${job.title}"? Its applicants and their resumes are deleted too. This cannot be undone.`)) return;
    void run(async () => { await hireJobsService.remove(job.id); toast.success("Opening deleted"); navigate("/hire/workspace", { replace: true }); });
  };

  const details = fromJob(job);
  const facts = [
    { label: "Designation", value: details.designation },
    { label: "Department", value: details.department },
    { label: "Expected start", value: startDateLabel(details.startDate) },
  ].filter((f) => f.value);

  return (
    <div className={`mx-auto px-5 pb-16 pt-6 sm:px-8 ${editing || tab === "applicants" ? "max-w-[1120px]" : "max-w-4xl"}`}>
      <button type="button" onClick={() => navigate("/hire/workspace")} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900">
        <ArrowLeft className="h-4 w-4" />All jobs
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">{job.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">{summary(details)}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="job-status">Status</label>
          <select id="job-status" value={job.status} disabled={busy || !canRecruit} onChange={(e) => changeStatus(e.target.value as JobStatus)}
            className="h-10 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-medium focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30">
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          {!editing && canRecruit && (
            <button type="button" onClick={() => { setForm(fromJob(job)); setEditing(true); setParams({}, { replace: true }); }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 text-sm font-semibold hover:bg-zinc-50">
              <Pencil className="h-4 w-4" />Edit
            </button>
          )}
        </div>
      </div>

      {!editing && (
        <nav aria-label="Opening" className="mt-6 flex gap-1 border-b border-zinc-200">
          {TABS.map((t) => (
            <button key={t.value} type="button" aria-current={tab === t.value ? "page" : undefined}
              onClick={() => setParams(t.value === "details" ? {} : { tab: t.value }, { replace: true })}
              className={`-mb-px border-b-2 px-3.5 py-2.5 text-sm font-medium ${tab === t.value ? "border-[#0F6B38] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}>
              {t.label}
            </button>
          ))}
        </nav>
      )}

      {editing && form ? (
        <div className="mt-8">
          <JobForm value={form} onChange={(update) => setForm((f) => f && update(f))} />
          <div className="mt-8 flex justify-end gap-3">
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className="h-11 rounded-xl px-5 text-sm font-semibold text-zinc-600 hover:bg-zinc-100">Cancel</button>
            <button type="button" onClick={saveEdit} disabled={busy}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white hover:bg-[#0B572D] disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Save changes
            </button>
          </div>
        </div>
      ) : tab === "applicants" ? (
        <>{canRecruit && <ScreeningSettings job={job} onSaved={setJob} />}<ApplicantsPanel jobId={job.id} emptyHint="Share the job page and applications will show up here." actionLabel="Share this opening" onAction={() => setParams({ tab: "share" }, { replace: true })} /></>
      ) : tab === "share" ? (
        <SharePanel job={job} busy={busy} refCode={me.ref_code} onPublish={() => changeStatus("open")} />
      ) : (
        <div className="mt-6 space-y-6">
          {(facts.length > 0 || details.skills.length > 0) && (
            <section className="rounded-2xl border border-zinc-200 bg-white p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">Role details</h2>
              {facts.length > 0 && (
                <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
                  {facts.map((f) => <div key={f.label}><dt className="text-zinc-500">{f.label}</dt><dd className="mt-0.5 font-medium">{f.value}</dd></div>)}
                </dl>
              )}
              {details.skills.length > 0 && (
                <ul aria-label="Mandatory skills" className="mt-4 flex flex-wrap gap-1.5">
                  {details.skills.map((s) => <li key={s} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-medium text-[#0F6B38]">{s}</li>)}
                </ul>
              )}
            </section>
          )}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">Description</h2>
            <div className="mt-3"><JobMarkdown>{job.description || "No description yet."}</JobMarkdown></div>
          </section>
          <section className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">Must-haves</h2>
            {job.must_haves.length ? <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">{job.must_haves.map((m, i) => <li key={i}>{m}</li>)}</ul>
              : <p className="mt-3 text-sm text-zinc-500">None added.</p>}
          </section>
          {canRecruit && <div className="flex justify-end">
            <button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-700 hover:underline">
              <Trash2 className="h-4 w-4" />Delete opening
            </button>
          </div>}
        </div>
      )}
    </div>
  );
};

const HireJobDetail: React.FC = () => {
  const { jobId } = useParams();
  return <><WorkspaceSEO title="Job" /><Detail key={jobId} /></>;
};

export default HireJobDetail;
