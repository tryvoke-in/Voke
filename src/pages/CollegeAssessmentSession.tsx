import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import Editor from '@monaco-editor/react';
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { 
  Building2, GraduationCap, Clock, Send, Mic, MicOff, CheckCircle2, 
  AlertCircle, Sparkles, ArrowRight, ShieldCheck, Trophy, Award, 
  HelpCircle, ChevronRight, RotateCcw, Check, X, FileText, ArrowLeft,
  Loader2, Play, Volume2, Video, VideoOff, Camera, Code2, Terminal,
  User, Bot, Radio, RefreshCw, Layers, BookOpen
} from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "motion/react";
import { 
  collegeService, CollegeScheduledDrive, CollegeCustomQuestion, CandidateQuestionAnswer, ScheduledDriveCandidate, InterviewTranscriptEntry
} from "@/services/collegeService";
import { useVoiceChat } from "@/hooks/useVoiceChat";
import { executeCode } from "@/utils/codeExecutor";
import { FeedbackFormDialog } from "@/components/FeedbackFormDialog";
import { useInterviewVision } from "@/hooks/useInterviewVision";
import { VisionTelemetryHUD } from "@/components/vision/VisionTelemetryHUD";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";
import { FinalVisionReport } from "@/types/vision";
import { useAntiCheat } from "@/hooks/useAntiCheat";

const MANDATORY_INTRO_QUESTION: CollegeCustomQuestion = {
  id: "mandatory-intro-q1",
  question: "Please introduce yourself, your academic background, core technical skills, and key projects you have built.",
  type: "behavioral",
  difficulty: "Easy",
  expectedAnswerOrKeyPoints: "Clear summary of name, degree/specialization, primary programming languages and frameworks, architectural overview of notable projects, problem solving approach, and career goals."
};

