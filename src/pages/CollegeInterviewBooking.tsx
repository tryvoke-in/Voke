import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Building2, CalendarDays, Check, Clock, Sunrise, Sun, Sunset, UserRound } from "lucide-react";
import WrongAccount from "@/components/college/WrongAccount";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { VokeLoader } from "@/components/ui/VokeLoader";
import { supabase } from "@/integrations/supabase/client";
import { bookInterview, cancelInterview, formatSlot, viewInterview, viewPanel, type StudentInterview } from "@/services/interviewService";

const CARD = "rounded-2xl border border-border bg-card shadow-sm";
const STEPS = ["Requested", "Confirmed", "Interview", "Feedback"];
const PARTS = [
  { name: "Morning", icon: Sunrise, has: (h: number) => h < 12 },
  { name: "Afternoon", icon: Sun, has: (h: number) => h >= 12 && h < 17 },
  { name: "Evening", icon: Sunset, has: (h: number) => h >= 17 },
];
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const longDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const dayKey = (d: Date) => d.toDateString();

/** "in 2 days 3 h", "in 15 min". */
function timeLeft(iso: string) {
  const min = Math.ceil((Date.parse(iso) - Date.now()) / 60000);
  if (min <= 0) return "Starting now";
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return `Starts in ${d ? `${d} ${d === 1 ? "day" : "days"} ${h} h` : h ? `${h} h ${min % 60} min` : `${min} min`}`;
}

