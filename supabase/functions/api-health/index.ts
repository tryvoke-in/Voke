// Admin only: is every API key Voke uses working, limited or refused?
import { requireUser, rateLimit, tooManyRequests, jsonResponse } from "../_shared/auth.ts";
import { redisPipeline } from "../_shared/upstash-redis.ts";
import { checkAll, KeyCheck } from "./checks.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADMINS = ["sharma.priyanshu3434@gmail.com", "nikhilbhor201@gmail.com", "ompawar396@gmail.com", "srivastavsrijal@gmail.com"];
const VOICES = ["rime", "deepgram", "speechify"];

// Each check spends one small request per key, so the answer is kept a while
const CACHE_KEY = "admin:api-health";
const CACHE_SECONDS = 1800;

const redis = (commands: string[][]) => redisPipeline(commands).catch(() => commands.map(() => null));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  if (!ADMINS.includes((auth.user.email || "").toLowerCase())) return jsonResponse({ error: "Admins only" }, 403, corsHeaders);

  const { fresh } = await req.json().catch(() => ({}));
  let report: { checkedAt: string; keys: KeyCheck[] } | null = null;
  if (!fresh) {
    const [saved] = await redis([["GET", CACHE_KEY]]);
    if (typeof saved === "string") report = JSON.parse(saved);
  }
  if (!report) {
    if (fresh && !(await rateLimit("api-health", 5, 300))) return tooManyRequests(corsHeaders);
    report = { checkedAt: new Date().toISOString(), keys: await checkAll((name) => Deno.env.get(name)) };
    await redis([["SET", CACHE_KEY, JSON.stringify(report), "EX", String(CACHE_SECONDS)]]);
    // The interview voice rests a refused key for 6 hours. Once a new key
    // works, let it speak again straight away.
    const working = report.keys.filter((k) => VOICES.includes(k.service) && k.status === "ok");
    if (working.length) await redis(working.map((k) => ["DEL", `tts:rest:${k.service}`]));
  }

  const [pong, ...rests] = await redis([["PING"], ...VOICES.map((v) => ["TTL", `tts:rest:${v}`])]);
  const paused = Object.fromEntries(VOICES.map((v, i) => [v, Math.max(Number(rests[i]) || 0, 0)]));
  const upstash: KeyCheck = {
    service: "upstash",
    secrets: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ...(pong === "PONG" ? { status: "ok", message: "Working" } : { status: "rejected", message: "No answer. Check the address and token." }),
  };
  return jsonResponse({ checkedAt: report.checkedAt, keys: [...report.keys, upstash], paused }, 200, corsHeaders);
});
