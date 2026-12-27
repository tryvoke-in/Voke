/** Gemini watches the recording itself: picture and sound, start to end. */
import { getGeminiApiKeys } from "../_shared/gemini-pipeline.ts";

const API = "https://generativelanguage.googleapis.com";
const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"];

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
  });
  const target = start.headers.get("x-goog-upload-url");
  if (!start.ok || !target) throw new Error(`Gemini upload refused (${start.status})`);
  const done = await fetch(target, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: video,
  });
  if (!done.ok) throw new Error(`Gemini upload failed (${done.status})`);
  let { file } = await done.json();
  for (let i = 0; file.state === "PROCESSING" && i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    file = await (await fetch(`${API}/v1beta/${file.name}`, { headers: { "x-goog-api-key": key } })).json();
  }
  if (file.state !== "ACTIVE") throw new Error("Gemini could not read a video part");
  return { name: file.name, uri: file.uri, mimeType };
}

export async function watchInterview(
  parts: number, load: (i: number) => Promise<Blob>, instructions: string,
): Promise<Record<string, unknown>> {
  const keys = getGeminiApiKeys();
  let failure = "No Gemini key is set.";
  for (const key of keys.slice(0, 3)) {
    const files: { name: string; uri: string; mimeType: string }[] = [];
    try {
      // A few at a time keeps the function's memory small.
      for (let i = 0; i < parts; i += 4) {
        files.push(...await Promise.all(
          Array.from({ length: Math.min(4, parts - i) }, async (_, j) => upload(key, await load(i + j))),
        ));
      }
      const content = [
        ...files.flatMap((f, i) => [{ text: `Video part ${i + 1}:` }, { fileData: { fileUri: f.uri, mimeType: f.mimeType } }]),
        { text: instructions },
      ];
      for (const model of MODELS) {
        const res = await fetch(`${API}/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: content }],
            generationConfig: { temperature: 0.2, responseMimeType: "application/json", mediaResolution: "MEDIA_RESOLUTION_LOW" },
          }),
          signal: AbortSignal.timeout(120_000),
        });
        if (!res.ok) {
          failure = `Gemini ${model} answered ${res.status}: ${(await res.text()).slice(0, 200)}`;
          console.warn("[college-portal]", failure);
          continue;
        }
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
        return JSON.parse(text);
      }
    } catch (err) {
      failure = (err as Error).message;
      console.warn("[college-portal] video analysis:", failure);
    } finally {
      await Promise.all(files.map((f) =>
        fetch(`${API}/v1beta/${f.name}`, { method: "DELETE", headers: { "x-goog-api-key": key } }).catch(() => null)));
    }
  }
  throw new Error(failure);
}
