import { useEffect, useState } from "react";
import { rosterBatches } from "@/services/interviewService";

/** Chooses which batches may book. Only batches the college itself entered are offered. */
export default function BatchPicker({ value, onChange }: { value: string[]; onChange: (batches: string[]) => void }) {
  const [batches, setBatches] = useState<{ name: string; students: number }[] | null>(null);
  useEffect(() => {
    rosterBatches().then(setBatches).catch(() => setBatches([]));
  }, []);
  if (!batches) return <p className="text-sm text-muted-foreground">Loading batches...</p>;
  // A batch chosen earlier stays visible even if nobody is in it now.
  const all = [...batches, ...value.filter((v) => !batches.some((b) => b.name === v)).map((name) => ({ name, students: 0 }))];
  const chip = (on: boolean) => `rounded-lg border px-3 py-1.5 text-xs font-semibold ${on ? "border-voke-500 bg-voke-500/10" : "border-border text-muted-foreground"}`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Who can book">
        <button type="button" aria-pressed={!value.length} className={chip(!value.length)} onClick={() => onChange([])}>Whole college</button>
        {all.map((b) => (
          <button key={b.name} type="button" aria-pressed={value.includes(b.name)} className={chip(value.includes(b.name))}
            onClick={() => onChange(value.includes(b.name) ? value.filter((v) => v !== b.name) : [...value, b.name])}>
            Batch {b.name} ({b.students})
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {all.length ? "With a batch chosen, only students you added to the Students list with that batch can book." : "To limit this to one batch, first add students with their batch in the Students list."}
      </p>
    </div>
  );
}
