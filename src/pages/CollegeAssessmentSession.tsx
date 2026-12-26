import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import ReactMarkdown from "react-markdown";
import { motion } from "motion/react";
import {
  Clock, Send, Mic, CheckCircle2, AlertCircle, Sparkles,
  ArrowLeft, Loader2, Play, Volume2, Video, VideoOff, Camera, Code2, RefreshCw,
  Terminal, User, FileText, LogOut, ShieldCheck, ShieldAlert,
  BookOpen, MessageSquare, Award
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { extractResumeText } from "@/utils/pdfParser";
import { AudioVisualizerSimple } from "@/components/AudioVisualizerSimple";
import { FeedbackFormDialog } from "@/components/FeedbackFormDialog";
import { VisionTelemetryHUD } from "@/components/vision/VisionTelemetryHUD";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useGroqVoice } from "@/hooks/useGroqVoice";
import { useInterviewVision } from "@/hooks/useInterviewVision";
import { enterFullscreen, useCollegeProctoring } from "@/hooks/useCollegeProctoring";
import { GazeWarning } from "@/components/college/GazeWarning";
import { ProctoringOverlay } from "@/components/college/ProctoringOverlay";
import { useTokenCounter } from "@/contexts/TokenContext";
import { StandardVoiceBrain } from "@/services/voice/StandardVoiceBrain";
import { INTERVIEWER_UNAVAILABLE, isInterviewerAvailable } from "@/services/voice/interviewerStatus";
import { BusinessThinkingBrain } from "@/services/voice/BusinessThinkingBrain";
import type { IVoiceBrain } from "@/services/voice/VoiceBrainInterface";
import { ScoreCard, MetricCard } from "@/components/college/ResultsHero";
import { Progress } from "@/components/ui/progress";
import { ThinkingProfile } from "@/components/college/ThinkingProfile";
import { loadUserProfileContext } from "@/utils/profileContext";
import { clearPendingAuthRedirect, savePendingAuthRedirect } from "@/utils/authRedirect";
import { isDriveExpired } from "@/utils/interviewLedger";
import { analyzeCandidateResponses, finalizeAssessmentScore } from "@/utils/assessmentScoring";
import { executeCode, SupportedLanguage } from "@/utils/codeExecutor";
import {
  collegeService,
  CollegeScheduledDrive,
  CollegeCustomQuestion,
  CandidateQuestionAnswer,
  ScheduledDriveCandidate,
  InterviewTranscriptEntry,
  ThinkingScore
} from "@/services/collegeService";
import { LiveStatus } from "@/types/voice";
import { FinalVisionReport } from "@/types/vision";
import { MAX_WARNINGS, type ProctoringReport } from "@/types/proctoring";

const DEFAULT_AMBASSADOR_QUESTIONS = [
  "First, what do you know about Tryvoke and what problem does it solve for students?",
  "How will you promote Tryvoke across your campus to drive real student sign-ups and active interview practice?",
  "Suppose a student asks you, 'How do I use Tryvoke and why should I try it?' — explain step-by-step how you would guide them.",
  "If students say they are too busy with exams or assignments, how will you persuade them to take a 10-minute mock interview on Tryvoke?",
  "How would you organize a 100+ student offline Tryvoke workshop or drive in your college, including faculty/HOD approvals and Instagram/WhatsApp outreach?",
  "How will you balance your semester exams and classes with your weekly Campus Ambassador goals?"
];

function stripControlTags(text: string): string {
  return (text || "")
    .replace(/\[START_CODING\]/gi, "")
    .replace(/\[END_CODING\]/gi, "")
    .replace(/\[TOPIC:[^\]]*\]/gi, "")
    .replace(/\[CODING_ROUND\]/gi, "")
    .replace(/\[INTERVIEW_COMPLETE\]/gi, "")
    .replace(/\[VERDICT:[^\]]*\]/gi, "")
    .replace(/\[REASON:[^\]]*\]/gi, "")
    .replace(/\[Coding (?:Challenge|Question)[^\]]*\]:?/gi, "")
    .split("[DETAILED_FEEDBACK]")[0]
    .trim();
}

function buildConversationAnswers(
  logs: { role: string; text: string }[],
  plannedQuestions: CollegeCustomQuestion[]
): CandidateQuestionAnswer[] {
  const pairs: { assistant: string; user: string }[] = [];
  let pendingQ = "";

  for (const entry of logs) {
    const clean = stripControlTags(entry.text || "");
    if (!clean) continue;
    if (entry.role === "assistant") {
      if (pendingQ && pairs.length === 0) {
        pendingQ = clean;
      } else {
        pendingQ = pendingQ ? `${pendingQ}\n${clean}` : clean;
      }
    } else if (entry.role === "user") {
      pairs.push({
        assistant: pendingQ || "Interview Discussion",
        user: clean,
      });
      pendingQ = "";
    }
  }

  if (pairs.length === 0) {
    return plannedQuestions.slice(0, 1).map((q, idx) => ({
      questionId: q.id || `q-${idx}`,
      question: q.question,
      studentAnswer: "(No candidate response recorded)",
      score: 0,
      aiFeedback: "No spoken or written response was captured.",
    }));
  }

  return pairs.map((p, idx) => ({
    questionId: plannedQuestions[idx]?.id || `turn-${idx + 1}`,
    question: p.assistant,
    studentAnswer: p.user,
    score: 0,
    aiFeedback: "",
  }));
}

