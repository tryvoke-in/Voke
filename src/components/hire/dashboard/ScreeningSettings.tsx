import React, { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { HireJob, hireJobsService } from "@/services/hireJobsService";
import { AREA, SECONDARY } from "./ui";

/** Turns AI screening on for one job, and tells it what the job post leaves out. */
export const ScreeningSettings: React.FC<{ job: HireJob; onSaved: (job: HireJob) => void }> = ({ job, onSaved }) => {
  const [guide, setGuide] = useState(job.screening_guide ?? "");
  const [busy, setBusy] = useState(false);
  const on = !!job.ai_screening;

  const save = async (patch: { ai_screening?: boolean; screening_guide?: string }, done: string) => {
    setBusy(true);
    try { onSaved(await hireJobsService.update(job.id, patch)); toast.success(done); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="screening" className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-[#0F6B38]" />AI resume screening</h2>
          <p className="mt-0.5 text-sm text-zinc-600">Rates each new resume against your must-haves and skills, and shows why. It never rejects or moves anyone.</p>
        </div>
        <Switch aria-labelledby="screening" checked={on} disabled={busy} className="[&>span]:bg-white data-[state=checked]:bg-[#0F6B38] data-[state=unchecked]:bg-zinc-300"
          onCheckedChange={(v) => save({ ai_screening: v }, v ? "New resumes will be screened" : "Screening turned off")} />
      </div>
      {on && (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); void save({ screening_guide: guide.trim() }, "Guidance saved"); }}>
          <label className="block text-sm font-medium">What the job post doesn't say
            <textarea rows={2} maxLength={2000} value={guide} onChange={(e) => setGuide(e.target.value)} className={AREA}
              placeholder={'For example: "Strong communication" means handling client calls. Startup experience counts as much as a big brand.'} />
          </label>
          {guide.trim() !== (job.screening_guide ?? "") && (
            <button type="submit" disabled={busy} className={`${SECONDARY} mt-3`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save guidance</button>
          )}
        </form>
      )}
    </section>
  );
};