export default function CollegeInterviewBooking() {
  const { planId = "" } = useParams();
  const [name, setName] = useState("");
  const [data, setData] = useState<StudentInterview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState<Date>();
  const [picked, setPicked] = useState("");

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
      setPicked("");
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

  const open = data.slots.filter((s) => Date.parse(s.startsAt) > Date.now());
  const free = open.filter((s) => s.status === "free");
  const freeDays = new Set(free.map((s) => dayKey(new Date(s.startsAt))));
  const shown = mine ? new Date(mine.startsAt) : day ?? (free[0] || open[0] ? new Date((free[0] || open[0]).startsAt) : new Date());
  const times = open.filter((s) => dayKey(new Date(s.startsAt)) === dayKey(shown));
  // Somebody else may take the chosen time before it is booked.
  const chosen = free.find((s) => s.id === picked);
  const step = !mine ? -1 : mine.feedbackReady ? 3 : mine.ended ? 2 : mine.status === "booked" ? 1 : 0;

  return (
    <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <header className={`${CARD} overflow-hidden`}>
        <div className="h-1.5 bg-gradient-to-r from-voke-600 via-voke-400 to-sky-400" />
        <div className="p-5 sm:p-6">
          <h1 className="break-words text-2xl font-bold">{data.plan.role} interview</h1>
          <p className="mt-3 flex flex-wrap gap-2 text-sm">
            {[[Building2, data.plan.collegeName], [UserRound, `With ${data.plan.interviewerName}`], [Clock, `${data.plan.durationMin} minutes`]].map(([Icon, text]) => {
              const I = Icon as typeof Clock;
              return <span key={text as string} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1"><I className="h-3.5 w-3.5 text-voke-600 dark:text-voke-300" />{text as string}</span>;
            })}
          </p>
          <p className="mt-3 text-xs text-muted-foreground">Your interviewer can see your Voke profile and resume.</p>
        </div>
      </header>

      {expired && (
        <p role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          Your college did not confirm {formatSlot(booked!.startsAt)} in time. Please pick another time below.
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)]">
        <section aria-label="Calendar" className={`${CARD} h-fit p-3 ${mine ? "order-last md:order-first" : ""}`}>
          <Calendar key={mine?.id || "pick"} mode="single" className="flex justify-center" classNames={{ day_selected: "bg-voke-600 text-white hover:bg-voke-600 hover:text-white !opacity-100" }} selected={shown} defaultMonth={shown}
            onSelect={(d) => { if (d) { setDay(d); setPicked(""); } }}
            disabled={(d) => (mine ? dayKey(d) !== dayKey(shown) : !freeDays.has(dayKey(d)))}
            modifiers={{ free: (d) => !mine && freeDays.has(dayKey(d)) }} modifiersClassNames={{ free: "font-bold ring-1 ring-inset ring-voke-500/50" }} />
          <p className="px-3 pb-2 text-center text-xs text-muted-foreground">{mine ? "Your interview day is marked." : "Days with a ring have free times."}</p>
        </section>

        {mine ? (
          <section className={`${CARD} space-y-5 p-5 sm:p-6`}>
            <div className="flex items-center gap-4">
              <div className="w-16 shrink-0 overflow-hidden rounded-xl border border-border text-center">
                <p className="bg-voke-600 py-1 text-xs font-semibold uppercase text-white">{shown.toLocaleDateString(undefined, { month: "short" })}</p>
                <p className="py-1.5 text-2xl font-bold">{shown.getDate()}</p>
              </div>
              <div>
                <p className="text-xl font-bold">{clock(mine.startsAt)}</p>
                <p className="text-sm text-muted-foreground">{longDay(shown)}</p>
                {!mine.ended && <p className="mt-0.5 text-sm font-medium text-voke-600 dark:text-voke-300">{timeLeft(mine.startsAt)}</p>}
              </div>
            </div>

            <ol className="grid grid-cols-4" aria-label="Progress">
              {STEPS.map((name, i) => (
                <li key={name} aria-current={i === step ? "step" : undefined} className="relative flex flex-col items-center gap-1.5 text-xs">
                  {i > 0 && <span className={`absolute right-1/2 top-3.5 h-0.5 w-full ${i <= step ? "bg-voke-500" : "bg-border"}`} />}
                  <span className={`z-10 flex h-7 w-7 items-center justify-center rounded-full font-semibold ${i <= step ? "bg-voke-600 text-white" : "border border-border bg-card text-muted-foreground"}`}>
                    {i <= step ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={i <= step ? "font-medium" : "text-muted-foreground"}>{name}</span>
                </li>
              ))}
            </ol>

            <p role="status" className="rounded-xl bg-muted p-3 text-sm">
              {mine.feedbackReady ? "Your feedback is ready." : mine.ended ? "Interview finished. Your feedback is not ready yet." : mine.status === "booked" ? "Confirmed by your college. The room opens 10 minutes early." : "Waiting for your college to confirm. This page updates by itself."}
            </p>
            <div className="flex flex-wrap gap-2">
              {mine.status === "booked" && (
                <Button asChild className="bg-voke-600 text-white hover:bg-voke-500"><Link to={`/college/interview-room/${mine.id}`}>{mine.feedbackReady ? "See your feedback" : mine.ended ? "Open interview page" : "Open interview room"}</Link></Button>
              )}
              {mine.canCancel && (
                <Button variant="outline" disabled={busy}
                  onClick={() => window.confirm("Cancel this booking?") && run(() => cancelInterview(planId), "Booking cancelled.")}>
                  Cancel and pick another time
                </Button>
              )}
            </div>
            {!mine.canCancel && !mine.ended && (
              <p className="text-xs text-muted-foreground">Your college confirmed this time, so you cannot cancel it here. To change it, contact your college.</p>
            )}
          </section>
        ) : (
          <section className={`${CARD} flex flex-col p-5 sm:p-6`}>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays className="h-5 w-5 text-voke-600 dark:text-voke-300" />{free.length ? longDay(shown) : "Pick a time"}</h2>
            {!free.length ? (
              <p className="mt-4 rounded-xl bg-muted p-4 text-sm">No free times left. Please contact your college.</p>
            ) : (
              <div className="mt-4 flex-1 space-y-4">
                {PARTS.map(({ name: part, icon: Icon, has }) => {
                  const list = times.filter((s) => has(new Date(s.startsAt).getHours()));
                  return list.length > 0 && (
                    <div key={part}>
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Icon className="h-3.5 w-3.5" />{part}</p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {list.map((s) => (
                          <button key={s.id} type="button" disabled={busy || s.status !== "free"} aria-pressed={picked === s.id} onClick={() => setPicked(s.id)}
                            className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              picked === s.id ? "border-voke-600 bg-voke-600 text-white shadow-md"
                                : s.status === "free" ? "border-border hover:-translate-y-0.5 hover:border-voke-500 hover:bg-voke-500/10 hover:shadow-sm"
                                  : "cursor-not-allowed border-transparent bg-muted text-muted-foreground line-through"}`}>
                            {clock(s.startsAt)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {free.length > 0 && (
              <Button size="lg" className="mt-6 w-full bg-voke-600 text-white hover:bg-voke-500" disabled={busy || !chosen}
                onClick={() => chosen && run(() => bookInterview(planId, chosen.id, name), "Time requested.")}>
                {busy ? "Booking..." : chosen ? `Book ${clock(chosen.startsAt)}` : "Choose a time"}
              </Button>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
