/** Google's Gemini: watches one part of a recording (picture and sound), or works on text. */
import { getGeminiApiKeys } from "../_shared/gemini-pipeline.ts";

type Json = Record<string, any>;
const API = "https://generativelanguage.googleapis.com";
const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"];
/** A busy model may never answer, so the next one gets its turn well before the server stops the job (150 s). */
const MODEL_MS = 40_000;
const BUDGET_MS = 125_000;

/** Every new attempt starts from another model and another key. */
const rotate = <T>(items: T[], by: number): T[] => items.map((_, i) => items[(i + by) % items.length]);

async function upload(key: string, video: Blob): Promise<{ name: string; uri: string; mimeType: string }> {
  const mimeType = video.type.startsWith("video/mp4") ? "video/mp4" : "video/webm";
  const start = await fetch(`${API}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(video.size), "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: "{}",
    signal: AbortSignal.timeout(20_000),
  });
  const target = start.headers.get("x-goog-upload-url");
  if (!start.ok || !target) throw new Error(`Gemini upload refused (${start.status})`);
  const done = await fetch(target, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: video,
    signal: AbortSignal.timeout(30_000),
  });
  if (!done.ok) throw new Error(`Gemini upload failed (${done.status})`);
  let { file } = await done.json();
  for (let i = 0; file.state === "PROCESSING" && i < 15; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    file = await (await fetch(`${API}/v1beta/${file.name}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10_000) })).json();
  }
  if (file.state !== "ACTIVE") throw new Error("Gemini could not read a video part");
  return { name: file.name, uri: file.uri, mimeType };
}

/** Asks one model after another until one gives readable JSON or the time is up. */
async function ask(key: string, attempt: number, deadline: number, parts: Json[], system?: string): Promise<Json> {
  let failure = "Gemini did not answer in time.";
  for (const model of rotate(MODELS, attempt)) {
    const left = deadline - Date.now();
    if (left < 8_000) break;
    try {
      const res = await fetch(`${API}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: [{ role: "user", parts }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json", ...(system ? {} : { mediaResolution: "MEDIA_RESOLUTION_LOW" }) },
        }),
        signal: AbortSignal.timeout(Math.min(MODEL_MS, left)),
      });
      if (!res.ok) throw new Error(`answered ${res.status}: ${(await res.text()).slice(0, 160)}`);
      const data = await res.json();
      const answer = JSON.parse(data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "");
      if (!answer || typeof answer !== "object" || Array.isArray(answer)) throw new Error("gave no usable answer");
      return answer;
    } catch (err) {
      failure = `Gemini ${model} ${(err as Error).message}`;
      console.warn("[college-portal]", failure);
    }
  }
  throw new Error(failure);
}

function pickKey(attempt: number): string {
  const keys = getGeminiApiKeys();
  if (!keys.length) throw new Error("No Gemini key is set.");
  return keys[attempt % keys.length];
}

/** Watches one two-minute part. */
export async function watchPart(video: Blob, instructions: string, attempt: number): Promise<Json> {
  const deadline = Date.now() + BUDGET_MS;
  const key = pickKey(attempt);
  const file = await upload(key, video);
  try {
    return await ask(key, attempt, deadline, [{ fileData: { fileUri: file.uri, mimeType: file.mimeType } }, { text: instructions }]);
  } finally {
    await fetch(`${API}/v1beta/${file.name}`, { method: "DELETE", headers: { "x-goog-api-key": key } }).catch(() => null);
  }
}

/** Text in, JSON out. Every fourth try goes to `backup`, another AI company, in case all of Gemini is down. */
export async function think(system: string, user: string, attempt: number, backup: (system: string, user: string) => Promise<Json>): Promise<Json> {
  if (attempt % 4 === 3 && user.length < 30_000) return backup(system, user);
  return ask(pickKey(attempt), attempt, Date.now() + 55_000, [{ text: user }], system);
}
