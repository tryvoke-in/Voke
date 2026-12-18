/**
 * transcribe-audio — server-side Groq Whisper speech-to-text.
 *
 * Replaces the browser calling Groq directly with VITE_GROQ_API_KEY, which
 * exposed the key to every visitor. Accepts multipart/form-data with a "file"
 * field, requires a signed-in user, and is rate-limited per user.
 */
import { requireUser, rateLimit, tooManyRequests, jsonResponse } from "../_shared/auth.ts";
import { selectBestKey, acquireSlot, releaseSlot, markKeyCooldown } from "../_shared/groq-key-pool.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB, well above a single interview answer

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders);
  }

  const auth = await requireUser(req, corsHeaders);
  if (auth.error) return auth.error;
  if (!(await rateLimit(`transcribe-audio:${auth.user.id}`, 40, 60))) return tooManyRequests(corsHeaders);

  let audio: File;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return jsonResponse({ error: "Missing audio file" }, 400, corsHeaders);
    }
    if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
      return jsonResponse({ error: "Audio file is empty or too large" }, 400, corsHeaders);
    }
    audio = file;
  } catch {
    return jsonResponse({ error: "Expected multipart/form-data" }, 400, corsHeaders);
  }

  const tried = new Set<number>();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = await selectBestKey(tried);
    if (!slot) break;
    tried.add(slot.keyIndex);
    await acquireSlot(slot);
    try {
      const upstream = new FormData();
      upstream.append("file", audio, audio.name || "audio.webm");
      upstream.append("model", "whisper-large-v3-turbo");
      upstream.append("language", "en");
      upstream.append("prompt", "Professional interview speech strictly in English.");
      upstream.append("temperature", "0");

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${slot.apiKey}` },
        body: upstream,
      });

      if (res.ok) {
        const data = await res.json();
        return jsonResponse({ text: String(data?.text || "") }, 200, corsHeaders);
      }
      if (res.status === 429 || res.status === 401 || res.status === 403) {
        markKeyCooldown(slot.apiKey, res.status === 429 ? 30_000 : 10 * 60_000);
        continue;
      }
      console.error("[transcribe-audio] Groq error:", res.status, await res.text());
      return jsonResponse({ error: "Transcription failed" }, 502, corsHeaders);
    } catch (err) {
      console.error("[transcribe-audio] Request failed:", (err as Error).message);
    } finally {
      await releaseSlot(slot);
    }
  }

  return jsonResponse({ error: "Transcription service is busy. Please try again." }, 503, corsHeaders);
});
