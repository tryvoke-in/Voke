import { useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle, ArrowLeft, Briefcase, CalendarClock, CheckCircle2, ChevronDown, Clock, FileText, Plus, Printer, RefreshCw, Sparkles, Target, Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollegeStudent, StudentDetailedAssessmentReport } from "@/services/collegeService";
import { InterviewConversationTranscript } from "@/components/college/InterviewConversationTranscript";
import { ProctoringReview } from "@/components/college/ProctoringReview";
import { RecordedVideoPlayer } from "@/components/college/RecordedVideoPlayer";
import { StruggleNotice } from "@/components/college/StruggleNotice";
import { ThinkingProfile } from "@/components/college/ThinkingProfile";
import { scoreColor } from "@/components/college/scoreStyle";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";

type DriveEvaluation = StudentDetailedAssessmentReport["driveEvaluations"][number];
type View = "overview" | "recording" | "questions" | "proctoring";

/** One finished interview. Everything on the right of the page is about this one only. */
interface Attempt extends Partial<Omit<DriveEvaluation, "score">> {
  title: string;
  type: string;
  at: string;
  score: number | null;
  strengths: string[];
  improvements: string[];
}

interface Props {
  student: CollegeStudent;
  displayName: string;
  report: StudentDetailedAssessmentReport | null;
  loading: boolean;
  onRetry: () => void;
  onBack: () => void;
  onSchedule: () => void;
}

const SAME_INTERVIEW_MS = 180_000;
const TYPE_LABELS: Record<string, string> = {
  business_thinking: "Business (BBA)", job_description: "Job description", role_hiring: "Role hiring", campus_ambassador: "Ambassador", technical: "Technical",
};
const VIEWS: { id: View; label: string }[] = [
  { id: "overview", label: "Overview" }, { id: "recording", label: "Recording" }, { id: "questions", label: "Questions" }, { id: "proctoring", label: "Proctoring" },
];

const typeLabel = (type: string) => {
  const words = type.replace(/_/g, " ").toLowerCase();
  return TYPE_LABELS[type.toLowerCase()] || words.charAt(0).toUpperCase() + words.slice(1);
};
const formatWhen = (value: string, withTime = true) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  // A date saved without a time would show a made-up one.
  return withTime && value.includes("T") ? `${day}, ${date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : day;
};
const isSameInterview = (a: { videoUrl?: string; at: string }, b: { videoUrl?: string; at: string }) =>
  (!!a.videoUrl && a.videoUrl === b.videoUrl) || Math.abs(new Date(a.at).getTime() - new Date(b.at).getTime()) < SAME_INTERVIEW_MS;

function listAttempts(report: StudentDetailedAssessmentReport | null): Attempt[] {
  if (!report) return [];
  const sessions = report.interviewSessions.map((s) => ({ ...s, at: s.createdAt }));
  const drives: Attempt[] = report.driveEvaluations.map((d) => {
    const session = sessions.find((s) => isSameInterview({ videoUrl: d.videoUrl, at: d.completedAt }, s));
    return {
      ...d, title: d.driveTitle, type: d.interviewType, at: d.completedAt, videoUrl: d.videoUrl || session?.videoUrl,
      strengths: d.detailedScores?.strengths || [], improvements: d.detailedScores?.improvements || [],
    };
  });
  const practice: Attempt[] = sessions.filter((s) => !drives.some((d) => isSameInterview(d, s))).map((s, i) => ({
    title: s.role || "AI mock interview", type: s.interviewType || "practice", at: s.at, videoUrl: s.videoUrl, transcript: s.transcript, feedback: s.feedback,
    score: s.score || null,
    // The report only carries these for the newest session, and only when there is no college interview.
    strengths: i === 0 && !drives.length ? report.strengths : [], improvements: i === 0 && !drives.length ? report.weaknesses : [],
  }));
  return [...drives, ...practice].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

function verdict(attempt: Attempt) {
  if (attempt.proctoring?.review === "pending") return { text: "Needs review", tone: "bg-amber-500/15 text-amber-800 dark:text-amber-300" };
  if (attempt.proctoring?.review === "disqualified") return { text: "Disqualified", tone: "bg-rose-500/15 text-rose-800 dark:text-rose-300" };
  if (attempt.isPassed === undefined) return null;
  return attempt.isPassed
    ? { text: "Passed", tone: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" }
    : { text: "Not passed", tone: "bg-rose-500/15 text-rose-800 dark:text-rose-300" };
}

const Panel = ({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
    <h3 className="flex items-center gap-2 text-base font-bold">{icon}{title}</h3>
    <div className="mt-3">{children}</div>
  </section>
);

const Points = ({ items }: { items: string[] }) => (
  <ul className="space-y-2.5 text-sm leading-relaxed">
    {items.map((item) => (
      <li key={item} className="flex gap-2.5"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/50" />{item}</li>
    ))}
  </ul>
);

const ScoreRing = ({ score }: { score: number }) => (
  <div className={`relative h-20 w-20 shrink-0 ${scoreColor(score)}`}>
    <svg aria-hidden viewBox="0 0 80 80" className="h-full w-full -rotate-90" fill="none" strokeWidth="7">
      <circle cx="40" cy="40" r="35" className="stroke-muted" />
      {score > 0 && <circle cx="40" cy="40" r="35" stroke="currentColor" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.min(100, score)} 100`} />}
    </svg>
    <span className="absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">{score}%</span>
  </div>
);

