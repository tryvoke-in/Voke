import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatLeft } from "@/components/admin/ApiKeysCard";
import type { ApiHealth } from "@/hooks/useApiHealth";
import { cn } from "@/lib/utils";

type Voice = { voice: string; seatsInUse: number; seats: number; used: number; budget: number; monthly: boolean; errors: number };

// A 30-minute interview speaks about this many characters
const CHARS_PER_INTERVIEW = 9000;

/** Who the AI interview voices are speaking to, and how much free credit is left. */
export const VoiceUsageCard = ({ health }: { health: ApiHealth | null }) => {
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      const { data, error } = await supabase.functions.invoke("tts", { body: { action: "stats" } });
      setFailed(Boolean(error));
      if (data?.voices) setVoices(data.voices);
    };
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, []);

  const rows = (voices || []).map((v) => {
    const key = health?.keys.find((k) => k.service === v.voice);
    const stopped = Boolean(health?.paused[v.voice]) || (key && !["ok", "unknown"].includes(key.status));
    const left = Math.max(v.budget - v.used, 0);
    return { ...v, key, stopped, left, free: stopped || !left ? 0 : Math.max(v.seats - v.seatsInUse, 0) };
  });
  const free = rows.reduce((sum, v) => sum + v.free, 0);

  return (
    <section className="admin-card p-6">
      <h2 className="text-base font-bold">AI voice in college interviews</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {!voices
          ? failed ? "Could not load the voice numbers. Trying again shortly." : "Loading…"
          : <><span className="font-semibold text-foreground">{free} more {free === 1 ? "student" : "students"}</span> can start with the AI voice now. After that, students hear the normal computer voice.</>}
      </p>
      <div className="mt-5 grid gap-4 empty:hidden md:grid-cols-3">
        {rows.map((v) => (
          <div key={v.voice} className="rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold capitalize">{v.voice}</p>
              {v.stopped && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Paused</span>}
            </div>
            <p className="mt-3 text-2xl font-bold leading-none tabular-nums">
              {v.seatsInUse}<span className="text-sm font-medium text-muted-foreground"> of {v.seats} students now</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", v.seatsInUse >= v.seats ? "bg-amber-500" : "bg-voke-500")} style={{ width: `${v.seats ? Math.min((v.seatsInUse / v.seats) * 100, 100) : 0}%` }} />
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{v.key?.left ? "Balance" : "Credit left (estimate)"}</dt>
                <dd className="font-semibold tabular-nums">{v.key?.left ? formatLeft(v.key.left) : `${Math.floor((v.left / v.budget) * 100)}%`}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">30-min interviews left</dt>
                <dd className="font-semibold tabular-nums">about {Math.floor(v.left / CHARS_PER_INTERVIEW).toLocaleString("en-IN")}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Failed requests this month</dt>
                <dd className="font-semibold tabular-nums">{v.errors}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
      {rows.length > 0 && <p className="mt-4 text-xs text-muted-foreground">Interviews left is Voke's own estimate from what it has spoken since 28 Dec 2026. A balance in dollars comes from the provider.</p>}
    </section>
  );
};
