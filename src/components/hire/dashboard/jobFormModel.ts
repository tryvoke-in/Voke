import { EMPLOYMENT_TYPES, EmploymentType, HireJob, JobDraft, JobInput, JobStatus, WORK_MODES, WorkMode, hireJobsService } from "@/services/hireJobsService";

export interface JobFormValues {
  title: string;
  designation: string;
  department: string;
  description: string;
  locations: string[];
  country: string;        // two-letter code
  workMode: WorkMode | "";
  employmentType: EmploymentType;
  headcount: number;
  experienceMin: number | null;
  experienceMax: number | null;
  skills: string[];
  startDate: string;      // yyyy-mm-dd, or empty
  mustHaves: string;      // one per line
}

export const EMPTY_FORM: JobFormValues = {
  title: "", designation: "", department: "", description: "", locations: [], country: "IN", workMode: "", employmentType: "full_time",
  headcount: 1, experienceMin: null, experienceMax: null, skills: [], startDate: "", mustHaves: "",
};

export const MIN_SKILLS = 3;

export const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Several cities share the one `location` column, separated by " / ". */
const LOCATION_SEPARATOR = " / ";
const splitLocations = (s: string | null) => (s ?? "").split(LOCATION_SEPARATOR).map((x) => x.trim()).filter(Boolean);

// The description and must-haves are left for the recruiter to write (or draft, box by box).
// Role details fall back to empty: openings and drafts made before these fields existed don't have them.
export const fromDraft = (d: JobDraft): JobFormValues => ({
  title: d.title, designation: d.designation ?? "", department: d.department ?? "", description: "",
  locations: splitLocations(d.location), country: d.country || "IN", workMode: d.workMode ?? "", employmentType: d.employmentType, headcount: d.headcount,
  experienceMin: d.experienceMin ?? null, experienceMax: d.experienceMax ?? null, skills: d.skills ?? [], startDate: d.startDate ?? "",
  mustHaves: "",
});

export const fromJob = (j: HireJob): JobFormValues => ({
  title: j.title, designation: j.designation ?? "", department: j.department ?? "", description: j.description,
  locations: splitLocations(j.location), country: j.country ?? "IN", workMode: j.work_mode ?? "", employmentType: j.employment_type, headcount: j.headcount,
  experienceMin: j.experience_min ?? null, experienceMax: j.experience_max ?? null, skills: j.skills ?? [], startDate: j.start_date ?? "",
  mustHaves: j.must_haves.join("\n"),
});

export const toInput = (v: JobFormValues, companyName: string, status: JobStatus): JobInput => ({
  company_name: companyName,
  title: v.title.trim(),
  designation: v.designation.trim() || null,
  department: v.department.trim() || null,
  description: v.description.trim(),
  location: v.locations.join(LOCATION_SEPARATOR) || null,
  country: v.country,
  work_mode: v.workMode || null,
  employment_type: v.employmentType,
  headcount: Math.min(1000, Math.max(1, Math.round(v.headcount) || 1)),
  experience_min: v.experienceMin,
  experience_max: v.experienceMax,
  skills: v.skills.slice(0, 20),
  start_date: v.startDate || null,
  must_haves: lines(v.mustHaves).slice(0, 20),
  status,
});

const badYears = (n: number | null) => n !== null && (!Number.isInteger(n) || n < 0 || n > 50);

/** Returns an error message, or null when the opening can be saved. */
export const validate = (v: JobFormValues, publishing: boolean): string | null => {
  if (v.title.trim().length < 3) return "Add a job title.";
  if (v.locations.join(LOCATION_SEPARATOR).length > 120) return "That's too many locations. Remove a few.";
  if (badYears(v.experienceMin) || badYears(v.experienceMax)) return "Experience must be whole years between 0 and 50.";
  if (v.experienceMin !== null && v.experienceMax !== null && v.experienceMin > v.experienceMax) return "Minimum experience can't be more than the maximum.";
  if (!publishing) return null;
  if (!v.workMode) return "Choose a work mode before publishing.";
  if (v.workMode !== "remote" && v.locations.length === 0) return "Add a location before publishing.";
  if (v.skills.length < MIN_SKILLS) return `Add at least ${MIN_SKILLS} mandatory skills before publishing.`;
  if (v.description.trim().length < 20) return "Add a short description before publishing.";
  return null;
};

export const experienceLabel = (min: number | null, max: number | null): string => {
  if (min === null && max === null) return "";
  if (max === null) return `${min}+ years`;
  if (min === null) return `Up to ${max} ${max === 1 ? "year" : "years"}`;
  return min === max ? `${min} ${min === 1 ? "year" : "years"}` : `${min}–${max} years`;
};

export const startDateLabel = (date: string): string =>
  date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";

/** One-line summary shown under an opening's title. */
export const summary = (v: JobFormValues): string =>
  [
    v.locations.join(LOCATION_SEPARATOR),
    WORK_MODES.find((m) => m.value === v.workMode)?.label,
    EMPLOYMENT_TYPES.find((t) => t.value === v.employmentType)?.label,
    experienceLabel(v.experienceMin, v.experienceMax),
    // Not part of the public job page.
    v.headcount && `${v.headcount} to hire`,
  ].filter(Boolean).join(" · ");

/** Boxes that have their own "Draft with AI" button. */
export type DraftField = "description" | "mustHaves" | "skills";

/** Drafts one box from the rest of the form, whatever is already in the box, and the recruiter's original text. */
export const draftField = async (field: DraftField, v: JobFormValues, brief = ""): Promise<Partial<JobFormValues>> => {
  const context = [
    `Job title: ${v.title}`,
    v.designation && `Designation: ${v.designation}`,
    v.department && `Department: ${v.department}`,
    `Details: ${summary(v)}`,
    v.skills.length > 0 && `Skills: ${v.skills.join(", ")}`,
    v.mustHaves.trim() && `Must-haves so far, keep these:\n${v.mustHaves.trim()}`,
    v.description.trim() && `Description so far, improve it and keep its facts:\n${v.description.trim()}`,
    brief.trim() && `Original note:\n${brief.trim()}`,
  ].filter(Boolean).join("\n");
  const draft = await hireJobsService.draft(context.slice(0, 12000));

  if (field === "description") {
    // Plain text reads better in the box than markdown symbols. Bullets stay.
    const description = draft.description.replace(/^#{1,6}\s+/gm, "").replace(/\*\*(.+?)\*\*/g, "$1").trim();
    if (description) return { description };
  } else if (field === "mustHaves") {
    if (draft.mustHaves.length) return { mustHaves: draft.mustHaves.join("\n") };
  } else {
    // Adds to the recruiter's own skills, never drops them.
    const have = new Set(v.skills.map((s) => s.toLowerCase()));
    const skills = [...v.skills, ...(draft.skills ?? []).filter((s) => !have.has(s.toLowerCase()))].slice(0, 20);
    if (skills.length) return { skills };
  }
  throw new Error("We couldn't draft that. Add a little more detail and try again.");
};
