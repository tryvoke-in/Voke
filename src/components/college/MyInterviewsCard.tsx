import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { formatSlot, myInterviews, type MyInterviews } from "@/services/interviewService";

const STATES = {
  waiting: "Waiting for your college to confirm",
  confirmed: "Confirmed",
  expired: "Not confirmed in time. Pick another time.",
  pending: "Finished. Feedback is not ready yet.",
  feedback: "Your feedback is ready",
};

/** "upcoming" shows only interviews not yet finished (top of the dashboard); "all" shows everything (bottom section). Shows nothing if there are none. */
export default function MyInterviewsCard({ mode = "all" }: { mode?: "upcoming" | "all" }) {
  const [data, setData] = useState<MyInterviews | null>(null);

  useEffect(() => {
    const load = () => myInterviews().then(setData).catch(() => { /* the dashboard works without it */ });
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, []);

  const panels = data?.asInterviewer.filter((p) => p.upcoming > 0) || [];
  const candidates = (data?.asCandidate || []).filter((i) => mode === "all" || !["pending", "feedback"].includes(i.state));
  if (!data || (!candidates.length && !panels.length)) return null;

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5" aria-label="My interviews">
      <h2 className="font-semibold">My interviews</h2>
      {candidates.map((i) => (
        <div key={i.slotId} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          <div>
            <p className="font-medium">{i.role} · {i.collegeName}</p>
            <p className="text-muted-foreground">{formatSlot(i.startsAt)} · {STATES[i.state]}</p>
          </div>
          <Button asChild size="sm" variant={i.state === "feedback" || i.state === "confirmed" ? "default" : "outline"}>
            <Link to={i.state === "feedback" || i.state === "confirmed" ? `/college/interview-room/${i.slotId}` : `/college/interview/${i.planId}`}>
              {i.state === "feedback" ? "See feedback" : i.state === "confirmed" ? "Open room" : "View"}
            </Link>
          </Button>
        </div>
      ))}
      {panels.map((p) => (
        <div key={p.planId} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          <div>
            <p className="font-medium">You are interviewing: {p.role} · {p.collegeName}</p>
            <p className="text-muted-foreground">{p.upcoming} booked{p.nextAt ? ` · next ${formatSlot(p.nextAt)}` : ""}</p>
          </div>
          <Button asChild size="sm"><Link to="/college/interviewer">Open</Link></Button>
        </div>
      ))}
    </section>
  );
}
