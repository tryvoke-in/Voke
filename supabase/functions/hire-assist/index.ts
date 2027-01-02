/**
 * hire-assist — the parts of team hiring that need a server: AI resume screening and emails.
 *
 * POST { kind: "screen", id }  (application)                     -> { ok: true }
 * POST { kind: "email", what: "invite" | "round" | "offer", id } -> { sent: boolean }
 *
 * Signed-in team members only. Emails use fixed wording and links built here, so an account can't be used
 * to send arbitrary text. `sent: false` means email isn't set up; the page offers the link to copy instead.
 */
import { getAdminClient, jsonResponse, rateLimit, requireUser, tooManyRequests } from "../_shared/auth.ts";
import { screenApplication } from "../_shared/hire-screening.ts";
import { createMail } from "../college-portal/notify.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SITE = Deno.env.get("SITE_URL") || "https://www.tryvoke.in";
const reply = (body: unknown, status = 200) => jsonResponse(body, status, corsHeaders);
const mail = createMail(Deno.env.get("RESEND_API_KEY"), Deno.env.get("MAIL_FROM") || "Voke <noreply@tryvoke.in>");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  const { kind, what, id } = (await req.json().catch(() => null)) ?? {};
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "Invalid request" }, 400);

  try {
    // deno-lint-ignore no-explicit-any
    const db = getAdminClient() as any;
    const { data: me } = await db.from("company_members").select("id, company_id, name, role, hire_companies(name)").eq("user_id", auth.user.id).maybeSingle();
    if (!me) return reply({ error: "You're not part of a company on Voke." }, 403);
    const recruiter = me.role === "admin" || me.role === "recruiter";
    const notFound = () => reply({ error: "Not found." }, 404);
    const APP = "id, name, email, company_jobs!inner(title, company_name, company_id)";

    if (kind === "screen") {
      if (me.role === "interviewer") return reply({ error: "Your role doesn't allow this." }, 403);
      const { data: app } = await db.from("job_applications").select(APP).eq("id", id).eq("company_jobs.company_id", me.company_id).maybeSingle();
      if (!app) return notFound();
      if (!(await rateLimit(`hire-screen:${me.company_id}`, 300, 3600))) return tooManyRequests(corsHeaders);
      try { await screenApplication(id); } catch (e) { return reply({ error: (e as Error).message }, 502); }
      return reply({ ok: true });
    }

    if (kind !== "email") return reply({ error: "Invalid request" }, 400);
    if (!(await rateLimit(`hire-email:${me.company_id}`, 100, 3600))) return tooManyRequests(corsHeaders);

    if (what === "invite") {
      if (me.role !== "admin") return reply({ error: "Your role doesn't allow this." }, 403);
      const { data: m } = await db.from("company_members").select("email, invite_token").eq("id", id).eq("company_id", me.company_id).is("user_id", null).maybeSingle();
      if (!m) return notFound();
      const sent = await mail.send(m.email, `Join ${me.hire_companies.name} on Voke`,
        [`${me.name} invited you to hire together with ${me.hire_companies.name} on Voke.`, `Sign in with ${m.email} to join.`], `${SITE}/hire/join/${m.invite_token}`);
      return reply({ sent: !!sent });
    }

    if (!recruiter) return reply({ error: "Your role doesn't allow this." }, 403);
    const table = what === "round" ? "interview_rounds" : what === "offer" ? "offers" : null;
    if (!table) return reply({ error: "Invalid request" }, 400);
    const { data: row } = await db.from(table).select(`*, job_applications!inner(${APP})`).eq("id", id).maybeSingle();
    const app = row?.job_applications;
    if (!app || app.company_jobs.company_id !== me.company_id) return notFound();
    const { title, company_name: company } = app.company_jobs;
    if (what === "round" && row.cancelled) return notFound();
    if (what === "offer" && row.status !== "sent") return reply({ error: "This offer hasn't been approved and sent yet." }, 400);
    const sent = what === "round"
      ? await mail.send(app.email, `Pick a time: ${row.name} for ${title} at ${company}`,
        [`Hi ${app.name},`, `${company} would like to talk to you about ${title}. Choose a time that works for you. It takes ${row.duration_min} minutes.`], `${SITE}/interview-time/${row.token}`)
      : await mail.send(app.email, `Your offer from ${company}`,
        [`Hi ${app.name},`, `${company} has sent you an offer for ${title}. Read the letter and reply online.`], `${SITE}/offer/${row.token}`);
    return reply({ sent: !!sent });
  } catch (err) {
    console.error("[hire-assist]", (err as Error).message);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
});
