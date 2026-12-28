import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import WrongAccount from "@/components/college/WrongAccount";
import { Button } from "@/components/ui/button";
import { VokeLoader } from "@/components/ui/VokeLoader";
import { supabase } from "@/integrations/supabase/client";
import { bookInterview, cancelInterview, formatSlot, viewInterview, viewPanel, type StudentInterview } from "@/services/interviewService";

const LABELS = { free: "Free", on_hold: "On hold", booked: "Booked" } as const;

export default function CollegeInterviewBooking() {
  const { planId = "" } = useParams();
  const [name, setName] = useState("");
  const [data, setData] = useState<StudentInterview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const navigate = useNavigate();
  const load = useCallback(() =>
    viewInterview(planId).then((d) => { setData(d); setError(""); }).catch(async (e) => {
      // An interviewer who was sent the student link belongs on the interviewer page.
      const { data: { session } } = await supabase.auth.getSession();
      const panel = await viewPanel(planId).catch(() => null);
      if (panel?.plan.interviewers.includes(session?.user.email?.toLowerCase() || "")) return navigate(`/college/interviewer/${planId}`, { replace: true });
      setError(e.message);
    }), [planId, navigate]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) =>
      setName(user?.user_metadata?.full_name || user?.user_metadata?.name || ""));
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000); // others may be booking at the same time
    return () => clearInterval(timer);
  }, [load]);

  const run = async (action: () => Promise<StudentInterview>, done: string) => {
    setBusy(true);
    try {
      setData(await action());
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return error
      ? <WrongAccount message={`${error} This link is for students. If this is your right email, ask your college to add it to the Students list.`} onRetry={load} />
      : <VokeLoader message="Loading interview..." />;
  }

  const booked = data.slots.find((s) => s.mine);
  // A request nobody confirmed in time does not stop the student from picking again.
  const expired = !!booked && booked.status === "on_hold" && Date.parse(booked.startsAt) <= Date.now();
  const mine = expired ? undefined : booked;

  return (
    <main className="mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">{data.plan.role} interview</h1>
        <p className="text-sm text-muted-foreground">
          {data.plan.collegeName} · with {data.plan.interviewerName} · {data.plan.durationMin} minutes
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Your interviewer can see your Voke profile and resume.</p>
      </header>

      {expired && (
        <p className="rounded-xl border border-destructive/40 p-4 text-sm">
          Your college did not confirm {formatSlot(booked!.startsAt)} in time. Please pick another time below.
        </p>
      )}

      {mine && (
        <section className="space-y-2 rounded-xl border p-4">
          <p className="font-semibold">Your time: {formatSlot(mine.startsAt)}</p>
          <p className="text-sm text-muted-foreground">
            {mine.feedbackReady ? "Your feedback is ready." : mine.ended ? "Interview finished. Your feedback is not ready yet." : mine.status === "booked" ? "Confirmed by your college." : "Waiting for your college to confirm. Check this page again."}
          </p>
          {mine.status === "booked" && (
            <Button asChild size="sm"><Link to={`/college/interview-room/${mine.id}`}>{mine.feedbackReady ? "See your feedback" : mine.ended ? "Open interview page" : "Open interview room"}</Link></Button>
          )}
          {mine.canCancel && (
            <Button size="sm" variant="ghost" disabled={busy}
              onClick={() => window.confirm("Cancel this booking?") && run(() => cancelInterview(planId), "Booking cancelled.")}>
              Cancel and pick another time
            </Button>
          )}
          {!mine.canCancel && !mine.ended && (
            <p className="text-xs text-muted-foreground">It is less than a day away. To change it, contact your college.</p>
          )}
        </section>
      )}

      <ul className="grid gap-2 sm:grid-cols-2">
        {data.slots.filter((s) => Date.parse(s.startsAt) > Date.now()).map((slot) => (
          <li key={slot.id}>
            <Button
              variant={slot.mine ? "default" : "outline"}
              className="h-auto w-full justify-between py-3"
              disabled={busy || !!mine || slot.status !== "free"}
              onClick={() => run(() => bookInterview(planId, slot.id, name), "Time requested.")}
            >
              <span>{formatSlot(slot.startsAt)}</span>
              <span className="text-xs">{slot.mine ? "Yours" : LABELS[slot.status]}</span>
            </Button>
          </li>
        ))}
      </ul>
    </main>
  );
}
