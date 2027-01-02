/**
 * job-apply — the public side of a company opening. No sign-in, so everything here is untrusted input.
 *
 * POST JSON { id }                                   -> { job } (open jobs only; never the interview questions or owner)
 * POST JSON { feed: true }                          -> { jobs } (every open job, for the job board feed and sitemap)
 * POST multipart { id, name, email, phone, resume, source? }  -> { ok: true }
 *
 * Storage and database access is passed in so the rules can be tested without a live project.
 */
export interface JobRow {
  id: string; public_id: string; status: string; company_name: string; title: string; designation: string | null;
  department: string | null; description: string; location: string | null; work_mode: string | null; employment_type: string;
  experience_min: number | null; experience_max: number | null; skills: string[]; start_date: string | null; must_haves: string[];
  country: string; published_at: string; updated_at: string; ai_screening: boolean;
}

export interface Deps {
  findJob(publicId: string): Promise<JobRow | null>;
  openJobs(): Promise<JobRow[]>;
  uploadResume(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  removeResume(path: string): Promise<void>;
  /** Resolves to null when this email already applied to the job. */
  insertApplication(row: { job_id: string; name: string; email: string; phone: string; resume_path: string; source: string | null }): Promise<{ id: string } | null>;
  /** Starts AI screening without making the candidate wait. */
  screenLater(applicationId: string): void;
  allow(bucket: string, limit: number, windowSeconds: number): Promise<boolean>;
  ip(req: Request): string;
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_RESUME = 5 * 1024 * 1024;
const MAX_BODY = MAX_RESUME + 64 * 1024;
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (error: string, status = 400) => reply({ error }, status);

/** Goes by the file's first bytes: its name and declared type are the sender's claim. */
const sniff = (b: Uint8Array): { ext: string; type: string } | null => {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { ext: "pdf", type: PDF };
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return { ext: "docx", type: DOCX };
  return null;
};

const publicView = (j: JobRow) => ({
  public_id: j.public_id, company_name: j.company_name, title: j.title, designation: j.designation, department: j.department,
  description: j.description, location: j.location, work_mode: j.work_mode, employment_type: j.employment_type,
  experience_min: j.experience_min, experience_max: j.experience_max, skills: j.skills, start_date: j.start_date, must_haves: j.must_haves,
  country: j.country, published_at: j.published_at, updated_at: j.updated_at,
});

const validId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{10}$/.test(v);
const text = (form: FormData, key: string) => String(form.get(key) ?? "").replace(/\s+/g, " ").trim();

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return fail("Method not allowed", 405);
  const ip = deps.ip(req);
  try {
    if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const body = await req.json().catch(() => null);
      if (body?.feed === true) {
        if (!(await deps.allow(`job-feed:${ip}`, 20, 60))) return fail("Too many requests. Please wait a minute and try again.", 429);
        return reply({ jobs: (await deps.openJobs()).map(publicView) });
      }
      if (!(await deps.allow(`job-view:${ip}`, 120, 60))) return fail("Too many requests. Please wait a minute and try again.", 429);
      const id = body?.id;
      const job = validId(id) ? await deps.findJob(id) : null;
      if (!job || job.status !== "open") return fail("This opening isn't available. It may have closed.", 404);
      return reply({ job: publicView(job) });
    }

    if (!(await deps.allow(`job-apply:${ip}`, 10, 3600))) return fail("Too many applications from this connection. Please try again later.", 429);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return fail("Your resume must be under 5 MB.", 413);
    const form = await req.formData().catch(() => null);
    if (!form) return fail("Invalid request");

    // Hidden field people never see. Bots fill it in; let them think it worked.
    if (text(form, "website")) return reply({ ok: true });

    const [id, name, phone] = [text(form, "id"), text(form, "name"), text(form, "phone")];
    const email = text(form, "email").toLowerCase();
    if (name.length < 2 || name.length > 120) return fail("Enter your full name.");
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
    if (!/^\+?[\d\s().-]{7,23}$/.test(phone) || phone.replace(/\D/g, "").length < 7) return fail("Enter a valid phone number.");
    const resume = form.get("resume");
    if (!(resume instanceof File) || resume.size === 0) return fail("Attach your resume.");
    if (resume.size > MAX_RESUME) return fail("Your resume must be under 5 MB.", 413);
    const bytes = new Uint8Array(await resume.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) return fail("Your resume must be a PDF or Word (.docx) file.");

    const job = validId(id) ? await deps.findJob(id) : null;
    if (!job || job.status !== "open") return fail("This opening has closed.", 404);

    const path = `${job.id}/${crypto.randomUUID()}.${kind.ext}`;
    await deps.uploadResume(path, bytes, kind.type);
    // Where the link was shared, e.g. "linkedin" or "ref-<colleague's code>". Anything odd is dropped.
    const source = /^[a-z0-9-]{2,40}$/.exec(text(form, "source").toLowerCase())?.[0] ?? null;
    let saved: { id: string } | null;
    try {
      saved = await deps.insertApplication({ job_id: job.id, name, email, phone, resume_path: path, source });
    } catch (e) {
      await deps.removeResume(path).catch(() => {});
      throw e;
    }
    if (!saved) {
      await deps.removeResume(path).catch(() => {});
      return fail("You've already applied to this opening with this email.", 409);
    }
    if (job.ai_screening) deps.screenLater(saved.id);
    return reply({ ok: true });
  } catch (e) {
    console.error("[job-apply]", (e as Error).message);
    return fail("Something went wrong. Please try again.", 500);
  }
}
