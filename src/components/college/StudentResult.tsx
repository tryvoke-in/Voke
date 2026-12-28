import { useState, type ReactNode } from "react";
import {
  AlertCircle, ArrowLeft, Award, Brain, Briefcase, Check, CheckCircle2, ChevronDown, Compass, Eye, FileText, Lightbulb, ListTree, Loader2, MessageCircle, Mic, Puzzle, Rocket, Shuffle, Sparkles, ThumbsUp, TrendingUp, Trophy, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";
import type { CandidateQuestionAnswer, ThinkingScore } from "@/services/collegeService";
import type { FinalVisionReport } from "@/types/vision";

interface Props {
  title: string;
  collegeName: string;
  role?: string;
  /** Null when this kind of interview shows the student no score. */
  score: number | null;
  /** The score exists but is not confirmed yet, so none is shown. */
  scorePending?: boolean;
  summary: string;
  strengths: string[];
  improvements: string[];
  answers: CandidateQuestionAnswer[];
  /** One coloured tile each. Areas without a note simply do not open. */
  areas: Pick<ThinkingScore, "label" | "score" | "note">[];
  visionReport: FinalVisionReport | null;
  conversation: { role: string; text: string }[];
  /** The recording is still uploading. */
  syncing: boolean;
  /** False when the result could not be sent to the college. */
  saved: boolean;
  onExit: () => void;
}

const TILE_COLOURS = [
  "bg-[#FBE0BC] dark:bg-[#4A3819]", "bg-[#CFE8F3] dark:bg-[#1D3E4D]", "bg-[#CDEBDA] dark:bg-[#1C4231]",
  "bg-[#F9D5D3] dark:bg-[#4F2B2D]", "bg-[#F3E7A9] dark:bg-[#454017]", "bg-[#D9DDF7] dark:bg-[#2C335A]",
];
const ICONS: [RegExp, LucideIcon][] = [
  [/resume/i, FileText], [/communicat/i, Mic], [/problem|creativ/i, Lightbulb], [/assum/i, Puzzle], [/reason/i, Brain], [/business/i, TrendingUp], [/adapt/i, Shuffle], [/experience/i, Award], [/structure/i, ListTree], [/understand|judg/i, Compass], [/knowledge|technical/i, Briefcase],
];
const BOX = "rounded-2xl border border-border bg-card";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** The first question comes with a long welcome. Only the question itself is useful here. */
function withoutWelcome(question: string) {
  if (!/^(hi|hello|hey|welcome)\b/i.test(question)) return question;
  return question.match(/[^.!?]+\?\s*$/)?.[0].trim() || question;
}

interface TileProps { area: Props["areas"][number]; index: number; wide: boolean; open: boolean; onToggle: () => void }

function AreaTile({ area, index, wide, open, onToggle }: TileProps) {
  const Icon = ICONS.find(([name]) => name.test(area.label))?.[1] || Lightbulb;
  const look = `flex w-full flex-col rounded-2xl p-3.5 text-left ${TILE_COLOURS[index % TILE_COLOURS.length]} ${wide ? "col-span-2" : ""}`;
  const inside = (
    <>
      <span className="flex w-full items-center justify-between gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/60 dark:bg-white/10"><Icon className="h-4 w-4" /></span>
        {area.score === null ? <span className="text-sm font-semibold opacity-70">Not seen</span> : <b className="text-xl tabular-nums">{area.score}%</b>}
      </span>
      <span className="mt-auto flex w-full items-center justify-between gap-1 pt-3 text-sm font-bold leading-snug">
        {area.label}
        {area.note && <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />}
      </span>
      <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-white/60 dark:bg-white/10">
        <span className="block h-full rounded-full bg-foreground" style={{ width: `${area.score ?? 0}%` }} />
      </span>
    </>
  );
  return area.note
    ? <button type="button" aria-expanded={open} onClick={onToggle} className={`${look} ${FOCUS} ${open ? "ring-2 ring-inset ring-foreground/60" : ""}`}>{inside}</button>
    : <div className={look}>{inside}</div>;
}

function AnswerRow({ answer }: { answer: CandidateQuestionAnswer }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-border/70 last:border-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex w-full items-start gap-3 rounded-xl py-3 text-left text-sm ${FOCUS}`}>
        <b className="w-11 shrink-0 text-base leading-6 tabular-nums">{answer.score}%</b>
        <span className="min-w-0 flex-1 break-words font-semibold leading-6">{withoutWelcome(answer.question)}</span>
        <ChevronDown aria-hidden className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="grid gap-3 pb-4 text-sm leading-relaxed sm:pl-14 md:grid-cols-2">
          <div className="rounded-xl bg-muted/70 p-3.5"><p className="mb-1 text-sm font-semibold text-muted-foreground">Your answer</p><p className="whitespace-pre-line break-words">{answer.studentAnswer || "No answer given."}</p></div>
          {answer.aiFeedback && <div className="rounded-xl bg-[#DDD3F6]/60 p-3.5 dark:bg-[#352B5C]/70"><p className="mb-1 text-sm font-semibold text-[#4b3a86] dark:text-[#CFC2F5]">Feedback</p><p>{answer.aiFeedback}</p></div>}
        </div>
      )}
    </li>
  );
}

function Fold({ title, Icon, startOpen = false, children }: { title: string; Icon: LucideIcon; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section className={`overflow-hidden ${BOX}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex w-full items-center gap-2.5 rounded-2xl px-5 py-3.5 text-left text-base font-bold ${FOCUS}`}>
        <Icon className="h-4 w-4 text-[#7C5CD6] dark:text-[#B9A5F2]" />{title}
        <ChevronDown aria-hidden className={`ml-auto h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </section>
  );
}

