import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import { SEO } from "@/components/SEO";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { JobMarkdown } from "@/components/hire/dashboard/JobMarkdown";
import { fromJob, startDateLabel, summary } from "@/components/hire/dashboard/jobFormModel";
import { PublicJob as Job, publicJobsService } from "@/services/publicJobsService";
import { HireJob, publicJobUrl } from "@/services/hireJobsService";
import { countryName } from "@/components/hire/dashboard/countries";

const MAX_RESUME = 5 * 1024 * 1024;

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex min-h-screen flex-col bg-[#f8faf9] font-sans text-zinc-900 antialiased">
    <main className="flex-1">{children}</main>
    <footer className="border-t border-zinc-200 px-5 py-5 text-center text-sm text-zinc-500">
      Hiring with <Link to="/hire" className="font-semibold text-zinc-800 hover:underline">Voke</Link>
      <span aria-hidden> · </span><Link to="/privacy" className="hover:underline">Privacy</Link>
    </footer>
  </div>
);

const ApplyForm: React.FC<{ job: Job }> = ({ job }) => {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/\.(pdf|docx)$/i.test(f.name)) { setError("Your resume must be a PDF or Word (.docx) file."); return; }
    if (f.size > MAX_RESUME) { setError("Your resume must be under 5 MB."); return; }
    setError(null);
    setFile(f);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) { setError("Attach your resume."); return; }
    const data = new FormData(e.currentTarget);
    data.set("id", job.public_id);
    data.set("resume", file);
    data.set("source", new URLSearchParams(window.location.search).get("src") ?? "");
    setBusy(true);
    setError(null);
    try { await publicJobsService.apply(data); setDone(true); }
    catch (err: any) { setError(err.message || "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  };

  if (done) {
    return (
      <div role="status" className="py-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[#0F6B38]" />
        <h2 className="mt-3 text-lg font-semibold">Application sent</h2>
        <p className="mt-1 text-sm text-zinc-600">{job.company_name} has your details and will contact you if there's a match.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-semibold">Apply for this job</h2>
      <label className="block text-sm font-medium">Full name
        <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={FIELD} />
      </label>
      <label className="block text-sm font-medium">Email
        <input name="email" type="email" required maxLength={254} autoComplete="email" className={FIELD} />
      </label>
      <label className="block text-sm font-medium">Phone
        <input name="phone" type="tel" required minLength={7} maxLength={23} autoComplete="tel" className={FIELD} />
      </label>
      {/* Bot trap: hidden from people and assistive tech. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <div>
        <p className="text-sm font-medium">Resume</p>
        <input ref={fileRef} type="file" aria-label="Resume" accept=".pdf,.docx" onChange={pick} className="sr-only" tabIndex={-1} />
        <button type="button" onClick={() => fileRef.current?.click()}
          className="mt-1.5 flex w-full items-center gap-2.5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3.5 py-3 text-left text-sm hover:border-[#0F6B38]">
          {file ? <FileText className="h-4 w-4 shrink-0 text-[#0F6B38]" /> : <Upload className="h-4 w-4 shrink-0 text-zinc-500" />}
          <span className="min-w-0 truncate">{file ? file.name : "Upload PDF or Word file, up to 5 MB"}</span>
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      <button type="submit" disabled={busy}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F6B38] text-[15px] font-semibold text-white hover:bg-[#0B572D] disabled:opacity-70">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Sending" : "Submit application"}
      </button>
      <p className="text-xs leading-relaxed text-zinc-500">
        Your details and resume are shared with {job.company_name} for this job. Voke stores them on their behalf. See our <Link to="/privacy" className="underline">privacy policy</Link>.
      </p>
    </form>
  );
};

/** /jobs/<title>-<id>: what candidates see when a company shares an opening. */
const PublicJob: React.FC = () => {
  const { slug = "" } = useParams();
  const id = slug.split("-").pop() ?? "";
  const [job, setJob] = useState<Job | null>(() => publicJobsService.embedded(id));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);
    const embedded = publicJobsService.embedded(id);
    setJob(embedded);
    if (embedded) return;
    publicJobsService.get(id)
      .then((j) => active && setJob(j))
      .catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, [id]);

  if (error) {
    return (
      <Shell>
        <SEO title="Job opening | Voke" description="Job opening on Voke." robots="noindex, nofollow" />
        <div className="mx-auto max-w-md px-5 py-24 text-center">
          <h1 className="font-serif text-3xl tracking-tight">Nothing to apply to here</h1>
          <p role="alert" className="mt-2 text-sm text-zinc-600">{error}</p>
        </div>
      </Shell>
    );
  }
  if (!job) return <Shell><div className="flex justify-center py-32"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div></Shell>;

  const details = fromJob(job as unknown as HireJob);
  const facts = [
    { label: "Designation", value: details.designation },
    { label: "Department", value: details.department },
    { label: details.workMode === "remote" ? "Open to applicants in" : "Country", value: job.country ? countryName(job.country) : "" },
    { label: "Expected start", value: startDateLabel(details.startDate) },
  ].filter((f) => f.value);

  return (
    <Shell>
      <SEO title={`${job.title} at ${job.company_name}`} description={`${job.company_name} is hiring: ${job.title}. ${summary(details)}. Apply online.`}
        canonicalPath={new URL(publicJobUrl(job.title, job.public_id)).pathname} robots="index, follow" />
      <div className="mx-auto grid max-w-[1120px] grid-cols-[minmax(0,1fr)] gap-6 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:py-12">
        <div>
          <p className="text-sm font-semibold text-[#0F6B38]">{job.company_name}</p>
          <h1 className="mt-1 font-serif text-4xl tracking-tight sm:text-5xl">{job.title}</h1>
          <p className="mt-3 text-sm text-zinc-600">{summary(details)}</p>
          <a href="#apply" className="mt-5 inline-flex h-11 items-center rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white hover:bg-[#0B572D] lg:hidden">Apply</a>
          <div className="mt-7 space-y-7 border-t border-zinc-200 pt-7">
            {facts.length > 0 && (
              <dl className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
                {facts.map((f) => <div key={f.label}><dt className="text-zinc-500">{f.label}</dt><dd className="mt-0.5 font-medium">{f.value}</dd></div>)}
              </dl>
            )}
            <section><JobMarkdown>{job.description}</JobMarkdown></section>
            {job.must_haves.length > 0 && (
              <section>
                <h2 className="text-base font-semibold">Must-haves</h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">{job.must_haves.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </section>
            )}
            {details.skills.length > 0 && (
              <section>
                <h2 className="text-base font-semibold">Skills</h2>
                <ul className="mt-2 flex flex-wrap gap-1.5">{details.skills.map((s) => <li key={s} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-medium text-[#0F6B38]">{s}</li>)}</ul>
              </section>
            )}
          </div>
        </div>
        <aside id="apply" className="scroll-mt-6">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 lg:sticky lg:top-6"><ApplyForm key={job.public_id} job={job} /></div>
        </aside>
      </div>
    </Shell>
  );
};

export default PublicJob;
