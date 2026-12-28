// AI voice for college interviews. Each interview keeps one voice from start to end.
import { requireUser, rateLimit, tooManyRequests, jsonResponse } from "../_shared/auth.ts";
import { redisPipeline } from "../_shared/upstash-redis.ts";
import { VOICES, Voice, takeSeat, seatedVoice, keepSeat, freeSeat, countSpoken, countError, usage, bookRequest, lowerLimit } from "./seats.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const post = (url: string, auth: string, body: unknown, signal: AbortSignal, accept = "audio/mpeg") =>
  fetch(url, {
    signal,
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json", Accept: accept },
    body: JSON.stringify(body),
  });

const providers: Record<Voice, { key: string; speak: (key: string, text: string, signal: AbortSignal) => Promise<Response> }> = {
  rime: { key: "RIME_API_KEY", speak: (k, text, s) => post("https://coda.api.rime.ai/", `Bearer ${k}`, { speaker: "astra", text, modelId: "mistv3", lang: "en" }, s) },
  deepgram: { key: "DEEPGRAM_API_KEY", speak: (k, text, s) => post("https://api.deepgram.com/v1/speak?model=aura-2-thalia-en", `Token ${k}`, { text }, s) },
  speechify: {
    key: "SPEECHIFY_API_KEY",
    speak: async (k, text, s) => {
      const res = await post("https://api.speechify.ai/v1/audio/speech", `Bearer ${k}`, { input: text, voice_id: "geffen_32", audio_format: "mp3", model: "simba-3.5" }, s, "application/json");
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

// The whole sentence must arrive within the time given
async function sayWith(voice: Voice, text: string, ms: number, backup = false): Promise<ArrayBuffer | null> {
  // No room within the limit: not an error, the caller uses another voice
  // Waits in line first; whatever time is left is for making the audio
  const began = Date.now();
  const release = await bookRequest(voice, backup ? 0 : Math.min(2500, ms - 1100), backup);
  if (!release) return null;
  try {
    const res = await providers[voice].speak(Deno.env.get(providers[voice].key)!, text, AbortSignal.timeout(Math.max(800, ms - (Date.now() - began))));
    if (res.ok) return await res.arrayBuffer();
    if (res.status === 429) await lowerLimit(voice);
    console.warn(`tts: ${voice} answered ${res.status}`);
    const seconds = res.status === 402 || res.status === 401 || res.status === 403 ? 21600 : res.status === 429 ? 15 : 0;
    if (seconds) await redisPipeline([["SET", restKey(voice), "1", "EX", String(seconds)]]);
  } catch (e) {
    console.warn(`tts: ${voice} failed: ${(e as Error).message}`);
  } finally {
    await release();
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

  let voice: Voice | null = await seatedVoice(user);
  if (voice) await keepSeat(user, voice);
  if (action === "ping") return reply({ voice });

  if (typeof text !== "string" || !text.trim() || text.length > 1000) {
    return reply({ error: "Text must be 1 to 1000 characters" }, 400);
  }
  if (!voice) return reply({ error: "No AI voice seat" }, 503);

  // The seated voice speaks. Only if it breaks does the student move, once, to
  // another free voice and stay there.
  // Everything fits inside the 4 seconds the page waits. The seated voice has
  // 3.6 s; a backup starts when it is unusually slow (2.2 s), or at once on an
  // error. The voice only changes when the seated one truly fails.
  const began = Date.now();
  const main = sayWith(voice, text, 3600);
  const early = await Promise.race([main, new Promise<"slow">((r) => setTimeout(() => r("slow"), 2200))]);
  let audio = early === "slow" ? null : early;
  if (!audio) {
    const other = (await usableVoices()).find((v) => v !== voice);
    const spare = other ? sayWith(other, text, 3700 - (Date.now() - began), true) : Promise.resolve(null);
    audio = await main;
    if (!audio) {
      audio = await spare;
      voice = audio && other ? await takeSeat(user, Number(minutes) || 30, [other]) : null;
    }
  }
  // The seat is kept: one missed sentence must not cost the student the voice
  if (!voice || !audio) return reply({ error: "No AI voice available" }, 503);
  await countSpoken(voice, text.length);
  return new Response(audio, { headers: { ...corsHeaders, "Content-Type": "audio/mpeg" } });
});
