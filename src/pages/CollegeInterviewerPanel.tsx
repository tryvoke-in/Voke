import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CalendarCheck, CalendarClock, CalendarPlus, CheckCircle2, Clock, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VokeLoader } from "@/components/ui/VokeLoader";
import { actPanel, viewAllPanels, viewPanel, type PanelSlot, type PanelView } from "@/services/interviewService";

const OPENS_EARLY = 10 * 60_000;
const TABS = [
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "confirm", label: "To confirm" },
  { id: "done", label: "Completed" },
  { id: "free", label: "Free slots" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const time = (iso: string | number) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

/** Which tabs a slot belongs to, and what to call its state. */
function describe(slot: PanelSlot, durationMin: number, now: number) {
  const start = Date.parse(slot.startsAt);
  const end = start + durationMin * 60_000;
  const over = now > end;
  const today = new Date(start).toDateString() === new Date(now).toDateString();
  if (slot.status === "free") return { tabs: over ? [] : (["free"] as Tab[]), label: "Free", tone: "outline" as const };
  if (slot.status === "requested" && now >= start) return { tabs: ["confirm"] as Tab[], label: "Not confirmed in time", tone: "destructive" as const };
  if (slot.status === "requested") return { tabs: over ? [] : (["confirm"] as Tab[]), label: "Needs confirmation", tone: "secondary" as const };
  if (over) {
    const label = !slot.joined ? "Missed" : slot.sent ? "Feedback sent" : slot.hasReport ? "Report to review" : slot.reportFailed ? "No report" : "Report pending";
    return { tabs: ["done"] as Tab[], label, tone: !slot.joined ? ("destructive" as const) : ("secondary" as const) };
  }
  const tabs: Tab[] = today ? ["today", "upcoming"] : ["upcoming"];
  return { tabs, label: now >= start ? "Live now" : "Confirmed", tone: "default" as const };
}

/** A calendar file, so the interview appears in Google, Outlook or phone calendars with a reminder. */
function addToCalendar(view: PanelView, slot: PanelSlot) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/([,;\\])/g, "\\$1");
  const start = Date.parse(slot.startsAt);
  const url = `${window.location.origin}/college/interview-room/${slot.id}`;
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Voke//Interview//EN", "BEGIN:VEVENT",
    `UID:${slot.id}@tryvoke.in`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + view.plan.durationMin * 60_000)}`,
    `SUMMARY:${clean(`${view.plan.role} interview: ${slot.studentName}`)}`, `DESCRIPTION:${clean(`Join: ${url}`)}`,
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Interview in 1 hour", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  link.download = "interview.ics";
  link.click();
  URL.revokeObjectURL(link.href);
}

/**
 * Where an interviewer lands from their link, after signing in with their official email.
 * Without a plan in the address it shows every interview they are on.
 */
export default function CollegeInterviewerPanel() {
  const { planId = "" } = useParams();
  const [views, setViews] = useState<PanelView[] | null>(null);
  const [addTo, setAddTo] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("today");
  const [newTime, setNewTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(() => {
    setNow(Date.now());
    return (planId ? viewPanel(planId).then((d) => [d]) : viewAllPanels()).then((d) => { setViews(d); setError(""); }).catch((e) => setError(e.message));
  }, [planId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  if (!views) {
    return error
      ? <main className="mx-auto max-w-xl p-6 text-center text-sm text-destructive">{error}</main>
      : <VokeLoader message="Loading your interviews..." />;
  }

  if (!views.length) {
    return (
      <main className="mx-auto max-w-xl space-y-2 p-6 text-center text-sm">
        <h1 className="text-xl font-bold">My interviews</h1>
        <p className="text-muted-foreground">Nobody has added this email to an interview yet. If you expected one, check that you signed in with your official email.</p>
      </main>
    );
  }
  const all = !planId;
  const [first] = views;
  const rows = views.flatMap((view) => view.slots.map((slot) => ({ view, slot, ...describe(slot, view.plan.durationMin, now) })))
    .sort((a, b) => a.slot.startsAt.localeCompare(b.slot.startsAt));
  const count = (id: Tab) => rows.filter((r) => r.tabs.includes(id)).length;
  const shown = rows.filter((r) => r.tabs.includes(tab));
  const next = rows.find((r) => r.tabs.includes("upcoming"));

  const act = async (id: string, input: Parameters<typeof actPanel>[1], done: string) => {
    setBusy(true);
    try {
      const changed = await actPanel(id, input);
      setViews((old) => old!.map((v) => (v.plan.id === id ? changed : v)));
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
      await load();
    }
    setBusy(false);
  };

  const stats = [
    { label: "Today", value: count("today"), icon: Clock },
    { label: "Upcoming", value: count("upcoming"), icon: CalendarCheck },
    { label: "To confirm", value: count("confirm"), icon: CalendarClock },
    { label: "Completed", value: count("done"), icon: CheckCircle2 },
  ];

  return (
    <main className="college-portal mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{all ? "All colleges" : first.plan.collegeName} · Interview panel</p>
          <h1 className="text-2xl font-bold">{all ? "My interviews" : first.plan.role}</h1>
          <p className="text-sm text-muted-foreground">
            {all ? `${views.length} ${views.length === 1 ? "interview" : "interviews"}: ${views.map((v) => v.plan.role).join(", ")}`
              : `${first.plan.durationMin} minutes each · ${first.plan.interviewers.join(", ")}`}
          </p>
        </div>
        <div className="flex gap-2">
          {!all && first.plan.interviewers.includes(first.you) && (
            <Button size="sm" variant="outline" asChild><Link to="/college/interviewer">All my interviews</Link></Button>
          )}
          <Button size="sm" variant="outline" onClick={load}>Refresh</Button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Summary">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              {label}<Icon className="h-4 w-4" />
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
          </div>
        ))}
      </section>

      {next && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Next interview</p>
            <p className="font-semibold">{next.slot.studentName}{all && ` · ${next.view.plan.role}`} · {day(next.slot.startsAt)}, {time(next.slot.startsAt)}</p>
          </div>
          {now >= Date.parse(next.slot.startsAt) - OPENS_EARLY
            ? <Button asChild><Link to={`/college/interview-room/${next.slot.id}`}><Video />Join now</Link></Button>
            : <span className="text-sm text-muted-foreground">Room opens at {time(Date.parse(next.slot.startsAt) - OPENS_EARLY)}</span>}
        </section>
      )}

      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <Button key={t.id} role="tab" aria-selected={tab === t.id} size="sm" variant={tab === t.id ? "default" : "outline"} onClick={() => setTab(t.id)}>
            {t.label} ({count(t.id)})
          </Button>
        ))}
      </div>

      {tab === "free" && (
        <form className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            act(views.some((v) => v.plan.id === addTo) ? addTo : first.plan.id, { decision: "add", startsAt: new Date(newTime).toISOString() }, "Time added.").then(() => setNewTime(""));
          }}>
          <label htmlFor="new-time" className="text-sm font-medium">Add a time you are free</label>
          {views.length > 1 && (
            <select aria-label="Interview" className="h-10 rounded-md border bg-background px-2 text-sm" value={addTo || first.plan.id} onChange={(e) => setAddTo(e.target.value)}>
              {views.map((v) => <option key={v.plan.id} value={v.plan.id}>{v.plan.role} · {v.plan.collegeName}</option>)}
            </select>
          )}
          <Input id="new-time" type="datetime-local" required className="w-60" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
          <Button size="sm" type="submit" disabled={busy}><CalendarPlus />Add</Button>
        </form>
      )}

      <section className="space-y-2">
        {!shown.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing here yet.</p>}
        {shown.map(({ view, slot, label, tone }, i) => (
          <div key={slot.id}>
            {(!i || day(shown[i - 1].slot.startsAt) !== day(slot.startsAt)) && (
              <h2 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{day(slot.startsAt)}</h2>
            )}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
              <div className="w-36 text-sm font-semibold tabular-nums">
                {time(slot.startsAt)} – {time(Date.parse(slot.startsAt) + view.plan.durationMin * 60_000)}
              </div>
              <div className="min-w-40 flex-1">
                <p className="text-sm font-medium">{slot.studentName || "Not booked yet"}</p>
                {all && <p className="text-xs">{view.plan.role} · {view.plan.collegeName}</p>}
                {slot.studentEmail && <p className="text-xs text-muted-foreground">{slot.studentEmail}</p>}
              </div>
              <Badge variant={tone}>{label}{slot.decision ? ` · ${slot.decision}` : ""}</Badge>
              <div className="flex flex-wrap gap-2">
                {slot.status === "requested" && (
                  <>
                    <Button size="sm" disabled={busy || now >= Date.parse(slot.startsAt)}
                      onClick={() => act(view.plan.id, { decision: "confirm", slotId: slot.id, studentEmail: slot.studentEmail! }, "Confirmed.")}>
                      Confirm
                    </Button>
                    <Button size="sm" variant="ghost" disabled={busy}
                      onClick={() => window.confirm("Ask this student to pick another time?") &&
                        act(view.plan.id, { decision: "release", slotId: slot.id, studentEmail: slot.studentEmail! }, "Time is free again.")}>
                      Can't make it
                    </Button>
                  </>
                )}
                {slot.status === "confirmed" && (
                  <>
                    <Button size="sm" asChild variant={tab === "done" ? "outline" : "default"}>
                      <Link to={`/college/interview-room/${slot.id}`}>{tab === "done" ? "Report" : "Open room"}</Link>
                    </Button>
                    {tab !== "done" && <Button size="sm" variant="outline" onClick={() => addToCalendar(view, slot)}>Add to calendar</Button>}
                  </>
                )}
                {slot.status === "free" && (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(view.plan.id, { decision: "remove", slotId: slot.id }, "Time removed.")}>
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
