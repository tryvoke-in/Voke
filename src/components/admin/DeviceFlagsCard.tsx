import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Flag = { user_id: string; email: string | null; referral_code: string; created_at: string };

// Signups from a repeated device. They are not counted until approved here.
export const DeviceFlagsCard = () => {
  const [flags, setFlags] = useState<Flag[]>([]);
  const table = () => (supabase as any).from("ambassador_device_checks");

  useEffect(() => {
    table().select("user_id,email,referral_code,created_at").eq("flagged", true).eq("approved", false)
      .order("created_at", { ascending: false }).limit(100)
      .then(({ data }: { data: Flag[] | null }) => setFlags(data || []));
  }, []);

  const approve = async (userId: string) => {
    const { error } = await table().update({ approved: true }).eq("user_id", userId);
    if (error) return toast.error("Could not approve this signup.");
    setFlags((list) => list.filter((f) => f.user_id !== userId));
    toast.success("Signup approved. It now counts.");
  };

  if (!flags.length) return null;
  return (
    <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
      <p className="font-semibold text-sm mb-2">Same-device signups, not counted ({flags.length})</p>
      {flags.map((f) => (
        <div key={f.user_id} className="flex items-center justify-between gap-3 py-1 text-sm">
          <span>{f.email} · {f.referral_code} · {new Date(f.created_at).toLocaleString()}</span>
          <Button size="sm" variant="outline" onClick={() => approve(f.user_id)}>Approve</Button>
        </div>
      ))}
    </div>
  );
};