export default function CollegeAssessmentSession() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const params = useParams();
  
  const driveId = params.driveId || searchParams.get("driveId") || "";
  const roleParam = searchParams.get("role") || "";

  const [loading, setLoading] = useState(true);
  const [drive, setDrive] = useState<CollegeScheduledDrive | null>(null);
  const [studentEmail, setStudentEmail] = useState<string>("");
  const [studentName, setStudentName] = useState<string>("");
  
  // Assessment Progression State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [isSubmittingTurn, setIsSubmittingTurn] = useState(false);
  const [turnAnswers, setTurnAnswers] = useState<CandidateQuestionAnswer[]>([]);
  const questionShownAtRef = useRef<string>(new Date().toISOString());
  const conversationLogRef = useRef<InterviewTranscriptEntry[]>([]);
  const [activeFeedback, setActiveFeedback] = useState<{ score: number; feedback: string } | null>(null);
  
  // Pro Video & Audio Media State
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean>(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);

  // Completed / Results State (declared before hooks that read isCompleted / alreadyCompletedRecord)
  const [isCompleted, setIsCompleted] = useState(false);
  const [alreadyCompletedRecord, setAlreadyCompletedRecord] = useState<ScheduledDriveCandidate | null>(null);
  const [finalScore, setFinalScore] = useState(0);
  const [isPassed, setIsPassed] = useState(false);
  const [sessionStartTime] = useState<number>(Date.now());
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(45 * 60);
  const [isEvaluatingFinal, setIsEvaluatingFinal] = useState(false);
  const [aiEvalError, setAiEvalError] = useState<string | null>(null);

  // Vision & Non-Verbal Telemetry Engine
  const {
    telemetry: visionTelemetry,
    alerts: visionAlerts,
    getFinalVisionReport
  } = useInterviewVision({
    videoRef,
    isActive: isCameraOn && !isCompleted && !loading && !alreadyCompletedRecord,
    config: {
      enableReadingDetection: true,
      enablePostureAlerts: true,
      targetFPS: 7
    }
  });
  const [savedVisionReport, setSavedVisionReport] = useState<FinalVisionReport | null>(null);

  // Browser Proctoring & Anti-Cheat Engine (Tab switch, window blur, DevTools, copy-paste)
  const { violationCount: antiCheatViolations, AntiCheatOverlay } = useAntiCheat({
    isActive: !isCompleted && !loading && !alreadyCompletedRecord,
    onTerminate: () => {
      console.warn('[CollegeAssessment] Assessment terminated by AntiCheat (3 strikes exceeded)');
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      toast.error('Assessment terminated due to repeated tab switching or window blur violations.');
      void finishAssessment(turnAnswers);
    }
  });

  const [isCodeEditorOpen, setIsCodeEditorOpen] = useState<boolean>(false);
  const [codeSnippet, setCodeSnippet] = useState<string>("# Write your solution / implementation here\ndef solve():\n    pass");
  const [codeLanguage, setCodeLanguage] = useState<"python" | "javascript" | "java" | "cpp">("python");
  const [codeOutput, setCodeOutput] = useState<string>("");
  const [isExecutingCode, setIsExecutingCode] = useState<boolean>(false);

  // Mandatory Feedback state
  const [showMandatoryFeedback, setShowMandatoryFeedback] = useState(false);
  const [hasCompletedFeedback, setHasCompletedFeedback] = useState(false);

  // Voice Chat Hook for microphone speech-to-text
  const { isListening, startListening, stopListening, isSupported } = useVoiceChat({
    onTranscript: (text) => {
      setCurrentAnswer(prev => prev ? `${prev} ${text}` : text);
    }
  });

  // Load drive and student context
  useEffect(() => {
    loadAssessmentData();
  }, [driveId]);

  // Setup live camera + compressed medium-quality recorder for Supabase Storage
  useEffect(() => {
    let activeStream: MediaStream | null = null;
    const initCamera = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
            audio: true
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        }
        activeStream = stream;
        mediaStreamRef.current = stream;
        setHasCameraPermission(true);
        setIsCameraOn(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        try {
          const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
            ? 'video/webm;codecs=vp9,opus'
            : MediaRecorder.isTypeSupported('video/webm')
              ? 'video/webm'
              : 'video/mp4';
          let recorder: MediaRecorder;
          try {
            recorder = new MediaRecorder(stream, {
              mimeType,
              videoBitsPerSecond: 380000,
              audioBitsPerSecond: 48000
            });
          } catch {
            recorder = new MediaRecorder(stream, { mimeType });
          }
          videoChunksRef.current = [];
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) videoChunksRef.current.push(e.data);
          };
          recorder.start(1000);
          videoRecorderRef.current = recorder;
        } catch (recErr) {
          console.warn("Assessment video recorder note:", recErr);
        }
      } catch (e) {
        console.warn("Camera permission denied or not available:", e);
        setHasCameraPermission(false);
      }
    };

    initCamera();

    return () => {
      if (videoRecorderRef.current && videoRecorderRef.current.state !== 'inactive') {
        try { videoRecorderRef.current.stop(); } catch { }
      }
      if (activeStream) {
        activeStream.getTracks().forEach(t => t.stop());
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // Timer countdown
  useEffect(() => {
    if (isCompleted || !drive || alreadyCompletedRecord) return;
    const timer = setInterval(() => {
      setTimeLeftSeconds(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoFinishOnTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isCompleted, drive]);

  const loadAssessmentData = async () => {
    try {
      // 1. Get authenticated student profile
      const { data: { session } } = await supabase.auth.getSession();
      const email = session?.user?.email || "anurag.s25561@nst.rishihood.edu.in";
      const name = session?.user?.user_metadata?.full_name || email.split("@")[0].replace(/[._]/g, " ");
      setStudentEmail(email);
      setStudentName(name);

      // 2. Fetch target drive (check local, Supabase, and /api/college-drives)
      let targetDrive: CollegeScheduledDrive | undefined;
      if (driveId) {
        targetDrive = collegeService.getDriveById(driveId) || await collegeService.getDriveByIdAsync(driveId);
      }

      if (!targetDrive) {
        const drives = await collegeService.getCollegeDrivesAsync("college-nst");
        targetDrive = drives.find(d => d.id === driveId) || drives[0];
      }

      if (targetDrive) {
        setDrive(targetDrive);
        setTimeLeftSeconds((targetDrive.durationMinutes || 45) * 60);

        // Single-attempt enforcement: block retakes if this candidate already submitted
        const completed = await collegeService.hasCandidateCompletedDriveAsync(targetDrive.id, email);
        if (completed) {
          setAlreadyCompletedRecord(completed);
        }
      } else {
        toast.error("Assessment drive not found.");
        navigate("/dashboard");
      }
    } catch (e) {
      console.error("Failed to load drive:", e);
      toast.error("Error loading assessment session.");
    } finally {
      setLoading(false);
    }
  };

  // Build the strict randomized question set for this candidate:
  // QUESTION 1 IS ALWAYS: MANDATORY_INTRO_QUESTION
  // Followed by randomized theoretical questions (e.g. 8) + coding challenge (e.g. 1)
  const questions: CollegeCustomQuestion[] = (() => {
    if (!drive) return [MANDATORY_INTRO_QUESTION];
    const sampledCustom = collegeService.sampleQuestionsForCandidate(drive, studentEmail);
    return [MANDATORY_INTRO_QUESTION, ...sampledCustom];
  })();

  const currentQ = questions[currentQuestionIndex] || questions[0];
  const isCurrentCoding = currentQ?.type === "coding";

  // Speak question aloud using Text-to-Speech whenever currentQuestionIndex changes
  const speakCurrentQuestion = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    
    window.speechSynthesis.cancel();
    const prefix = currentQuestionIndex === 0 
      ? "Welcome. " 
      : isCurrentCoding 
        ? `Question ${currentQuestionIndex + 1}, Coding Challenge. ` 
        : `Question ${currentQuestionIndex + 1}, Theoretical Question. `;
    const textToSpeak = `${prefix}${currentQ.question}`;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    utterance.onstart = () => setIsAiSpeaking(true);
    utterance.onend = () => setIsAiSpeaking(false);
    utterance.onerror = () => setIsAiSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!loading && drive && !isCompleted && currentQ) {
      questionShownAtRef.current = new Date().toISOString();
      speakCurrentQuestion();
      if (currentQ.type === "coding") {
        setIsCodeEditorOpen(true);
      } else {
        setIsCodeEditorOpen(false);
      }
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentQuestionIndex, loading, drive?.id]);

  const toggleCamera = () => {
    if (mediaStreamRef.current) {
      const videoTrack = mediaStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOn(videoTrack.enabled);
      }
    } else {
      setIsCameraOn(!isCameraOn);
    }
  };

  const handleRunCode = async () => {
    setIsExecutingCode(true);
    try {
      const res = await executeCode(codeSnippet, codeLanguage);
      setCodeOutput(res.logs.join('\\n') || res.error || "Execution completed with 0 errors.");
      toast.success("Code executed successfully!");
    } catch (e: any) {
      setCodeOutput(`Execution Error: ${e?.message || e}`);
    } finally {
      setIsExecutingCode(false);
    }
  };

  // Record answer and advance to next question (NO AI call per question)
  const handleSubmitAnswer = async () => {
    let combinedResponse = currentAnswer.trim();
    if (isCodeEditorOpen && codeSnippet.trim() && !codeSnippet.includes("# Write your solution here")) {
      combinedResponse += `\n\n[Candidate Code Submission (${codeLanguage})]:\n${codeSnippet}`;
    }

    if (!combinedResponse || combinedResponse.length < 5) {
      toast.error("Please speak or write your response before submitting.");
      return;
    }

    if (isListening) {
      stopListening();
    }

    setIsSubmittingTurn(true);

    try {
      // Store answer locally — NO AI call during interview
      const turnResult: CandidateQuestionAnswer = {
        questionId: currentQ.id,
        question: currentQ.question,
        studentAnswer: combinedResponse,
        score: 0,      // Will be populated by batch AI eval at the end
        aiFeedback: "" // Will be populated by batch AI eval at the end
      };

      const answeredAt = new Date().toISOString();
      conversationLogRef.current = [
        ...conversationLogRef.current,
        {
          id: `ai-${currentQuestionIndex}-${Date.now()}`,
          role: "assistant",
          text: `Q${currentQuestionIndex + 1}: ${currentQ.question}`,
          timestamp: questionShownAtRef.current,
        },
        {
          id: `user-${currentQuestionIndex}-${Date.now()}`,
          role: "user",
          text: combinedResponse,
          timestamp: answeredAt,
        },
      ];

      const updatedAnswers = [...turnAnswers, turnResult];
      setTurnAnswers(updatedAnswers);

      // Clear response input for next question
      setCurrentAnswer("");
      setCodeSnippet("# Write your solution / implementation here\ndef solve():\n    pass");
      setCodeOutput("");

      if (currentQuestionIndex + 1 < questions.length) {
        // Advance to next question instantly without delay
        setCurrentQuestionIndex(prev => prev + 1);
        setIsSubmittingTurn(false);
      } else {
        // All questions answered — trigger batch AI evaluation
        await finishAssessment(updatedAnswers);
      }
    } catch (e) {
      console.error("Submission error:", e);
      toast.error("Failed to record response. Please retry.");
      setIsSubmittingTurn(false);
    }
  };

  const finishAssessment = async (allAnswers: CandidateQuestionAnswer[]) => {
    setIsSubmittingTurn(false);
    setIsEvaluatingFinal(true);
    setAiEvalError(null);

    const visionReport = getFinalVisionReport();
    if (visionReport) {
      setSavedVisionReport(visionReport);
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const benchmark = drive?.passingScore || 75;
    let finalAnswers = allAnswers;
    let calculatedScore = 75; // Fallback

    try {
      // Single batch AI call for all answers at end of exam through distributed load balancer
      const { data: evalResult, error: evalError } = await supabase.functions.invoke(
        "college-interview-evaluator",
        {
          body: {
            answers: allAnswers.map(a => ({
              questionId: a.questionId,
              question: a.question,
              studentAnswer: a.studentAnswer,
            })),
            visionTelemetry: visionReport,
            driveInfo: {
              targetRole: drive?.targetRole || "Software Engineer",
              collegeName: drive?.collegeName || "Partner College",
              passingScore: benchmark,
              driveTitle: drive?.title,
            },
          },
        }
      );

      let finalEvalData = evalResult;

      // Fallback to active evaluate-interview Edge Function if college-interview-evaluator is unavailable
      if (evalError || !evalResult || evalResult?.overallScore === undefined) {
        console.warn("college-interview-evaluator returned error/404, calling evaluate-interview pipeline...", evalError);
        try {
          const formattedMessages = allAnswers.flatMap(a => [
            { role: 'assistant', content: a.question },
            { role: 'user', content: a.studentAnswer || '(No response recorded)' }
          ]);
          const { data: altEval, error: altErr } = await supabase.functions.invoke("evaluate-interview", {
            body: {
              messages: formattedMessages,
              interview_type: `College Assessment - ${drive?.targetRole || "Software Engineer"}`,
              visionTelemetry: visionReport
            }
          });
          if (!altErr && altEval && typeof altEval.score === "number") {
            finalEvalData = {
              overallScore: altEval.score,
              perAnswerScores: allAnswers.map(a => ({
                questionId: a.questionId,
                score: altEval.score,
                aiFeedback: altEval.feedback || "Evaluated by AI placement engine."
              }))
            };
          }
        } catch (altEx) {
          console.warn("evaluate-interview fallback also failed:", altEx);
        }
      }

      if (finalEvalData && finalEvalData?.overallScore !== undefined) {
        calculatedScore = Math.min(100, Math.max(0, Math.round(finalEvalData.overallScore)));

        // Merge AI per-answer scores back into answers
        const scoreMap = new Map<string, { score: number; aiFeedback: string }>();
        if (Array.isArray(finalEvalData.perAnswerScores)) {
          for (const ps of finalEvalData.perAnswerScores) {
            scoreMap.set(String(ps.questionId), {
              score: Math.min(100, Math.max(0, Number(ps.score) || calculatedScore)),
              aiFeedback: String(ps.aiFeedback || ""),
            });
          }
        }

        finalAnswers = allAnswers.map(a => {
          const matched = scoreMap.get(a.questionId);
          return matched
            ? { ...a, score: matched.score, aiFeedback: matched.aiFeedback }
            : { ...a, score: calculatedScore, aiFeedback: "Scored based on overall performance." };
        });
      } else {
        // Heuristic fallback if AI eval fails or times out
        console.warn("AI batch eval fallback, using heuristic scores:", evalError);
        finalAnswers = allAnswers.map(a => {
          const wordCount = (a.studentAnswer || "").split(/\s+/).filter(Boolean).length;
          const score = wordCount >= 60 ? 85 : wordCount >= 40 ? 78 : wordCount >= 20 ? 70 : wordCount >= 10 ? 62 : 45;
          return { ...a, score, aiFeedback: "Score estimated from response depth." };
        });
        calculatedScore = Math.round(
          finalAnswers.reduce((sum, a) => sum + a.score, 0) / finalAnswers.length
        );
        setAiEvalError("AI evaluation delayed — preliminary placement scores applied.");
      }
    } catch (err: any) {
      console.error("Batch AI evaluation error:", err);
      finalAnswers = allAnswers.map(a => {
        const wordCount = (a.studentAnswer || "").split(/\s+/).filter(Boolean).length;
        const score = wordCount >= 60 ? 85 : wordCount >= 40 ? 78 : wordCount >= 20 ? 70 : wordCount >= 10 ? 62 : 45;
        return { ...a, score, aiFeedback: "Score estimated from response depth." };
      });
      calculatedScore = Math.round(
        finalAnswers.reduce((sum, a) => sum + a.score, 0) / finalAnswers.length
      );
      setAiEvalError("AI evaluation encountered an error — preliminary placement scores applied.");
    } finally {
      setIsEvaluatingFinal(false);
    }

    setTurnAnswers(finalAnswers);

    if (antiCheatViolations >= 3) {
      calculatedScore = Math.min(20, calculatedScore);
    } else if (antiCheatViolations > 0) {
      calculatedScore = Math.max(10, calculatedScore - (antiCheatViolations * 10));
    }

    setFinalScore(calculatedScore);
    const passed = antiCheatViolations < 3 && calculatedScore >= benchmark;
    setIsPassed(passed);

    // Stop compressed medium-quality recorder & upload to Supabase Storage (bounded 20s timeout)
    let uploadedVideoUrl: string | undefined;
    try {
      const videoBlob = await new Promise<Blob | null>((resolve) => {
        const recorder = videoRecorderRef.current;
        if (!recorder || recorder.state === 'inactive') {
          if (videoChunksRef.current.length > 0) {
            resolve(new Blob(videoChunksRef.current, { type: recorder?.mimeType || 'video/webm' }));
          } else {
            resolve(null);
          }
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve(videoChunksRef.current.length > 0
            ? new Blob(videoChunksRef.current, { type: recorder.mimeType || 'video/webm' })
            : null);
        };
        recorder.addEventListener('stop', finish, { once: true });
        try { recorder.requestData(); } catch { }
        try { recorder.stop(); } catch { finish(); }
        setTimeout(finish, 1500);
      });

      if (videoBlob && videoBlob.size > 0) {
        const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const folder = session?.user?.id || drive?.id || driveId || 'candidates';
        const fileExt = videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
        const cleanMime = fileExt === 'mp4' ? 'video/mp4' : 'video/webm';
        const filePath = `${folder}/assessment-${drive?.id || driveId || 'drive'}-${Date.now()}.${fileExt}`;
        const uploadPromise = supabase.storage
          .from('video-interviews')
          .upload(filePath, videoBlob, { contentType: cleanMime, upsert: true });
        const uploadRes = await Promise.race([
          uploadPromise,
          new Promise<{ error: Error }>((resolve) => setTimeout(() => resolve({ error: new Error('Upload timeout') }), 20000))
        ]);
        if (!uploadRes?.error) {
          const { data: urlData } = supabase.storage.from('video-interviews').getPublicUrl(filePath);
          uploadedVideoUrl = urlData?.publicUrl;
        }
      }
    } catch (vidErr) {
      console.warn("Assessment video upload skipped:", vidErr);
    }

    // Await durable college portal persistence BEFORE completing & opening feedback dialog
    const effectiveDriveId = drive?.id || driveId;
    if (effectiveDriveId) {
      await collegeService.recordStudentDriveResultAsync({
        driveId: effectiveDriveId,
        driveSnapshot: drive || undefined,
        studentEmail,
        studentName,
        score: calculatedScore,
        isPassed: passed,
        selectionVerdict: passed ? "SELECTED" : "NOT_SELECTED",
        durationMinutes: Math.max(1, Math.round((Date.now() - sessionStartTime) / 60000)),
        feedback: passed
          ? `Candidate achieved ${calculatedScore}%, demonstrating strong technical fundamentals across responses.`
          : `Candidate achieved ${calculatedScore}%. Further structured practice on key concepts and algorithms is recommended.`,
        answers: finalAnswers,
        transcript: conversationLogRef.current.length > 0 ? conversationLogRef.current : undefined,
        detailedScores: {
          confidence: visionReport ? visionReport.overallNonVerbalScore : undefined,
          communication: calculatedScore,
        },
        visionReport: visionReport || undefined,
        antiCheatViolations,
        videoUrl: uploadedVideoUrl
      });
    }

    setIsCompleted(true);
    setShowMandatoryFeedback(true);
  };

  const handleAutoFinishOnTimeout = () => {
    toast.warning("Assessment time expired. Finalizing submission...");
    void finishAssessment(turnAnswers);
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 text-foreground">
        <Loader2 className="w-8 h-8 animate-spin text-blue-400 mb-3" />
        <p className="text-sm text-gray-300 font-medium">Initializing Pro Voice & Video AI Assessment Studio...</p>
      </div>
    );
  }

  if (alreadyCompletedRecord) {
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
              <h2 className="text-2xl font-bold text-foreground">Assessment Already Submitted</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                You have already completed <span className="font-semibold text-foreground">{drive?.title || "this assessment"}</span>
                {alreadyCompletedRecord.studentEmail ? ` (${alreadyCompletedRecord.studentEmail})` : ""}.
                Re-attempts from the same assessment link are not allowed.
              </p>
            </div>
            {typeof alreadyCompletedRecord.score === "number" && (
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

  const progressPercent = Math.round(((currentQuestionIndex) / questions.length) * 100);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-blue-500/30">
      {/* Top Pro Header Bar */}
      <header className="bg-background/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-border px-4 sm:px-6 py-3 sticky top-0 z-50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                {drive?.collegeName || "Newton School of Technology"}
              </h1>
              <Badge className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] uppercase font-mono tracking-wider border-0 shadow-xs">
                Pro AI Interview
              </Badge>
            </div>
            <p className="text-[11px] text-gray-400 truncate max-w-xs sm:max-w-md">
              {drive?.title} • <span className="text-blue-300 font-medium">Target: {drive?.targetRole}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          {/* Passing score badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Benchmark: {drive?.passingScore || 75}%</span>
          </div>

          {/* Countdown Clock */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted/40 dark:bg-muted/30 border border-border text-xs font-mono font-bold text-blue-300">
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(timeLeftSeconds)}</span>
          </div>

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
            className="text-xs text-gray-400 hover:text-white hover:bg-muted/40 dark:bg-muted/30 h-8 px-2.5"
          >
            Exit
          </Button>
        </div>
      </header>

      {/* Main Studio Arena */}
      <main className="flex-1 container mx-auto px-3 sm:px-6 py-4 max-w-7xl flex flex-col justify-center">
        {isEvaluatingFinal ? (
          <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-6 text-center">
            <div className="w-20 h-20 rounded-3xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
              <Loader2 className="w-10 h-10 text-blue-400 animate-spin" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">Generating Your Placement Scorecard</h2>
              <p className="text-sm text-gray-400 max-w-sm mx-auto">
                Our AI is analyzing all {turnAnswers.length} of your responses against the {drive?.targetRole} institutional benchmark.
                This takes just a few seconds.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-blue-300 font-mono animate-pulse">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Distributed AI evaluation in progress...</span>
            </div>
          </div>
        ) : !isCompleted ? (
          <div className="space-y-4">
            {/* Progress status */}
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold text-blue-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                Question {currentQuestionIndex + 1} of {questions.length} 
                {currentQuestionIndex === 0 && (
                  <Badge className="ml-1.5 bg-blue-500/20 text-blue-300 border-blue-500/30 text-[9px]">
                    Mandatory Introduction
                  </Badge>
                )}
              </span>
              <span className="font-mono text-muted-foreground">{progressPercent}% Completed</span>
            </div>
            <Progress value={progressPercent} className="h-1.5 bg-muted/40 dark:bg-muted/30" />

            {/* Video & AI Avatar Pro Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Tile 1: AI Interviewer Interactive Avatar */}
              <div className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#131325] to-card dark:to-gray-950 border border-blue-500/20 p-5 flex flex-col items-center justify-center min-h-[220px] sm:min-h-[260px] text-center shadow-xl">
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <Badge className="bg-background/80 dark:bg-black/50 backdrop-blur-md border-border text-white text-[10px] flex items-center gap-1.5">
                    <Bot className="w-3 h-3 text-blue-400" /> AI Interviewer
                  </Badge>
                  {isAiSpeaking && (
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] animate-pulse">
                      Speaking...
                    </Badge>
                  )}
                </div>

                <div className="relative my-3">
                  {/* Glowing speech pulse rings */}
                  {isAiSpeaking && (
                    <motion.div 
                      animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0, 0.6] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 rounded-full bg-blue-500/30 blur-lg will-change-transform"
                    />
                  )}
                  <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-800 p-1 shadow-lg shadow-blue-600/30 transition-transform ${isAiSpeaking ? "scale-105" : ""}`}>
                    <div className="w-full h-full rounded-full bg-card dark:bg-gray-950 flex items-center justify-center">
                      <Bot className={`w-10 h-10 sm:w-12 sm:h-12 ${isAiSpeaking ? "text-blue-300 animate-bounce" : "text-blue-400"}`} />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-foreground">Voke AI Evaluator</h3>
                  <p className="text-[11px] text-muted-foreground">Institutional Placement Assessor</p>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={speakCurrentQuestion}
                    className="border-border hover:bg-muted/50 text-blue-300 text-xs h-7 px-2.5 rounded-full"
                  >
                    <Volume2 className="w-3 h-3 mr-1" /> Replay Voice
                  </Button>
                </div>
              </div>

              {/* Tile 2: Student Live Camera Feed */}
              <div className="relative rounded-2xl overflow-hidden bg-black/80 border border-border flex flex-col items-center justify-center min-h-[220px] sm:min-h-[260px] shadow-xl">
                <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
                  <Badge className="bg-black/60 backdrop-blur-md border-border text-white text-[10px] flex items-center gap-1.5">
                    <User className="w-3 h-3 text-emerald-400" /> {studentName}
                  </Badge>
                  {isListening && (
                    <Badge className="bg-rose-500/20 text-rose-300 border-rose-500/30 text-[10px] animate-pulse flex items-center gap-1">
                      <Radio className="w-2.5 h-2.5 text-rose-400" /> Mic Live
                    </Badge>
                  )}
                </div>

                {/* Live Video Element */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover absolute inset-0 ${!isCameraOn ? "hidden" : ""}`}
                />

                {isCameraOn && (
                  <VisionTelemetryHUD telemetry={visionTelemetry} alerts={visionAlerts} variant="minimal" />
                )}

                {!isCameraOn && (
                  <div className="flex flex-col items-center justify-center text-gray-500 space-y-2">
                    <div className="w-16 h-16 rounded-full bg-muted/40 dark:bg-muted/30 flex items-center justify-center text-muted-foreground">
                      <VideoOff className="w-7 h-7" />
                    </div>
                    <p className="text-xs">Camera Feed Paused</p>
                  </div>
                )}

                {/* Media Controls Bar */}
                <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2 bg-black/70 backdrop-blur-md p-1 rounded-full border border-border">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={toggleCamera}
                    className={`w-8 h-8 rounded-full ${isCameraOn ? "text-emerald-400 hover:bg-emerald-500/20" : "text-rose-400 hover:bg-rose-500/20"}`}
                    title={isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                  >
                    {isCameraOn ? <Camera className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  </Button>

                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={isListening ? stopListening : startListening}
                    className={`w-8 h-8 rounded-full ${isListening ? "bg-rose-500 text-white animate-pulse" : "text-gray-300 hover:bg-muted/50"}`}
                    title={isListening ? "Stop Speaking" : "Start Speaking (Mic)"}
                  >
                    {isListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  </Button>

                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setIsCodeEditorOpen(!isCodeEditorOpen)}
                    className={`w-8 h-8 rounded-full ${isCodeEditorOpen ? "bg-blue-600 text-foreground" : "text-gray-300 hover:bg-muted/50"}`}
                    title="Toggle Live Code Editor Studio"
                  >
                    <Code2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Current Active Question Card */}
            <Card className="bg-[#0e0e1a] border-blue-500/30 text-white shadow-2xl">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-blue-600 text-white font-mono text-[10px] px-2 py-0.5">
                      Question {currentQuestionIndex + 1}
                    </Badge>
                    <Badge className={`text-[10px] px-2 py-0.5 font-semibold uppercase flex items-center gap-1 ${
                      isCurrentCoding
                        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    }`}>
                      {isCurrentCoding ? <Code2 className="w-3 h-3 mr-0.5" /> : <BookOpen className="w-3 h-3 mr-0.5" />}
                      {isCurrentCoding ? "Coding Challenge" : "Theoretical Question"}
                    </Badge>
                    <Badge className="bg-muted/50 text-gray-300 text-[10px] uppercase font-mono">
                      {currentQ.difficulty || "Medium"}
                    </Badge>
                  </div>

                  <span className="text-[11px] text-blue-300/80 font-mono">
                    Institutional Strict Round
                  </span>
                </div>

                <CardTitle className="text-base sm:text-lg font-bold text-white leading-snug">
                  {currentQ.question}
                </CardTitle>
                <CardDescription className="text-xs text-gray-400 pt-0.5">
                  {isCurrentCoding 
                    ? "Write and execute your implementation in the Live Workspace below, or speak to explain your approach and algorithmic complexity."
                    : "Speak clearly into your microphone or type your response below. The AI evaluates conceptual depth and architectural understanding."
                  }
                </CardDescription>
              </CardHeader>

              <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
                {/* Optional Split Coding Studio */}
                {isCodeEditorOpen && (
                  <div className="rounded-xl overflow-hidden border border-blue-500/30 bg-black/60 p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <div className="flex items-center gap-2 text-xs text-blue-300 font-semibold">
                        <Terminal className="w-4 h-4 text-blue-400" />
                        <span>Live Code Workspace</span>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <select
                          value={codeLanguage}
                          onChange={e => setCodeLanguage(e.target.value as any)}
                          className="bg-black/60 border border-border text-xs text-white rounded px-2 py-1 focus:outline-none"
                        >
                          <option value="python">Python 3</option>
                          <option value="javascript">JavaScript</option>
                          <option value="java">Java</option>
                          <option value="cpp">C++</option>
                        </select>
                        <Button
                          size="sm"
                          onClick={handleRunCode}
                          disabled={isExecutingCode}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-7 px-2.5"
                        >
                          {isExecutingCode ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 mr-1" />}
                          Run Code
                        </Button>
                      </div>
                    </div>

                    <div className="h-[250px] sm:h-[300px] border border-border/50 rounded overflow-hidden">
                      <Editor
                        height="100%"
                        language={codeLanguage}
                        theme="vs-dark"
                        value={codeSnippet}
                        onChange={(val) => setCodeSnippet(val || "")}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          padding: { top: 10 },
                          scrollBeyondLastLine: false,
                        }}
                      />
                    </div>

                    {codeOutput && (
                      <div className="p-2 rounded bg-black/80 border border-border font-mono text-[11px] text-foreground/80">
                        <span className="text-gray-500 block text-[10px] uppercase">Output:</span>
                        <pre className="whitespace-pre-wrap">{codeOutput}</pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Candidate Speech / Text Response Field */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-gray-300 flex items-center gap-2">
                      <span>Your Response</span>
                      {isListening && (
                        <span className="text-rose-400 text-[11px] flex items-center gap-1 font-normal animate-pulse">
                          <span className="w-2 h-2 rounded-full bg-rose-500"></span> Transcribing voice in real-time...
                        </span>
                      )}
                    </label>
                    <span className="text-[11px] text-gray-400 font-mono">
                      {currentAnswer.trim().split(/\s+/).filter(Boolean).length} words
                    </span>
                  </div>

                  <div className="relative">
                    <Textarea
                      value={currentAnswer}
                      onChange={e => setCurrentAnswer(e.target.value)}
                      placeholder="Speak using the microphone above or type your technical answer, approach, and code explanation here..."
                      className="bg-background/80 dark:bg-black/50 border-white/15 text-white text-xs sm:text-sm min-h-[100px] sm:min-h-[120px] rounded-xl focus:border-blue-400 resize-y p-3.5 leading-relaxed"
                    />

                    {/* Quick Speak Toggle Button inside box */}
                    <Button
                      type="button"
                      size="sm"
                      onClick={isListening ? stopListening : startListening}
                      className={`absolute bottom-3 right-3 text-xs h-7 px-2.5 rounded-lg ${
                        isListening 
                          ? "bg-rose-600 hover:bg-rose-500 text-white animate-pulse" 
                          : "bg-blue-600/80 hover:bg-blue-500 text-foreground"
                      }`}
                    >
                      {isListening ? (
                        <>
                          <Mic className="w-3 h-3 mr-1" /> Stop Mic
                        </>
                      ) : (
                        <>
                          <Mic className="w-3 h-3 mr-1" /> Speak Answer
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Submit Action */}
                <div className="flex items-center justify-between pt-2 border-t border-border/50">
                  <div className="text-[11px] text-gray-400 hidden sm:block">
                    {currentQuestionIndex + 1 < questions.length ? "Next question will load immediately upon evaluation." : "Final question of placement round."}
                  </div>

                  <Button
                    onClick={handleSubmitAnswer}
                    disabled={isSubmittingTurn}
                    className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs h-9 px-6 rounded-xl shadow-lg shadow-blue-600/30 ml-auto"
                  >
                    {isSubmittingTurn ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                        Evaluating Response...
                      </>
                    ) : (
                      <>
                        {currentQuestionIndex + 1 < questions.length ? "Submit & Next Question" : "Complete Assessment"}
                        <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
        {isCompleted && !isEvaluatingFinal ? (
          /* Neutral Candidate Score & Evaluation Report Screen (Selection verdict reserved for Admin Portal) */
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-3xl mx-auto space-y-6 py-6"
          >
            <div className="p-8 rounded-3xl text-center space-y-4 shadow-2xl border bg-gradient-to-b from-blue-950/40 via-[#0a1018] to-[#070a0f] border-blue-500/40 shadow-blue-900/20">
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-3xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shadow-xl shadow-blue-500/20">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
              </div>

              <div className="space-y-1">
                <Badge className="text-xs px-3 py-1 font-bold uppercase tracking-widest bg-blue-500/20 text-blue-300 border-blue-500/40">
                  Assessment Submitted
                </Badge>
                
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight pt-1">
                  Interview Completed — Score: {finalScore}%
                </h2>

                <p className="text-xs sm:text-sm text-gray-300 max-w-lg mx-auto leading-relaxed">
                  You achieved an overall score of <span className="font-bold text-white">{finalScore}%</span> on this assessment for{" "}
                  <span className="font-semibold text-white">{drive?.collegeName || "the Placement Cell"}</span>.
                  Your full evaluation &amp; non-verbal scorecard has been recorded below.
                </p>
              </div>

              {/* Score breakdown metrics */}
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
                <div className="p-3.5 rounded-2xl bg-muted/40 dark:bg-muted/30 border border-border/50 space-y-0.5">
                  <div className="text-[10px] text-gray-400 uppercase font-semibold">Your Score</div>
                  <div className="text-2xl font-extrabold font-mono text-blue-400">
                    {finalScore}%
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-muted/40 dark:bg-muted/30 border border-border/50 space-y-0.5">
                  <div className="text-[10px] text-gray-400 uppercase font-semibold">Questions</div>
                  <div className="text-2xl font-extrabold font-mono text-foreground">
                    {turnAnswers.length}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-muted/40 dark:bg-muted/30 border border-border/50 space-y-0.5">
                  <div className="text-[10px] text-gray-400 uppercase font-semibold">Status</div>
                  <div className="text-xs font-bold uppercase mt-2 text-emerald-400">
                    Recorded
                  </div>
                </div>
              </div>
            </div>

            {/* AI Eval Warning Banner if applicable */}
            {aiEvalError && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-300 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{aiEvalError}</span>
              </div>
            )}

            {/* Non-Verbal & Executive Presence Scorecard */}
            {savedVisionReport && (
              <NonVerbalScorecard report={savedVisionReport} />
            )}

            {/* Answer-by-Answer AI Breakdown */}
            <Card className="bg-[#0f0f1c] border-border text-white shadow-xl">
              <CardHeader className="p-5 pb-3 border-b border-border">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-400" />
                  Institutional Round Performance Review ({turnAnswers.length} Questions)
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Detailed question evaluation including introduction and technical responses.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 space-y-4">
                {turnAnswers.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-muted/30 dark:bg-black/40 border border-border/50 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-blue-300">
                        Q{idx + 1}: {item.question}
                      </span>
                      <Badge className={`text-[10px] font-mono font-bold ${
                        item.score >= (drive?.passingScore || 75)
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" 
                          : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                      }`}>
                        Score: {item.score}%
                      </Badge>
                    </div>

                    <div className="bg-muted/40 dark:bg-muted/30 p-2.5 rounded-lg border border-border/50 text-foreground/80">
                      <strong className="text-gray-400 block text-[10px] uppercase mb-0.5">Your Response:</strong>
                      <p className="italic text-gray-300 line-clamp-3">{item.studentAnswer}</p>
                    </div>

                    <div className="p-2.5 rounded-lg bg-blue-950/30 border border-blue-500/20 text-blue-200">
                      <strong className="text-blue-400 block text-[10px] uppercase mb-0.5">AI Feedback:</strong>
                      <p>{item.aiFeedback}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Action buttons */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                onClick={() => {
                  if (showMandatoryFeedback && !hasCompletedFeedback) {
                    toast.error("Please complete the compulsory interview feedback before exiting.");
                    return;
                  }
                  navigate("/dashboard");
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs h-9 px-6 shadow-lg shadow-blue-600/30"
              >
                <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Dashboard
              </Button>
            </div>
          </motion.div>
        ) : null}
      </main>

      {/* Mandatory Feedback Form Dialog */}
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
        }}
      />

      {/* Proctoring & Anti-Cheat Enforcement Modal / Terminated Lockout */}
      <AntiCheatOverlay />
    </div>
  );
}
