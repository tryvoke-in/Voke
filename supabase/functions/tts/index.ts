// AI voice for college interviews. Each interview keeps one voice from start to end.
import { requireUser, rateLimit, tooManyRequests, jsonResponse } from "../_shared/auth.ts";
import { redisPipeline } from "../_shared/upstash-redis.ts";
import { VOICES, Voice, takeSeat, seatedVoice, keepSeat, freeSeat, countSpoken, countError, usage } from "./seats.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const post = (url: string, auth: string, body: unknown, accept = "audio/mpeg") =>
  fetch(url, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json", Accept: accept },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });

const providers: Record<Voice, { key: string; speak: (key: string, text: string) => Promise<Response> }> = {
  rime: { key: "RIME_API_KEY", speak: (k, text) => post("https://coda.api.rime.ai/", `Bearer ${k}`, { speaker: "astra", text, modelId: "mistv3", lang: "en" }) },
  deepgram: { key: "DEEPGRAM_API_KEY", speak: (k, text) => post("https://api.deepgram.com/v1/speak?model=aura-2-thalia-en", `Token ${k}`, { text }) },
  speechify: {
    key: "SPEECHIFY_API_KEY",
    speak: async (k, text) => {
      const res = await post("https://api.speechify.ai/v1/audio/speech", `Bearer ${k}`, { input: text, voice_id: "geffen_32", audio_format: "mp3", model: "simba-3.5" }, "application/json");
      if (!res.ok) return res;
      const { audio_data } = await res.json();
      return new Response(Uint8Array.from(atob(audio_data), (c) => c.charCodeAt(0)));
    },
  },
};

const ADMINS = ["sharma.priyanshu3434@gmail.com", "nikhilbhor201@gmail.com", "ompawar396@gmail.com", "srivastavsrijal@gmail.com"];

// A voice that is out of credit or busy takes no new interviews for a while
const restKey = (v: Voice) => `tts:rest:${v}`;
async function usableVoices(): Promise<Voice[]> {
  const resting = await redisPipeline(VOICES.map((v) => ["GET", restKey(v)]));
  return VOICES.filter((v, i) => Deno.env.get(providers[v].key) && !resting[i]);
}

async function sayWith(voice: Voice, text: string): Promise<Response | null> {
  try {
    const res = await providers[voice].speak(Deno.env.get(providers[voice].key)!, text);
    if (res.ok) return res;
    console.warn(`tts: ${voice} answered ${res.status}`);
    const seconds = res.status === 402 || res.status === 401 || res.status === 403 ? 21600 : res.status === 429 ? 60 : 0;
    if (seconds) await redisPipeline([["SET", restKey(voice), "1", "EX", String(seconds)]]);
  } catch (e) {
    console.warn(`tts: ${voice} failed: ${(e as Error).message}`);
  }
  await countError(voice);
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  const user = auth.user.id;
  if (!(await rateLimit(`tts:${user}`, 90, 60))) return tooManyRequests(corsHeaders);

  const { action, text, minutes } = await req.json().catch(() => ({}));
  const reply = (body: unknown, status = 200) => jsonResponse(body, status, corsHeaders);

  if (action === "start") {
    return reply({ voice: await takeSeat(user, Number(minutes) || 30, await usableVoices()) });
  }
  if (action === "end") {
    await freeSeat(user);
    return reply({ ok: true });
  }
  if (action === "stats") {
    if (!ADMINS.includes((auth.user.email || "").toLowerCase())) return reply({ error: "Admins only" }, 403);
    return reply({ voices: await usage() });
  }

  let voice = await seatedVoice(user);
  if (voice) await keepSeat(user, voice);
  if (action === "ping") return reply({ voice });

  if (typeof text !== "string" || !text.trim() || text.length > 600) {
    return reply({ error: "Text must be 1 to 600 characters" }, 400);
  }
  if (!voice) return reply({ error: "No AI voice seat" }, 503);

  // The seated voice speaks. Only if it breaks does the student move, once, to
  // another free voice and stay there.
  let res = await sayWith(voice, text);
  if (!res) {
    const others = (await usableVoices()).filter((v) => v !== voice);
    voice = await takeSeat(user, Number(minutes) || 30, others);
    res = voice ? await sayWith(voice, text) : null;
  }
  if (!voice || !res) {
    await freeSeat(user);
    return reply({ error: "No AI voice available" }, 503);
  }
  await countSpoken(voice, text.length);
  return new Response(res.body, { headers: { ...corsHeaders, "Content-Type": "audio/mpeg" } });
});
