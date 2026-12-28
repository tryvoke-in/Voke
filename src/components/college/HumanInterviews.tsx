import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Copy, Download, Edit3, Mail, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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

const TONES = {
  good: "bg-voke-100 text-voke-600 dark:bg-voke-400/15 dark:text-voke-300",
  info: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  warn: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  bad: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  neutral: "bg-muted text-muted-foreground",
};
const toneOf = (state: string) =>
  /^(Not confirmed|Student did not)/.test(state) ? TONES.bad : /^(Needs|Report)/.test(state) ? TONES.warn
    : state.startsWith("Feedback") ? TONES.good : TONES.info;
const ICON = "h-9 w-9 text-muted-foreground hover:text-foreground";
const LINK = "inline-flex items-center gap-1.5 rounded text-sm font-medium text-voke-600 hover:underline dark:text-voke-300";
const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Booked times of every real-person interview, under the college's scheduled drives. */
export function HumanInterviewList() {
  const [plans, setPlans] = useState<InterviewPlan[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [open, setOpen] = useState("");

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

  const copy = (link: string, done: string) =>
    navigator.clipboard.writeText(link).then(() => toast.success(done)).catch(() => toast.error(`Could not copy. The link is ${link}`));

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
    <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
      <div className="p-4 md:p-5">
        <h2 className="text-base font-semibold">Interviews with a Real Interviewer</h2>
        <p className="mt-1 text-sm text-muted-foreground">Live video interviews. Students book a time and your interviewers join the call.</p>
      </div>
      <ul className="divide-y divide-border border-t border-border">
      {plans.map((plan) => {
        const booked = plan.slots.filter((s) => s.status !== "free");
        const waiting = booked.filter((s) => s.status === "requested" && Date.parse(s.starts_at) > Date.now()).length;
        const over = !plan.slots.some((s) => Date.parse(s.starts_at) + plan.duration_min * 60_000 > Date.now());
        const status = waiting ? `${waiting} to confirm` : over ? "Completed" : "Active";
        const first = plan.slots[0], last = plan.slots[plan.slots.length - 1];
        return (
          <li key={plan.id}>
            <div className="grid gap-5 p-4 transition-colors hover:bg-muted/40 md:p-5 xl:grid-cols-[minmax(0,1fr)_280px_auto] xl:items-center xl:gap-8">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="break-words text-base font-semibold">{plan.role}</h3>
                  <Badge variant="outline" className={`border-transparent font-medium ${waiting ? TONES.warn : over ? TONES.neutral : TONES.good}`}>{status}</Badge>
                </div>
                <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>{plan.duration_min} mins</span>
                  <span>Interviewer: {plan.interviewer_name}</span>
                  <span>{plan.allowed_batches?.length ? `Batch ${plan.allowed_batches.join(", ")} only` : "Whole college"}</span>
                  {first && <span>Window: {dayOf(first.starts_at)} → {dayOf(last.starts_at)}</span>}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                  <button type="button" className={LINK} onClick={() => copy(interviewLink(plan.id), "Student link copied.")}><Copy className="h-3.5 w-3.5" />Student link</button>
                  <button type="button" className={LINK} onClick={() => copy(panelLink(plan.id), "Interviewer link copied. They sign in with their official email.")}><Copy className="h-3.5 w-3.5" />Interviewer link</button>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium">{booked.length} / {plan.slots.length} Times booked</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${plan.slots.length ? (booked.length / plan.slots.length) * 100 : 0}%` }} />
                </div>
                {booked.length ? (
                  <button type="button" aria-expanded={open === plan.id} className={`mt-2 ${LINK}`} onClick={() => setOpen(open === plan.id ? "" : plan.id)}>
                    {open === plan.id ? "Hide" : "View"} Bookings & Results
                    <ChevronDown className={`h-4 w-4 transition-transform ${open === plan.id ? "rotate-180" : ""}`} />
                  </button>
                ) : <p className="mt-2 text-sm text-muted-foreground">No bookings yet</p>}
              </div>

              <div className="-ml-2 flex items-center gap-1 xl:ml-0">
                {booked.length > 0 && (
                  <Button size="icon" variant="ghost" className={ICON} title="Export results" aria-label="Export results" disabled={busy}
                    onClick={() => run(() => exportResults(plan), "Results downloaded.")}><Download /></Button>
                )}
                {!!plan.interviewer_emails?.length && (
                  <Button size="icon" variant="ghost" className={ICON} asChild>
                    <a title="Email interviewers" aria-label="Email interviewers" href={mailTo(plan.interviewer_emails.join(","), `${plan.role} interviews on Voke`,
                      `Hello,\n\nYou are on the interview panel for ${plan.role}. Sign in with this email address to see the times and join:\n${panelLink(plan.id)}`)}><Mail /></a>
                  </Button>
                )}
                <Button size="icon" variant="ghost" className={ICON} title="Edit" aria-label="Edit" aria-expanded={editing === plan.id}
                  onClick={() => setEditing(editing === plan.id ? "" : plan.id)}><Edit3 /></Button>
                <Button size="icon" variant="ghost" title="Delete" aria-label="Delete" disabled={busy}
                  className="h-9 w-9 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                  onClick={() => window.confirm("Delete this interview and all its bookings?") &&
                    run(() => deleteInterviewPlan(plan.id), "Deleted.")}><Trash2 /></Button>
              </div>
            </div>

            {editing === plan.id && (
              <div className="border-t border-border p-4 md:p-5">
                <EditPlan plan={plan} busy={busy} onSave={(input) => run(() => updateInterviewPlan(input), "Changes saved.")} />
              </div>
            )}
            {open === plan.id && booked.length > 0 && <div className="divide-y divide-border border-t border-border bg-muted/30 px-4 md:px-5">
            {booked.map((slot) => (
              <div key={slot.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                <div className="min-w-52 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{slot.student_name}</p>
                    <Badge variant="outline" className={`border-transparent font-medium ${toneOf(stateOf(slot, plan.duration_min))}`}>{stateOf(slot, plan.duration_min)}</Badge>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">{formatSlot(slot.starts_at)} · {slot.student_email}</p>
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
            </div>}
          </li>
        );
      })}
      </ul>
    </section>
  );
}
