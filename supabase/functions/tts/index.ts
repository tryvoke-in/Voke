// AI voice for college interviews. Tries each provider that has a key, in order.
import { requireUser, rateLimit, tooManyRequests, jsonResponse } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Provider = { key: string; speak: (key: string, text: string) => Promise<Response> };
const post = (url: string, auth: string, body: unknown, accept = "audio/mpeg") =>
  fetch(url, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json", Accept: accept },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  });

const providers: Provider[] = [
  { key: "RIME_API_KEY", speak: (k, text) => post("https://coda.api.rime.ai/", `Bearer ${k}`, { speaker: "astra", text, modelId: "mistv3", lang: "en" }) },
  { key: "DEEPGRAM_API_KEY", speak: (k, text) => post("https://api.deepgram.com/v1/speak?model=aura-2-thalia-en", `Token ${k}`, { text }) },
  {
    key: "SPEECHIFY_API_KEY",
    speak: async (k, text) => {
      const res = await post("https://api.speechify.ai/v1/audio/speech", `Bearer ${k}`, { input: text, voice_id: "geffen_32", audio_format: "mp3", model: "simba-3.5" }, "application/json");
      if (!res.ok) return res;
      const { audio_data } = await res.json();
      return new Response(Uint8Array.from(atob(audio_data), (c) => c.charCodeAt(0)));
    },
  },
];

// A provider that is out of credit or busy is skipped for a while
const restingUntil = new Map<string, number>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  if (!(await rateLimit(`tts:${auth.user.id}`, 90, 60))) return tooManyRequests(corsHeaders);

  const { text } = await req.json().catch(() => ({}));
  if (typeof text !== "string" || !text.trim() || text.length > 600) {
    return jsonResponse({ error: "Text must be 1 to 600 characters" }, 400, corsHeaders);
  }

  for (const p of providers) {
    const key = Deno.env.get(p.key);
    if (!key || (restingUntil.get(p.key) ?? 0) > Date.now()) continue;
    try {
      const res = await p.speak(key, text);
      if (res.ok) {
        return new Response(res.body, { headers: { ...corsHeaders, "Content-Type": "audio/mpeg" } });
      }
      console.warn(`tts: ${p.key} answered ${res.status}`);
      if ([401, 402, 403, 429].includes(res.status)) restingUntil.set(p.key, Date.now() + 60_000);
    } catch (e) {
      console.warn(`tts: ${p.key} failed: ${(e as Error).message}`);
    }
  }
  return jsonResponse({ error: "No AI voice available" }, 503, corsHeaders);
});
