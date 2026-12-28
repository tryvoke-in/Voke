import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { clientIp, getAdminClient, getAuthUser, jsonResponse, rateLimit } from "../_shared/auth.ts";
import { ApiError, handleCollegeRequest } from "./handler.ts";
import { groqJson } from "./ai.ts";
import { createMail } from "./notify.ts";
import { createVideos } from "./videos.ts";
import { think, watchPart } from "./gemini.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Keep in step with src/config/admin.ts and public.is_voke_admin().
const VOKE_ADMINS = new Set([
  "sharma.priyanshu3434@gmail.com",
  "nikhilbhor201@gmail.com",
  "ompawar396@gmail.com",
  "srivastavsrijal@gmail.com",
]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
    const body = await req.json().catch(() => null);
    const data = await handleCollegeRequest(body || {}, {
      db: getAdminClient(),
      secret,
      getUser: () => getAuthUser(req),
      isVokeAdmin: (email) => VOKE_ADMINS.has(email),
      allow: rateLimit,
      ip: clientIp(req),
      videos: createVideos(getAdminClient()),
      watchPart,
      think: (system, user, attempt) => think(system, user, attempt, groqJson),
      resumeLink: async (path) => (await getAdminClient().storage.from("resumes").createSignedUrl(path, 3600)).data?.signedUrl || null,
      background: (job) => (globalThis as any).EdgeRuntime?.waitUntil(job),
      mail: createMail(Deno.env.get("RESEND_API_KEY"), Deno.env.get("MAIL_FROM") || "Voke <noreply@tryvoke.in>"),
    });
    return jsonResponse({ success: true, ...data }, 200, corsHeaders);
  } catch (err) {
    if (err instanceof ApiError) {
      return jsonResponse({ success: false, error: err.message, code: err.code }, err.status, corsHeaders);
    }
    console.error("[college-portal]", err);
    return jsonResponse({ success: false, error: "Something went wrong. Please try again." }, 500, corsHeaders);
  }
});
