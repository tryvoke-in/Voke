import { useState } from "react";
import { toast } from "sonner";
import { Briefcase, Calculator, Code2, Lightbulb, Megaphone, Palette, PencilLine, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import BatchPicker from "@/components/college/BatchPicker";
import EmailChips from "@/components/college/EmailChips";
import StudentEmails from "@/components/college/StudentEmails";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildStartTimes, createInterviewPlan, INTERVIEW_FORMATS, updateInterviewPlan, type InterviewPlan } from "@/services/interviewService";

const MAX_SLOTS = 300;
const ICONS = { technical: Code2, management: Briefcase, marketing: Megaphone, finance: Calculator, hr: Users, design: Palette, other: PencilLine };

const SECTION = "space-y-3 rounded-xl border border-border/70 bg-muted/40 p-4 dark:bg-muted/20";
const HEADING = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const choice = (on: boolean) =>
  `rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    on ? "border-voke-500 bg-voke-500/10 text-foreground dark:bg-voke-500/20" : "border-border bg-card/50 text-muted-foreground hover:bg-card"
  }`;

function Choices({ label, options, value, onChange }: { label: string; options: number[]; value: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <span className={HEADING}>{label}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)} className={`${choice(value === o)} !py-1.5 text-xs font-semibold`}>
            {o} min
          </button>
        ))}
      </div>
    </div>
  );
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const dayName = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

