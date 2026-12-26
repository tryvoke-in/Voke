import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildStartTimes, createInterviewPlan, decideInterviewSlot, deleteInterviewPlan, formatSlot,
  interviewLink, listInterviewPlans, type CollegeSlot, type InterviewPlan,
} from "@/services/interviewService";

const EMPTY = { role: "", interviewerName: "", interviewerEmail: "", from: "", to: "", dayStart: "10:00", dayEnd: "16:00", durationMin: "30", breakMin: "10" };

const FIELDS: { key: keyof typeof EMPTY; label: string; type: string }[] = [
  { key: "role", label: "Job role", type: "text" },
  { key: "interviewerName", label: "Interviewer name", type: "text" },
  { key: "interviewerEmail", label: "Interviewer email (optional)", type: "email" },
  { key: "from", label: "First date", type: "date" },
  { key: "to", label: "Last date", type: "date" },
  { key: "dayStart", label: "Day starts", type: "time" },
  { key: "dayEnd", label: "Day ends", type: "time" },
  { key: "durationMin", label: "Interview length (minutes)", type: "number" },
  { key: "breakMin", label: "Break between (minutes)", type: "number" },
];

export default function HumanInterviews() {
  const [plans, setPlans] = useState<InterviewPlan[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() =>
    listInterviewPlans().then(setPlans).catch((e) => { setPlans((p) => p ?? []); toast.error(e.message); }), []);
  useEffect(() => { load(); }, [load]);

  const times = buildStartTimes({ ...form, durationMin: Number(form.durationMin), breakMin: Number(form.breakMin) });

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

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await createInterviewPlan({
        role: form.role, interviewerName: form.interviewerName, interviewerEmail: form.interviewerEmail, durationMin: Number(form.durationMin), startTimes: times,
      });
      setForm(EMPTY);
    }, "Interview created. Copy its link and send it to students.");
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

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={create} className="space-y-4 rounded-xl border p-4">
        <h2 className="font-semibold">New interview with a real interviewer</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FIELDS.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label htmlFor={`hi-${f.key}`}>{f.label}</Label>
              <Input id={`hi-${f.key}`} type={f.type} required={f.key !== "interviewerEmail"} value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            </div>
          ))}
        </div>
        <Button type="submit" disabled={busy || !times.length || times.length > 300}>
          Create link ({times.length > 300 ? "too many" : times.length} time slots)
        </Button>
      </form>

      {plans === null && <p className="text-sm text-muted-foreground">Loading...</p>}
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
                <Button size="sm" variant="outline" onClick={() => copy(plan.id)}>Copy link</Button>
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
                  <>
                    <Button size="sm" variant="outline" asChild>
                      <a href={`/college/interview-room/${slot.id}?key=${plan.host_key}`} target="_blank" rel="noreferrer">Room and report</a>
                    </Button>
                    <Button size="sm" variant="ghost"
                      onClick={() => navigator.clipboard.writeText(`${window.location.origin}/college/interview-room/${slot.id}?key=${plan.host_key}`)
                        .then(() => toast.success("Interviewer link copied. Share it only with the interviewer."))}>
                      Copy interviewer link
                    </Button>
                  </>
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
