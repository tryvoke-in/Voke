import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type KeyStatus = "ok" | "limited" | "no_credit" | "rejected" | "missing" | "unknown";

export interface KeyCheck {
  service: string;
  secrets: string[];
  position?: string;
  ending?: string;
  status: KeyStatus;
  message: string;
  left?: { value: number; total?: number; unit: "requests today" | "requests this hour" | "usd" };
}

export interface ApiHealth {
  checkedAt: string;
  keys: KeyCheck[];
  /** Seconds until each interview voice takes new students again; 0 = not paused. */
  paused: Record<string, number>;
}

/** Status of every API key. The server keeps an answer for 30 minutes; `check` asks again now. */
export const useApiHealth = () => {
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  const load = useCallback(async (fresh: boolean) => {
    setChecking(true);
    const { data, error: failed } = await supabase.functions.invoke("api-health", { body: { fresh } });
    setChecking(false);
    if (failed || !Array.isArray(data?.keys)) {
      const status = (failed as { context?: Response } | null)?.context?.status;
      setError(status === 429 ? "Checked too often. Wait a few minutes and try again." : "Could not check the keys. Try again in a minute.");
      return;
    }
    setError("");
    // An answer saved before email was taken off this list may still hold it
    setHealth({ ...data, keys: data.keys.filter((k: KeyCheck) => k.service !== "resend") });
  }, []);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => !document.hidden && load(false), 120_000);
    return () => clearInterval(timer);
  }, [load]);

  return { health, error, checking, check: () => load(true) };
};
