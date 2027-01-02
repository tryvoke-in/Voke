/**
 * Job openings for the Voke for Companies dashboard.
 * The table comes from supabase/migrations/20261224000000_company_jobs.sql, plus the role details
 * in 20261225000000_company_jobs_role_details.sql, and is not in the
 * generated Database types yet, so the client is narrowed to `any` in this file only.
 */
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export type JobStatus = "draft" | "open" | "closed";
export type EmploymentType = "full_time" | "part_time" | "contract" | "internship";

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
];

export type WorkMode = "on_site" | "hybrid" | "remote";

export const WORK_MODES: { value: WorkMode; label: string }[] = [
  { value: "on_site", label: "On-site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

/** Columns added by the role details migration. */
interface RoleDetails {
  designation: string | null;
  department: string | null;
  work_mode: WorkMode | null;
  experience_min: number | null;
  experience_max: number | null;
  skills: string[];
  start_date: string | null;
  country: string;
  /** Rate each resume as it arrives. */
  ai_screening: boolean;
  /** What the recruiter tells the AI beyond the job post. */
  screening_guide: string;
}

export interface HireJob extends Partial<RoleDetails> {
  id: string;
  /** Random part of the public link. Absent until the job_applications migration is applied. */
  public_id?: string;
  company_name: string;
  title: string;
  description: string;
  location: string | null;
  employment_type: EmploymentType;
  headcount: number;
  must_haves: string[];
  status: JobStatus;
  created_at: string;
  updated_at: string;
}

export interface JobDraft {
  title: string;
  description: string;
  location: string;
  employmentType: EmploymentType;
  headcount: number;
  mustHaves: string[];
  // Absent until the updated company-job-draft function is deployed.
  designation?: string;
  department?: string;
  workMode?: WorkMode | "";
  experienceMin?: number | null;
  experienceMax?: number | null;
  skills?: string[];
  startDate?: string;
  country?: string;
}

export interface JobInput extends Omit<RoleDetails, "ai_screening" | "screening_guide">, Partial<Pick<RoleDetails, "ai_screening" | "screening_guide">> {
  company_name: string;
  title: string;
  description: string;
  location: string | null;
  employment_type: EmploymentType;
  headcount: number;
  must_haves: string[];
  status: JobStatus;
}

export type ApplicationStatus = "new" | "shortlisted" | "interview" | "offer" | "hired" | "rejected";

export const STAGES: { value: ApplicationStatus; label: string }[] = [
  { value: "new", label: "New" }, { value: "shortlisted", label: "Shortlisted" }, { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" }, { value: "hired", label: "Hired" }, { value: "rejected", label: "Rejected" },
];

export interface AiReport {
  summary: string;
  verdict: "strong" | "maybe" | "weak";
  checks: { requirement: string; met: "yes" | "unclear" | "no"; evidence: string }[];
}

export interface JobApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  resume_path: string;
  status: ApplicationStatus;
  created_at: string;
  source: string | null;
  ai_score: number | null;
  ai_report: AiReport | null;
  /** Only when listing across jobs. */
  company_jobs?: { id: string; title: string } | null;
}

export interface WorkspaceCounts { open: number; draft: number; closed: number; newApplicants: number }

/** Fired on window after a job or application changes, so the sidebar counts can catch up. */
export const HIRE_DATA_CHANGED = "hire-data-changed";
const changed = <T,>(result: T): T => {
  window.dispatchEvent(new Event(HIRE_DATA_CHANGED));
  return result;
};

const RESUME_BUCKET = "job-applications";

/** Calls an edge function and surfaces its own error message. */
export async function invokeFunction<T>(name: string, body: FormData | Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    try {
      const details = await (error as any).context?.json?.();
      if (details?.error) message = details.error;
    } catch { /* keep the default message */ }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

/** Public apply link. The path must match jobPath in api/_lib/jobs.js. Only the random id at the end matters; the title is there for people. */
export const publicJobUrl = (title: string, publicId: string): string => {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `${window.location.origin}/jobs/${slug ? `${slug}-` : ""}${publicId}`;
};

/** True when PostgREST says the table or a column is missing, i.e. a migration has not been applied yet. */
export const isSetupMissing = (message: string) =>
  /company_jobs|job_applications|company_id|ai_screening/.test(message) && /(does not exist|schema cache|Could not find)/i.test(message);

const friendly = (message: string) =>
  isSetupMissing(message) ? "The jobs database isn't up to date. Apply the company_jobs migrations, then try again." : message;

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendly(res.error.message));
  return res.data as T;
}

export const hireJobsService = {
  async list(): Promise<HireJob[]> {
    return unwrap<HireJob[]>(await db.from("company_jobs").select("*").order("created_at", { ascending: false })) ?? [];
  },

  async get(id: string): Promise<HireJob | null> {
    return unwrap<HireJob | null>(await db.from("company_jobs").select("*").eq("id", id).maybeSingle());
  },

  async create(input: JobInput): Promise<HireJob> {
    return changed(unwrap<HireJob>(await db.from("company_jobs").insert(input).select().single()));
  },

  async update(id: string, patch: Partial<JobInput>): Promise<HireJob> {
    return changed(unwrap<HireJob>(
      await db.from("company_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().single(),
    ));
  },

  /** Deletes the opening, its applications and their resumes. */
  async remove(id: string): Promise<void> {
    // Resumes first: once the opening is gone nobody has access to them any more.
    const { data } = await db.from("job_applications").select("resume_path").eq("job_id", id);
    const paths = ((data ?? []) as { resume_path: string }[]).map((a) => a.resume_path);
    for (let i = 0; i < paths.length; i += 500) {
      const { error } = await supabase.storage.from(RESUME_BUCKET).remove(paths.slice(i, i + 500));
      if (error) throw new Error("Could not delete the applicants' resumes, so the opening was kept. Try again.");
    }
    changed(unwrap(await db.from("company_jobs").delete().eq("id", id)));
  },

  async draft(prompt: string): Promise<JobDraft> {
    return invokeFunction<JobDraft>("company-job-draft", { prompt });
  },

  /** Drafts a social post from a plain-text summary of the opening. The link is not included. */
  async draftPost(job: string): Promise<string> {
    const { post } = await invokeFunction<{ post?: string }>("company-job-draft", { kind: "post", job });
    if (!post) throw new Error("We couldn't draft a post. Try again.");
    return post;
  },

  /** One job's applicants, or everyone across the company's jobs. Newest first. */
  async applications(jobId?: string): Promise<JobApplication[]> {
    const columns = "id, name, email, phone, resume_path, status, created_at, source, ai_score, ai_report";
    const query = db.from("job_applications").select(jobId ? columns : `${columns}, company_jobs(id, title)`).order("created_at", { ascending: false });
    return unwrap<JobApplication[]>(await (jobId ? query.eq("job_id", jobId) : query)) ?? [];
  },

  async counts(): Promise<WorkspaceCounts> {
    const count = async (table: string, status: string): Promise<number> => {
      const { count: n, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("status", status);
      if (error) throw new Error(error.message);
      return n ?? 0;
    };
    const [open, draft, closed, newApplicants] = await Promise.all([
      count("company_jobs", "open"), count("company_jobs", "draft"), count("company_jobs", "closed"), count("job_applications", "new"),
    ]);
    return { open, draft, closed, newApplicants };
  },

  async setApplicationStatus(id: string, status: ApplicationStatus): Promise<void> {
    changed(unwrap(await db.from("job_applications").update({ status }).eq("id", id)));
  },

  /** Short-lived download link: resumes are private. */
  async resumeUrl(application: JobApplication): Promise<string> {
    const ext = application.resume_path.split(".").pop();
    const { data, error } = await supabase.storage.from(RESUME_BUCKET)
      .createSignedUrl(application.resume_path, 60, { download: `${application.name} - resume.${ext}` });
    if (error || !data) throw new Error("Could not open that resume. Try again.");
    return data.signedUrl;
  },
};
