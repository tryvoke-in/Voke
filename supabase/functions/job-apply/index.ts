/** Public endpoint for company openings; see handler.ts. Deploy with --no-verify-jwt: candidates are signed out. */
import { clientIp, getAdminClient, rateLimit } from "../_shared/auth.ts";
import { screenApplication } from "../_shared/hire-screening.ts";
import { type Deps, handle, type JobRow } from "./handler.ts";

const BUCKET = "job-applications";
const COLUMNS =
  "id, public_id, status, company_name, title, designation, department, description, location, work_mode, employment_type, experience_min, experience_max, skills, start_date, must_haves, country, published_at, updated_at, ai_screening";
const PAGE = 1000; // the API returns at most this many rows at a time

const deps: Deps = {
  async findJob(publicId) {
    const { data, error } = await getAdminClient().from("company_jobs").select(COLUMNS).eq("public_id", publicId).maybeSingle();
    if (error) throw new Error(error.message);
    return data as unknown as JobRow | null;
  },
  async openJobs() {
    const jobs: JobRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await getAdminClient().from("company_jobs").select(COLUMNS).eq("status", "open")
        .order("published_at", { ascending: false }).order("id").range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      jobs.push(...(data as unknown as JobRow[]));
      if (data.length < PAGE) return jobs;
    }
  },
  async uploadResume(path, bytes, contentType) {
    const { error } = await getAdminClient().storage.from(BUCKET).upload(path, bytes, { contentType });
    if (error) throw new Error(error.message);
  },
  async removeResume(path) {
    await getAdminClient().storage.from(BUCKET).remove([path]);
  },
  async insertApplication(row) {
    // deno-lint-ignore no-explicit-any
    const { data, error } = await (getAdminClient() as any).from("job_applications").insert(row).select("id").single();
    if (error?.code === "23505") return null;
    if (error) throw new Error(error.message);
    return data;
  },
  screenLater(id) {
    const job = screenApplication(id).catch((e) => console.error("[job-apply] screening:", (e as Error).message));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil(job);
  },
  allow: rateLimit,
  ip: clientIp,
};

Deno.serve((req: Request) => handle(req, deps));
