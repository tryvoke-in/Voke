/** The candidate's side of a company opening. Works signed out: everything goes through the job-apply function. */
import { HireJob, invokeFunction } from "@/services/hireJobsService";

export type PublicJob = Pick<HireJob,
  "company_name" | "title" | "designation" | "department" | "description" | "location" | "work_mode" | "employment_type" |
  "experience_min" | "experience_max" | "skills" | "start_date" | "must_haves" | "country"> & { public_id: string };

export const publicJobsService = {
  /** The job the server already put in the page, so the first view needs no request. */
  embedded(id: string): PublicJob | null {
    try {
      const job = JSON.parse(document.getElementById("job-data")?.textContent || "null") as PublicJob | null;
      return job?.public_id === id ? job : null;
    } catch {
      return null;
    }
  },

  async get(id: string): Promise<PublicJob> {
    return (await invokeFunction<{ job: PublicJob }>("job-apply", { id })).job;
  },

  async apply(form: FormData): Promise<void> {
    await invokeFunction("job-apply", form);
  },
};