export default function CollegeAssessmentSession() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const params = useParams();

  const driveId = params.driveId || searchParams.get("driveId") || searchParams.get("drive") || "";
  const roleParam = searchParams.get("role") || "";
  const typeParam = searchParams.get("type") || "";

  const [loading, setLoading] = useState(true);
  const [driveLoadError, setDriveLoadError] = useState<string | null>(null);
  const [drive, setDrive] = useState<CollegeScheduledDrive | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [studentEmail, setStudentEmail] = useState<string>("");
  const [studentName, setStudentName] = useState<string>("Candidate");
  const [resumeContextText, setResumeContextText] = useState<string>("");
  // Business interviews ask about the resume. Its text goes to the interviewer and is not stored by us.
  const [resumeText, setResumeText] = useState("");
  const resumeTextRef = useRef("");
  const [isReadingResume, setIsReadingResume] = useState(false);
  const readResume = async (file: File) => {
    setIsReadingResume(true);
    try {
      const text = (await extractResumeText(file)).trim();
      resumeTextRef.current = text;
      setResumeText(text);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read that PDF. Please try another one.");
    } finally {
      setIsReadingResume(false);
    }
  };
  const [alreadyCompletedRecord, setAlreadyCompletedRecord] = useState<ScheduledDriveCandidate | null>(null);

  // Voice Studio & Brain (Exact Pro conversational flow)
  const standardBrainRef = useRef(new StandardVoiceBrain());
  const businessBrainRef = useRef<BusinessThinkingBrain | null>(null);
  // The drive loads after the voice hook starts, so pick the interviewer on every turn.
  const brainRef = useRef<IVoiceBrain>({
    get managesRepeats() { return Boolean(businessBrainRef.current); },
    generateNextQuestion: (...args) => (businessBrainRef.current || standardBrainRef.current).generateNextQuestion(...args),
  });
  const { startTracking, stopTracking, resetCounter } = useTokenCounter();
  const {
    status,
    connect,
    disconnect,
    isUserSpeaking,
    isAiSpeaking,
    isThinking,
    volume,
    logs,
    sendHiddenContext,
    submitCurrentSpeech,
    speakText,
    isSilentMode,
    caption,
    speechFailed,
    manualSubmitMode,
    setManualSubmitMode
  } = useGroqVoice({ brain: brainRef.current });

  const isConnected = status === LiveStatus.CONNECTED;

  // Mode, Coding IDE, Typed Fallback
  const [interviewMode, setInterviewMode] = useState<"voice" | "coding">("voice");
  const [isAllQuestionsDone, setIsAllQuestionsDone] = useState<boolean>(false);
  const [interviewerNote, setInterviewerNote] = useState<string | null>(null);
  const [problemStatement, setProblemStatement] = useState<string>(
    "Waiting for coding challenge prompt..."
  );
  const [code, setCode] = useState<string>("# Write your solution / implementation here\ndef solve():\n    pass");
  const [codeLanguage, setCodeLanguage] = useState<SupportedLanguage>("python");
  const [codeOutput, setCodeOutput] = useState<string>("");
  const [isRunningCode, setIsRunningCode] = useState<boolean>(false);
  const [isSubmittingCode, setIsSubmittingCode] = useState<boolean>(false);
  const hasNotifiedCompletionRef = useRef(false);

  // Track Detection (All College Tracks inside College Module)
  const isAmbassadorRole =
    drive?.interviewType !== "business_thinking" && (
    (drive?.interviewType as string) === "campus_ambassador" ||
    (drive?.targetRole || "").toLowerCase().includes("ambassador") ||
    (drive?.title || "").toLowerCase().includes("ambassador") ||
    typeParam.toLowerCase().includes("ambassador") ||
    roleParam.toLowerCase().includes("ambassador"));

  const isRoleHiringDrive =
    drive?.interviewType !== "business_thinking" && !isAmbassadorRole && (
      (drive?.interviewType as string) === "role_hiring" ||
      typeParam.toLowerCase() === "role_hiring"
    );

  const isOpenSequentialTrack = isAmbassadorRole || isRoleHiringDrive;
  const isBusinessTrack = drive?.interviewType === "business_thinking";

  // Camera & Compressed MediaRecorder
  const videoRef = useRef<HTMLVideoElement>(null);
  const miniVideoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const earlierRecordingsRef = useRef<Blob[]>([]);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean>(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [isVideoSyncing, setIsVideoSyncing] = useState<boolean>(false);

  // Finalization, Evaluation & Scorecard State
  const [isCompleted, setIsCompleted] = useState(false);
  const [isEvaluatingFinal, setIsEvaluatingFinal] = useState(false);
  const [evaluationStage, setEvaluationStage] = useState<string>("");
  const [finalScore, setFinalScore] = useState(0);
  const [finalFeedbackText, setFinalFeedbackText] = useState("");
  const [finalMetrics, setFinalMetrics] = useState<{
    technical_accuracy: number;
    communication: number;
    problem_solving: number;
  } | null>(null);
  const [evaluatedAnswers, setEvaluatedAnswers] = useState<CandidateQuestionAnswer[]>([]);
  const [savedVisionReport, setSavedVisionReport] = useState<FinalVisionReport | null>(null);
  const [aiEvalError, setAiEvalError] = useState<string | null>(null);
  const [thinkingScores, setThinkingScores] = useState<ThinkingScore[]>([]);
  /** Set while scoring has failed and is waiting for the student to try again. */
  const [retryScoring, setRetryScoring] = useState<(() => void) | null>(null);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(45 * 60);
  const timeLeftRef = useRef(timeLeftSeconds);
  timeLeftRef.current = timeLeftSeconds;
  const [showMandatoryFeedback, setShowMandatoryFeedback] = useState(false);
  const [hasCompletedFeedback, setHasCompletedFeedback] = useState(false);

  const submittedCodeRef = useRef<string>("");
  const sessionStartTimeRef = useRef<number>(Date.now());
  const isEndingRef = useRef<boolean>(false);
  const earlyEndConfirmRef = useRef<number>(0);
  const triggerEndRef = useRef<((force?: boolean) => void) | null>(null);

  // With the voice muted or broken there is nothing to hear, so the whole line stays on screen.
  // The last line stays for a moment after the voice stops, so it can be read to the end.
  const [subtitleLingers, setSubtitleLingers] = useState(false);
  useEffect(() => {
    if (isAiSpeaking) {
      setSubtitleLingers(true);
      return;
    }
    const timer = setTimeout(() => setSubtitleLingers(false), 1500);
    return () => clearTimeout(timer);
  }, [isAiSpeaking]);

  const lastAiLine = isSilentMode ? [...logs].reverse().find((l) => l.role === "assistant")?.text : undefined;
  const subtitle = !isConnected
    ? ""
    : stripControlTags(lastAiLine || (isAiSpeaking || subtitleLingers || speechFailed ? caption : "")).replace(/[*_`#]+/g, "").trim();

  // Warnings for leaving the interview, plus eye and head tracking for the reviewer
  const [endedReport, setEndedReport] = useState<ProctoringReport | null>(null);
  const isCameraWorking = isCameraOn && hasCameraPermission;
  const proctoring = useCollegeProctoring({
    driveId: drive?.id || "",
    studentEmail,
    isActive: isConnected && !isEvaluatingFinal && !isCompleted && !loading && !alreadyCompletedRecord,
    isCameraWorking,
    isCoding: interviewMode === "coding",
    onEnded: () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
      triggerEndRef.current?.(true);
    }
  });

  // The page was closed after the third warning but before the result was saved: save it now.
  useEffect(() => {
    if (proctoring.hasEnded && drive && !loading && !alreadyCompletedRecord && !isCompleted) triggerEndRef.current?.(true);
  }, [proctoring.hasEnded, drive, loading, alreadyCompletedRecord, isCompleted]);

  // Vision & Non-Verbal Telemetry Engine (Eye contact, reading detection, posture, composure)
  const activeVisionVideoRef = interviewMode === "coding" ? miniVideoRef : videoRef;
  const {
    telemetry: visionTelemetry,
    alerts: visionAlerts,
    getFinalVisionReport
  } = useInterviewVision({
    videoRef: activeVisionVideoRef,
    isActive: isCameraWorking && isConnected && !isCompleted && !loading && !alreadyCompletedRecord,
    onGazeFrame: proctoring.addFrame,
    config: {
      enableReadingDetection: true,
      enablePostureAlerts: true
    }
  });

  // Keep camera stream bound cleanly whenever UI view mounts/toggles between standby, call, and coding IDE
  useEffect(() => {
    if (videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
    if (miniVideoRef.current && mediaStreamRef.current) {
      miniVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [hasCameraPermission, isCameraOn, interviewMode, status, loading, isCompleted, alreadyCompletedRecord]);

  // Prevent closing the tab while the interview is being saved or its video is uploading
  useEffect(() => {
    if (!isVideoSyncing && !isEvaluatingFinal) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Your interview is still being saved. Please wait a few seconds before closing.";
      return e.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isVideoSyncing, isEvaluatingFinal]);

  // Camera initialization + cleanup
  /** Turns the camera on. Returns false when there is no usable camera. */
  const startCamera = async (): Promise<boolean> => {
    if (mediaStreamRef.current) {
      const liveVideo = mediaStreamRef.current.getVideoTracks().find((t) => t.readyState === "live");
      if (liveVideo) {
        liveVideo.enabled = true;
        setIsCameraOn(true);
        setHasCameraPermission(true);
        return true;
      }
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: true
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } catch {
          // Video-only fallback if mic capture is locked by SpeechRecognition / OS Bluetooth
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }
      mediaStreamRef.current = stream;
      // Unplugging the camera or blocking it in the browser ends the track.
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setHasCameraPermission(false);
        // Close this recording; a new one starts when the camera is back.
        if (videoRecorderRef.current?.state === "recording") videoRecorderRef.current.stop();
      });
      setHasCameraPermission(true);
      setIsCameraOn(true);
      if (videoRef.current) videoRef.current.srcObject = stream;
      if (miniVideoRef.current) miniVideoRef.current.srcObject = stream;
      return true;
    } catch (err) {
      console.warn("[CollegeAssessment] Camera permission denied or unavailable:", err);
      setHasCameraPermission(false);
      return false;
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setHasCameraPermission(false);
  };

  const toggleCamera = () => {
    if (mediaStreamRef.current) {
      const videoTrack = mediaStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOn(videoTrack.enabled);
      }
    } else {
      setIsCameraOn((prev) => !prev);
    }
  };

  const startVideoRecording = () => {
    if (!mediaStreamRef.current) return;
    if (videoRecorderRef.current && videoRecorderRef.current.state === "recording") return;
    try {
      const mimeType =
        typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"
          ? MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
            ? "video/webm;codecs=vp9,opus"
            : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
              ? "video/webm;codecs=vp8,opus"
              : MediaRecorder.isTypeSupported("video/webm")
                ? "video/webm"
                : MediaRecorder.isTypeSupported("video/mp4")
                  ? "video/mp4"
                  : ""
          : "";

      let recorder: MediaRecorder;
      try {
        const opts: MediaRecorderOptions = {
          videoBitsPerSecond: 180000,
          audioBitsPerSecond: 32000,
        };
        if (mimeType) opts.mimeType = mimeType;
        recorder = new MediaRecorder(mediaStreamRef.current, opts);
      } catch {
        recorder = mimeType
          ? new MediaRecorder(mediaStreamRef.current, { mimeType })
          : new MediaRecorder(mediaStreamRef.current);
      }

      // The camera was reconnected: keep the earlier part, since only one video can be saved.
      if (videoChunksRef.current.length > 0) earlierRecordingsRef.current.push(new Blob(videoChunksRef.current, { type: videoChunksRef.current[0].type || "video/webm" }));
      const chunks: Blob[] = [];
      videoChunksRef.current = chunks;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.start(1000);
      videoRecorderRef.current = recorder;
      setIsRecordingVideo(true);
    } catch (e) {
      console.warn("[CollegeAssessment] Video recorder failed to start:", e);
    }
  };

  const stopVideoRecordingAsync = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = videoRecorderRef.current;
      if (!recorder || recorder.state === "inactive") {
        setIsRecordingVideo(false);
        if (videoChunksRef.current.length > 0) {
          resolve(new Blob(videoChunksRef.current, { type: recorder?.mimeType || "video/webm" }));
        } else {
          resolve(null);
        }
        return;
      }

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        setIsRecordingVideo(false);
        resolve(
          videoChunksRef.current.length > 0
            ? new Blob(videoChunksRef.current, { type: recorder.mimeType || "video/webm" })
            : null
        );
      };
      recorder.addEventListener("stop", finish, { once: true });
      try { recorder.requestData(); } catch { }
      try { recorder.stop(); } catch { finish(); }
      setTimeout(finish, 1500);
    });
  };

  const uploadCandidateVideoToSupabase = async (
    videoBlob: Blob | null,
    sessionId: string,
    userId?: string | null,
    fallbackFolder?: string
  ): Promise<string | null> => {
    if (!videoBlob || videoBlob.size === 0) return null;
    try {
      let authUid = userId || null;
      if (!authUid) {
        const { data: sessionData } = await supabase.auth.getSession();
        authUid = sessionData?.session?.user?.id || null;
      }
      const folder = authUid || fallbackFolder || "candidates";
      const fileExt = videoBlob.type.includes("mp4") ? "mp4" : "webm";
      const cleanMime = fileExt === "mp4" ? "video/mp4" : "video/webm";
      const filePath = `${folder}/interview-${sessionId}.${fileExt}`;

      let lastError: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, attempt * 1500));
        }
        const { error: uploadError } = await supabase.storage
          .from("video-interviews")
          .upload(filePath, videoBlob, { contentType: cleanMime, upsert: true });

        if (!uploadError) {
          const { data: urlData } = supabase.storage.from("video-interviews").getPublicUrl(filePath);
          return urlData?.publicUrl || null;
        }
        lastError = uploadError;
      }

      console.warn("[CollegeAssessment] Video upload failed after retries:", lastError);
      return null;
    } catch (err) {
      console.warn("[CollegeAssessment] Video upload exception:", err);
      return null;
    }
  };

  // Initial load: auth user, profile context, drive data, single-attempt lock, camera
  useEffect(() => {
    void loadAssessmentData();
    void startCamera();
    return () => {
      stopCamera();
      disconnect();
    };
  }, [driveId]);

  const loadAssessmentData = async () => {
    setLoading(true);
    setDriveLoadError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      let resolvedUser = user;
      if (!resolvedUser) {
        const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        resolvedUser = session?.user || null;
      }

      if (!resolvedUser?.email) {
        const intended = window.location.pathname + window.location.search;
        savePendingAuthRedirect(intended, intended.startsWith("/college/assessment"));
        navigate(`/auth?redirect=${encodeURIComponent(intended)}`, { replace: true });
        return;
      }

      // Successfully reached the intended assessment link while authenticated; clear any pending redirect marker
      clearPendingAuthRedirect();

      setCurrentUser(resolvedUser);
      const email = resolvedUser.email.toLowerCase().trim();
      setStudentEmail(email);

      let displayName =
        resolvedUser.user_metadata?.full_name ||
        email.split("@")[0].replace(/[._]/g, " ");

      try {
        const profileCtx = await loadUserProfileContext();
        if (profileCtx) {
          if (profileCtx.fullName) displayName = profileCtx.fullName;
          if (profileCtx.context) setResumeContextText(profileCtx.context);
        }
      } catch { }
      setStudentName(displayName);

      // A resume already on their profile is used without asking again.
      void (async () => {
        try {
          const { data } = await supabase.from("profiles").select("resume_url").eq("id", resolvedUser.id).maybeSingle();
          const url = (data as { resume_url?: string } | null)?.resume_url;
          if (!url) return;
          const file = await (await fetch(url)).blob();
          const text = (await extractResumeText(new File([file], "resume.pdf", { type: "application/pdf" }))).trim();
          if (resumeTextRef.current) return; // one they just added wins
          resumeTextRef.current = text;
          setResumeText(text);
        } catch (err) {
          console.warn("Could not read the profile resume:", err);
        }
      })();

      if (!driveId) {
        setDriveLoadError("Invalid or incomplete interview link (missing drive ID). Please open the exact assessment URL shared with you.");
        return;
      }

      // Resolve drive strictly from Supabase first so cross-device shared links always work
      const resolveDrive = async (): Promise<CollegeScheduledDrive | undefined> => {
        try {
          return await collegeService.getDriveByIdAsync(driveId);
        } catch (err) {
          console.warn("[CollegeAssessment] Drive lookup failed:", err);
          return undefined;
        }
      };

      let targetDrive = await resolveDrive();
      if (!targetDrive) {
        // Retry once cleanly in case Supabase replication / newly created drive write was still settling
        await new Promise((r) => setTimeout(r, 700));
        targetDrive = await resolveDrive();
      }

      // Expiry check: past deadlineDate -> block entry (link expired). Today == deadline is allowed (full day).
      const deadlineDateOnly = (targetDrive?.deadlineDate || "").split("T")[0];

      if (targetDrive && isDriveExpired(targetDrive.deadlineDate)) {
        setDriveLoadError(
          `This interview link has expired. The deadline for "${targetDrive.title || "this drive"}" was ${deadlineDateOnly}. Please contact your placement team if you need a new link.`
        );
      } else if (targetDrive) {
        setDrive(targetDrive);
        setTimeLeftSeconds((targetDrive.durationMinutes || 30) * 60);

        const completed = await collegeService.hasCandidateCompletedDriveAsync(targetDrive.id, email);
        if (completed) {
          setAlreadyCompletedRecord(completed);
        }
      } else {
        toast.error("Could not load this assessment drive. Stay on this page and click Retry.");
        setDriveLoadError(
          `Unable to load assessment drive "${driveId}". Please verify the link or retry below.`
        );
      }
    } catch (e) {
      console.error("[CollegeAssessment] Failed to load drive:", e);
      toast.error("Error loading assessment session. Please retry.");
      setDriveLoadError("A network or server error occurred while loading your interview. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  // Start the video recorder when the call connects and leave full screen when it ends (re-tries if camera stream mounts slightly later)
  useEffect(() => {
    if (isConnected) {
      if (!sessionStartTimeRef.current) {
        sessionStartTimeRef.current = Date.now();
      }
      if (hasCameraPermission && mediaStreamRef.current) {
        startVideoRecording();
      }
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => { });
      }
    }
  }, [isConnected, hasCameraPermission]);

  // Timer countdown while connected
  useEffect(() => {
    if (!isConnected || isCompleted || !drive || alreadyCompletedRecord) return;
    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          toast.warning("Assessment time expired. Finalizing submission...");
          if (triggerEndRef.current) triggerEndRef.current(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isConnected, isCompleted, drive?.id, alreadyCompletedRecord]);

  // Monitor AI messages for [START_CODING], [END_CODING], [DETAILED_FEEDBACK], and [INTERVIEW_COMPLETE]
  useEffect(() => {
    if (logs.length === 0) return;
    const lastMsg = logs[logs.length - 1];
    if (lastMsg.role !== "assistant") return;

    const isCodingTrigger =
      !isOpenSequentialTrack && !isBusinessTrack && (
        lastMsg.text.includes("[START_CODING]") ||
        lastMsg.text.includes("[Coding Challenge") ||
        lastMsg.text.includes("[Coding Question")
      );

    if (isCodingTrigger && interviewMode !== "coding") {
      setInterviewMode("coding");
      const cleanProblem = stripControlTags(lastMsg.text);
      setProblemStatement(cleanProblem || "Write and test your solution in the Code Workspace.");
      toast.info("Coding phase unlocked! Explain your approach, write code, and submit for discussion.");
    }

    if (lastMsg.text.includes("[END_CODING]") && interviewMode !== "voice") {
      setInterviewMode("voice");
      toast.success("Coding phase completed. Returning to 1-on-1 voice dialogue.");
    }

    if (lastMsg.text.includes("[DETAILED_FEEDBACK]")) {
      const parts = lastMsg.text.split("[DETAILED_FEEDBACK]");
      if (parts[1]?.trim()) {
        setInterviewerNote(parts[1].trim());
      }
    }

    if (
      lastMsg.text.includes("[INTERVIEW_COMPLETE]") ||
      lastMsg.text.includes("[VERDICT:PASS]") ||
      lastMsg.text.includes("[VERDICT:FAIL]")
    ) {
      setIsAllQuestionsDone(true);
      if (!hasNotifiedCompletionRef.current) {
        hasNotifiedCompletionRef.current = true;
        toast.success(
          "All interview topics covered! Click the red 'End Interview' button below to submit your assessment.",
          { duration: 12000 }
        );
      }
    }
  }, [logs, interviewMode, isOpenSequentialTrack, isBusinessTrack]);

  // While coding, people think aloud and go quiet, so answers are sent with the button instead.
  useEffect(() => {
    setManualSubmitMode(interviewMode === "coding");
  }, [interviewMode, setManualSubmitMode]);

  // Enter key shortcut to submit spoken speech (identical to Pro Studio)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey && isConnected && interviewMode === "voice") {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
        e.preventDefault();
        submitCurrentSpeech();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isConnected, interviewMode, submitCurrentSpeech]);

  const buildPlannedQuestions = (): CollegeCustomQuestion[] => {
    if (!drive) return [];
    if (isAmbassadorRole) {
      const custom = (drive.customQuestions || []).filter(
        (q) => q.type !== "coding" && q.question?.trim()
      );
      if (custom.length > 0) return custom;
      return DEFAULT_AMBASSADOR_QUESTIONS.map((question, idx) => ({
        id: `amb-default-${idx + 1}`,
        question,
        type: "behavioral",
        difficulty: "Medium",
      }));
    }

    if (isRoleHiringDrive) {
      const roleLabel = drive.targetRole || roleParam || "this role";
      const custom = (drive.customQuestions || []).filter((q) => q.question?.trim());
      if (custom.length > 0) return custom;
      return [
        `First, introduce yourself briefly and tell me what draws you to the ${roleLabel} role at ${drive.collegeName}.`,
        `Walk me through your core hands-on skills relevant to ${roleLabel} and how you apply them in real work.`,
        `Tell me about a real project or task you owned from start to finish — what problem did you solve and how did you iterate after feedback?`,
        `How do you document your decisions, collaborate with teammates, and stay consistent with weekly deadlines?`
      ].map((question, idx) => ({
        id: `role-default-${idx + 1}`,
        question,
        type: "behavioral",
        difficulty: "Medium",
      }));
    }

    const sampled = collegeService.sampleQuestionsForCandidate(drive, studentEmail);
    if (drive.customQuestions && drive.customQuestions.length > 0 && sampled.length > 0) {
      return sampled;
    }
    const introQ: CollegeCustomQuestion = {
      id: "mandatory-intro-q1",
      question: "Please introduce yourself, your academic background, core technical skills, and key projects you have built.",
      type: "behavioral",
      difficulty: "Easy",
    };
    return [introQ, ...sampled];
  };

  const handleStartCollegeInterview = async () => {
    if (!drive) return;
    // Browsers only allow this right after the click, so it cannot wait for the checks below.
    const entering = enterFullscreen();
    const leaveFullscreen = async () => {
      await entering;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
    };
    if (!(await startCamera())) {
      void leaveFullscreen();
      toast.error("A working camera is required for this interview. Connect it and allow access in your browser, then start again.", { duration: 10000 });
      return;
    }
    const completed = await collegeService.hasCandidateCompletedDriveAsync(drive.id, studentEmail);
    if (completed) {
      void leaveFullscreen();
      setAlreadyCompletedRecord(completed);
      toast.error("You have already completed this assessment. Re-attempts are not allowed.");
      return;
    }
    if (!(await isInterviewerAvailable())) {
      void leaveFullscreen();
      toast.error(INTERVIEWER_UNAVAILABLE, { duration: 10000 });
      return;
    }

    submittedCodeRef.current = "";
    isEndingRef.current = false;
    setIsAllQuestionsDone(false);
    hasNotifiedCompletionRef.current = false;
    resetCounter();
    startTracking();

    sessionStartTimeRef.current = Date.now();

    if (isBusinessTrack) {
      const totalSeconds = (drive.durationMinutes || 20) * 60;
      setTimeLeftSeconds(totalSeconds);
      businessBrainRef.current = new BusinessThinkingBrain(drive.id, studentName, () => totalSeconds - timeLeftRef.current, () => resumeTextRef.current);
      toast.info("Just talk naturally. The interviewer replies when you stop. Need a moment? Say \"let me think\".", { duration: 9000 });
      await connect({
        // The unique start keeps an earlier, unfinished attempt from being mixed into this one.
        systemPrompt: `${crypto.randomUUID()} business thinking interview`,
        initialGreeting: `Hi ${studentName}, welcome to your interview with ${drive.collegeName}. We have about ${drive.durationMinutes || 20} minutes. There are no right or wrong answers today. I want to hear how you think, so think out loud and take your time. To start, could you tell me a little about yourself?`,
      });
      return;
    }

    const planned = buildPlannedQuestions();
    const roleLabel = drive.targetRole || roleParam || "Placement Role";

    if (isAmbassadorRole) {
      const orderedQuestions = planned.map((q) => q.question.trim());
      const greeting = `Hi ${studentName}, thanks for joining the Campus Ambassador interview for ${drive.collegeName}! I'm excited to chat with you today. To kick things off — ${orderedQuestions[0]}`;
      const prompt = `You are a warm, sharp Campus Growth & Student Ambassador Lead conducting a realistic 1-on-1 voice interview (NOT a robotic Q&A survey) for ${studentName} at ${drive.collegeName}.
[TARGET_QUESTIONS:${orderedQuestions.length}]
[DURATION_MINUTES:${drive.durationMinutes || 30}]

ORDERED QUESTION PLAN (Follow STRICTLY in exact sequence #1 -> #2 -> #3..., Question #1 was just asked in the greeting):
${orderedQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

HOW TO INTERVIEW LIKE A REAL HUMAN (EXACT PRO CONVERSATIONAL STYLE):
1. CONVERSATIONAL & REACTIVE: Always react naturally in a few words to what the candidate just shared (acknowledge specific details, show curiosity, never use robotic lines like "Thank you. Next question:").
2. DEEP PROBING LIKE PRO: If their answer to the current question is vague, brief, OR brings up an idea worth elaborating, ask ONE crisp follow-up digging deeper into THAT SAME answer BEFORE advancing to the next numbered question.
3. TRYVOKE / VOKE CHECK: Only if Question #1 asks about Voke/Tryvoke and they don't know it, explain casually in 1 natural sentence and continue naturally.
4. STRICT WHITELIST & ORDER: Cover ONLY the exact ${orderedQuestions.length} numbered topics above in sequence. NEVER ask coding, DSA, or engineering questions.
5. SPOKEN LENGTH: 1-3 natural short sentences (max ~45 words) ending with ONE clear question.
6. COMPLETION: Only after ALL ${orderedQuestions.length} topics are covered, thank them warmly, tell them to click the red "End Interview" button on screen to submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' at the very end.`;

      await connect({ systemPrompt: prompt, initialGreeting: greeting });
      return;
    }

    if (isRoleHiringDrive) {
      const orderedQuestions = planned.map((q) => q.question.trim());
      const greeting = `Hi ${studentName}, thanks for joining the ${roleLabel} interview for ${drive.collegeName}! I'm excited to chat with you today. To kick things off — ${orderedQuestions[0]}`;
      const prompt = `You are a warm, sharp Lead Interviewer conducting a realistic 1-on-1 voice interview (NOT a robotic survey) for ${studentName} applying for ${roleLabel} at ${drive.collegeName}.
[INTERVIEW_TRACK:ROLE_HIRING]
[TARGET_ROLE:${roleLabel}]
[TARGET_QUESTIONS:${orderedQuestions.length}]
[DURATION_MINUTES:${drive.durationMinutes || 30}]
${drive.instructions ? `ROLE BRIEF & FOCUS: ${drive.instructions}\n` : ""}
ORDERED QUESTION PLAN (Follow STRICTLY in exact sequence #1 -> #2 -> #3..., Question #1 was just asked in the greeting):
${orderedQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

HOW TO INTERVIEW LIKE A REAL HUMAN (EXACT PRO CONVERSATIONAL STYLE):
1. CONVERSATIONAL & REACTIVE: React naturally in a few words to what the candidate actually shared before moving forward. Avoid robotic lines like "Thank you. Next question:".
2. PROBE FOR REAL HANDS-ON DEPTH: If their answer is brief, buzzword-heavy, or mentions a concrete project/outcome worth exploring, ask ONE crisp follow-up digging deeper into THAT exact point BEFORE moving to the next numbered question.
3. STRICT WHITELIST & ROLE FOCUS (NO CODE EDITOR): Stay strictly focused on ${roleLabel} and the configured questions above. NEVER trigger coding puzzles or Campus Ambassador promotion questions.
4. SPOKEN LENGTH: 1-3 short natural sentences (max ~45 words) ending with ONE question.
5. COMPLETION: Only after ALL ${orderedQuestions.length} topics are covered, thank them warmly, tell them to click the red "End Interview" button on screen to submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' at the very end.`;

      await connect({ systemPrompt: prompt, initialGreeting: greeting });
      return;
    }

    // College Technical & Placement Track (Full Conversational Pro Voice + Adaptive Follow-ups + Coding Studio)
    const techPlanLines = planned.map((q) =>
      q.type === "coding" ? `[CODING_ROUND] ${q.question.trim()}` : q.question.trim()
    );
    const greeting = `Welcome ${studentName} to your ${drive.collegeName} placement interview for ${roleLabel}! I'm glad you're here today. ${techPlanLines[0]}`;
    const techPrompt = `You are an expert Senior Engineer at ${drive.collegeName} conducting a realistic 1-on-1 Pro voice placement interview for ${studentName} applying for ${roleLabel}.
[INTERVIEW_TRACK:COLLEGE_TECHNICAL]
[TARGET_ROLE:${roleLabel}]
[TARGET_QUESTIONS:${techPlanLines.length}]
[DURATION_MINUTES:${drive.durationMinutes || 30}]
${drive.instructions ? `DRIVE INSTRUCTIONS: ${drive.instructions}\n` : ""}
${resumeContextText ? `CANDIDATE PROFILE/RESUME CONTEXT:\n${resumeContextText}\n` : ""}
ORDERED QUESTION PLAN (Follow in sequence #1 -> #2 -> #3..., Question #1 was just asked in the greeting):
${techPlanLines.map((q, i) => `${i + 1}. ${q}`).join("\n")}

HOW TO INTERVIEW LIKE THE PRO MODULE:
1. CONVERSATIONAL & REACTIVE: Always react naturally in 1 short sentence to what the candidate actually explained or built before asking your next question. Never use robotic lines like "Thank you. Next question:".
2. DEEP FOLLOW-UP PROBING: If their explanation is brief, surface-level, OR mentions an interesting architectural choice, database, API, or project, ask ONE sharp follow-up digging deeper ("under the hood", trade-offs, edge cases) BEFORE advancing to the next numbered question.
3. CODING QUESTIONS: Only when you reach a topic prefixed with [CODING_ROUND], output "[START_CODING]" and present the coding problem clearly so the Live Code Workspace opens automatically. Do NOT open coding early during theoretical topics.
4. SPOKEN LENGTH: 1-3 concise natural sentences (under ~45 words) ending with ONE clear question.
5. COMPLETION: After ALL ${techPlanLines.length} planned questions (and follow-ups/coding discussion) are covered, thank them warmly, instruct them to click the red "End Interview" button on screen to submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]'.`;

    await connect({ systemPrompt: techPrompt, initialGreeting: greeting });
  };

  const handleRunCode = async () => {
    setIsRunningCode(true);
    setCodeOutput("Executing code...\n");
    try {
      const res = await executeCode(
        code,
        codeLanguage,
        (log) => setCodeOutput((prev) => (prev === "Executing code...\n" ? log : prev + log)),
        () => { },
        ""
      );
      if (res?.error) {
        setCodeOutput((prev) => `${prev}\nError: ${res.error}`.trim());
      } else if (res?.logs?.length) {
        setCodeOutput(res.logs.join("\n"));
      }
    } catch (err: any) {
      setCodeOutput(`Execution Error: ${err?.message || err}`);
    } finally {
      setIsRunningCode(false);
    }
  };

  const handleSubmitCode = async () => {
    if (!isConnected) return;
    setIsSubmittingCode(true);
    try {
      const prompt = `USER SUBMITTED CODE (${codeLanguage}):\n\`\`\`${codeLanguage}\n${code}\n\`\`\`\n\nOUTPUT:\n${codeOutput || "(No console output)"}\n\nINSTRUCTION: React concisely and ask a sharp follow-up question about their time/space complexity, data structure choice, or edge cases.`;
      submittedCodeRef.current = `(${codeLanguage})\n${code}\nOutput: ${codeOutput || "none"}`;
      await sendHiddenContext(prompt);
      toast.success("Code submitted for interviewer review!");
    } catch {
      toast.error("Failed to submit code to interviewer.");
    } finally {
      setIsSubmittingCode(false);
    }
  };

  /** Tries once more by itself, then waits for the student to press "Try again". */
  const waitBeforeRescoring = async (attempt: number) => {
    if (attempt % 2 === 1) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
    } else {
      await new Promise<void>((resolve) => setRetryScoring(() => resolve));
      setRetryScoring(null);
    }
  };

  /** Keeps trying until the interview is scored; a score is never guessed. */
  const scoreBusinessInterview = async () => {
    const messages = logs.map((l) => ({ role: l.role, content: l.text || "" }));
    for (let attempt = 1; ; attempt++) {
      const { data, error } = await supabase.functions
        .invoke("business-interview", { body: { action: "evaluate", driveId: drive?.id, messages } })
        .catch((err) => ({ data: null, error: err }));
      if (!error && typeof data?.overallScore === "number") {
        return data as {
          overallScore: number;
          dimensions: ThinkingScore[];
          communication: number | null;
          summary: string;
          strengths: string[];
          improvements: string[];
          answers: CandidateQuestionAnswer[];
        };
      }
      console.warn(`[CollegeAssessment] Scoring attempt ${attempt} failed:`, error);
      await waitBeforeRescoring(attempt);
    }
  };

  const handleEndAssessment = async (forceTerminate = false) => {
    if (isEndingRef.current || isEvaluatingFinal) return;
    if (!forceTerminate && logs.length === 0) {
      toast.error("No conversation recorded yet.");
      return;
    }

    const preCheckResponses = logs
      .filter((l) => l.role === "user")
      .map((l) => stripControlTags(l.text || ""))
      .filter(Boolean);

    if (!forceTerminate && preCheckResponses.length === 0) {
      const now = Date.now();
      if (now - earlyEndConfirmRef.current > 6000) {
        earlyEndConfirmRef.current = now;
        toast.warning("No spoken or typed answer detected yet! Answer first, or click 'End Interview' again within 6s to submit as empty.", { duration: 6000 });
        return;
      }
    }

    isEndingRef.current = true;
    const proctoringReport = proctoring.getReport();
    if (proctoringReport.endedByWarnings) setEndedReport(proctoringReport);
    stopTracking();
    disconnect();
    setIsEvaluatingFinal(true);
    setAiEvalError(null);
    setEvaluationStage("Stopping video stream & capturing non-verbal telemetry...");

    const lastRecording = await stopVideoRecordingAsync();
    // After a camera reconnect there are several parts; the longest is the most useful to a reviewer.
    const videoBlob = earlierRecordingsRef.current.reduce<Blob | null>(
      (longest, part) => (part.size > (longest?.size || 0) ? part : longest), lastRecording);
    const sessionId = crypto.randomUUID();

    // Start bounded video upload (90s) in parallel with AI evaluation; backfill late uploads with tab-close guard
    if (videoBlob && videoBlob.size > 0) {
      setIsVideoSyncing(true);
    }
    const rawVideoUploadPromise = uploadCandidateVideoToSupabase(
      videoBlob,
      sessionId,
      currentUser?.id,
      drive?.id || driveId || "candidates"
    );
    const videoUploadPromise = Promise.race([
      rawVideoUploadPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 90000))
    ]);

    const visionReport = getFinalVisionReport();
    if (visionReport) setSavedVisionReport(visionReport);

    const planned = isBusinessTrack ? [] : buildPlannedQuestions();
    const structuredAnswers = buildConversationAnswers(logs, planned);
    const userResponses = logs
      .filter((l) => l.role === "user")
      .map((l) => stripControlTags(l.text || ""))
      .filter(Boolean);

    const {
      totalResponses,
      dontKnowCount,
      substantiveCount,
      isSevereFailure,
      baselineScore,
    } = analyzeCandidateResponses(userResponses);

    const benchmark = drive?.passingScore || 75;
    let calculatedScore = baselineScore;

    let evalFeedback = isSevereFailure
      ? "The candidate did not provide sufficient substantive responses during the session."
      : "Candidate participated across the assessment topics with structured responses.";
    let evalMetrics = {
      technical_accuracy: calculatedScore,
      communication: isSevereFailure ? Math.min(35, calculatedScore + 5) : Math.min(92, calculatedScore + 5),
      problem_solving: calculatedScore,
    };
    let finalAnswers: CandidateQuestionAnswer[] = structuredAnswers.map((a) => ({
      ...a,
      score: calculatedScore,
      aiFeedback: "Evaluated from full conversational interview response.",
    }));

    let thinking: ThinkingScore[] | undefined;
    setEvaluationStage(isBusinessTrack ? "Reading through how you worked out each answer..." : "Running load-balanced AI verbal & competency evaluation...");

    if (isBusinessTrack && userResponses.length > 0) {
      const review = await scoreBusinessInterview();
      const find = (label: string) => review.dimensions.find((d) => d.label === label)?.score ?? review.overallScore;
      thinking = review.dimensions.map(({ label, score, note, quote }) => ({ label, score, note, quote }));
      calculatedScore = review.overallScore;
      evalMetrics = {
        technical_accuracy: find("Reasoning"),
        communication: review.communication ?? review.overallScore,
        problem_solving: Math.round((find("Structure") + find("Reasoning")) / 2),
      };
      evalFeedback = [
        review.summary,
        review.strengths.length ? `What went well: ${review.strengths.join(" ")}` : "",
        review.improvements.length ? `Work on next: ${review.improvements.join(" ")}` : "",
      ].filter(Boolean).join("\n\n");
      finalAnswers = review.answers;
      setThinkingScores(thinking);
    } else try {
      const formattedMessages = logs
        .map((l) => ({
          role: l.role,
          content: stripControlTags(l.text || "")
        }))
        .filter((m) => m.content.length > 0);
      if (submittedCodeRef.current) {
        formattedMessages.push({ role: "user", content: `Code I submitted:\n${submittedCodeRef.current}` });
      }

      // Call distributed load-balanced College Evaluator (5-key Groq Redis pool + Gemini failover)
      // AND evaluate-interview (multi-key Gemini + Groq pool) in parallel when responses exist
      if (userResponses.length > 0) {
        const runEvaluation = () => Promise.all([
          supabase.functions
            .invoke("college-interview-evaluator", {
              body: {
                answers: structuredAnswers.slice(0, 35).map((a) => ({
                  questionId: a.questionId,
                  question: a.question,
                  studentAnswer: a.studentAnswer,
                })),
                visionTelemetry: visionReport,
                driveInfo: {
                  targetRole: drive?.targetRole || roleParam || "Candidate",
                  collegeName: drive?.collegeName || "Partner College",
                  passingScore: benchmark,
                  driveTitle: drive?.title,
                },
              },
            })
            .catch(() => ({ data: null, error: true })),
          supabase.functions
            .invoke("evaluate-interview", {
              body: {
                messages: formattedMessages,
                interview_type: `College Assessment - ${drive?.targetRole || roleParam || "Candidate"}`,
                visionTelemetry: visionReport,
              },
            })
            .catch(() => ({ data: null, error: true })),
        ]);

        // A score is never guessed: if neither evaluator answers, the student can try again.
        let batchData: any = null;
        let proData: any = null;
        for (let attempt = 1; ; attempt++) {
          const [batchRes, proEvalRes] = await runEvaluation();
          batchData = !batchRes.error && typeof batchRes.data?.overallScore === "number" ? batchRes.data : null;
          proData = !proEvalRes.error && typeof proEvalRes.data?.score === "number" ? proEvalRes.data : null;
          if (batchData || proData) break;
          await waitBeforeRescoring(attempt);
        }

        if (batchData && typeof batchData.overallScore === "number") {
          calculatedScore = Math.round(batchData.overallScore);
          evalFeedback = String(batchData.overallFeedback || evalFeedback);
          if (batchData.metrics) {
            evalMetrics = {
              technical_accuracy: Number(batchData.metrics.technical_accuracy ?? calculatedScore),
              communication: Number(batchData.metrics.communication ?? calculatedScore),
              problem_solving: Number(batchData.metrics.problem_solving ?? calculatedScore),
            };
          }
          if (Array.isArray(batchData.perAnswerScores)) {
            const scoreMap = new Map<string, { score: number; aiFeedback: string }>();
            for (const ps of batchData.perAnswerScores) {
              scoreMap.set(String(ps.questionId), {
                score: Math.min(100, Math.max(0, Number(ps.score) || calculatedScore)),
                aiFeedback: String(ps.aiFeedback || ""),
              });
            }
            finalAnswers = structuredAnswers.map((a) => {
              const matched = scoreMap.get(a.questionId);
              return matched
                ? { ...a, score: matched.score, aiFeedback: matched.aiFeedback }
                : { ...a, score: calculatedScore, aiFeedback: "Scored based on overall performance." };
            });
          }
        }

        if (proData && typeof proData.score === "number") {
          // Blend or use 6Q conversational rubric when available
          const proScore = Math.round(proData.score);
          calculatedScore = batchData && typeof batchData.overallScore === "number"
            ? Math.round((calculatedScore + proScore) / 2)
            : proScore;
          if (proData.feedback && (!batchData?.overallFeedback || proData.feedback.length > batchData.overallFeedback.length)) {
            evalFeedback = proData.feedback;
          }
          if (proData.metrics) {
            evalMetrics = {
              technical_accuracy: Number(proData.metrics.technical_accuracy ?? evalMetrics.technical_accuracy),
              communication: Number(proData.metrics.communication ?? evalMetrics.communication),
              problem_solving: Number(proData.metrics.problem_solving ?? evalMetrics.problem_solving),
            };
          }
        }

      }
    } catch (evalErr) {
      console.warn("[CollegeAssessment] Remote evaluation note:", evalErr);
      setAiEvalError("AI evaluation delayed — preliminary competency scores applied.");
    }

    const { score: finalCalculatedScore, passed } = finalizeAssessmentScore({
      rawScore: calculatedScore,
      // Admitting uncertainty is fine in a thinking interview; only silence counts as no attempt.
      isSevereFailure: isBusinessTrack ? userResponses.length === 0 : isSevereFailure,
      benchmark,
    });
    calculatedScore = finalCalculatedScore;

    setFinalScore(calculatedScore);
    setFinalFeedbackText(evalFeedback);
    setFinalMetrics(evalMetrics);
    setEvaluatedAnswers(finalAnswers);

    setEvaluationStage("Uploading recorded video & saving transcript to Placement Portal...");
    const uploadedVideoUrl = await videoUploadPromise;

    const serializedTranscript: InterviewTranscriptEntry[] = logs.map((log, idx) => ({
      id: log.id || `college-turn-${idx}`,
      role: (log.role === "user" ? "user" : "assistant") as "user" | "assistant",
      text: String(log.text || "").replace(/\[TOPIC:[^\]]*\]\s*/gi, ""),
      timestamp: log.timestamp instanceof Date
        ? log.timestamp.toISOString()
        : (log.timestamp ? String(log.timestamp) : new Date().toISOString()),
    }));

    const durationMins = Math.max(1, Math.round((Date.now() - sessionStartTimeRef.current) / 60000));
    const effectiveDriveId = drive?.id || driveId;

    if (effectiveDriveId) {
      const resultPayload = {
        driveId: effectiveDriveId,
        driveSnapshot: drive || undefined,
        studentEmail,
        studentName,
        score: calculatedScore,
        isPassed: passed,
        selectionVerdict: (passed ? "SELECTED" : "NOT_SELECTED") as "SELECTED" | "NOT_SELECTED",
        durationMinutes: durationMins,
        feedback: evalFeedback,
        answers: finalAnswers,
        transcript: serializedTranscript,
        detailedScores: {
          confidence: visionReport?.overallNonVerbalScore,
          communication: evalMetrics.communication,
          problemSolving: evalMetrics.problem_solving,
          ...(thinking ? { thinking } : {}),
        },
        visionReport: visionReport || undefined,
        antiCheatViolations: proctoringReport.warnings,
        proctoring: proctoringReport,
        videoUrl: uploadedVideoUrl || undefined,
      };

      let syncRes = await collegeService.recordStudentDriveResultAsync(resultPayload);
      while (!syncRes.synced && proctoringReport.endedByWarnings) {
        // Nobody can review an interview that was never saved, so wait for the student to try again.
        await new Promise<void>((resolve) => setRetryScoring(() => resolve));
        setRetryScoring(null);
        syncRes = await collegeService.recordStudentDriveResultAsync(resultPayload);
      }
      if (syncRes.synced) proctoring.clearSaved();
      if (!syncRes.synced) {
        toast.error("Your interview could not be saved to the Placement Portal. A copy is on this device; please tell your placement team.", { duration: 15000 });
      }

      if (uploadedVideoUrl) {
        setIsVideoSyncing(false);
      } else if (videoBlob && videoBlob.size > 0) {
        // Continue awaiting upload in background and backfill videoUrl once finished
        rawVideoUploadPromise
          .then(async (lateUrl) => {
            if (lateUrl) {
              await collegeService.recordStudentDriveResultAsync({
                ...resultPayload,
                videoUrl: lateUrl,
              });
              toast.success("Recorded video finished uploading to Placement Portal!");
            }
          })
          .catch(() => { })
          .finally(() => {
            setIsVideoSyncing(false);
          });
      } else {
        setIsVideoSyncing(false);
      }
    } else {
      setIsVideoSyncing(false);
    }

    stopCamera();
    setIsEvaluatingFinal(false);
    setIsCompleted(true);
    if (proctoringReport.endedByWarnings) return;
    setShowMandatoryFeedback(true);
    toast.success("Interview completed! Please fill out the quick feedback form to finalize.");
  };

  triggerEndRef.current = (force = false) => {
    void handleEndAssessment(force);
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 text-foreground">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground font-medium">
          Initializing College Voice, Vision & Proctoring Studio...
        </p>
      </div>
    );
  }

  if (driveLoadError || !drive) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 text-foreground">
        <Card className="max-w-lg w-full border-border bg-card shadow-2xl rounded-3xl">
          <CardContent className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-500">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground">Unable to Load Interview Drive</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {driveLoadError || "Assessment session data is unavailable. Please retry loading this interview."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                onClick={() => void loadAssessmentData()}
                className="flex-1 rounded-xl h-11 font-semibold"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Retry Loading Interview
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate("/dashboard")}
                className="sm:w-auto rounded-xl h-11 font-semibold"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (alreadyCompletedRecord) {
    const review = alreadyCompletedRecord.proctoring?.review;
    const wasStopped = review === "pending" || review === "disqualified";
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 text-foreground">
        <Card className="max-w-lg w-full border-border bg-card shadow-2xl rounded-3xl">
          <CardContent className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-500">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 text-xs px-3 py-1">
                Single Attempt Only
              </Badge>
              <h2 className="text-2xl font-bold text-foreground">{review === "pending" ? "Your Interview Is Under Review" : review === "disqualified" ? "You Were Disqualified" : "Assessment Already Submitted"}</h2>
              {wasStopped && (
                <p className="text-sm leading-relaxed">
                  {review === "pending"
                    ? `It ended after ${MAX_WARNINGS} proctoring warnings. We are reviewing what happened. Nothing is final yet.`
                    : "Your interview was reviewed after 3 proctoring warnings. Please contact your placement team if you have questions."}
                </p>
              )}
              <p className="text-sm text-muted-foreground leading-relaxed">
                You have already completed{" "}
                <span className="font-semibold text-foreground">{drive?.title || "this assessment"}</span>
                {alreadyCompletedRecord.studentEmail ? ` (${alreadyCompletedRecord.studentEmail})` : ""}.
                Re-attempts from the same assessment link are not allowed.
              </p>
            </div>
            {!wasStopped && !isOpenSequentialTrack && typeof alreadyCompletedRecord.score === "number" && (
              <div className="bg-muted/50 border border-border rounded-2xl p-4 flex items-center justify-around text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Recorded Score</div>
                  <div className="text-xl font-bold text-foreground">{alreadyCompletedRecord.score}%</div>
                </div>
                <div className="h-8 w-px bg-border" />
                <div>
                  <div className="text-xs text-muted-foreground">Status</div>
                  <div className="text-sm font-bold text-emerald-500">Submitted</div>
                </div>
              </div>
            )}
            <Button onClick={() => navigate("/dashboard")} className="w-full rounded-xl h-11 font-semibold">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Return to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-primary/20">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-xl border-b border-border/80 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/images/voke_logo.png" alt="Voke" className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-foreground tracking-tight truncate">
              {drive?.collegeName || "Campus Assessment"}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isConnected && (
            <div
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${
                proctoring.warnings > 0
                  ? "bg-rose-500/15 border-rose-500/40 text-rose-500"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              }`}
              title="At 3 warnings the interview ends"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{proctoring.isDisabled ? "Proctoring off (developer switch)" : `Warnings: ${proctoring.warnings}/${MAX_WARNINGS}`}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted/60 border border-border text-xs font-mono font-bold text-foreground">
            <Clock className="w-3.5 h-3.5 text-primary" />
            <span>{formatTimer(timeLeftSeconds)}</span>
          </div>

          <ThemeToggle />

          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (showMandatoryFeedback && !hasCompletedFeedback) {
                toast.error("Please complete the compulsory interview feedback before exiting.");
                return;
              }
              navigate("/dashboard");
            }}
            className="text-xs text-muted-foreground hover:text-foreground h-8 px-2.5"
          >
            Exit
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 flex flex-col">
        {isEvaluatingFinal ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] space-y-6 text-center">
            <div className="w-20 h-20 rounded-3xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground">Analyzing & Saving Your Interview</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                {retryScoring
                  ? "Your interview could not be scored just now. Your answers are safe on this page, so please keep it open and try again."
                  : evaluationStage || "Evaluating conversation transcript, non-verbal eye contact & uploading video..."}
              </p>
              {retryScoring && (
                <Button onClick={retryScoring} className="mt-3 rounded-xl">
                  <RefreshCw className="w-4 h-4 mr-2" /> Try again
                </Button>
              )}
            </div>
          </div>
        ) : isCompleted ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-6xl mx-auto py-6 pb-40"
          >
            <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
              {/* Left column: score + transcript */}
              <div className="lg:col-span-1 space-y-6">
                <ScoreCard
                  score={finalScore}
                  title={isOpenSequentialTrack ? "Interview Submitted" : "Interview Score"}
                  showScore={!isOpenSequentialTrack}
                  syncing={isVideoSyncing}
                />

                <Card className="bg-card dark:bg-card/30 backdrop-blur-xl border-border dark:border-border/50 shadow-sm overflow-hidden flex flex-col max-h-[500px]">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-sky-700 dark:text-sky-500" />
                      Transcript
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
                    {logs.length > 0 ? (
                      logs.map((log, idx) => (
                        <div key={idx} className={`flex ${log.role === "user" ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${
                              log.role === "user"
                                ? "bg-primary/10 text-foreground dark:bg-primary/20 rounded-tr-sm"
                                : "bg-muted text-foreground dark:bg-muted/50 dark:text-muted-foreground rounded-tl-sm"
                            }`}
                          >
                            {log.text}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-muted-foreground text-center italic text-sm">No transcript available.</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right column: detailed analysis */}
              <div className="lg:col-span-2 space-y-6">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {isOpenSequentialTrack
                    ? `Your full conversation, recorded video, and non-verbal analytics have been synced to ${drive?.collegeName || "the Recruitment Portal"} for review.`
                    : `Your score, full transcript, video recording, and non-verbal scorecard have been saved to ${drive?.collegeName || "the Placement Portal"}.`}
                </p>

                {!isOpenSequentialTrack && finalMetrics && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <MetricCard label="Communication" value={finalMetrics.communication} kind="communication" />
                    <MetricCard label="Problem Solving" value={finalMetrics.problem_solving} kind="problem" />
                  </div>
                )}

                {aiEvalError && (
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-300 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{aiEvalError}</span>
                  </div>
                )}

                <ThinkingProfile scores={thinkingScores} />

                {savedVisionReport && <NonVerbalScorecard report={savedVisionReport} />}

                {!isOpenSequentialTrack && (
                  <Card className="bg-card dark:bg-blue-500/5 border-blue-600/40 dark:border-blue-500/20">
                    <CardHeader>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Award className="w-5 h-5 text-blue-700 dark:text-blue-500" />
                        {isBusinessTrack ? `Your Answers (${evaluatedAnswers.length} topics)` : `Key Feedback (${evaluatedAnswers.length} exchanges)`}
                      </CardTitle>
                      {finalFeedbackText && (
                        <CardDescription className="text-sm whitespace-pre-line leading-relaxed">{finalFeedbackText}</CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {evaluatedAnswers.map((item, idx) => (
                        <div key={idx} className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h4 className="text-sm font-semibold text-foreground leading-snug">
                              <span className="text-primary mr-1.5">{idx + 1}.</span>
                              {item.question}
                            </h4>
                            <span className="text-sm font-bold font-mono tabular-nums shrink-0">{item.score}%</span>
                          </div>
                          <Progress value={item.score} className="h-1.5 bg-muted" />
                          <p className="border-l-2 border-border pl-3 text-sm italic text-muted-foreground leading-relaxed">
                            {item.studentAnswer || "No answer recorded"}
                          </p>
                          {item.aiFeedback && (
                            <p className="text-sm text-foreground/80 dark:text-muted-foreground leading-relaxed">{item.aiFeedback}</p>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                <div className="flex justify-center pt-2">
                  <Button
                    onClick={() => {
                      if (showMandatoryFeedback && !hasCompletedFeedback) {
                        toast.error("Please complete the compulsory interview feedback before exiting.");
                        return;
                      }
                      navigate("/dashboard");
                    }}
                    className="font-semibold text-xs h-10 px-6 rounded-xl"
                  >
                    <ArrowLeft className="w-4 h-4 mr-1.5" /> Return to Dashboard
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : interviewMode === "voice" ? (
          /* --- 1-ON-1 CONVERSATIONAL PRO VOICE & VISION STUDIO --- */
          <div className="flex-1 flex flex-col gap-4">
            {/* 1-on-1 Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch mb-2 sm:mb-5 md:h-[56vh] md:min-h-[340px] md:max-h-[540px]">
              {/* Tile 1: AI Interviewer */}
              <div className="relative bg-card/90 border border-border/80 rounded-3xl overflow-hidden shadow-xl flex flex-col items-center justify-end min-h-[320px] p-6">
                <div className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-background/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-border/80 text-xs font-bold text-foreground">
                  <div className="w-2 h-2 rounded-full bg-[#0F6B38] animate-pulse" />
                  <span>
                    {isAmbassadorRole
                      ? "Campus Ambassador Lead"
                      : isRoleHiringDrive
                        ? `${drive?.targetRole || roleParam} Hiring Lead`
                        : isBusinessTrack ? "AI Business Interviewer" : "AI Placement Interviewer"}
                  </span>
                </div>

                {status === LiveStatus.CONNECTING && (
                  <div className="absolute inset-0 flex items-center justify-center z-30 bg-background/80 backdrop-blur-sm">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-9 h-9 border-4 border-[#0F6B38] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-bold text-foreground">Connecting AI interviewer...</span>
                    </div>
                  </div>
                )}

                <AudioVisualizerSimple
                  isUserSpeaking={isUserSpeaking}
                  isAiSpeaking={isAiSpeaking}
                  volume={volume}
                  size="lg"
                />

                <div className="relative z-10 flex items-center justify-center gap-2 flex-wrap">
                  <div className="text-xs font-bold px-3.5 py-1 rounded-full border bg-muted/50 border-border flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${
                        isAiSpeaking
                          ? "bg-blue-500 animate-ping"
                          : isUserSpeaking
                            ? "bg-rose-500 animate-ping"
                            : "bg-emerald-500"
                      }`}
                    />
                    <span>
                      {isAiSpeaking
                        ? "Interviewer Speaking..."
                        : isThinking
                          ? "Thinking..."
                          : isUserSpeaking
                          ? "Listening to you..."
                          : isConnected
                            ? "Ready & Listening"
                            : "Standby • Click Start Below"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tile 2: Candidate Live Camera + Full VisionTelemetryHUD (Eye contact, Reading/Gaze, Posture) */}
              <div className="relative bg-card/90 border border-border/80 rounded-3xl overflow-hidden shadow-xl flex flex-col items-center justify-center min-h-[320px]">
                <div className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-background/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-border/80 text-xs font-bold text-foreground">
                  <User className="w-3.5 h-3.5 text-primary" />
                  <span>{studentName}</span>
                </div>

                {isConnected && isRecordingVideo && (
                  <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-red-600 text-white px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md animate-pulse">
                    REC
                  </div>
                )}

                {hasCameraPermission && isCameraOn ? (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover min-h-[320px] rounded-3xl transform -scale-x-100"
                    />
                    <VisionTelemetryHUD telemetry={visionTelemetry} alerts={visionAlerts} />
                    <GazeWarning type={proctoring.gazeWarning} />
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 p-8 text-center min-h-[320px]">
                    <div className="w-16 h-16 rounded-2xl bg-muted border border-border flex items-center justify-center text-muted-foreground">
                      <VideoOff className="w-7 h-7" />
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-muted-foreground">
                      Camera feed is disabled
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={startCamera}
                      className="text-xs rounded-xl gap-2 font-semibold"
                    >
                      <Camera className="w-3.5 h-3.5 text-primary" /> Enable Camera
                    </Button>
                  </div>
                )}

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-background/90 backdrop-blur-md p-1.5 px-3 rounded-full border border-border/80 shadow-md">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={toggleCamera}
                    disabled={isConnected && isCameraWorking}
                    className="h-7 w-7 rounded-full"
                    title={isConnected && isCameraWorking ? "The camera stays on during the interview" : isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                  >
                    {isCameraOn ? (
                      <Video className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <VideoOff className="w-4 h-4 text-red-500" />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Sticky Interactive Dock */}
            <div className={isConnected ? "sticky bottom-3 z-30 flex flex-col items-center gap-2 my-1" : "flex items-center justify-center my-1 z-20"}>
              {!isConnected ? (
                <div className="flex flex-col items-center gap-3">
                {isBusinessTrack && (
                  <label className="flex w-full max-w-md cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-[#0F6B38]/40 bg-card px-4 py-3 text-left transition-colors hover:bg-[#0F6B38]/5">
                    {isReadingResume ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#0F6B38]" /> : <FileText className="h-5 w-5 shrink-0 text-[#0F6B38]" />}
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">
                        {isReadingResume ? "Reading your resume..." : resumeText ? "Resume added. Choose a file to replace it" : "Add your resume (PDF)"}
                      </span>
                      <span className="block text-xs text-muted-foreground">The interviewer will ask about your projects, skills and achievements.</span>
                    </span>
                    <input
                      type="file"
                      accept="application/pdf"
                      className="sr-only"
                      disabled={isReadingResume}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void readResume(file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                <div className="max-w-xl rounded-2xl border border-border bg-card p-4 text-sm leading-relaxed">
                  <p className="font-semibold">This interview is proctored</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
                    <li>It runs in full screen. Leaving full screen, switching tabs or windows, minimising, reloading, or taking a screenshot gives you a warning.</li>
                    <li>At {MAX_WARNINGS} warnings the interview ends, and we review what happened.</li>
                    <li>A working camera is required and stays on. We record your video and track where you look, so keep your eyes on the screen.</li>
                  </ul>
                  {proctoring.warnings > 0 && (
                    <p className="mt-2 font-semibold text-rose-700 dark:text-rose-400">
                      You already have {proctoring.warnings} of {MAX_WARNINGS} warnings.
                    </p>
                  )}
                </div>
                <Button
                  onClick={handleStartCollegeInterview}
                  disabled={status === LiveStatus.CONNECTING || loading || isReadingResume}
                  size="lg"
                  className="h-14 px-8 rounded-2xl bg-[#0F6B38] hover:bg-[#0B572D] text-white font-bold text-sm shadow-xl shadow-[#0F6B38]/30 transition-all hover:scale-105 active:scale-95 flex items-center gap-2.5 cursor-pointer"
                >
                  <Mic className="w-5 h-5 text-white" />
                  <span>Start College Interview</span>
                </Button>
                </div>
              ) : (
                <>
                  {isAllQuestionsDone && (
                    <div className="px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 backdrop-blur-xl text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-lg">
                      {isBusinessTrack ? "Interview time is over." : "All interview questions covered!"} Click the red End Interview button below to submit.
                    </div>
                  )}

                  <div className="p-2 px-3 sm:px-4 rounded-2xl bg-card/95 backdrop-blur-2xl border border-border/80 shadow-2xl flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
                    <Button
                      onClick={submitCurrentSpeech}
                      variant="outline"
                      size="sm"
                      className="h-10 rounded-xl bg-[#0F6B38]/10 hover:bg-[#0F6B38]/20 text-[#0F6B38] dark:text-emerald-400 border-[#0F6B38]/30 font-semibold text-xs gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send now</span>
                    </Button>

                    <Button
                      onClick={() => {
                        const next = !manualSubmitMode;
                        setManualSubmitMode(next);
                        toast.info(
                          next
                            ? "The interviewer now waits until you press Enter or Send now."
                            : "The interviewer now replies when you stop talking."
                        );
                      }}
                      variant={manualSubmitMode ? "default" : "outline"}
                      size="sm"
                      title="Choose whether the interviewer replies when you stop talking, or only when you send your answer"
                      className={`h-10 rounded-xl text-xs font-semibold gap-1.5 ${
                        manualSubmitMode ? "bg-amber-600 hover:bg-amber-500 text-white border-amber-500" : ""
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{manualSubmitMode ? "Reply: when I send" : "Reply: automatic"}</span>
                    </Button>

                    <Button
                      onClick={() => {
                        const lastAi = [...logs].reverse().find((l) => l.role === "assistant");
                        if (lastAi?.text) {
                          void speakText(lastAi.text);
                        }
                      }}
                      variant="outline"
                      size="sm"
                      title="Replay the interviewer's current question"
                      className="h-10 rounded-xl text-xs font-semibold gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-primary" />
                      <span className="hidden sm:inline">Repeat</span>
                    </Button>

                    {!isOpenSequentialTrack && !isBusinessTrack && (
                      <Button
                        onClick={() => {
                          setInterviewMode("coding");
                          if (problemStatement.includes("Waiting for coding")) {
                            const lastAi = [...logs].reverse().find((l) => l.role === "assistant");
                            if (lastAi) {
                              const cleaned = stripControlTags(lastAi.text);
                              if (cleaned) setProblemStatement(cleaned);
                            }
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className="h-10 rounded-xl text-xs font-semibold gap-1.5"
                      >
                        <Code2 className="w-3.5 h-3.5 text-primary" />
                        <span>Code Editor</span>
                      </Button>
                    )}

                    <Button
                      data-testid="dock-end-interview-btn"
                      onClick={() => handleEndAssessment(false)}
                      disabled={isEvaluatingFinal}
                      size="sm"
                      className={`h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs gap-1.5 shadow-lg shadow-red-600/25 cursor-pointer ${
                        isAllQuestionsDone ? "ring-2 ring-red-400 animate-pulse scale-105" : ""
                      }`}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>End Interview</span>
                    </Button>
                  </div>
                </>
              )}
            </div>

            {/* Subtitles: what the interviewer is saying, while they say it. The height is held so nothing jumps. */}
            <div className="flex min-h-[4.5rem] w-full items-start justify-center px-4 mt-2 sm:mt-4" aria-live="polite">
              {subtitle && (
                <p className="max-w-3xl rounded-2xl bg-black/80 px-6 py-3 text-center text-base font-semibold leading-relaxed text-white shadow-xl sm:text-lg">
                  {subtitle}
                </p>
              )}
            </div>

            {interviewerNote && (
              <div className="w-full max-w-6xl mx-auto bg-card/90 border border-emerald-500/30 rounded-2xl p-4 shadow-xl">
                <h3 className="text-emerald-600 dark:text-emerald-300 font-bold mb-2 flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4" /> Interviewer Assessment Note
                </h3>
                <ScrollArea className="h-24 rounded-xl bg-muted/30 p-3">
                  <div className="prose dark:prose-invert prose-xs text-foreground">
                    <ReactMarkdown>{interviewerNote}</ReactMarkdown>
                  </div>
                </ScrollArea>
              </div>
            )}
          </div>
        ) : (
          /* --- TECHNICAL SPLIT LIVE CODE IDE STAGE --- */
          <div className="flex-1 flex flex-col h-[calc(100vh-6rem)] gap-3">
            <div className="flex items-center justify-between bg-card/80 backdrop-blur-xl border border-border/80 rounded-2xl p-3 px-4 shadow-md flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setInterviewMode("voice")}
                  className="rounded-xl text-xs font-semibold gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to 1-on-1 Video</span>
                </Button>
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Code2 className="w-4 h-4 text-primary" />
                  <span>Interactive Coding Workspace</span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value as SupportedLanguage)}
                  className="text-xs px-2.5 py-1.5 rounded-xl bg-background border border-border font-medium"
                >
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="cpp">C++</option>
                  <option value="java">Java</option>
                </select>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRunCode}
                  disabled={isRunningCode}
                  className="rounded-xl text-xs font-semibold border-emerald-500/40 text-emerald-600 dark:text-emerald-400 gap-1.5"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>{isRunningCode ? "Running..." : "Run Code"}</span>
                </Button>

                <Button
                  size="sm"
                  onClick={handleSubmitCode}
                  disabled={isSubmittingCode}
                  className="rounded-xl text-xs font-semibold gap-1.5"
                >
                  <Send className="w-3 h-3" />
                  <span>Submit & Discuss</span>
                </Button>

                <Button
                  data-testid="dock-end-interview-btn"
                  size="sm"
                  onClick={() => handleEndAssessment(false)}
                  className="rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>End Interview</span>
                </Button>
              </div>
            </div>

            <ResizablePanelGroup direction="horizontal" className="flex-1 rounded-2xl border border-border/80 bg-card/60 overflow-hidden shadow-2xl">
              <ResizablePanel defaultSize={35} minSize={25} className="flex flex-col border-r border-border/80 bg-background/60">
                <div className="p-3 border-b border-border/60 bg-muted/30 flex items-center justify-between text-xs font-bold text-foreground">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-primary" /> Problem Prompt
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {formatTimer(timeLeftSeconds)}
                  </span>
                </div>

                <div className="relative w-full h-36 bg-black border-b border-border/60 overflow-hidden">
                  {hasCameraPermission && isCameraOn ? (
                    <>
                      <video
                        ref={miniVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover transform -scale-x-100"
                      />
                      <VisionTelemetryHUD telemetry={visionTelemetry} alerts={visionAlerts} variant="minimal" />
                      <GazeWarning type={proctoring.gazeWarning} compact />
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                      Camera stream paused
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 text-xs sm:text-sm text-foreground leading-relaxed space-y-3">
                  <div className="p-3 rounded-xl bg-card border border-border/60">
                    <div className="font-bold text-primary mb-1.5 text-xs uppercase tracking-wider">
                      Challenge Statement
                    </div>
                    <div className="whitespace-pre-wrap">{problemStatement}</div>
                  </div>
                </div>
              </ResizablePanel>

              <ResizableHandle />

              <ResizablePanel defaultSize={65} className="flex flex-col bg-[#1e1e1e]">
                <div className="flex-1 relative">
                  <Editor
                    height="100%"
                    language={codeLanguage}
                    theme="vs-dark"
                    value={code}
                    onChange={(val) => setCode(val || "")}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13.5,
                      padding: { top: 14 },
                      scrollBeyondLastLine: false,
                    }}
                  />
                </div>
                <div className="h-36 bg-[#0f0f0f] border-t border-[#333] flex flex-col">
                  <div className="px-4 py-1.5 text-[11px] font-mono text-zinc-400 border-b border-[#252525] flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Terminal className="w-3 h-3 text-emerald-400" /> Output Console
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setCodeOutput("")}
                      className="h-5 px-2 text-[10px] text-zinc-400 hover:text-white"
                    >
                      Clear
                    </Button>
                  </div>
                  <ScrollArea className="flex-1 p-3 font-mono text-xs text-zinc-300">
                    <pre className="whitespace-pre-wrap">
                      {codeOutput || "Click 'Run Code' to execute and inspect output..."}
                    </pre>
                  </ScrollArea>
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        )}
      </main>

      <FeedbackFormDialog
        open={showMandatoryFeedback}
        onOpenChange={(open) => {
          if (!open && hasCompletedFeedback) {
            setShowMandatoryFeedback(false);
          }
        }}
        compulsory={true}
        collegeContext={{
          collegeName: drive?.collegeName || "Partner College",
          driveTitle: drive?.title || roleParam || "Campus Placement Drive",
          studentEmail: studentEmail || "student@voke.in",
          driveId: drive?.id || driveId || undefined,
        }}
        onSuccess={() => {
          setHasCompletedFeedback(true);
          setShowMandatoryFeedback(false);
        }}
      />

      <ProctoringOverlay
        warnings={proctoring.warnings}
        openWarning={proctoring.openWarning}
        needsFullscreen={proctoring.needsFullscreen}
        onReturn={() => void proctoring.returnToInterview()}
        needsCamera={proctoring.needsCamera}
        onEnableCamera={startCamera}
        ended={endedReport && {
          events: endedReport.events,
          isSaved: isCompleted && !isVideoSyncing,
          status: retryScoring
            ? "Your interview could not be saved just now. Please keep this page open and try again."
            : isCompleted && !isVideoSyncing
              ? "Your interview has been sent for review."
              : "Saving your interview for review. Please keep this page open.",
          onRetry: retryScoring,
          onExit: () => navigate("/dashboard"),
        }}
      />
    </div>
  );
}
