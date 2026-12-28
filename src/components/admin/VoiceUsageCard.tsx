import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Voice = { voice: string; seatsInUse: number; seats: number; requestsNow: number; rpm: number; used: number; budget: number; monthly: boolean; errors: number };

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
  return (
    <div className="mb-4 rounded-lg border border-border p-4">
      <p className="font-semibold text-sm mb-2">College interview AI voices</p>
      {voices.map((v) => (
        <p key={v.voice} className="text-sm py-0.5 capitalize">
          {v.voice}: {v.seatsInUse} of {v.seats} interviews · {v.requestsNow} of {v.rpm} requests a minute · {v.used.toLocaleString()} of {v.budget.toLocaleString()} characters
          {v.monthly ? " this month" : " in total"} · {v.errors} errors this month
        </p>
      ))}
    </div>
  );
};
