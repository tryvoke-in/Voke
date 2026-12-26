import { acquireSlot, markKeyCooldown, releaseSlot, selectBestKey } from "../_shared/groq-key-pool.ts";
import { GROQ_MODEL, GROQ_REASONING } from "../_shared/groq-model.ts";
import { ApiError } from "./errors.ts";

export interface Ai {
  transcribe(audio: Blob, filename: string): Promise<string>;
  json(system: string, user: string): Promise<Record<string, unknown>>;
}

/** Tries up to three Groq keys, skipping ones that are rate limited or rejected. */
async function groq(path: string, init: (key: string) => RequestInit): Promise<any> {
  const tried = new Set<number>();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = await selectBestKey(tried);
    if (!slot) break;
    tried.add(slot.keyIndex);
    await acquireSlot(slot);
    try {
      const res = await fetch(`https://api.groq.com/openai/v1/${path}`, { ...init(slot.apiKey), signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.json();
      if ([401, 403, 429].includes(res.status)) markKeyCooldown(slot.apiKey, res.status === 429 ? 30_000 : 10 * 60_000);
      console.error("[college-portal] Groq:", res.status, await res.text());
    } catch (err) {
      console.error("[college-portal] Groq:", (err as Error).message);
    } finally {
      await releaseSlot(slot);
    }
  }
  throw new ApiError(503, "The AI service is busy. Please try again in a minute.");
}

export const groqAi: Ai = {
  async transcribe(audio, filename) {
    const data = await groq("audio/transcriptions", (key) => {
      const form = new FormData();
      form.append("file", audio, filename);
      form.append("model", "whisper-large-v3-turbo");
      form.append("language", "en");
      form.append("temperature", "0");
      return { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form };
    });
    return String(data?.text || "").trim();
  },
  async json(system, user) {
    const data = await groq("chat/completions", (key) => ({
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL, ...GROQ_REASONING, temperature: 0.2, max_tokens: 3000,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    }));
    try {
      return JSON.parse(data?.choices?.[0]?.message?.content);
    } catch {
      throw new ApiError(502, "The AI answer could not be read. Please try again.");
    }
  },
};
