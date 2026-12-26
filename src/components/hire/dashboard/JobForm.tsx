import React, { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { FIELD } from "./formStyles";
import { EMPLOYMENT_TYPES, EmploymentType, WORK_MODES } from "@/services/hireJobsService";
import { COUNTRIES } from "./countries";
import { ChipInput } from "./ChipInput";
import { DraftField, JobFormValues, MIN_SKILLS, draftField } from "./jobFormModel";

interface Props {
  value: JobFormValues;
  /** Takes an updater, so a chip added on blur isn't lost when the next field changes straight after. */
  onChange: (update: (v: JobFormValues) => JobFormValues) => void;
  /** What the recruiter typed or pasted in the first step. Helps the AI draft. */
  brief?: string;
}

const Label: React.FC<{ htmlFor: string; children: React.ReactNode; required?: boolean }> = ({ htmlFor, children, required }) => (
  <label htmlFor={htmlFor} className="block text-sm font-medium">
    {children}
    {required && <span className="ml-1 text-rose-600" title="Required to publish">*</span>}
  </label>
);

const DEPARTMENTS = [
  "Engineering", "Product", "Design", "Data", "Marketing", "Sales", "Customer Success", "Operations", "Finance", "Human Resources", "Legal",
];

const toYears = (s: string) => (s === "" ? null : Number(s));

const CARD = "rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6";

const AREA = "mt-1.5 block w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-[15px] leading-relaxed placeholder:text-zinc-400 focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-60";

export const JobForm: React.FC<Props> = ({ value, onChange, brief }) => {
  const set = <K extends keyof JobFormValues>(key: K, v: JobFormValues[K]) => onChange((prev) => ({ ...prev, [key]: v }));
  const [drafting, setDrafting] = useState<DraftField | null>(null);

  const draft = async (field: DraftField) => {
    if (value.title.trim().length < 3) { toast.error("Add a job title first, so the AI knows the role."); return; }
    const before = value[field];
    setDrafting(field);
    try {
      const result = await draftField(field, value, brief);
      onChange((prev) => ({ ...prev, ...result }));
      if (before.length) toast.success("Draft added", { action: { label: "Undo", onClick: () => onChange((prev) => ({ ...prev, [field]: before })) } });
    } catch (e: any) {
      toast.error(e.message || "We couldn't draft that. Try again.");
    } finally {
      setDrafting(null);
    }
  };

  const draftButton = (field: DraftField, name: string) => (
    <button type="button" onClick={() => draft(field)} disabled={!!drafting} aria-label={`Draft ${name} with AI`}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#0F6B38] hover:bg-emerald-50 disabled:opacity-50">
      {drafting === field ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{drafting === field ? "Drafting" : "Draft with AI"}
    </button>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
      <section aria-labelledby="jf-role" className={CARD}>
        <h2 id="jf-role" className="text-base font-semibold">Role details</h2>
        <div className="mt-4 grid gap-x-4 gap-y-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="jf-title" required>Job title</Label>
            <input id="jf-title" value={value.title} maxLength={120} placeholder="SDE 1, Bengaluru" onChange={(e) => set("title", e.target.value)} className={FIELD} />
          </div>
          <div>
            <Label htmlFor="jf-designation">Designation</Label>
            <input id="jf-designation" value={value.designation} maxLength={120} placeholder="Software Development Engineer 1" onChange={(e) => set("designation", e.target.value)} className={FIELD} />
          </div>
          <div>
            <Label htmlFor="jf-department">Department</Label>
            <input id="jf-department" list="jf-departments" value={value.department} maxLength={80} placeholder="Pick or type one" autoComplete="off" onChange={(e) => set("department", e.target.value)} className={FIELD} />
            <datalist id="jf-departments">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <div className="min-w-0">
            <Label htmlFor="jf-location" required={value.workMode !== "remote"}>Location</Label>
            <ChipInput id="jf-location" value={value.locations} max={10} placeholder="Type a city and press Enter" onChange={(v) => set("locations", v)} />
          </div>
          <div>
            <Label htmlFor="jf-country" required>Country</Label>
            <select id="jf-country" value={value.country} onChange={(e) => set("country", e.target.value)} className={FIELD}>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="jf-mode" required>Work mode</Label>
            <select id="jf-mode" value={value.workMode} onChange={(e) => set("workMode", e.target.value as JobFormValues["workMode"])} className={FIELD}>
              <option value="">Select work mode</option>
              {WORK_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="jf-type" required>Employment type</Label>
            <select id="jf-type" value={value.employmentType} onChange={(e) => set("employmentType", e.target.value as EmploymentType)} className={FIELD}>
              {EMPLOYMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="jf-count">Open positions</Label>
            <input id="jf-count" type="number" min={1} max={1000} value={value.headcount} onChange={(e) => set("headcount", Number(e.target.value))} className={FIELD} />
          </div>
          <fieldset>
            <legend className="block text-sm font-medium">Experience (years)</legend>
            <div className="flex items-center gap-2">
              <input type="number" min={0} max={50} aria-label="Minimum years" placeholder="Min" value={value.experienceMin ?? ""} onChange={(e) => set("experienceMin", toYears(e.target.value))} className={FIELD} />
              <span aria-hidden className="mt-1.5 text-zinc-400">–</span>
              <input type="number" min={0} max={50} aria-label="Maximum years" placeholder="Max" value={value.experienceMax ?? ""} onChange={(e) => set("experienceMax", toYears(e.target.value))} className={FIELD} />
            </div>
          </fieldset>
          <div>
            <Label htmlFor="jf-start">Expected start date</Label>
            <input id="jf-start" type="date" value={value.startDate} onChange={(e) => set("startDate", e.target.value)} className={FIELD} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="jf-skills" required>Mandatory skills</Label>
              {draftButton("skills", "mandatory skills")}
            </div>
            <ChipInput id="jf-skills" value={value.skills} max={20} splitCommas placeholder={`Type a skill and press Enter (min ${MIN_SKILLS})`} onChange={(v) => set("skills", v)} />
          </div>
        </div>
      </section>
      <section aria-labelledby="jf-about" className={`${CARD} flex flex-col`}>
        <h2 id="jf-about" className="text-base font-semibold">About the role</h2>
        <div className="mt-4 flex flex-1 flex-col">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="jf-desc" required>Description</Label>
            {draftButton("description", "description")}
          </div>
          <textarea id="jf-desc" rows={10} maxLength={10000} value={value.description} disabled={drafting === "description"} placeholder="What the person will do, and who they'll work with"
            onChange={(e) => set("description", e.target.value)} className={`${AREA} flex-1`} />
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="jf-must">Must-haves</Label>
            {draftButton("mustHaves", "must-haves")}
          </div>
          <textarea id="jf-must" rows={5} value={value.mustHaves} disabled={drafting === "mustHaves"} placeholder="What a candidate needs, each on a new line"
            onChange={(e) => set("mustHaves", e.target.value)} className={AREA} />
        </div>
      </section>
    </div>
  );
};
