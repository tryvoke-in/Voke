import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { OpeningComposer } from "@/components/hire/dashboard/OpeningComposer";
import { Step, Steps } from "@/components/hire/dashboard/Steps";
import { JobForm } from "@/components/hire/dashboard/JobForm";
import { EMPTY_FORM, JobFormValues, fromDraft, lines, summary, toInput, validate } from "@/components/hire/dashboard/jobFormModel";
import { JobStatus, hireJobsService } from "@/services/hireJobsService";

const Wizard: React.FC<{ companyName: string }> = ({ companyName }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const incoming = (location.state ?? {}) as { prompt?: string; manual?: boolean };

  const [step, setStep] = useState<Step>(incoming.manual ? "Draft" : "Describe");
  const [prompt, setPrompt] = useState(incoming.prompt ?? "");
  const [form, setForm] = useState<JobFormValues>(EMPTY_FORM);
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState<JobStatus | null>(null);
  const autoStarted = useRef(false);

  const draft = async (text: string) => {
    setPrompt(text);
    setDrafting(true);
    try {
      setForm(fromDraft(await hireJobsService.draft(text)));
      setStep("Draft");
    } catch (e: any) {
      toast.error(e.message || "We couldn't draft that. Try again.");
      setStep("Describe");
    } finally {
      setDrafting(false);
    }
  };

  // Arriving from the dashboard with text already entered: start drafting straight away.
  useEffect(() => {
    if (incoming.prompt && !autoStarted.current) {
      autoStarted.current = true;
      void draft(incoming.prompt);
    }
  });

  const goReview = () => {
    const problem = validate(form, false);
    if (problem) toast.error(problem);
    else setStep("Publish");
  };

  const save = async (status: JobStatus) => {
    const problem = validate(form, status === "open");
    if (problem) { toast.error(problem); setStep("Draft"); return; }
    setSaving(status);
    try {
      const job = await hireJobsService.create(toInput(form, companyName, status));
      toast.success(status === "open" ? "Opening published" : "Draft saved");
      navigate(`/hire/workspace/jobs/${job.id}${status === "open" ? "?tab=share" : ""}`, { replace: true });
    } catch (e: any) {
      toast.error(e.message || "Could not save the opening.");
      setSaving(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1120px] px-5 pb-10 pt-5 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:grid sm:grid-cols-[1fr_auto_1fr]">
        <button type="button" onClick={() => navigate("/hire/workspace")}
          className="inline-flex items-center gap-1.5 justify-self-start text-sm font-medium text-zinc-600 hover:text-zinc-900">
          <ArrowLeft className="h-4 w-4" />All jobs
        </button>
        <Steps current={step} />
      </div>

      {step === "Describe" && (
        <div className="mx-auto max-w-2xl pt-4 sm:pt-8">
          <h1 className="text-center font-serif text-4xl tracking-tight sm:text-5xl">
            Let's create your <span className="italic text-[#0F6B38]">opening</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-center text-sm leading-relaxed text-zinc-600">
            Paste a job description or attach one. AI fills in the role details, you add the rest.
          </p>
          <div className="mt-8">
            <OpeningComposer initialValue={prompt} busy={drafting} onCreate={draft} onManual={() => setStep("Draft")} />
          </div>
        </div>
      )}

      {step === "Draft" && (
        <>
          <h1 className="font-serif text-3xl tracking-tight">Job details</h1>
          <div className="mt-5"><JobForm value={form} onChange={setForm} brief={prompt} /></div>
          <div className="sticky bottom-0 z-20 mt-5 flex items-center justify-between gap-3 border-t border-zinc-200 bg-[#f8faf9]/95 py-3 backdrop-blur">
            <button type="button" onClick={() => setStep("Describe")} className="text-sm font-medium text-zinc-600 hover:text-zinc-900">Back</button>
            <button type="button" onClick={goReview} className="inline-flex h-11 items-center rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white hover:bg-[#0B572D]">
              Review
            </button>
          </div>
        </>
      )}

      {step === "Publish" && (
        <div className="mx-auto max-w-2xl pt-4">
          <h1 className="font-serif text-4xl tracking-tight">Ready to publish?</h1>
          <p className="mt-2 text-sm text-zinc-600">You can change anything later from the job page.</p>
          <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{companyName}</p>
            <h2 className="mt-1 text-2xl font-semibold">{form.title}</h2>
            <p className="mt-1 text-sm text-zinc-500">
              {summary(form)}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-5 text-sm">
              <div><dt className="text-zinc-500">Mandatory skills</dt><dd className="mt-0.5 font-semibold">{form.skills.length}</dd></div>
              <div><dt className="text-zinc-500">Must-haves</dt><dd className="mt-0.5 font-semibold">{lines(form.mustHaves).length}</dd></div>
            </dl>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setStep("Draft")} disabled={!!saving} className="text-sm font-medium text-zinc-600 hover:text-zinc-900">Back</button>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => save("draft")} disabled={!!saving}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 text-sm font-semibold hover:bg-zinc-50 disabled:opacity-60">
                {saving === "draft" && <Loader2 className="h-4 w-4 animate-spin" />}Save as draft
              </button>
              <button type="button" onClick={() => save("open")} disabled={!!saving}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white hover:bg-[#0B572D] disabled:opacity-60">
                {saving === "open" && <Loader2 className="h-4 w-4 animate-spin" />}Publish opening
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const HireJobNew: React.FC = () => {
  const { companyName } = useHireAccount();
  return <><WorkspaceSEO title="New job" /><Wizard companyName={companyName} /></>;
};

export default HireJobNew;
