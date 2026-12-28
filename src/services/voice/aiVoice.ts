import { supabase, SUPABASE_URL } from "@/integrations/supabase/client";

const FIRST_AUDIO_LIMIT_MS = 2500;
const cache = new Map<string, Promise<Blob | null>>();
let player: HTMLAudioElement | null = null;
let stopCurrent: (() => void) | null = null;

const fetchAudio = (text: string) => {
  let audio = cache.get(text);
  if (!audio) {
    audio = (async () => {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) return null;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/tts`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(6000),
      });
      return res.ok ? await res.blob() : null;
    })().catch(() => null);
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
  player ??= new Audio();

  for (let i = 0; i < chunks.length; i++) {
    const loading = fetchAudio(chunks[i]);
    if (chunks[i + 1]) fetchAudio(chunks[i + 1]); // load the next sentence early
    const blob = await Promise.race([
      loading,
      new Promise<null>((r) => setTimeout(() => r(null), i === 0 ? FIRST_AUDIO_LIMIT_MS : 6000)),
    ]);
    if (stopped) return -1;
    if (!blob) return i;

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