/** A student's report as a full page: who they are and their interviews on the left, the chosen interview on the right. */
export function StudentReportPage({ student, displayName, report, loading, onRetry, onBack, onSchedule }: Props) {
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>("overview");
  const attempts = listAttempts(report);
  const attempt = attempts[Math.min(index, Math.max(0, attempts.length - 1))];

  useEffect(() => { setIndex(0); setView("overview"); }, [student.email]);

  const latestScore = attempts.length ? attempts[0].score : null;
  const initials = displayName.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const facts = [
    { Icon: Target, name: "Target role", value: report?.targetRole || student.targetRole || "Not set" },
    { Icon: FileText, name: "Interviews", value: String(attempts.length) },
    { Icon: CalendarClock, name: "Last interview", value: attempts.length ? formatWhen(attempts[0].at, false) : "None yet" },
  ];

  return (
    <div className="college-portal min-h-screen bg-background font-sans text-foreground antialiased print:min-h-0">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 bg-background/95 px-4 backdrop-blur sm:px-5 print:static">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back to students" className="shrink-0 print:hidden"><ArrowLeft className="h-5 w-5" /></Button>
        <span className="flex shrink-0 items-center">
          <img src="/images/voke_logo.png" alt="" className="h-11 w-11 object-contain" />
          <span className="-ml-1 text-base font-bold tracking-tight">Voke</span>
        </span>
        <span aria-hidden className="hidden h-5 w-px shrink-0 bg-border sm:block" />
        <h1 className="hidden truncate text-sm font-semibold text-muted-foreground sm:block">Student report</h1>
        <div className="ml-auto flex items-center gap-2 print:hidden">
          <Button variant="outline" onClick={() => window.print()} disabled={loading || !report} aria-label="Print or save as PDF" className="rounded-xl bg-card">
            <Printer className="h-4 w-4" /><span className="hidden sm:inline">Print or save</span>
          </Button>
          <Button onClick={onSchedule} className="rounded-xl"><Plus className="h-4 w-4" /><span>Schedule<span className="hidden sm:inline"> interview</span></span></Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[82rem] items-start gap-6 px-4 pb-12 pt-4 sm:px-8 lg:grid-cols-[330px_minmax(0,1fr)] lg:gap-8 lg:pt-12 xl:grid-cols-[350px_minmax(0,1fr)] xl:gap-14 print:block print:space-y-5">
        <aside className="space-y-5 lg:sticky lg:top-28">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="relative isolate overflow-hidden bg-primary p-6 text-primary-foreground">
              <FileText aria-hidden strokeWidth={1.5} className="pointer-events-none absolute -right-4 -top-4 -z-10 h-24 w-24 rotate-12 opacity-[0.14]" />
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold">{initials}</span>
                <div className="min-w-0">
                  <p className="break-words text-lg font-bold leading-snug">{displayName}</p>
                  <p className="break-all text-xs opacity-80">{student.email}</p>
                </div>
              </div>
              <p className="mt-4 text-sm opacity-90">{[student.branch, student.batch].filter(Boolean).join(", ")}</p>
            </div>
            <div className="flex items-end justify-between gap-3 px-6 pt-5">
              <div>
                <p className="text-sm text-muted-foreground">Latest score</p>
                <p className={`text-4xl font-bold tabular-nums ${latestScore === null ? "text-muted-foreground" : scoreColor(latestScore)}`}>{latestScore === null ? "–" : `${latestScore}%`}</p>
              </div>
              {attempts.length > 0 && <span className="mb-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold">{report?.readinessStatus}</span>}
            </div>
            <dl className="mt-3 divide-y divide-border/60 px-6 pb-2">
              {facts.map(({ Icon, name, value }) => (
                <div key={name} className="flex items-start gap-2.5 py-3 text-sm">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <dt className="shrink-0 text-muted-foreground">{name}</dt>
                  <dd className="ml-auto text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {attempts.length > 1 && (
            <nav aria-label="Interviews" className="rounded-2xl border border-border bg-card p-3 shadow-sm print:hidden">
              <h2 className="px-2 pb-2 pt-1 text-sm font-bold">Interviews</h2>
              <ul className="max-h-64 space-y-1 overflow-y-auto lg:max-h-[max(12rem,calc(100dvh-35rem))]">
                {attempts.map((item, i) => (
                  <li key={`${item.at}-${i}`}>
                    <button
                      type="button"
                      aria-current={item === attempt || undefined}
                      onClick={() => setIndex(i)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${item === attempt ? "bg-primary/10" : "hover:bg-muted"}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{item.title}</span>
                        <span className="block text-xs text-muted-foreground">{formatWhen(item.at)}</span>
                      </span>
                      <span className={`text-sm font-bold tabular-nums ${item.score === null ? "text-muted-foreground" : scoreColor(item.score)}`}>{item.score === null ? "–" : `${item.score}%`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </aside>

        <div className="min-w-0">
          {loading ? (
            <div role="status" className="flex flex-col items-center gap-3 py-28 text-sm text-muted-foreground"><RefreshCw className="h-7 w-7 animate-spin" />Loading the report...</div>
          ) : !report ? (
            <div role="alert" className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-6 py-20 text-center">
              <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
              <p className="font-semibold">The report could not be loaded.</p>
              <Button variant="outline" onClick={onRetry} className="rounded-xl">Try again</Button>
            </div>
          ) : !attempt ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-20 text-center">
              <FileText className="h-8 w-8 text-muted-foreground" />
              <p className="text-lg font-bold">No interviews yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">The report appears here after {displayName} finishes an interview.</p>
              <Button onClick={onSchedule} className="mt-2 rounded-xl print:hidden">Schedule an interview</Button>
            </div>
          ) : (
            <AttemptReport key={`${attempt.at}-${attempt.title}`} attempt={attempt} report={report} student={student} displayName={displayName} view={view} onView={setView} />
          )}
        </div>
      </main>
    </div>
  );
}

function AttemptReport({ attempt, report, student, displayName, view, onView }: {
  attempt: Attempt; report: StudentDetailedAssessmentReport; student: CollegeStudent; displayName: string; view: View; onView: (view: View) => void;
}) {
  const result = verdict(attempt);
  const answers = attempt.answers || [];
  const isOnlySession = !report.driveEvaluations.length;
  // The saved summary repeats the list that is shown separately below it.
  const summary = attempt.improvements.length ? (attempt.feedback || "").split(/\s*Work on next:/)[0].trim() : attempt.feedback;
  const measured = attempt.driveId ? attempt.detailedScores : isOnlySession ? report.detailedScores : undefined;
  const skills = ([["Technical accuracy", measured?.technicalAccuracy], ["Problem solving", measured?.problemSolving], ["Communication", measured?.communication]] as const)
    .filter((skill): skill is readonly [typeof skill[0], number] => typeof skill[1] === "number");
  const sixQ = isOnlySession ? report.sixQScore : undefined;
  const hasProctoring = !!attempt.proctoring || typeof attempt.antiCheatViolations === "number";
  // Every view stays on the page so that printing includes them all.
  const panel = (id: View) => ({ role: "tabpanel", id: `report-${id}`, "aria-labelledby": `report-tab-${id}`, className: `${view === id ? "block" : "hidden"} space-y-5 print:mt-5 print:block` });

  return (
    <article>
      <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold tracking-tight sm:text-2xl">{attempt.title}</h2>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{typeLabel(attempt.type)}</span>
            <span className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4" />{formatWhen(attempt.at)}</span>
            {!!attempt.durationMinutes && <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{attempt.durationMinutes} min</span>}
          </p>
        </div>
        {(result || attempt.score !== null) && (
          <div className="flex shrink-0 items-center gap-4 border-t border-border pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            {attempt.score !== null && <ScoreRing score={attempt.score} />}
            <div className="space-y-1.5">
              {result && <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${result.tone}`}>{result.text}</span>}
              {!!attempt.passingScore && <p className="px-1 text-xs text-muted-foreground">Pass mark {attempt.passingScore}%</p>}
            </div>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Report sections" className="my-5 flex gap-1 overflow-x-auto rounded-xl bg-muted p-1 print:hidden">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id} type="button" role="tab" id={`report-tab-${id}`} aria-selected={view === id} aria-controls={`report-${id}`} onClick={() => onView(id)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] sm:px-3 sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${view === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div {...panel("overview")}>
        <StruggleNotice answers={attempt.answers} detailedScores={attempt.detailedScores} />
        <Panel title="Summary" icon={<Sparkles className="h-4 w-4 text-primary dark:text-voke-300" />}>
          <p className="whitespace-pre-line text-[15px] leading-relaxed">{summary || "No written feedback was saved for this interview."}</p>
        </Panel>
        {(attempt.strengths.length > 0 || attempt.improvements.length > 0) && (
          <div className={`grid gap-5 ${attempt.strengths.length && attempt.improvements.length ? "md:grid-cols-2" : ""}`}>
            {attempt.strengths.length > 0 && <Panel title="What went well" icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}><Points items={attempt.strengths} /></Panel>}
            {attempt.improvements.length > 0 && <Panel title="Work on next" icon={<Target className="h-4 w-4 text-amber-600 dark:text-amber-400" />}><Points items={attempt.improvements} /></Panel>}
          </div>
        )}
        <ThinkingProfile scores={attempt.detailedScores?.thinking} forJob={attempt.type === "job_description"} />
        <ThinkingProfile scores={attempt.detailedScores?.delivery} delivery />
        {skills.length > 0 && (
          <Panel title="Skills">
            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {skills.map(([name, score]) => (
                <div key={name}>
                  <p className="flex justify-between text-sm"><span>{name}</span><span className="font-bold tabular-nums">{score}%</span></p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${score}%` }} /></div>
                </div>
              ))}
            </div>
          </Panel>
        )}
        {sixQ && (
          <Panel title="6Q scores">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {([["Intellectual", sixQ.iq], ["Emotional", sixQ.eq], ["Coding", sixQ.cq], ["Adversity", sixQ.aq], ["System", sixQ.sq], ["Mindset", sixQ.mq]] as const).map(([name, score]) => (
                <div key={name} className="rounded-xl bg-muted/60 p-3 text-center"><dt className="text-xs text-muted-foreground">{name}</dt><dd className="text-xl font-bold tabular-nums">{score}</dd></div>
              ))}
            </dl>
          </Panel>
        )}
      </div>

      <div {...panel("recording")}>
        {attempt.videoUrl ? (
          <div className="print:hidden"><RecordedVideoPlayer videoUrl={attempt.videoUrl} title="Interview recording" maxHeightClass="max-h-[26rem]" /></div>
        ) : (
          <p className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border bg-card px-5 py-4 text-sm text-muted-foreground print:hidden"><Video className="h-4 w-4 shrink-0" />No recording was saved for this interview.</p>
        )}
        <InterviewConversationTranscript
          transcript={attempt.transcript} answers={attempt.answers} videoUrl={attempt.videoUrl} studentEmail={student.email}
          driveId={attempt.driveId} candidateName={displayName} completedAt={attempt.at} title="Conversation"
        />
      </div>

      <div {...panel("questions")}>
        {answers.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground">This interview has no question-by-question scores.</p>
        ) : answers.map((answer, i) => <Question key={answer.questionId || i} number={i + 1} answer={answer} />)}
      </div>

      <div {...panel("proctoring")}>
        {hasProctoring && <ProctoringReview proctoring={attempt.proctoring} antiCheatViolations={attempt.antiCheatViolations} />}
        {attempt.visionReport && <NonVerbalScorecard report={attempt.visionReport} />}
        {!hasProctoring && !attempt.visionReport && (
          <p className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground">This interview was not proctored.</p>
        )}
      </div>
    </article>
  );
}

function Question({ number, answer }: { number: number; answer: NonNullable<DriveEvaluation["answers"]>[number] }) {
  const [open, setOpen] = useState(number === 1);
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm print:break-inside-avoid">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3.5 p-5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold tabular-nums">{number}</span>
        <span className="min-w-0 flex-1 pt-0.5 text-sm font-semibold leading-relaxed">{answer.question}</span>
        {answer.struggled && <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">Struggled</span>}
        <span className={`pt-0.5 text-sm font-bold tabular-nums ${scoreColor(answer.score)}`}>{answer.score}%</span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform print:hidden ${open ? "rotate-180" : ""}`} />
      </button>
      <div className={`${open ? "block" : "hidden"} space-y-4 border-t border-border px-5 py-4 text-sm leading-relaxed print:block`}>
        <div><p className="font-semibold text-muted-foreground">Their answer</p><p className="mt-1 whitespace-pre-line">{answer.studentAnswer || "No answer given."}</p></div>
        {answer.aiFeedback && <div><p className="font-semibold text-muted-foreground">Feedback</p><p className="mt-1">{answer.aiFeedback}</p></div>}
      </div>
    </section>
  );
}