const LENGTHS = [20, 30, 45, 60];
/** A time in the form the date-and-time box uses, in the browser's time zone. */
const forInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Makes an interview with a real interviewer, or changes every part of an existing one when given its plan. */
export function HumanInterviewForm({ plan, onDone }: { plan?: InterviewPlan; onDone: () => void }) {
  const [format, setFormat] = useState(plan?.format || "technical");
  const [criteria, setCriteria] = useState(plan?.format === "other" ? (plan.criteria || []).join(", ") : "");
  const [role, setRole] = useState(plan?.role || "");
  const [interviewerName, setName] = useState(plan?.interviewer_name || "");
  const [emails, setEmails] = useState<string[]>(plan?.interviewer_emails || []);
  const [days, setDays] = useState<Date[]>([]);
  const [dayStart, setStart] = useState("10:00");
  const [dayEnd, setEnd] = useState("16:00");
  const [durationMin, setDuration] = useState(plan?.duration_min || 30);
  const [breakMin, setBreak] = useState(10);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [allowedBatches, setBatches] = useState<string[]>(plan?.allowed_batches || []);
  const [allowedEmails, setAllowedEmails] = useState<string[]>(plan?.allowed_emails || []);
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const ahead = (plan?.slots || []).filter((slot) => Date.parse(slot.starts_at) > Date.now());
  const bookings = ahead.filter((slot) => slot.status !== "free");
  const timeOf = (slot: { id: string; starts_at: string }) => {
    const chosen = moved[slot.id] ? Date.parse(moved[slot.id]) : NaN;
    return Number.isFinite(chosen) ? chosen : Date.parse(slot.starts_at);
  };
  const freeIds = new Map(ahead.filter((slot) => slot.status === "free").map((slot) => [new Date(slot.starts_at).toISOString(), slot.id]));
  const free = Array.from(freeIds.keys());
  const near = (a: number, b: number) => Math.abs(a - b) < durationMin * 60000;
  const taken = [...bookings.map(timeOf), ...free.filter((t) => !removed.has(t)).map((t) => Date.parse(t))];
  // New times only fill the gaps between the times this interview already has.
  const extra = buildStartTimes({ days, dayStart, dayEnd, durationMin, breakMin }).filter((t) => !freeIds.has(t) && !taken.some((k) => near(k, Date.parse(t))));
  const all = [...free, ...extra].sort();
  const times = all.filter((t) => !removed.has(t));
  // The fewest free times to drop so the rest fit the length.
  const keep = bookings.map(timeOf);
  const clashing = free.filter((t) => {
    if (removed.has(t)) return false;
    if (keep.some((k) => near(k, Date.parse(t)))) return true;
    keep.push(Date.parse(t));
    return false;
  });
  const total = times.length + bookings.length;

  const byDay = Array.from(all.reduce((map, t) => map.set(dayName(t), [...(map.get(dayName(t)) || []), t]), new Map<string, string[]>()));
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  const toggle = (t: string) =>
    setRemoved((old) => {
      const next = new Set(old);
      if (!next.delete(t)) next.add(t);
      return next;
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const details = { role, interviewerName, interviewerEmails: emails, allowedBatches, allowedEmails, durationMin, format, criteria: criteria.split(",") };
    try {
      if (plan) {
        await updateInterviewPlan({
          ...details, planId: plan.id,
          addTimes: times.filter((t) => !freeIds.has(t)),
          removeSlotIds: free.filter((t) => removed.has(t)).map((t) => freeIds.get(t)!),
          moves: bookings.filter((b) => moved[b.id] && moved[b.id] !== forInput(b.starts_at)).map((b) => ({ slotId: b.id, startsAt: new Date(timeOf(b)).toISOString() })),
        });
        toast.success("Changes saved. Your links are the same.");
      } else {
        await createInterviewPlan({ ...details, startTimes: times });
        toast.success("Interview created. Copy its link from Scheduled Interviews and send it to students.");
      }
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={save} className="min-w-0 space-y-6 p-6">
      <div className={SECTION}>
        <span className={HEADING}>Interview type</span>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {INTERVIEW_FORMATS.map((f) => {
            const Icon = ICONS[f.id as keyof typeof ICONS] || Lightbulb;
            return (
              <button key={f.id} type="button" aria-pressed={format === f.id} onClick={() => setFormat(f.id)} className={choice(format === f.id)}>
                <Icon className="mb-1.5 h-4 w-4 text-voke-600 dark:text-voke-400" />
                <span className="block text-xs font-semibold text-foreground">{f.label}</span>
              </button>
            );
          })}
        </div>
        {format === "other" && (
          <Input required aria-label="Score names" placeholder="3 to 5 score names, with commas" value={criteria} onChange={(e) => setCriteria(e.target.value)} />
        )}
        {plan?.slots.some((slot) => slot.report) && format !== plan.format && (
          <p className="text-xs text-muted-foreground">Reports already made keep their old scores.</p>
        )}
      </div>

      <div className={`${SECTION} grid gap-4 !space-y-0 sm:grid-cols-2`}>
        <div className="space-y-1.5">
          <Label htmlFor="hi-role" className={HEADING}>Job role</Label>
          <Input id="hi-role" required placeholder="Software Engineer" value={role} onChange={(e) => setRole(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hi-name" className={HEADING}>Interviewer names</Label>
          <Input id="hi-name" required placeholder="Asha, Ravi" value={interviewerName} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="hi-email" className={HEADING}>Official emails (1 to 5)</Label>
          <EmailChips id="hi-email" value={emails} onChange={setEmails} />
        </div>
      </div>

      <div className={SECTION}>
        <span className={HEADING}>Who can book</span>
        <BatchPicker value={allowedBatches} onChange={setBatches} />
        <StudentEmails value={allowedEmails} onChange={setAllowedEmails} />
      </div>

      {bookings.length > 0 && (
        <div className={SECTION}>
          <span className={HEADING}>Booked interviews</span>
          <p className="text-xs text-muted-foreground">Change the date or time to move a booking, then tell the student. To cancel one, use Release in the bookings list.</p>
          {bookings.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words text-sm font-medium">{b.student_name || b.student_email}</span>
              <Input type="datetime-local" required className="w-full sm:w-60" aria-label={`Time for ${b.student_name || b.student_email}`}
                min={forInput(new Date().toISOString())} value={moved[b.id] ?? forInput(b.starts_at)} onChange={(e) => setMoved({ ...moved, [b.id]: e.target.value })} />
            </div>
          ))}
        </div>
      )}

      <div className={SECTION}>
        <span className={HEADING}>{plan ? "Length and more times" : "Schedule"}</span>
        <div className="grid gap-4 md:grid-cols-[auto_1fr]">
          <div className="justify-self-center rounded-xl border border-border bg-card">
            <Calendar mode="multiple" selected={days} onSelect={(d) => setDays(d || [])} disabled={{ before: today }} />
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="hi-start" className={HEADING}>Day starts</Label>
                <Input id="hi-start" type="time" required value={dayStart} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hi-end" className={HEADING}>Day ends</Label>
                <Input id="hi-end" type="time" required value={dayEnd} onChange={(e) => setEnd(e.target.value)} />
              </div>
            </div>
            <Choices label="Interview length" options={LENGTHS.includes(durationMin) ? LENGTHS : [...LENGTHS, durationMin].sort((a, b) => a - b)} value={durationMin} onChange={setDuration} />
            <Choices label="Break between" options={[0, 5, 10, 15]} value={breakMin} onChange={setBreak} />
          </div>
        </div>
      </div>

      <div className={SECTION}>
        <span className={HEADING}>{plan ? "Free times" : "Time slots"}</span>
        {!byDay.length && <p className="text-sm text-muted-foreground">Pick one or more dates on the calendar.</p>}
        {byDay.length > 0 && <p className="text-xs text-muted-foreground">Click a time to remove it, for example a lunch break.</p>}
        {clashing.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/15 p-3 text-sm text-amber-800 dark:text-amber-300">
            {clashing.length} free {clashing.length === 1 ? "time does" : "times do"} not fit {durationMin}-minute interviews.
            <Button type="button" size="sm" variant="outline" onClick={() => setRemoved(new Set([...removed, ...clashing]))}>Remove times that do not fit</Button>
          </div>
        )}
        <div className="max-h-56 space-y-3 overflow-y-auto">
          {byDay.map(([day, slots]) => (
            <div key={day} className="flex flex-wrap items-center gap-2">
              <span className="w-24 text-xs font-semibold text-foreground">{day}</span>
              {slots.map((t) => (
                <button key={t} type="button" aria-pressed={!removed.has(t)} onClick={() => toggle(t)}
                  className={`${choice(!removed.has(t))} !rounded-lg !px-2.5 !py-1 text-xs ${removed.has(t) ? "line-through opacity-60" : ""}`}>
                  {clock(t)}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          {total > MAX_SLOTS ? `Too many slots (limit ${MAX_SLOTS}).`
            : plan ? `${times.length} free · ${bookings.length} booked · links stay the same`
              : `${times.length} slots · ${days.length} ${days.length === 1 ? "day" : "days"} · students book one each`}
        </p>
        <Button type="submit" disabled={busy || (!plan && !times.length) || total > MAX_SLOTS || clashing.length > 0}>
          {plan ? (busy ? "Saving..." : "Save changes") : busy ? "Creating..." : "Create booking link"}
        </Button>
      </div>
    </form>
  );
}
