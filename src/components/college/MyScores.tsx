import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { roomCalls, RoomInfo } from "@/services/interviewService";

const OPINIONS = { select: "Select", hold: "Hold", reject: "Reject" } as const;

/** Each interviewer scores alone. The others' scores show up after yours are saved. */
export default function MyScores({ info, calls, onChange }: { info: RoomInfo; calls: ReturnType<typeof roomCalls>; onChange: () => unknown }) {
  const criteria = info.criteria || [];
  const [scores, setScores] = useState<Record<string, number>>(info.myRating?.scores || {});
  const [opinion, setOpinion] = useState<string>(info.myRating?.opinion || "");
  const [busy, setBusy] = useState(false);
  const all = [...(info.myRating ? [{ ...info.myRating, author: "You" }] : []), ...(info.otherRatings || [])];
  const average = (name: string) => {
    const given = all.map((r) => r.scores[name]).filter((v): v is number => typeof v === "number");
    return given.length ? (given.reduce((a, b) => a + b, 0) / given.length).toFixed(1) : "–";
  };

  const save = async () => {
    setBusy(true);
    try {
      await calls.rate(scores, opinion);
      toast.success("Your scores are saved.");
      await onChange();
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <section className="space-y-3 rounded-xl border p-4 text-sm" aria-label="Your scores">
      <h2 className="text-base font-semibold">Your own scores</h2>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        {criteria.map((name) => (
          <label key={name} className="space-y-1">
            <span className="block font-medium">{name}</span>
            <select className="h-9 w-full rounded-md border bg-background px-2" value={scores[name] ?? ""}
              onChange={(e) => setScores(({ [name]: _old, ...rest }) => (e.target.value ? { ...rest, [name]: Number(e.target.value) } : rest))}>
              <option value="">No score</option>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Your decision" className="h-9 rounded-md border bg-background px-2" value={opinion} onChange={(e) => setOpinion(e.target.value)}>
          <option value="">Your decision...</option>
          {Object.entries(OPINIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <Button size="sm" disabled={busy || !Object.keys(scores).length} onClick={save}>Save my scores</Button>
        {!!info.hiddenRatings && (
          <span className="text-xs text-muted-foreground">
            {info.hiddenRatings} other {info.hiddenRatings === 1 ? "interviewer has" : "interviewers have"} scored. Save yours to see theirs.
          </span>
        )}
      </div>
      {all.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="border-b">
              <th className="py-1 pr-3">Interviewer</th>{criteria.map((c) => <th key={c} className="py-1 pr-3">{c}</th>)}<th className="py-1">Decision</th>
            </tr></thead>
            <tbody>
              {all.map((r) => (
                <tr key={r.author} className="border-b">
                  <td className="py-1 pr-3">{r.author}</td>
                  {criteria.map((c) => <td key={c} className="py-1 pr-3 tabular-nums">{r.scores[c] ?? "–"}</td>)}
                  <td className="py-1">{r.opinion ? OPINIONS[r.opinion] : "–"}</td>
                </tr>
              ))}
              <tr className="font-semibold"><td className="py-1 pr-3">Average</td>{criteria.map((c) => <td key={c} className="py-1 pr-3 tabular-nums">{average(c)}</td>)}<td /></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
