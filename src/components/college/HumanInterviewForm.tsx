import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Briefcase, Calculator, Code2, Lightbulb, Megaphone, Palette, PencilLine, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import BatchPicker from "@/components/college/BatchPicker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildStartTimes, createInterviewPlan, INTERVIEW_FORMATS, splitEmails } from "@/services/interviewService";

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

/** The "real interviewer" side of the Schedule Interview popup. */
export function HumanInterviewForm({ onCreated }: { onCreated: () => void }) {
  const [format, setFormat] = useState("technical");
  const [criteria, setCriteria] = useState("");
  const [role, setRole] = useState("");
  const [interviewerName, setName] = useState("");
  const [emails, setEmails] = useState("");
  const [days, setDays] = useState<Date[]>([]);
  const [dayStart, setStart] = useState("10:00");
  const [dayEnd, setEnd] = useState("16:00");
  const [durationMin, setDuration] = useState(30);
  const [breakMin, setBreak] = useState(10);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [allowedBatches, setBatches] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => buildStartTimes({ days, dayStart, dayEnd, durationMin, breakMin }), [days, dayStart, dayEnd, durationMin, breakMin]);
  const times = all.filter((t) => !removed.has(t));
  const byDay = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of all) map.set(dayName(t), [...(map.get(dayName(t)) || []), t]);
    return Array.from(map);
  }, [all]);
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  const toggle = (t: string) =>
    setRemoved((old) => {
      const next = new Set(old);
      if (!next.delete(t)) next.add(t);
      return next;
    });

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createInterviewPlan({ role, interviewerName, interviewerEmails: splitEmails(emails), allowedBatches, durationMin, startTimes: times, format, criteria: criteria.split(",") });
      toast.success("Interview created. Copy its link from Scheduled Interviews and send it to students.");
      onCreated();
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={create} className="min-w-0 space-y-6 p-6">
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
      </div>

      <div className={`${SECTION} grid gap-4 !space-y-0 sm:grid-cols-3`}>
        <div className="space-y-1.5">
          <Label htmlFor="hi-role" className={HEADING}>Job role</Label>
          <Input id="hi-role" required placeholder="Software Engineer" value={role} onChange={(e) => setRole(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hi-name" className={HEADING}>Interviewer names</Label>
          <Input id="hi-name" required placeholder="Asha, Ravi" value={interviewerName} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hi-email" className={HEADING}>Official emails (1 to 5)</Label>
          <Input id="hi-email" required placeholder="asha@company.com, ravi@company.com" value={emails} onChange={(e) => setEmails(e.target.value)} />
        </div>
      </div>

      <div className={SECTION}>
        <span className={HEADING}>Who can book</span>
        <BatchPicker value={allowedBatches} onChange={setBatches} />
      </div>

      <div className={SECTION}>
        <span className={HEADING}>Schedule</span>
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
            <Choices label="Interview length" options={[20, 30, 45, 60]} value={durationMin} onChange={setDuration} />
            <Choices label="Break between" options={[0, 5, 10, 15]} value={breakMin} onChange={setBreak} />
          </div>
        </div>
      </div>

      <div className={SECTION}>
        <span className={HEADING}>Time slots</span>
        {!byDay.length && <p className="text-sm text-muted-foreground">Pick one or more dates on the calendar.</p>}
        {byDay.length > 0 && <p className="text-xs text-muted-foreground">Click a time to remove it, for example a lunch break.</p>}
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
          {times.length > MAX_SLOTS ? `Too many slots (limit ${MAX_SLOTS}).` : `${times.length} slots · ${days.length} ${days.length === 1 ? "day" : "days"} · students book one each`}
        </p>
        <Button type="submit" disabled={busy || !times.length || times.length > MAX_SLOTS}>
          {busy ? "Creating..." : "Create booking link"}
        </Button>
      </div>
    </form>
  );
}