/** What a student sees after finishing a college interview: a coloured tile for each score, then what to do next. */
export function StudentResult({
  title, collegeName, role, score, scorePending, summary, strengths, improvements, answers, areas, visionReport, conversation, syncing, saved, onExit,
}: Props) {
  const scored = score !== null;
  const tiles = scored ? areas : [];
  const [openTile, setOpenTile] = useState<number | null>(null);
  const explained = openTile === null ? undefined : tiles[openTile];
  const said = conversation.filter((line) => line.text);
  const hasAdvice = scored && (strengths.length > 0 || improvements.length > 0);
  const bothLists = strengths.length > 0 && improvements.length > 0;
  // Open when there is room beside the answers, so the two columns end at about the same height.
  const summaryBox = scored && summary && (
    <Fold title="Summary" Icon={Sparkles} startOpen={!bothLists}>
      <p className="whitespace-pre-line text-sm leading-relaxed">{summary}</p>
    </Fold>
  );

  return (
    <div className="w-full space-y-3 pb-16 pt-2 sm:pt-5">
      {(!saved || syncing) && (
        <p role="status" className="flex items-start gap-2.5 rounded-2xl bg-amber-500/15 px-5 py-3 text-sm font-medium text-amber-900 dark:text-amber-200">
          {!saved
            ? <><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />Not sent to {collegeName} yet. A copy is on this device, so please tell your placement team.</>
            : <><Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />Uploading your recording. Keep this page open.</>}
        </p>
      )}

      <div className={tiles.length ? "grid gap-3 lg:grid-cols-[1fr_2fr]" : ""}>
        <section className="relative isolate flex flex-col overflow-hidden rounded-2xl bg-[#DDD3F6] p-5 dark:bg-[#352B5C]">
          <Trophy aria-hidden strokeWidth={1.3} className="pointer-events-none absolute -right-5 top-1/2 -z-10 h-36 w-36 -translate-y-1/2 -rotate-12 text-[#7C5CD6] opacity-20" />
          <h2 className="break-words font-bold leading-snug text-[#4b3a86] dark:text-[#CFC2F5]">{title}</h2>
          {role && role !== title && <p className="mt-0.5 text-sm text-[#4b3a86]/80 dark:text-[#CFC2F5]/80">{role}</p>}
          {scored ? (
            <p className="my-auto py-4 text-[96px] font-extrabold leading-none tracking-tighter">
              <span className="sr-only">Your score: </span>{score}<span className="text-5xl text-[#7C5CD6] dark:text-[#B9A5F2]">%</span>
            </p>
          ) : (
            <div className="my-auto py-4">
              <p className="text-3xl font-extrabold tracking-tight">Interview submitted</p>
              {scorePending && <p className="mt-2 text-sm">Your score is not ready yet. Please check with {collegeName}.</p>}
            </div>
          )}
          {saved && <p className="flex items-center gap-1.5 text-xs font-medium text-[#4b3a86] dark:text-[#CFC2F5]"><CheckCircle2 className="h-3.5 w-3.5" />Shared with {collegeName}</p>}
        </section>
        {tiles.length > 0 && (
          <div className={`grid grid-cols-2 gap-3 ${tiles.length > 4 ? "sm:grid-cols-3" : tiles.length <= 2 ? "lg:grid-cols-1" : ""}`}>
            {tiles.map((area, i) => <AreaTile key={area.label} area={area} index={i} wide={tiles.length > 1 && tiles.length % 2 === 1 && i === tiles.length - 1} open={openTile === i} onToggle={() => setOpenTile(openTile === i ? null : i)} />)}
          </div>
        )}
      </div>

      {explained && (
        <p role="status" className={`rounded-2xl px-5 py-3.5 text-sm leading-relaxed ${TILE_COLOURS[(openTile ?? 0) % TILE_COLOURS.length]}`}>
          <b>{explained.label}:</b> {explained.note}{explained.label === "Resume match" && " Your resume counts for 20% of the score."}
        </p>
      )}

      <div className={hasAdvice ? "grid items-start gap-3 lg:grid-cols-[2fr_1fr]" : ""}>
        {hasAdvice && (
          <div className={`grid min-w-0 gap-3 lg:order-last lg:grid-cols-1 ${bothLists ? "sm:grid-cols-2" : ""}`}>
            {strengths.length > 0 && (
              <section className={`p-5 ${BOX}`}>
                <h3 className="flex items-center gap-2 text-base font-bold"><ThumbsUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />What went well</h3>
                <ul>{strengths.map((item) => <li key={item} className="mt-2 flex gap-2.5 text-sm leading-relaxed"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />{item}</li>)}</ul>
              </section>
            )}
            {improvements.length > 0 && (
              <section className={`p-5 ${BOX}`}>
                <h3 className="flex items-center gap-2 text-base font-bold"><Rocket className="h-4 w-4 text-[#7C5CD6] dark:text-[#B9A5F2]" />Work on next</h3>
                <ol>{improvements.map((item, i) => <li key={item} className="mt-2 flex gap-2.5 text-sm leading-relaxed"><b aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DDD3F6] text-xs dark:bg-[#352B5C]">{i + 1}</b>{item}</li>)}</ol>
              </section>
            )}
            {summaryBox && <div className={bothLists ? "sm:col-span-2 lg:col-span-1" : ""}>{summaryBox}</div>}
          </div>
        )}
        <div className="min-w-0 space-y-3">
          {!hasAdvice && summaryBox}
          {scored && answers.length > 0 && (
            <section className={`px-5 pb-1 pt-4 ${BOX}`}>
              <h3 className="text-base font-bold">Your answers</h3>
              <ul className="mt-1">{answers.map((answer, i) => <AnswerRow key={answer.questionId || i} answer={answer} />)}</ul>
            </section>
          )}

          {visionReport && <Fold title="Body language" Icon={Eye}><NonVerbalScorecard report={visionReport} /></Fold>}
          {said.length > 0 && (
            <Fold title="Full conversation" Icon={MessageCircle} startOpen={!scored}>
              <ol className="space-y-4">
                {said.map((line, i) => (
                  <li key={i} className={`flex flex-col ${line.role === "user" ? "items-end" : "items-start"}`}>
                    <span className="mb-1 px-1 text-xs font-semibold text-muted-foreground">{line.role === "user" ? "You" : "Interviewer"}</span>
                    <p className={`max-w-[85%] whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${line.role === "user" ? "rounded-tr-sm bg-[#DDD3F6]/70 dark:bg-[#352B5C]" : "rounded-tl-sm bg-muted"}`}>{line.text}</p>
                  </li>
                ))}
              </ol>
            </Fold>
          )}
        </div>
      </div>
      <div className="flex justify-center pt-3"><Button onClick={onExit} className="h-11 rounded-full px-7 font-semibold"><ArrowLeft className="h-4 w-4" />Back to dashboard</Button></div>
    </div>
  );
}
