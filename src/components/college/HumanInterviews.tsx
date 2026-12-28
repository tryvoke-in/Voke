import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import BatchPicker from "@/components/college/BatchPicker";
import { Input } from "@/components/ui/input";
import {
  decideInterviewSlot, deleteInterviewPlan, formatSlot,
  interviewLink, interviewScores, panelLink, splitEmails, updateInterviewPlan, listInterviewPlans, type CollegeSlot, type InterviewPlan,
} from "@/services/interviewService";

const roomPage = (slotId: string) => `${window.location.origin}/college/interview-room/${slotId}`;

/** Where a booking stands, in the college's words. */
function stateOf(slot: CollegeSlot, durationMin: number) {
  const start = Date.parse(slot.starts_at);
  if (slot.status === "requested") return start <= Date.now() ? "Not confirmed in time" : "Needs your confirmation";
  if (slot.released_at) return `Feedback sent · ${slot.decision}`;
  if (slot.report) return "Report to review";
  if (!slot.ended_at && Date.now() <= start + durationMin * 60_000) return "Confirmed";
  if (!slot.consent_at) return "Student did not join";
  return slot.analysis === "failed" ? "No report. Open the room to see why" : "Report pending";
}

/** Opens the college's own email app with the message written, as no email service is needed for that. */
const mailTo = (to: string, subject: string, body: string) =>
  `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** One row per booking, with the AI's scores and each interviewer's own. */
async function exportResults(plan: InterviewPlan) {
  const [XLSX, ratings] = await Promise.all([import("xlsx"), interviewScores(plan.id)]);
  const criteria = plan.criteria || [];
  const rows = plan.slots.filter((s) => s.status !== "free").map((slot) => {
    const given = ratings.filter((r) => r.slotId === slot.id);
    const row: Record<string, string | number> = {
      Student: slot.student_name || "", Email: slot.student_email || "", "Interview time": formatSlot(slot.starts_at),
      Status: stateOf(slot, plan.duration_min), Decision: slot.decision || "",
    };
    for (const name of criteria) {
      row[`${name} (AI)`] = slot.report?.scores?.find((s) => s.name === name)?.score ?? "";
      const values = given.map((r) => r.scores[name]).filter((v) => typeof v === "number");
      row[`${name} (interviewers' average)`] = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : "";
    }
    row["Each interviewer"] = given.map((r) =>
      `${r.author}: ${criteria.filter((c) => r.scores[c]).map((c) => `${c} ${r.scores[c]}`).join(", ")}${r.opinion ? ` (${r.opinion})` : ""}`).join("\n");
    row.Summary = slot.report?.summary || "";
    return row;
  });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Results");
  XLSX.writeFile(book, `${plan.role.replace(/[^\w -]+/g, "").trim() || "Interview"} results.xlsx`);
}

function EditPlan({ plan, busy, onSave }: { plan: InterviewPlan; busy: boolean; onSave: (input: Parameters<typeof updateInterviewPlan>[0]) => void }) {
  const [name, setName] = useState(plan.interviewer_name);
  const [emails, setEmails] = useState((plan.interviewer_emails || []).join(", "));
  const [batches, setBatches] = useState(plan.allowed_batches || []);
  return (
    <form className="space-y-3 rounded-lg border bg-muted/40 p-3 text-sm" onSubmit={(e) => {
      e.preventDefault();
      onSave({ planId: plan.id, interviewerName: name, interviewerEmails: splitEmails(emails), allowedBatches: batches });
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 font-medium">Interviewer names<Input required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="space-y-1 font-medium">Official emails (1 to 5)<Input required value={emails} onChange={(e) => setEmails(e.target.value)} /></label>
      </div>
      <p className="text-xs text-muted-foreground">Someone you remove can no longer open these interviews. Their notes and scores stay.</p>
      <BatchPicker value={batches} onChange={setBatches} />
      <Button size="sm" type="submit" disabled={busy}>Save changes</Button>
    </form>
  );
}

/** Booked times of every real-person interview, under the college's scheduled drives. */
export function HumanInterviewList() {
  const [plans, setPlans] = useState<InterviewPlan[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");

  const load = useCallback(() => listInterviewPlans().then(setPlans).catch((e) => toast.error(e.message)), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      setEditing("");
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
                <p className="text-xs text-muted-foreground">{booked.length} of {plan.slots.length} times taken · {plan.allowed_batches?.length ? `Batch ${plan.allowed_batches.join(", ")} only` : "Whole college"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(plan.id)}>Copy student link</Button>
                <Button size="sm" variant="outline"
                  onClick={() => navigator.clipboard.writeText(panelLink(plan.id))
                    .then(() => toast.success("Interviewer link copied. They sign in with their official email."))}>
                  Copy interviewer link
                </Button>
                <Button size="sm" variant="outline" aria-expanded={editing === plan.id} onClick={() => setEditing(editing === plan.id ? "" : plan.id)}>
                  {editing === plan.id ? "Close" : "Edit"}
                </Button>
                {booked.length > 0 && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => exportResults(plan), "Results downloaded.")}>
                    Export results
                  </Button>
                )}
                {!!plan.interviewer_emails?.length && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={mailTo(plan.interviewer_emails.join(","), `${plan.role} interviews on Voke`,
                      `Hello,\n\nYou are on the interview panel for ${plan.role}. Sign in with this email address to see the times and join:\n${panelLink(plan.id)}`)}>
                      Email interviewers
                    </a>
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => window.confirm("Delete this interview and all its bookings?") &&
                    run(() => deleteInterviewPlan(plan.id), "Deleted.")}>
                  Delete
                </Button>
              </div>
            </div>
            {editing === plan.id && <EditPlan plan={plan} busy={busy} onSave={(input) => run(() => updateInterviewPlan(input), "Changes saved.")} />}
            <p className="break-all text-xs text-muted-foreground">{interviewLink(plan.id)}</p>
            {booked.map((slot) => (
              <div key={slot.id} className="flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
                <div className="min-w-52 flex-1">
                  <p className="font-medium">{formatSlot(slot.starts_at)}</p>
                  <p className="text-xs text-muted-foreground">
                    {slot.student_name} · {slot.student_email} · {stateOf(slot, plan.duration_min)}
                  </p>
                </div>
                <Input className="h-8 w-64" placeholder="Backup meeting link (optional)" aria-label="Backup meeting link"
                  value={links[slot.id] ?? slot.meeting_link ?? ""}
                  onChange={(e) => setLinks({ ...links, [slot.id]: e.target.value })} />
                <Button size="sm" disabled={busy || (slot.status === "requested" && Date.parse(slot.starts_at) <= Date.now())}
                  onClick={() => decide(slot, "confirm")}>
                  {slot.status === "confirmed" ? "Save link" : "Confirm"}
                </Button>
                {slot.status === "confirmed" && (
                  <Button size="sm" variant="ghost" asChild>
                    <a href={mailTo(slot.student_email!, `Your ${plan.role} interview`, slot.released_at
                      ? `Hello ${slot.student_name},\n\nYour interview feedback is ready. Sign in to see it:\n${roomPage(slot.id)}`
                      : `Hello ${slot.student_name},\n\nYour interview is confirmed for ${formatSlot(slot.starts_at)}. The room opens 10 minutes early:\n${roomPage(slot.id)}`)}>
                      Email student
                    </a>
                  </Button>
                )}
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
