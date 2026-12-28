import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Voice = { voice: string; seatsInUse: number; seats: number; requestsNow: number; rpm: number; used: number; budget: number; monthly: boolean; errors: number };

// A 10-minute interview speaks about this many characters
const CHARS_PER_INTERVIEW = 3000;

// Seats and free credit of the college interview AI voices, counted by Voke.
export const VoiceUsageCard = () => {
  const [voices, setVoices] = useState<Voice[]>([]);

  useEffect(() => {
    const load = () =>
      supabase.functions.invoke("tts", { body: { action: "stats" } })
        .then(({ data }) => setVoices(data?.voices || []));
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!voices.length) return null;
  const free = (v: Voice) => Math.max(v.seats - v.seatsInUse, 0);
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="font-semibold">AI voice in college interviews</p>
      <p className="text-sm text-muted-foreground mb-3">
        <span className="font-semibold text-foreground">{voices.reduce((sum, v) => sum + free(v), 0)} more students</span> can
        start with the AI voice right now. Anyone after that hears the normal computer voice.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {voices.map((v) => {
          const left = Math.max(v.budget - v.used, 0);
          return (
            <div key={v.voice} className="rounded-lg border border-border p-3 text-sm space-y-1">
              <p className="font-semibold capitalize">{v.voice}</p>
              <p>Speaking now: {v.seatsInUse} of {v.seats} students</p>
              <p>Free credit left: {Math.floor((left / v.budget) * 100)}%</p>
              <p>About {Math.floor(left / CHARS_PER_INTERVIEW).toLocaleString()} interviews left{v.monthly ? " this month" : ""}</p>
              {v.errors > 0 && <p className="text-muted-foreground">Failed {v.errors} times this month</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
};
