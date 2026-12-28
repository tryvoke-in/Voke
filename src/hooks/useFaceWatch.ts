import { useCallback, useEffect, useRef } from "react";

export interface AwayGap { from: number; to: number; kind: "away" | "people" }

// Must match the @mediapipe/tasks-vision version in package.json.
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
/** Shorter than this is a blink of the detector, not somebody leaving. */
const MIN_GAP_MS = 2000;

/**
 * Notes when the candidate's face is not in view, or another one is, while the camera is recorded.
 * It runs in the candidate's own browser. If it cannot load, the interview simply goes on without it.
 * Returns a function that gives the gaps between two times, in seconds from the first.
 */
export function useFaceWatch(stream: MediaStream | null, on: boolean) {
  const gaps = useRef<{ from: number; to: number; kind: AwayGap["kind"] }[]>([]);
  useEffect(() => {
    if (!stream || !on) return;
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let detector: { close: () => void } | undefined;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.play().catch(() => { /* the first check waits for a picture */ });
    (async () => {
      const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const faces = await FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks(WASM), {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" }, runningMode: "VIDEO", minDetectionConfidence: 0.5,
      });
      if (stopped) return faces.close();
      detector = faces;
      let state: "ok" | AwayGap["kind"] = "ok";
      timer = setInterval(() => {
        if (video.readyState < 2) return;
        const now = Date.now();
        const count = faces.detectForVideo(video, performance.now()).detections.length;
        const next = count === 0 ? "away" : count > 1 ? "people" : "ok";
        if (next !== "ok") {
          const last = gaps.current[gaps.current.length - 1];
          // The last one may already be handed over with an earlier part.
          if (next === state && last) last.to = now;
          else gaps.current.push({ from: now, to: now, kind: next });
        }
        state = next;
      }, 500);
    })().catch((e) => console.warn("[face check]", (e as Error).message));
    return () => {
      stopped = true;
      clearInterval(timer);
      detector?.close();
      video.srcObject = null;
    };
  }, [stream, on]);

  return useCallback((start: number, end: number): AwayGap[] => {
    const found = gaps.current.filter((g) => g.to - g.from >= MIN_GAP_MS && g.to > start && g.from < end)
      .map((g) => ({ from: Math.floor(Math.max(g.from - start, 0) / 1000), to: Math.ceil((Math.min(g.to, end) - start) / 1000), kind: g.kind }));
    gaps.current = gaps.current.filter((g) => g.to >= end - 1000);
    return found;
  }, []);
}
