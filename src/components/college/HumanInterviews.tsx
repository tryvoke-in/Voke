import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  decideInterviewSlot, deleteInterviewPlan, formatSlot,
  interviewLink, panelLink, listInterviewPlans, type CollegeSlot, type InterviewPlan,
} from "@/services/interviewService";

/** Booked times of every real-person interview, under the college's scheduled drives. */
export function HumanInterviewList() {
  const [plans, setPlans] = useState<InterviewPlan[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => listInterviewPlans().then(setPlans).catch((e) => toast.error(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await load();
    setBusy(false);
  };

  const copy = (planId: string) =>
    navigator.clipboard.writeText(interviewLink(planId))
      .then(() => toast.success("Link copied."))
      .catch(() => toast.error("Could not copy. Select the link and copy it."));

  const decide = (slot: CollegeSlot, decision: "confirm" | "release") =>
    run(
      () => decideInterviewSlot({
        slotId: slot.id, studentEmail: slot.student_email!, decision,
        meetingLink: links[slot.id] ?? slot.meeting_link ?? "",
      }),
      decision === "confirm" ? "Saved." : "Time is free again.",
    );

  if (!plans.length) return null;

  return (
    <div className="mt-6 space-y-6">
      <h2 className="text-base font-semibold">Interviews with a real interviewer</h2>
      {plans?.map((plan) => {
        const booked = plan.slots.filter((s) => s.status !== "free");
        return (
          <section key={plan.id} className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold">{plan.role} · {plan.interviewer_name}</h3>
                <p className="text-xs text-muted-foreground">{booked.length} of {plan.slots.length} times taken</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(plan.id)}>Copy student link</Button>
                <Button size="sm" variant="outline"
                  onClick={() => navigator.clipboard.writeText(panelLink(plan.id))
                    .then(() => toast.success("Interviewer link copied. They sign in with their official email."))}>
                  Copy interviewer link
                </Button>
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => window.confirm("Delete this interview and all its bookings?") &&
                    run(() => deleteInterviewPlan(plan.id), "Deleted.")}>
                  Delete
                </Button>
              </div>
            </div>
            <p className="break-all text-xs text-muted-foreground">{interviewLink(plan.id)}</p>
            {booked.map((slot) => (
              <div key={slot.id} className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
                <div className="min-w-52 flex-1">
                  <p className="font-medium">{formatSlot(slot.starts_at)}</p>
                  <p className="text-xs text-muted-foreground">
                    {slot.student_name} · {slot.student_email} · {slot.status === "confirmed" ? "Confirmed" : "Needs your confirmation"}
                  </p>
                </div>
                <Input className="h-8 w-64" placeholder="Backup meeting link (optional)" aria-label="Backup meeting link"
                  value={links[slot.id] ?? slot.meeting_link ?? ""}
                  onChange={(e) => setLinks({ ...links, [slot.id]: e.target.value })} />
                <Button size="sm" disabled={busy} onClick={() => decide(slot, "confirm")}>
                  {slot.status === "confirmed" ? "Save link" : "Confirm"}
                </Button>
                {slot.status === "confirmed" && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/college/interview-room/${slot.id}`} target="_blank" rel="noreferrer">Room and report</a>
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => window.confirm("Release this booking? Its notes and report are deleted.") && decide(slot, "release")}>
                  Release
                </Button>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
