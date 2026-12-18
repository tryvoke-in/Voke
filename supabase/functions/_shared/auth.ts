/**
 * Shared request authentication and rate limiting for edge functions.
 *
 * The anon key is public (it ships in the frontend bundle), so a valid
 * "apikey" header proves nothing about who is calling. Functions that spend
 * money (LLM calls, code execution) or touch user data must resolve the
 * caller's own session token with getAuthUser / requireUser.
 */
import { createClient, type User } from "jsr:@supabase/supabase-js@2";
import { redisIncrWithTTL } from "./upstash-redis.ts";

let adminClient: ReturnType<typeof createClient> | null = null;

export function getAdminClient() {
  if (!adminClient) {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
    adminClient = createClient(url, key);
  }
  return adminClient;
}

/** Returns the signed-in user for this request, or null (anon key / no token / expired). */
export async function getAuthUser(req: Request): Promise<User | null> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    const { data, error } = await getAdminClient().auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

export function jsonResponse(body: unknown, status: number, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Resolves the user or returns a ready-made 401 response. */
export async function requireUser(
  req: Request,
  corsHeaders: Record<string, string>
): Promise<{ user: User; error?: undefined } | { user?: undefined; error: Response }> {
  const user = await getAuthUser(req);
  if (!user) {
    return { error: jsonResponse({ error: "Authentication required. Please sign in again." }, 401, corsHeaders) };
  }
  return { user };
}

/**
 * Fixed-window rate limit backed by Upstash Redis.
 * Returns true when the call is allowed. If Redis is not configured or
 * unreachable it allows the call (fail-open) so interviews never break.
 */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const windowId = Math.floor(Date.now() / 1000 / windowSeconds);
    const count = await redisIncrWithTTL(`rl:${bucket}:${windowId}`, windowSeconds);
    return count <= limit;
  } catch (err) {
    console.warn("[rateLimit] Redis unavailable, allowing request:", (err as Error).message);
    return true;
  }
}

/** Best-effort client IP for anonymous rate limiting. */
export function clientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown"
  );
}

export function tooManyRequests(corsHeaders: Record<string, string>): Response {
  return jsonResponse({ error: "Too many requests. Please wait a minute and try again." }, 429, corsHeaders);
}
