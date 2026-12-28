import { supabase, SUPABASE_URL } from "@/integrations/supabase/client";

// Longest silence before the browser voice takes over
const MAX_WAIT_MS = 4000;
const cache = new Map<string, Promise<Blob | null>>();
let player: HTMLAudioElement | null = null;
let stopCurrent: (() => void) | null = null;
// False means the browser voice speaks for the rest of this interview
let seated = false;
let missed = 0;
let minutes = 30;
let heartbeat: ReturnType<typeof setInterval> | undefined;

const call = async (body: Record<string, unknown>) => {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return null;
  return fetch(`${SUPABASE_URL}/functions/v1/tts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, minutes }),
    signal: AbortSignal.timeout(20000), // only guards against a hung network
    keepalive: true,
  });
};

/** Takes a voice seat for one interview. Never blocks the start for long. */
export const startAiVoice = async (interviewMinutes: number) => {
  endAiVoice();
  minutes = interviewMinutes;
  missed = 0;
  cache.clear();
  seated = await Promise.race([
    call({ action: "start" }).then(async (r) => Boolean(r?.ok && (await r.json()).voice)).catch(() => false),
    new Promise<boolean>((r) => setTimeout(() => r(false), 3000)),
  ]);
  if (seated) heartbeat = setInterval(() => void call({ action: "ping" }).catch(() => {}), 45_000);
};

export const endAiVoice = () => {
  clearInterval(heartbeat);
  stopCurrent?.();
  if (seated) void call({ action: "end" }).catch(() => {});
  seated = false;
};

const fetchAudio = (text: string) => {
  let audio = cache.get(text);
  if (!audio) {
    audio = call({ text })
      .then((res) => (res?.ok ? res.blob() : null))
      .catch(() => null);
    cache.set(text, audio);
    audio.then((blob) => blob || cache.delete(text));
  }
  return audio;
};

export const stopAiVoice = () => stopCurrent?.();

/**
 * Speaks the sentences with the AI voice. Returns how many were spoken, so the
 * caller can finish the rest with the browser voice, or -1 if it was stopped.
 */
export const playAiVoice = async (chunks: string[], rate: number, onStart: (index: number) => void): Promise<number> => {
  stopAiVoice();
  let stopped = false;
  let finish: (ok: boolean) => void = () => {};
  stopCurrent = () => {
    stopped = true;
    player?.pause();
    finish(false);
  };
  if (!seated) return 0;
  player ??= new Audio();

  for (let i = 0; i < chunks.length; i++) {
    const loading = fetchAudio(chunks[i]);
    if (chunks[i + 1]) fetchAudio(chunks[i + 1]); // load the next sentence early
    const blob = await Promise.race([loading, new Promise<null>((r) => setTimeout(() => r(null), MAX_WAIT_MS))]);
    if (stopped) return -1;
    if (!blob) {
      // The browser voice says the rest of this line. The AI voice is given up
      // only after three misses in a row.
      if (++missed >= 3) {
        stopCurrent = null;
        endAiVoice();
      }
      return i;
    }
    missed = 0;

    const url = URL.createObjectURL(blob);
    const played = await new Promise<boolean>((resolve) => {
      finish = resolve;
      player!.src = url;
      player!.playbackRate = rate;
      player!.onplaying = () => onStart(i);
      player!.onended = () => resolve(true);
      player!.onerror = () => resolve(false);
      player!.play().catch(() => resolve(false));
    });
    URL.revokeObjectURL(url);
    if (stopped) return -1;
    if (!played) return i;
  }
  return chunks.length;
};
