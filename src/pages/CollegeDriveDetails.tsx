import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  Play,
  Check,
  X,
  FileText,
  ArrowUpRight,
  ChevronDown,
  Edit3,
  Trash2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  CollegeCustomQuestion,
  CollegeScheduledDrive,
  ScheduledDriveCandidate as CandidateProgress,
  collegeService,
  isCollegeSessionExpired
} from "@/services/collegeService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CollegePortalShell } from "@/components/college/CollegePortalShell";
import { ScheduleInterviewModal } from "@/components/college/ScheduleInterviewModal";
import { InterviewConversationTranscript } from "@/components/college/InterviewConversationTranscript";
import { RecordedVideoPlayer } from "@/components/college/RecordedVideoPlayer";
import { StruggleNotice, loweredLevel } from "@/components/college/StruggleNotice";
import { ThinkingProfile } from "@/components/college/ThinkingProfile";
import { ProctoringReview } from "@/components/college/ProctoringReview";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";

const CollegeDriveDetails: React.FC = () => {
  const { driveId } = useParams<{ driveId: string }>();
  const navigate = useNavigate();
  const [drive, setDrive] = useState<CollegeScheduledDrive | null>(null);

  // State for the AI Report & Quick Video Player dialogs
  const [selectedCandidateForReport, setSelectedCandidateForReport] = useState<{
    candidate: CandidateProgress;
    drive: CollegeScheduledDrive;
  } | null>(null);
  const [selectedCandidateForVideo, setSelectedCandidateForVideo] = useState<{
    candidate: CandidateProgress;
    drive: CollegeScheduledDrive;
  } | null>(null);

  // State for Uploaded Question Set expansion
  const [isQuestionsExpanded, setIsQuestionsExpanded] = useState(false);

  // State for Edit / Delete
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [college, setCollege] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);

  const handleDelete = async () => {
    if (!driveId) return;
    try {
      await collegeService.deleteCollegeDriveAsync(driveId);
      toast.success("Interview drive deleted successfully");
      navigate("/college/dashboard?tab=drives");
    } catch (err) {
      toast.error((err as Error).message || "Failed to delete the drive.");
    }
  };

  const refreshDrive = async () => {
    if (!college) return;
    try {
      const latest = (await collegeService.getCollegeDrivesAsync(college.id)).find((d) => d.id === driveId);
      if (latest) setDrive(latest);
    } catch (err) {
      toast.error((err as Error).message || "Failed to refresh this drive.");
    }
  };

  useEffect(() => {
    if (!driveId) return;
    const session = collegeService.getCollegeSession();
    if (!session) {
      navigate(`/college/auth?redirect=${encodeURIComponent(window.location.pathname)}`, { replace: true });
      return;
    }
    setCollege(session);
    const cached = collegeService.getCollegeDriveById(driveId);
    if (cached) setDrive(cached);

    let cancelled = false;
    (async () => {
      try {
        const latest = (await collegeService.getCollegeDrivesAsync(session.id)).find((d) => d.id === driveId);
        if (cancelled) return;
        if (!latest) {
          toast.error("Drive not found.");
          navigate("/college/dashboard?tab=drives", { replace: true });
          return;
        }
        setDrive(latest);
        const roster = await collegeService.getCollegeStudents(session.id);
        if (!cancelled) setStudents(roster);
      } catch (err) {
        if (cancelled) return;
        toast.error((err as Error).message || "Failed to load this drive.");
        if (isCollegeSessionExpired(err)) {
          navigate(`/college/auth?redirect=${encodeURIComponent(window.location.pathname)}`, { replace: true });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [driveId, navigate]);

  const backLink = (
    <button
      type="button"
      onClick={() => navigate("/college/dashboard?tab=drives")}
      className="group flex items-center gap-2 rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
      Back to Dashboard
    </button>
  );

  if (!drive) {
    return (
      <CollegePortalShell college={college || collegeService.getCollegeSession()} active="drives" title={backLink}>
        <div className="flex justify-center py-32">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </CollegePortalShell>
    );
  }

  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
  const interviewLink =
    (drive.interviewUrl ? drive.interviewUrl.replace(/^https?:\/\/[^/]+/, currentOrigin) : null) ||
    `${currentOrigin}/college/assessment/${drive.id}?role=${encodeURIComponent(drive.targetRole)}`;

  const isJobTrack = drive.interviewType === "job_description";
  const isAiLedTrack = drive.interviewType === "business_thinking" || isJobTrack;
  const customQuestions: CollegeCustomQuestion[] =
    drive.customQuestions && drive.customQuestions.length > 0
      ? drive.customQuestions
      : [
          {
            id: "q1",
            question:
              "Explain difference between process and thread, PCB/TCB switching.",
            difficulty: "Medium",
            expectedAnswerOrKeyPoints:
              "Memory isolation, virtual address space vs heap",
          },
          {
            id: "q2",
            question: "Implement LRU Cache with O(1) get and put operations.",
            difficulty: "Medium",
            expectedAnswerOrKeyPoints: "Doubly linked list + hash map",
          },
          {
            id: "q3",
            question:
              "QuickSort vs MergeSort complexity and real-world selection trade-offs.",
            difficulty: "Medium",
            expectedAnswerOrKeyPoints:
              "O(N log N) avg vs worst, memory auxiliary space",
          },
        ];

  const liveReportCandidate = selectedCandidateForReport
    ? (drive.candidates?.find(
        (c) =>
          c.studentEmail?.toLowerCase().trim() ===
          selectedCandidateForReport.candidate.studentEmail?.toLowerCase().trim()
      ) || selectedCandidateForReport.candidate)
    : null;

  const theoryCount = customQuestions.filter(q => q.type === "theoretical" || !q.type || q.type === "technical" || q.type === "system_design" || q.type === "behavioral").length;
  const codingCount = customQuestions.filter(q => q.type === "coding").length;

  return (
    <CollegePortalShell college={college || collegeService.getCollegeSession()} active="drives" title={backLink}>
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <Badge
            variant="outline"
            className={`border-transparent font-medium capitalize ${
              drive.status === "active"
                ? "bg-voke-100 text-voke-600 dark:bg-voke-400/15 dark:text-voke-300"
                : drive.status === "scheduled"
                  ? "bg-sky-500/15 text-sky-800 dark:text-sky-300"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {drive.status} drive
          </Badge>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">
            {drive.title}
          </h1>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" onClick={() => setIsEditModalOpen(true)} className="rounded-xl bg-card">
            <Edit3 />
            Edit Interview
          </Button>
          <Button
            variant="ghost"
            onClick={() => setShowDeleteConfirm(true)}
            className="rounded-xl text-red-700 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-400"
          >
            <Trash2 />
            Delete Drive
          </Button>
        </div>
      </div>

      <div className="mt-8 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
        <dl className={`grid gap-px bg-border ${drive.difficulty ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          {[
            { label: "Target Role", value: drive.targetRole },
            { label: "Passing Benchmark", value: `${drive.passingScore}%` },
            { label: "Duration", value: `${drive.durationMinutes} mins` },
            ...(drive.difficulty ? [{ label: "Question Level", value: drive.difficulty[0].toUpperCase() + drive.difficulty.slice(1) }] : []),
          ].map((fact) => (
            <div key={fact.label} className="bg-card px-5 py-4">
              <dt className="text-sm text-muted-foreground">{fact.label}</dt>
              <dd className="mt-1 text-lg font-semibold">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {/* Direct Interview Room Link */}
        <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">Direct Candidate Assessment Link</div>
            <p className="mt-0.5 truncate text-sm text-muted-foreground" title={interviewLink}>
              {interviewLink}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(interviewLink);
                toast.success("Interview link copied to clipboard!");
              }}
              className="bg-card"
            >
              <Copy /> Copy Link
            </Button>
            <Button size="sm" onClick={() => window.open(interviewLink, "_blank")}>
              <Play /> Test Link
            </Button>
          </div>
        </div>
      </div>

      {/* Candidate Evaluations & Selection Verdict Table */}
      <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
        <div className="flex flex-col justify-between gap-1 p-4 sm:flex-row sm:items-center md:p-5">
          <h2 className="text-base font-semibold">Candidate Results & Selection Status</h2>
          <p className="text-sm text-muted-foreground">
            Threshold: <span className="font-semibold text-foreground">{drive.passingScore || 75}%</span>
          </p>
        </div>
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow className="border-t border-border bg-muted/40 hover:bg-muted/40 [&>th]:h-11 [&>th]:text-xs [&>th]:font-semibold">
              <TableHead className="pl-5">Candidate Email</TableHead>
              <TableHead>Status</TableHead>
              {isJobTrack && <TableHead className="text-right">Resume</TableHead>}
              <TableHead className="text-right">Score</TableHead>
              <TableHead>Selection Verdict</TableHead>
              <TableHead className="pr-5 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {drive.candidates && drive.candidates.length > 0 ? (
              drive.candidates.map((candidate) => {
                const isCompleted = candidate.status === "Completed";
                const hasScored = isCompleted && typeof candidate.score === "number" && !candidate.scorePending;
                const isScorePending = isCompleted && !hasScored;
                const resumeScore = candidate.detailedScores?.thinking?.find((s) => s.label === "Resume match")?.score;
                const review = candidate.proctoring?.review;
                const isCandidatePassed =
                  hasScored &&
                  review !== "pending" &&
                  review !== "disqualified" &&
                  (candidate.selectionVerdict === "SELECTED" ||
                    (candidate.score !== undefined && candidate.score >= (drive.passingScore || 75)));

                return (
                  <TableRow key={candidate.studentEmail} className="hover:bg-muted/40 [&>td]:py-3">
                    <TableCell className="pl-5">
                      <div className="font-semibold">
                        {candidate.studentName || candidate.studentEmail.split("@")[0]}
                      </div>
                      <div className="text-xs text-muted-foreground">{candidate.studentEmail}</div>
                    </TableCell>
                    <TableCell className={isCompleted ? "" : "text-amber-700 dark:text-amber-300"}>
                      {candidate.status}
                    </TableCell>
                    {isJobTrack && (
                      <TableCell className="text-right tabular-nums">{resumeScore == null ? <span className="text-muted-foreground">-</span> : `${resumeScore}%`}</TableCell>
                    )}
                    <TableCell className="text-right font-semibold tabular-nums">
                      {hasScored ? (
                        <span
                          className={
                            isCandidatePassed
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-rose-700 dark:text-rose-400"
                          }
                        >
                          {candidate.score}%
                          {loweredLevel(candidate.detailedScores) && (
                            <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">Struggled: {loweredLevel(candidate.detailedScores)}</span>
                          )}
                        </span>
                      ) : isScorePending ? (
                        <span className="font-medium text-amber-700 dark:text-amber-400">Feedback Logged</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {!isCompleted ? (
                        <span className="text-muted-foreground">Pending</span>
                      ) : isScorePending ? (
                        <Badge variant="outline" className="border-transparent bg-sky-500/15 font-medium text-sky-800 dark:text-sky-300">
                          Submitted (Pending Sync)
                        </Badge>
                      ) : review === "pending" ? (
                        <Badge variant="outline" className="border-transparent bg-amber-500/15 font-medium text-amber-800 dark:text-amber-300">
                          Needs Review
                        </Badge>
                      ) : review === "disqualified" ? (
                        <Badge variant="outline" className="border-transparent bg-rose-500/15 font-medium text-rose-800 dark:text-rose-300">
                          Disqualified
                        </Badge>
                      ) : isCandidatePassed ? (
                        <Badge variant="outline" className="border-transparent bg-emerald-500/15 font-medium text-emerald-800 dark:text-emerald-300">
                          <Check className="mr-1 h-3 w-3" /> Selected
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-transparent bg-rose-500/15 font-medium text-rose-800 dark:text-rose-300">
                          <X className="mr-1 h-3 w-3" /> Not Selected
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      {isCompleted ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          {candidate.videoUrl && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedCandidateForVideo({ candidate, drive })}
                              title="Watch recorded candidate video"
                            >
                              <Video />
                              Video
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedCandidateForReport({ candidate, drive })}
                            className="bg-transparent"
                          >
                            <FileText /> AI Report
                          </Button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={isJobTrack ? 6 : 5} className="py-14 text-center text-muted-foreground">
                  No candidate records found for this drive yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      {isJobTrack && (
        <section className="mt-6 rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] p-4 md:p-5">
          <h2 className="text-base font-semibold">Job description</h2>
          <p className="mt-1 text-sm text-muted-foreground">The AI asks each student questions from this and scores them against it. The resume counts for 20% of the score.</p>
          <p className="mt-4 max-h-80 max-w-[75ch] overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed">{drive.jobDescription}</p>
        </section>
      )}
      {isAiLedTrack && !isJobTrack && (
        <section className="mt-6 rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] p-4 md:p-5">
          <h2 className="text-base font-semibold">Questions are created by the AI</h2>
          <p className="mt-2 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">
            In interviews of about 20 minutes, each student is asked about their resume, one guesstimate and one behavioural question, with
            follow-ups based on what they say. Longer interviews add more questions. It ends once these are covered, even if time is left. There are no correct answers: students are scored on structure, assumptions,
            reasoning, business sense and adaptability.
          </p>
        </section>
      )}

      {/* Uploaded Question Bank */}
      {!isAiLedTrack && <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
        <button
          type="button"
          aria-expanded={isQuestionsExpanded}
          onClick={() => setIsQuestionsExpanded(!isQuestionsExpanded)}
          className="flex w-full items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:p-5"
        >
          <span>
            <span className="block text-base font-semibold">
              Uploaded Question Set{" "}
              <span className="text-muted-foreground">({customQuestions.length} Questions)</span>
            </span>
            <span className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span>
                Bank: {theoryCount} Theory, {codingCount} Coding
              </span>
              <span>
                Per Student: {drive.theoreticalQuestionCount ?? (codingCount > 0 ? 8 : customQuestions.length)} Theory +{" "}
                {drive.codingQuestionCount ?? (codingCount > 0 ? 1 : 0)} Code (Ordered)
              </span>
              <span>Passing Benchmark: {drive.passingScore || 75}%</span>
            </span>
          </span>
          <ChevronDown
            className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${isQuestionsExpanded ? "rotate-180" : ""}`}
          />
        </button>

        {isQuestionsExpanded && (
          <ol className="divide-y divide-border border-t border-border">
            {customQuestions.map((q, idx) => (
              <li key={idx} className="flex gap-4 px-4 py-4 md:px-5">
                <span className="w-8 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-muted-foreground">
                  Q{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{q.question}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {q.type === "coding" ? "Coding" : "Theoretical"} • {q.difficulty || "Medium"}
                  </p>
                  {q.expectedAnswerOrKeyPoints && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      <strong className="font-semibold text-foreground">Expected / Rubric:</strong>{" "}
                      {q.expectedAnswerOrKeyPoints}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>}

      {/* Instructions */}
      {drive.instructions && <section className="mt-6 rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] p-4 md:p-5">
        <h2 className="text-base font-semibold">Drive Instructions</h2>
        <p className="mt-2 max-w-[75ch] leading-relaxed text-foreground/90">{drive.instructions}</p>
      </section>}

      {/* Candidate AI Evaluation Report Modal */}
      {selectedCandidateForReport && liveReportCandidate && (
        <Dialog
          open={!!selectedCandidateForReport}
          onOpenChange={() => setSelectedCandidateForReport(null)}
        >
          <DialogContent className="college-portal max-w-2xl max-h-[88vh] overflow-y-auto bg-card border-border p-6 shadow-2xl">
            <DialogHeader className="border-b border-border pb-4">
              <div className="flex items-center justify-between gap-3 pr-8">
                <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                  <FileText className="w-5 h-5 text-voke-600 dark:text-voke-400" />
                  Candidate Assessment Report
                </DialogTitle>
                <Badge
                  className={
                    liveReportCandidate.scorePending ||
                    typeof liveReportCandidate.score !== "number"
                      ? "bg-voke-500/15 text-voke-700 dark:text-voke-300 border-voke-500/30 text-xs px-2.5 py-0.5 font-bold uppercase"
                      : liveReportCandidate.proctoring?.review === "pending"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-xs px-2.5 py-0.5 font-bold uppercase"
                      : liveReportCandidate.proctoring?.review === "disqualified"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 text-xs px-2.5 py-0.5 font-bold uppercase"
                      : (liveReportCandidate.score || 0) >=
                          (selectedCandidateForReport.drive.passingScore || 75)
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs px-2.5 py-0.5 font-bold uppercase"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 text-xs px-2.5 py-0.5 font-bold uppercase"
                  }
                >
                  {liveReportCandidate.scorePending ||
                  typeof liveReportCandidate.score !== "number"
                    ? "SUBMITTED (PENDING SYNC)"
                    : liveReportCandidate.proctoring?.review === "pending"
                      ? "NEEDS REVIEW"
                    : liveReportCandidate.proctoring?.review === "disqualified"
                      ? "DISQUALIFIED"
                    : (liveReportCandidate.score || 0) >=
                        (selectedCandidateForReport.drive.passingScore || 75)
                      ? "🎉 SELECTED"
                      : "NOT SELECTED"}
                </Badge>
              </div>
              <DialogDescription className="text-xs text-muted-foreground mt-1">
                {selectedCandidateForReport.drive.title} •{" "}
                {selectedCandidateForReport.drive.collegeName}
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-5">
              {/* Candidate summary card */}
              <div className="p-4 rounded-xl bg-muted/30 dark:bg-muted/20 border border-border flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-base text-foreground">
                    {liveReportCandidate.studentName ||
                      liveReportCandidate.studentEmail}
                  </h3>
                  <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                    {liveReportCandidate.studentEmail}
                  </p>
                  <p className="text-xs text-voke-700 dark:text-voke-400 font-medium mt-1.5 flex items-center gap-1.5">
                    <Check className="w-3 h-3" />
                    Completed:{" "}
                    {liveReportCandidate.completedAt
                      ? new Date(
                          liveReportCandidate.completedAt,
                        ).toLocaleString()
                      : "Recently"}
                  </p>
                </div>

                <div className="text-right p-3 bg-background rounded-lg border border-border shadow-sm min-w-[120px]">
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mb-1">
                    Overall AI Score
                  </div>
                  <div
                    className={`text-3xl font-extrabold tabular-nums ${
                      liveReportCandidate.scorePending ||
                      typeof liveReportCandidate.score !== "number"
                        ? "text-voke-600 dark:text-voke-400"
                        : (liveReportCandidate.score || 0) >=
                            (selectedCandidateForReport.drive.passingScore || 75)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {typeof liveReportCandidate.score === "number" &&
                    !liveReportCandidate.scorePending
                      ? `${liveReportCandidate.score}%`
                      : "--"}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-1 font-medium">
                    Threshold:{" "}
                    {selectedCandidateForReport.drive.passingScore || 75}%
                  </div>
                </div>
              </div>

              {/* Feedback note */}
              <div className="p-4 rounded-xl bg-muted border border-border text-sm space-y-2">
                <span className="font-bold text-voke-800 dark:text-voke-300 flex items-center gap-1.5">
                  <ArrowUpRight className="w-4 h-4" /> Placement Cell Assessment
                  Summary:
                </span>
                <p className="text-foreground/80 leading-relaxed whitespace-pre-line pl-5 border-l-2 border-border ml-2">
                  {liveReportCandidate.feedback}
                </p>
              </div>

              <StruggleNotice answers={liveReportCandidate.answers} detailedScores={liveReportCandidate.detailedScores} />

              <ThinkingProfile scores={liveReportCandidate.detailedScores?.thinking} forJob={isJobTrack} />
              <ThinkingProfile scores={liveReportCandidate.detailedScores?.delivery} delivery />

              <ProctoringReview
                proctoring={liveReportCandidate.proctoring}
                antiCheatViolations={liveReportCandidate.antiCheatViolations}
                onDecide={async (decision) => {
                  await collegeService.reviewProctoringAsync(selectedCandidateForReport.drive.id, liveReportCandidate.studentEmail, decision);
                  await refreshDrive();
                }}
              />

              {/* Recorded Candidate Interview Video (Stored in Supabase Storage) */}
              {liveReportCandidate.videoUrl ? (
                <RecordedVideoPlayer
                  videoUrl={liveReportCandidate.videoUrl}
                  title="Recorded Candidate Interview Video"
                  maxHeightClass="max-h-64"
                />
              ) : (
                <div className="p-3 rounded-xl bg-muted/30 border border-border/70 text-xs text-muted-foreground flex items-center gap-2">
                  <Video className="w-4 h-4 shrink-0 text-muted-foreground/70" />
                  <span>
                    No recorded video attached for this attempt (camera was unavailable or upload timed out before tab closed).
                  </span>
                </div>
              )}

              {/* AI & Candidate Conversation Transcript (Below Video) */}
              <InterviewConversationTranscript
                transcript={liveReportCandidate.transcript}
                answers={liveReportCandidate.answers}
                videoUrl={liveReportCandidate.videoUrl}
                studentEmail={liveReportCandidate.studentEmail}
                driveId={selectedCandidateForReport.drive.id}
                candidateName={liveReportCandidate.studentName}
                completedAt={liveReportCandidate.completedAt}
              />

              {/* Full AI Vision & Non-Verbal Telemetry Scorecard */}
              {liveReportCandidate.visionReport && (
                <NonVerbalScorecard report={liveReportCandidate.visionReport} />
              )}

              {/* Question-by-Question breakdown */}
              {liveReportCandidate.answers &&
                liveReportCandidate.answers.length > 0 && (
                  <div className="space-y-4 pt-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      Question-by-Question Evaluation (
                      {liveReportCandidate.answers.length}{" "}
                      Questions)
                      <div className="h-px flex-1 bg-border ml-2"></div>
                    </h4>

                    {liveReportCandidate.answers.map(
                      (ans, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-card border border-border shadow-sm space-y-3 text-sm transition-all hover:border-voke-500/30"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-2 max-w-lg">
                              <Badge className="bg-muted text-foreground/80 shrink-0 text-[10px] px-2 py-0.5 mt-0.5 tabular-nums">
                                Q{idx + 1}
                              </Badge>
                              <span className="font-semibold text-foreground leading-snug">
                                {ans.question}
                              </span>
                            </div>
                            <Badge
                              className={`shrink-0 text-[11px] tabular-nums font-bold px-2.5 py-1 ${
                                ans.score >=
                                (selectedCandidateForReport.drive
                                  .passingScore || 75)
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                              }`}
                            >
                              Score: {ans.score}%
                            </Badge>
                          </div>

                          <div className="bg-muted/30 dark:bg-muted/20 p-3 rounded-lg border border-border/50 text-foreground/90 ml-8">
                            <strong className="text-muted-foreground block text-[10px] uppercase tracking-wider mb-1">
                              Submitted Answer:
                            </strong>
                            <p className="italic text-foreground/80 text-xs md:text-sm">
                              {ans.studentAnswer}
                            </p>
                          </div>

                          <div className="p-3 rounded-lg bg-muted border border-border text-voke-800 dark:text-voke-200 ml-8">
                            <strong className="text-voke-600 dark:text-voke-400 block text-[10px] uppercase tracking-wider mb-1">
                              AI Feedback:
                            </strong>
                            <p className="text-xs md:text-sm">
                              {ans.aiFeedback}
                            </p>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Quick Recorded Video Player Modal */}
      {selectedCandidateForVideo && selectedCandidateForVideo.candidate.videoUrl && (
        <Dialog
          open={!!selectedCandidateForVideo}
          onOpenChange={() => setSelectedCandidateForVideo(null)}
        >
          <DialogContent className="college-portal max-w-2xl bg-card border-border p-6 shadow-2xl">
            <DialogHeader className="border-b border-border pb-3">
              <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                <Video className="w-4 h-4 text-voke-500" />
                {selectedCandidateForVideo.candidate.studentName || selectedCandidateForVideo.candidate.studentEmail} — Interview Recording
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {selectedCandidateForVideo.drive.title} • {selectedCandidateForVideo.candidate.studentEmail}
              </DialogDescription>
            </DialogHeader>
            <div className="pt-2 space-y-3">
              <RecordedVideoPlayer
                videoUrl={selectedCandidateForVideo.candidate.videoUrl}
                title="Recorded Candidate Interview Video"
                maxHeightClass="max-h-[60vh]"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const target = selectedCandidateForVideo;
                    setSelectedCandidateForVideo(null);
                    setSelectedCandidateForReport(target);
                  }}
                  className="text-xs gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Open Full AI Report & Transcript
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="college-portal sm:max-w-[425px] bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-rose-600 flex items-center gap-2 text-lg font-bold">
              <Trash2 className="w-5 h-5" />
              Delete Interview Drive
            </DialogTitle>
            <DialogDescription className="text-muted-foreground pt-3">
              Are you sure you want to delete <strong>{drive.title}</strong>?
              This action cannot be undone and will permanently remove this
              drive from the database and the student dashboard.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button
              variant="outline"
              onClick={() => setShowDeleteConfirm(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete Drive
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Interview Modal */}
      {isEditModalOpen && (
        <ScheduleInterviewModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          college={college || {
            id: drive.collegeId,
            name: drive.collegeName,
            domain: "example.com",
            adminEmail: "admin@example.com",
            established: "2000",
            location: "Unknown",
            contactPhone: "",
            studentCount: 0
          }}
          students={students}
          existingDrive={drive}
          onDriveCreated={() => {
            refreshDrive();
          }}
        />
      )}
    </CollegePortalShell>
  );
};

export default CollegeDriveDetails;
