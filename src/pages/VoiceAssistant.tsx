import React, { useEffect, useRef, useState } from 'react';
import { useGroqVoice } from '@/hooks/useGroqVoice';
import { LiveStatus } from '@/types/voice';
import { ArrowLeft, Code2, Play, Send, Terminal, RefreshCw, CheckCircle2, BookOpen, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import Editor from "@monaco-editor/react";
import { executeCode, SupportedLanguage } from "@/utils/codeExecutor";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import ReactMarkdown from 'react-markdown';
import { useInterviewCredits } from "@/hooks/useInterviewCredits";
import { InterviewGate } from "@/components/InterviewGate";
import { FeedbackFormDialog } from "@/components/FeedbackFormDialog";
import { loadUserProfileContext } from "@/utils/profileContext";
import { useTokenCounter } from "@/contexts/TokenContext";
import { collegeService, CollegeScheduledDrive, ScheduledDriveCandidate } from "@/services/collegeService";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CallLobby } from "@/components/interview/CallLobby";
import { CallRoom } from "@/components/interview/CallRoom";
import { CameraOff, VoiceBars } from "@/components/interview/CallParts";
import { InterviewerVoice, type InterviewerMood } from "@/components/interview/InterviewerVoice";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { INTERVIEWER_UNAVAILABLE, isInterviewerAvailable } from '@/services/voice/interviewerStatus';
import { StandardVoiceBrain } from '@/services/voice/StandardVoiceBrain';
import { useInterviewVision } from '@/hooks/useInterviewVision';
import { VisionTelemetryHUD } from '@/components/vision/VisionTelemetryHUD';
import { useAntiCheat } from '@/hooks/useAntiCheat';
import { analyzeCandidateResponses } from '@/utils/assessmentScoring';

const VoiceAssistant: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const driveId = searchParams.get("driveId") || searchParams.get("drive") || "";
  const [collegeDrive, setCollegeDrive] = useState<CollegeScheduledDrive | null>(null);
  const [alreadyCompletedRecord, setAlreadyCompletedRecord] = useState<ScheduledDriveCandidate | null>(null);
  const [checkingAttemptLock, setCheckingAttemptLock] = useState<boolean>(!!driveId);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userEmail, setUserEmail] = useState<string>('');

  const standardBrainRef = useRef(new StandardVoiceBrain());
  const triggerEndInterviewRef = useRef<(() => void) | null>(null);

  const {
    status,
    connect,
    disconnect,
    isUserSpeaking,
    isAiSpeaking,
    isThinking,
    caption,
    userCaption,
    logs,
    errorDetails,
    sendHiddenContext,
    submitCurrentSpeech,
    speakText,
    setManualSubmitMode
  } = useGroqVoice({ brain: standardBrainRef.current });

  const { credits, hasGivenFeedback, isPremium, canTakeInterview, loading: creditsLoading, consumeCredit, refreshCredits, grantFeedbackCredits } = useInterviewCredits('voice');
  const { startTracking, stopTracking, resetCounter } = useTokenCounter();
  const [userContext, setUserContext] = useState<string>('');
  const [loadingContext, setLoadingContext] = useState(true);
  const [interviewMode, setInterviewMode] = useState<'voice' | 'coding'>('voice');

  // Role and company belong to college drives and ambassador interviews only.
  // A normal Pro interview is general; role and company practice lives in Elite.
  const [targetRole, setTargetRole] = useState<string>(() => searchParams.get("role") || "");
  const [customRole] = useState<string>(() => searchParams.get("topic") || searchParams.get("customRole") || "");
  const [interviewType, setInterviewType] = useState<string>(() => searchParams.get("type") || "Comprehensive Technical & Behavioral Mock");
  const [targetCompany, setTargetCompany] = useState<string>("Tryvoke");
  const [candidateProfileName, setCandidateProfileName] = useState<string>("Candidate");
  const [githubProjectsText, setGithubProjectsText] = useState<string>("");

  const isAmbassadorRole = 
    (collegeDrive?.targetRole || "").toLowerCase().includes("ambassador") ||
    (collegeDrive?.title || "").toLowerCase().includes("ambassador") ||
    (collegeDrive?.interviewType as string) === "campus_ambassador" ||
    targetRole.toLowerCase().includes("ambassador") ||
    customRole.toLowerCase().includes("ambassador") ||
    interviewType.toLowerCase().includes("ambassador") ||
    searchParams.get("type")?.toLowerCase().includes("ambassador") ||
    searchParams.get("role")?.toLowerCase().includes("ambassador");

  const isRoleHiringDrive =
    !isAmbassadorRole && (
      (collegeDrive?.interviewType as string) === "role_hiring" ||
      searchParams.get("type")?.toLowerCase() === "role_hiring"
    );

  const isOpenSequentialProDrive = isAmbassadorRole || isRoleHiringDrive;
  const isGeneralInterview = !collegeDrive && !driveId && !isAmbassadorRole;

  // Video & Camera state
  const videoRef = useRef<HTMLVideoElement>(null);
  const miniVideoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);

  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean>(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);

  // Vision & Non-Verbal Telemetry Engine
  const activeVisionVideoRef = interviewMode === 'coding' ? miniVideoRef : videoRef;
  const {
    telemetry: visionTelemetry,
    alerts: visionAlerts,
    getFinalVisionReport
  } = useInterviewVision({
    videoRef: activeVisionVideoRef,
    isActive: isCameraOn && status === LiveStatus.CONNECTED
  });

  // Browser Proctoring & Anti-Cheat Engine (Tab switch, window blur, DevTools, copy-paste)
  const { violationCount: antiCheatViolations, AntiCheatOverlay } = useAntiCheat({
    isActive: status === LiveStatus.CONNECTED,
    onTerminate: () => {
      console.warn('[VoiceAssistant] Interview terminated by AntiCheat (3 strikes exceeded)');
      toast.error('Interview terminated due to repeated tab switching or window blur violations. Recording attempt...');
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (triggerEndInterviewRef.current) {
        triggerEndInterviewRef.current();
      } else {
        disconnect();
      }
    }
  });

  // Coding State
  const [codeLanguage, setCodeLanguage] = useState<SupportedLanguage>("python");
  const [code, setCode] = useState<string>("# Write your solution here\ndef solve():\n    pass");
  const [codeOutput, setCodeOutput] = useState<string>("");
  const [isRunning, setIsRunning] = useState(false);
  const [problemStatement, setProblemStatement] = useState<string>("Waiting for technical problem statement...");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [evaluationStage, setEvaluationStage] = useState<string>("");
  /** Set while scoring has failed and is waiting for the candidate to try again. */
  const [retryScoring, setRetryScoring] = useState<(() => void) | null>(null);
  const submittedCodeRef = useRef<string>("");

  // Detailed Feedback State
  const [feedback, setFeedback] = useState<string | null>(null);

  // Mandatory College Interview Feedback State
  const [showMandatoryFeedback, setShowMandatoryFeedback] = useState(false);
  const [completedSessionId, setCompletedSessionId] = useState<string | null>(null);
  const [hasCompletedFeedback, setHasCompletedFeedback] = useState(false);
  const [ambassadorSubmissionComplete, setAmbassadorSubmissionComplete] = useState(false);
  const [isAllQuestionsDone, setIsAllQuestionsDone] = useState(false);
  const hasNotifiedCompletionRef = useRef(false);

  // Camera setup & stream management (medium resolution for crisp Vision AI & compact video uploads)
  const startCamera = async () => {
    try {
      console.log('[VoiceAssistant] Requesting camera and mic access...');
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: true
        });
      } catch {
        // Fallback to unconstrained video + audio so 30fps webcams / mobile devices never fail OverconstrainedError
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }
      mediaStreamRef.current = stream;
      setHasCameraPermission(true);
      setIsCameraOn(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      if (miniVideoRef.current) {
        miniVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('[VoiceAssistant] Camera/Mic access denied or error:', err);
      setHasCameraPermission(false);
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    setHasCameraPermission(false);
  };

  const toggleCamera = () => {
    if (mediaStreamRef.current) {
      const videoTracks = mediaStreamRef.current.getVideoTracks();
      if (videoTracks.length > 0) {
        const nextState = !videoTracks[0].enabled;
        videoTracks[0].enabled = nextState;
        setIsCameraOn(nextState);
      }
    }
  };

  const startVideoRecording = () => {
    if (!mediaStreamRef.current) return;
    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : 'video/mp4';

      // Compressed medium-quality bitrate (~428 kbps total => ~3 MB/min) to store many candidate interviews cleanly
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(mediaStreamRef.current, {
          mimeType,
          videoBitsPerSecond: 380000,
          audioBitsPerSecond: 48000
        });
      } catch {
        recorder = new MediaRecorder(mediaStreamRef.current, { mimeType });
      }
      videoChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          videoChunksRef.current.push(e.data);
        }
      };

      recorder.start(1000);
      videoRecorderRef.current = recorder;
      setIsRecordingVideo(true);
      console.log('[VoiceAssistant] Compressed medium-quality video recording started:', mimeType);
    } catch (e) {
      console.error('Failed to start candidate video recorder:', e);
    }
  };

  const stopVideoRecordingAsync = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = videoRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        setIsRecordingVideo(false);
        if (videoChunksRef.current.length > 0) {
          const mimeType = recorder?.mimeType || 'video/webm';
          resolve(new Blob(videoChunksRef.current, { type: mimeType }));
        } else {
          resolve(null);
        }
        return;
      }

      let resolved = false;
      const finish = () => {
        if (resolved) return;
        resolved = true;
        setIsRecordingVideo(false);
        if (videoChunksRef.current.length > 0) {
          const mimeType = recorder.mimeType || 'video/webm';
          resolve(new Blob(videoChunksRef.current, { type: mimeType }));
        } else {
          resolve(null);
        }
      };

      recorder.addEventListener('stop', finish, { once: true });
      try {
        recorder.requestData();
      } catch { }
      try {
        recorder.stop();
      } catch {
        finish();
      }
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
      const folder = userId || fallbackFolder || 'candidates';
      const fileExt = videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const cleanMime = fileExt === 'mp4' ? 'video/mp4' : 'video/webm';
      const filePath = `${folder}/interview-${sessionId}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('video-interviews')
        .upload(filePath, videoBlob, {
          contentType: cleanMime,
          upsert: true
        });

      if (uploadError) {
        console.warn('[VoiceAssistant] Video upload error:', uploadError);
        return null;
      }

      const { data: urlData } = supabase.storage
        .from('video-interviews')
        .getPublicUrl(filePath);

      console.log('[VoiceAssistant] ✅ Compressed interview video stored in Supabase:', urlData?.publicUrl);
      return urlData?.publicUrl || null;
    } catch (err) {
      console.warn('[VoiceAssistant] Video upload exception:', err);
      return null;
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      disconnect();
    };
  }, [disconnect]);

  // The lobby, the call and the coding view each mount their own video element, so check after every render.
  useEffect(() => {
    const stream = mediaStreamRef.current;
    if (!stream) return;
    [videoRef.current, miniVideoRef.current].forEach((video) => {
      if (video && video.srcObject !== stream) video.srcObject = stream;
    });
  });

  // Handle recording trigger on status change
  useEffect(() => {
    if (status === LiveStatus.CONNECTED) {
      startVideoRecording();
    } else if (status === LiveStatus.DISCONNECTED) {
      stopVideoRecordingAsync();
    }
  }, [status]);

  // While coding, people think aloud and go quiet, so answers are sent with the button instead.
  useEffect(() => {
    setManualSubmitMode(interviewMode === 'coding');
  }, [interviewMode, setManualSubmitMode]);

  // Dev Tool override
  useEffect(() => {
    const handleForceOpenEditor = () => {
      if (isOpenSequentialProDrive) {
        toast.info(
          isAmbassadorRole
            ? "Campus Ambassador interviews are non-technical (No coding required)."
            : "This open-link hiring interview uses conversational voice evaluation (No coding editor)."
        );
        return;
      }
      console.log("Dev Tool: Forcing Code Editor Open");
      setInterviewMode('coding');
      setProblemStatement("DEV OVERRIDE: Write a function to reverse a string. (This is a dev tool override, no real prompt was given by AI)");
      toast.success("💻 Dev Override: Code Editor Unlocked!");
    };
    window.addEventListener('dev:force-open-editor', handleForceOpenEditor);
    return () => window.removeEventListener('dev:force-open-editor', handleForceOpenEditor);
  }, [isOpenSequentialProDrive, isAmbassadorRole]);

  // Monitor logs for transition tokens and feedback
  useEffect(() => {
    if (logs.length > 0) {
      const lastMsg = logs[logs.length - 1];
      if (lastMsg.role === 'assistant') {

        // Handle START_CODING or explicit coding tags to transition to coding mode (suppressed for open-link sequential drives)
        const isCodingTrigger = 
          !isOpenSequentialProDrive && (
            lastMsg.text.includes('[START_CODING]') ||
            lastMsg.text.includes('[Coding Challenge') ||
            lastMsg.text.includes('[Coding Question')
          );

        if (isCodingTrigger) {
          if (interviewMode !== 'coding') {
            console.log("Transitioning to CODING mode");
            setInterviewMode('coding');

            const cleanText = lastMsg.text
              .replace(/\[START_CODING\]/gi, '')
              .replace(/\[Coding Challenge.*?\]:?/gi, '')
              .replace(/\[Coding Question.*?\]:?/gi, '')
              .replace(/\[.*?\]/g, '')
              .trim();
            setProblemStatement(cleanText || "Listen to the interviewer for the problem statement.");
            toast.info("💻 Coding phase started! Write and test your solution.");
          }
        }

        // Handle END_CODING
        if (lastMsg.text.includes('[END_CODING]')) {
          if (interviewMode !== 'voice') {
            console.log("Transitioning back to VOICE mode");
            setInterviewMode('voice');
            toast.success("✅ Coding phase completed. Switching back to voice dialogue.");
          }
        }

        // Handle DETAILED_FEEDBACK
        if (lastMsg.text.includes('[DETAILED_FEEDBACK]')) {
          const parts = lastMsg.text.split('[DETAILED_FEEDBACK]');
          if (parts.length > 1) {
            const feedbackContent = parts[1].trim();
            setFeedback(feedbackContent);
            toast("💡 New interviewer feedback available!");
          }
        }

        // Handle VERDICT / INTERVIEW_COMPLETE — AI signals all questions are done.
        // Do NOT auto-terminate: prompt the candidate to press End interview.
        if (
          lastMsg.text.includes('[INTERVIEW_COMPLETE]') ||
          lastMsg.text.includes('[VERDICT:PASS]') ||
          lastMsg.text.includes('[VERDICT:FAIL]')
        ) {
          setIsAllQuestionsDone(true);
          if (!hasNotifiedCompletionRef.current) {
            hasNotifiedCompletionRef.current = true;
            toast.success("All interview questions complete! Press End interview to finish and submit.", {
              duration: 12000,
            });
          }
        }
      }
    }
  }, [logs, interviewMode]);

  useEffect(() => {
    if (driveId) {
      navigate(`/college/assessment/${driveId}${window.location.search}`, { replace: true });
      return;
    }
    loadUserContext();
    startCamera();
  }, [driveId, navigate]);

  const [duration, setDuration] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isEndingRef = useRef(false);

  useEffect(() => {
    if (status === LiveStatus.CONNECTED) {
      timerRef.current = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [status]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && status === LiveStatus.CONNECTED && interviewMode === 'voice') {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        submitCurrentSpeech();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, interviewMode, submitCurrentSpeech]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const loadUserContext = async () => {
    try {
      console.log('[VoiceAssistant] Loading full profile, resume & GitHub context...');
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        console.error('[VoiceAssistant] No user found, redirecting to auth');
        const intended = window.location.pathname + window.location.search;
        navigate(`/auth?redirect=${encodeURIComponent(intended)}`);
        return;
      }

      setCurrentUser(user);
      if (user?.email) {
        setUserEmail(user.email);
      }

      if (user) {
        const profileCtx = await loadUserProfileContext();
        if (profileCtx) {
          setCandidateProfileName(profileCtx.fullName || user.email?.split("@")[0] || 'Candidate');
          if (profileCtx.context) {
            // The interview is general, so the role and company saved in the profile stay out of it.
            setGithubProjectsText(profileCtx.context.replace(/^Target (Role|Company): .*\n?/gm, ""));
          }
        }
      }

      // Check if launched for a College Placement Drive (always prefer fresh remote drive from Supabase)
      if (driveId) {
        const drive = await collegeService.getDriveByIdAsync(driveId);
        if (drive) {
          setCollegeDrive(drive);
          setTargetRole(drive.targetRole);
          setTargetCompany(drive.collegeName);
          setInterviewType("College Placement Assessment");
        }

        // Single-attempt enforcement: block retakes if this candidate already completed this drive
        if (user?.email) {
          const completed = await collegeService.hasCandidateCompletedDriveAsync(driveId, user.email);
          if (completed) {
            setAlreadyCompletedRecord(completed);
          }
        }
      }
    } catch (error) {
      console.error('[VoiceAssistant] Error loading context:', error);
    } finally {
      setLoadingContext(false);
      setCheckingAttemptLock(false);
    }
  };

  const handleStartConfiguredInterview = async () => {
    // Re-verify single-attempt lock before starting (prevents dual-tab bypass)
    const activeEmail = userEmail || currentUser?.email;
    if (driveId && activeEmail) {
      const completed = await collegeService.hasCandidateCompletedDriveAsync(driveId, activeEmail);
      if (completed) {
        setAlreadyCompletedRecord(completed);
        toast.error("You have already completed this interview. Re-attempts are not allowed.");
        return;
      }
    }

    if (!(await isInterviewerAvailable())) {
      toast.error(INTERVIEWER_UNAVAILABLE, { duration: 10000 });
      return;
    }

    submittedCodeRef.current = "";
    isEndingRef.current = false;
    setIsAllQuestionsDone(false);
    hasNotifiedCompletionRef.current = false;
    // Auto-start token tracking fresh every interview
    resetCounter();
    startTracking();

    const activeRole = customRole.trim() || targetRole;
    const activeCompany = targetCompany;

    let context = `Candidate Name: ${candidateProfileName}\n`;
    context += `INTERVIEW FOCUS: General technical and behavioral interview\n`;

    if (githubProjectsText) {
      context += `\n=== CANDIDATE RESUME & GITHUB PROJECTS CONTEXT ===\n${githubProjectsText}\n================================================\n`;
    }

    if (collegeDrive) {
      if (isAmbassadorRole) {
        const customNonTechQuestions = (collegeDrive.customQuestions || [])
          .filter((q: any) => q.type !== 'coding' && q.question?.trim())
          .map((q: any) => q.question.trim());

        const orderedQuestions = customNonTechQuestions.length > 0
          ? customNonTechQuestions
          : [
              "First, what do you know about Tryvoke and what problem does it solve for students?",
              "How will you promote Tryvoke across your campus to drive real student sign-ups and active interview practice?",
              "Suppose a student asks you, 'How do I use Tryvoke and why should I try it?' — explain step-by-step how you would guide them.",
              "If students say they are too busy with exams or assignments, how will you persuade them to take a 10-minute mock interview on Tryvoke?",
              "How would you organize a 100+ student offline Tryvoke workshop or drive in your college, including faculty/HOD approvals and Instagram/WhatsApp outreach?",
              "How will you balance your semester exams and classes with your weekly Campus Ambassador goals?"
            ];

        const greeting = `Hi ${candidateProfileName}, thanks for joining the Campus Ambassador interview for ${collegeDrive.collegeName}! I'm excited to chat with you today. To kick things off — ${orderedQuestions[0]}`;

        const ambassadorPrompt = `You are a warm, sharp Campus Growth & Student Ambassador Lead conducting a realistic 1-on-1 voice interview (NOT a robotic Q&A survey) for ${candidateProfileName} at ${collegeDrive.collegeName}.
[TARGET_QUESTIONS:${orderedQuestions.length}]

ORDERED QUESTION PLAN (Follow STRICTLY in exact sequence #1 -> #2 -> #3..., without skipping or shuffling — Question #1 was just asked in the greeting):
${orderedQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}

HOW TO INTERVIEW LIKE A REAL HUMAN:
1. CONVERSATIONAL & REACTIVE: Always react naturally in a few words to what the candidate just shared (acknowledge specific details, show curiosity, avoid robotic lines like "Thank you. Next question:").
2. PROBE WEAK OR GENERIC ANSWERS: Just like a real interviewer, if their answer to the current question is vague or lacks concrete specifics, ask ONE crisp follow-up question digging deeper into THAT SAME answer BEFORE moving to the next numbered question in sequence.
3. TRYVOKE / VOKE CHECK: Only if the current numbered question asks about Voke/Tryvoke and they don't know it, explain casually in 1 natural sentence ("No worries — Voke is an AI mock interview platform where students practice real voice/video interviews and get instant feedback") and proceed naturally.
4. STRICT QUESTION WHITELIST & ORDER: Ask ONLY the exact ${orderedQuestions.length} numbered topics listed in ORDERED QUESTION PLAN (#1 -> #2 -> #3...). NEVER invent or ask any extra, deselected, or outside topic that is not in the numbered list!
5. STRICTLY NON-TECHNICAL: NEVER ask coding, DSA, or engineering architecture questions.
6. SPOKEN LENGTH: Keep each reply natural & spoken-friendly (1-3 short sentences, max ~45 words) ending with ONE question.
7. NO EARLY ENDING: Do NOT finish until ALL ${orderedQuestions.length} numbered questions in the ORDERED QUESTION PLAN have been asked AND answered. Only once all ${orderedQuestions.length} topics are genuinely covered, thank them warmly, clearly tell them to click the red "End Interview" button on their screen to finish and submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' at the very end.`;

        setUserContext(ambassadorPrompt);

        if (!hasCameraPermission) {
          await startCamera();
        }

        connect({
          systemPrompt: ambassadorPrompt,
          initialGreeting: greeting
        });
        return;
      }

      if (isRoleHiringDrive) {
        const orderedQuestions = (collegeDrive.customQuestions || [])
          .filter((q: any) => q.question?.trim())
          .map((q: any) => q.question.trim());

        const roleLabel = collegeDrive.targetRole || activeRole || "this role";
        const hiringQuestions = orderedQuestions.length > 0
          ? orderedQuestions
          : [
              `First, introduce yourself briefly and tell me what draws you to the ${roleLabel} role at ${collegeDrive.collegeName}.`,
              `Walk me through your core hands-on skills relevant to ${roleLabel} and how you apply them in real work.`,
              `Tell me about a real project or task you owned from start to finish — what problem did you solve and how did you iterate after feedback?`,
              `How do you document your decisions, collaborate with teammates, and stay consistent with weekly deadlines?`
            ];

        const greeting = `Hi ${candidateProfileName}, thanks for joining the ${roleLabel} interview for ${collegeDrive.collegeName}! I'm excited to chat with you today. To kick things off — ${hiringQuestions[0]}`;

        const roleHiringPrompt = `You are a warm, sharp Lead Interviewer conducting a realistic 1-on-1 Pro voice interview (NOT a robotic survey) for ${candidateProfileName} applying for ${roleLabel} at ${collegeDrive.collegeName}.
[INTERVIEW_TRACK:ROLE_HIRING]
[TARGET_ROLE:${roleLabel}]
[TARGET_QUESTIONS:${hiringQuestions.length}]
${collegeDrive.instructions ? `ROLE BRIEF & FOCUS: ${collegeDrive.instructions}\n` : ''}
ORDERED QUESTION PLAN (Follow STRICTLY in exact sequence #1 -> #2 -> #3..., without skipping or shuffling — Question #1 was just asked in the greeting):
${hiringQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}

HOW TO INTERVIEW LIKE A REAL HUMAN:
1. CONVERSATIONAL & REACTIVE: React naturally in a few words to what the candidate actually shared before moving forward. Avoid robotic lines like "Thank you. Next question:".
2. PROBE FOR REAL HANDS-ON DEPTH: If their answer to the current question is vague or buzzword-only without concrete execution details, ask ONE crisp follow-up question digging deeper into THAT SAME answer BEFORE moving to the next numbered question.
3. STRICT QUESTION WHITELIST & ORDER: Ask ONLY the exact ${hiringQuestions.length} numbered topics listed in ORDERED QUESTION PLAN (#1 -> #2 -> #3...). NEVER invent or ask any outside, extra, or deselected question not in the numbered list!
4. ROLE-SPECIFIC (NO CODE EDITOR): Stay strictly focused on ${roleLabel} and the configured questions above. NEVER trigger algorithmic DSA coding editor challenges or Campus Ambassador promotion questions.
5. SPOKEN LENGTH: Keep each reply natural and conversational (1-3 short sentences, max ~45 words) ending with ONE question.
6. NO EARLY ENDING: Do NOT finish until ALL ${hiringQuestions.length} numbered questions in the ORDERED QUESTION PLAN have been asked AND answered. Only once all ${hiringQuestions.length} topics are genuinely covered, thank them warmly, clearly tell them to click the red "End Interview" button on their screen to finish and submit, and append '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]' at the very end.`;

        setUserContext(roleHiringPrompt);

        if (!hasCameraPermission) {
          await startCamera();
        }

        connect({
          systemPrompt: roleHiringPrompt,
          initialGreeting: greeting
        });
        return;
      }

      const activeUserEmail = userEmail || currentUser?.email || (collegeDrive?.targetEmails && collegeDrive.targetEmails[0]) || "student@voke.in";
      const sampledCustom = collegeService.sampleQuestionsForCandidate(collegeDrive, activeUserEmail);

      const fixedQuestions = [
        `Welcome ${candidateProfileName} to your official placement assessment for ${collegeDrive.collegeName}! To get started, please introduce yourself, your academic background, core technical skills, and key projects you have built.`,
        ...sampledCustom.map(q => {
          const isCoding = q.type === "coding";
          return isCoding 
            ? `[START_CODING] [Coding Challenge - Test algorithmic approach, data structure choice, and time/space complexity]: ${q.question}`
            : `[Theoretical Concept - Test conceptual depth and architectural clarity]: ${q.question}`;
        })
      ];

      console.log('[VoiceAssistant] Loaded Randomized College Assessment Questions (Theoretical & Coding):', fixedQuestions);

      setUserContext(`Institutional Placement Assessment for ${collegeDrive.collegeName}. Candidate: ${candidateProfileName}. Target Role: ${collegeDrive.targetRole}. Guidelines: For Coding questions, evaluate candidate's logical approach, edge cases, and time/space complexity. For Theoretical questions, evaluate architectural precision and depth.`);

      if (!hasCameraPermission) {
        await startCamera();
      }

      connect({
        systemPrompt: `Institutional Placement Assessment for ${collegeDrive.collegeName}. Candidate: ${candidateProfileName}. Target Role: ${collegeDrive.targetRole}`,
        initialGreeting: fixedQuestions[0],
        fixedQuestions: fixedQuestions
      });
      return;
    }

    if (isAmbassadorRole) {
      const greeting = `Welcome ${candidateProfileName}! Thanks for joining today's Campus Ambassador interview for ${activeCompany}. First, introduce yourself briefly and tell me what you know about Tryvoke and what it helps students achieve.`;
      
      const ambassadorPrompt = `You are an expert Campus Growth & Student Ambassador Lead conducting a non-technical community leadership interview for ${candidateProfileName} at ${activeCompany}.
[TARGET_QUESTIONS:6]

ORDERED QUESTION PLAN:
1. What do you know about Tryvoke and what problem does it solve for students?
2. How will you promote Tryvoke across your campus to get real student sign-ups and active interview practice?
3. Suppose a student asks, 'How do I use Tryvoke and why should I try it?' — explain step-by-step how you would guide them.
4. If students say they are too busy with assignments or exams, how will you persuade them to take a 10-minute mock interview on Tryvoke?
5. Walk us through organizing a 100+ student offline Tryvoke workshop, including HOD/faculty permissions and WhatsApp/Instagram outreach.
6. How will you balance your semester exams with your weekly Tryvoke Campus Ambassador targets?

CRITICAL GUIDELINES:
- FIRST CHECK ON TRYVOKE: If the candidate doesn't know what Tryvoke is, explain it in ONE crisp sentence ("Tryvoke is an AI-powered mock interview and campus placement readiness platform that gives students realistic voice and video interview practice with instant evaluation.") and immediately ask how they'd promote it on campus.
- STRICTLY CONCISE: Maximum 1 to 2 short sentences (under 35 words total). Ask ONE direct question per turn.
- NEVER ask coding questions, algorithmic puzzles, or ask to write code.
- Once all 6 questions are covered, say thank you warmly, tell the candidate to click the red "End Interview" button on their screen to finish and submit, and end with '[INTERVIEW_COMPLETE] [VERDICT:PASS]' or '[INTERVIEW_COMPLETE] [VERDICT:FAIL]'.`;

      setUserContext(ambassadorPrompt);

      if (!hasCameraPermission) {
        await startCamera();
      }

      connect({
        systemPrompt: ambassadorPrompt,
        initialGreeting: greeting
      });
      return;
    }

    context += `\nINSTRUCTION: You are an expert lead interviewer conducting a realistic general technical and behavioral interview with ${candidateProfileName}. This interview is NOT for any particular company, job title or seniority: never name a company you represent or a position being filled. Match the topics and difficulty to the skills and experience in their resume and projects.
CRITICAL INTERVIEW GUIDELINES:
1. STRICTLY CRISP & CONCISE: Ask maximum 1 to 2 short sentences (under 30 words total). No long speeches, no monologue, no repeating what the candidate said.
2. DEEP RESUME & GITHUB PROJECT VERIFICATION: Ask questions targeting the candidate's real GitHub projects BY NAME and the technologies listed in their resume.
3. SINGLE DIRECT QUESTION: Always end with exactly ONE clear, sharp technical question.
4. MANDATORY QUESTION PROGRESSION — Follow this STRICTLY in order:
   - Phase 1: Verbal Introduction & Background Screening.
   - Phase 2: Theoretical & Architectural Depth (MANDATORY THEORETICAL PHASE).
     * Ask deep conceptual questions on language runtimes, memory model, concurrency, database indexing, caching strategies, and distributed architecture.
     * DO NOT ask coding problems, DSA puzzle challenges (e.g. reverse linked list, two sum), or ask candidate to write code in this phase.
     * Test conceptual depth, tradeoffs, and design thinking purely through verbal dialogue.
   - Phase 3: Coding Assessment (ONLY when SYSTEM NOTE explicitly signals theoretical portion is complete).
     * In that turn, output [START_CODING] and present ONE strict Data Structures & Algorithms coding challenge with clear statement, input format, and output format.
5. INTERVIEW LENGTH: After coding round is complete (candidate submits code or explains solution), thank them, tell them to click the red "End Interview" button on their screen to finish and submit, and end with "[VERDICT:PASS]" or "[VERDICT:FAIL]".`;

    setUserContext(context);

    if (!hasCameraPermission) {
      await startCamera();
    }

    const greeting = `Welcome ${candidateProfileName}! Thanks for joining today's interview. To get started, please introduce yourself, tell me about your technical background, and give me a brief overview of the main projects on your resume.`;

    connect({
      systemPrompt: context,
      initialGreeting: greeting
    });
  };

  const handleEndInterview = async () => {
    if (isSaving) return;
    if (logs.length === 0) {
      toast.error("No conversation recorded to analyze yet.");
      return;
    }

    isEndingRef.current = true;
    disconnect();
    setIsSaving(true);
    setEvaluationStage("Saving response transcript & uploading interview video...");
    const videoBlob = await stopVideoRecordingAsync();

    const activeRole = customRole.trim() || targetRole;
    const sessionRole = isGeneralInterview || !activeRole ? "Pro Interview" : `${activeRole} (${targetCompany})`;

    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    const activeEmail = (user?.email || userEmail || currentUser?.email || (collegeDrive?.targetEmails && collegeDrive.targetEmails[0]) || "student@voke.in").toLowerCase().trim();
    const candidateName = candidateProfileName || user?.user_metadata?.full_name || activeEmail.split("@")[0].replace(/[._]/g, " ");

    let sessionId = crypto.randomUUID();

    // Start bounded video upload (wait up to 35s) in parallel with AI evaluation; backfill late uploads
    const rawVideoUploadPromise = uploadCandidateVideoToSupabase(
      videoBlob,
      sessionId,
      user?.id || currentUser?.id,
      collegeDrive?.id || driveId || 'candidates'
    );
    const videoUploadPromise = Promise.race([
      rawVideoUploadPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 35000))
    ]);
    setEvaluationStage("Analyzing speech transcript & evaluation metrics...");

    try {
      const userLogs = logs.filter(log => log.role === 'user');
      const userResponses = userLogs.map(log => (log.text || '').trim()).filter(Boolean);
      const userSpeechLength = userResponses.reduce((sum, text) => sum + text.length, 0);

      const {
        totalResponses,
        dontKnowCount,
        substantiveCount,
        isSevereFailure,
        baselineScore: calculatedScore,
      } = analyzeCandidateResponses(userResponses);

      let evaluation: any = {
        score: calculatedScore,
        feedback: isSevereFailure
          ? "The candidate struggled to demonstrate fundamental knowledge for this role, repeatedly responding with 'I don't know' or providing non-substantive responses."
          : calculatedScore < 60
          ? "The candidate attempted the interview but showed gaps in core concepts and depth. Further structured preparation is recommended."
          : "Candidate demonstrated solid foundational competencies and engaged consistently with the interview prompts.",
        strengths: isSevereFailure
          ? ["Attempted the scheduled session"]
          : substantiveCount > 0
          ? ["Engaged with technical interview prompts", "Active participation during questioning"]
          : ["Session initiated"],
        weaknesses: isSevereFailure
          ? ["Inability to explain fundamental computer science and programming concepts", "High frequency of unanswered questions ('I don't know')", "Complete lack of technical depth required for the role"]
          : ["Deepen edge-case coverage in technical problems", "Elaborate more on architectural and implementation trade-offs"],
        metrics: {
          communication: isSevereFailure ? Math.min(30, calculatedScore + 5) : Math.min(90, calculatedScore + 4),
          problem_solving: isSevereFailure ? Math.min(25, calculatedScore) : Math.max(50, calculatedScore - 2),
        },
        six_q_score: {
          iq: calculatedScore,
          eq: isSevereFailure ? Math.min(35, calculatedScore + 5) : Math.min(95, calculatedScore + 5),
          cq: isSevereFailure ? Math.min(30, calculatedScore) : Math.min(90, calculatedScore + 2),
          aq: isSevereFailure ? Math.min(25, calculatedScore) : Math.min(85, calculatedScore),
          sq: isSevereFailure ? Math.min(30, calculatedScore) : Math.min(88, calculatedScore + 3),
          mq: isSevereFailure ? Math.min(25, calculatedScore) : Math.min(92, calculatedScore + 4)
        },
        personality_cluster: isSevereFailure ? "Needs Substantial Foundation" : calculatedScore >= 75 ? "Analytical Architect" : "Developing Explorer"
      };

      setEvaluationStage("Generating 6Q competency matrix & scorecard...");

      // Generate final client-side computer vision telemetry report
      const visionReport = getFinalVisionReport();
      if (visionReport) {
        evaluation.visionTelemetry = visionReport;
        evaluation.body_language_score = visionReport.overallNonVerbalScore;
      }

      // Score the interview. If the AI cannot be reached the candidate can retry; a score is never guessed.
      if (userResponses.length > 0 && userSpeechLength > 0) {
        const formattedMessages = logs.map(log => ({
          role: log.role,
          content: log.text
        }));
        if (submittedCodeRef.current) {
          formattedMessages.push({ role: 'user', content: `Code I submitted:\n${submittedCodeRef.current}` });
        }

        let remoteEval: any = null;
        for (let attempt = 1; !remoteEval; attempt++) {
          const { data, error } = await supabase.functions.invoke('evaluate-interview', {
            body: {
              messages: formattedMessages,
              interview_type: isGeneralInterview || !activeRole ? "Pro Interview" : `Pro Interview - ${activeRole}`,
              visionTelemetry: visionReport
            }
          }).catch((err) => ({ data: null, error: err }));
          if (!error && typeof (data?.score ?? data?.overall_score) === 'number') {
            remoteEval = data;
          } else if (attempt % 2 === 1) {
            await new Promise((resolve) => setTimeout(resolve, 2500));
          } else {
            await new Promise<void>((resolve) => setRetryScoring(() => resolve));
            setRetryScoring(null);
          }
        }

        let finalScoreVal = typeof remoteEval.score === "number" ? remoteEval.score : (remoteEval.overall_score ?? evaluation.score);
        
        // STRICT ENFORCEMENT: If candidate said "don't know" repeatedly or gave no substantive answers,
        // cap score strictly to prevent false positive pass verdicts!
        if (isSevereFailure) {
          finalScoreVal = Math.min(finalScoreVal, 28);
        }

        evaluation = {
          ...evaluation,
          ...remoteEval,
          score: finalScoreVal,
          visionTelemetry: visionReport || remoteEval.visionTelemetry || evaluation.visionTelemetry,
          body_language_score: visionReport?.overallNonVerbalScore ?? remoteEval.body_language_score ?? evaluation.body_language_score,
          feedback: (isSevereFailure && (!remoteEval.feedback || remoteEval.feedback.length < 20))
            ? "The candidate struggled to demonstrate fundamental knowledge for this role, repeatedly responding with 'I don't know' or non-substantive responses."
            : remoteEval.feedback || evaluation.feedback
        };
      }

      if (antiCheatViolations > 0) {
        evaluation.antiCheatViolations = antiCheatViolations;
        evaluation.score = Math.max(10, evaluation.score - (antiCheatViolations * 12));
        evaluation.weaknesses = [
          ...(evaluation.weaknesses || []),
          `Candidate triggered ${antiCheatViolations} proctoring alert${antiCheatViolations > 1 ? 's' : ''} (tab switching or losing window focus during questions).`
        ];
      }

      // Wait for bounded video upload right before saving session & college drive record
      const uploadedVideoUrl = await videoUploadPromise;

      const serializedTranscript = logs.map((log, idx) => ({
        id: log.id || `voice-turn-${idx}`,
        role: (log.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: String(log.text || ''),
        timestamp: log.timestamp instanceof Date
          ? log.timestamp.toISOString()
          : (log.timestamp ? String(log.timestamp) : new Date().toISOString()),
      }));

      // Build complete session object
      const effectiveUserId = user?.id || currentUser?.id || null;
      const sessionPayload = {
        id: sessionId,
        user_id: effectiveUserId,
        role: sessionRole,
        time_limit_minutes: Math.ceil(duration / 60) || 1,
        status: 'completed',
        interview_type: (collegeDrive || driveId) ? 'college_assessment' : 'pro_interview',
        interview_mode: interviewMode === 'coding' ? 'mixed' : 'pro_interview',
        transcript: serializedTranscript,
        total_duration_seconds: duration,
        created_at: new Date().toISOString(),
        overall_score: evaluation.score || 0,
        delivery_score: evaluation.metrics?.communication || 0,
        confidence_score: evaluation.metrics?.problem_solving || 0,
        feedback_summary: evaluation.feedback || "",
        whats_good: evaluation.strengths || [],
        whats_wrong: evaluation.weaknesses || [],
        six_q_score: evaluation.six_q_score || null,
        personality_cluster: evaluation.personality_cluster || null,
        body_language_score: visionReport?.overallNonVerbalScore || null,
        vision_report: visionReport || null,
        analysis_result: {
          ...evaluation,
          video_url: uploadedVideoUrl || null
        }
      };

      // Always save to localStorage so admin/session cache stays synced
      try {
        localStorage.setItem(`voke_voice_session_${sessionId}`, JSON.stringify(sessionPayload));
        localStorage.setItem("voke_last_voice_session", JSON.stringify(sessionPayload));
      } catch (storageErr) {
        console.warn("[VoiceAssistant] Local storage cache warning:", storageErr);
      }

      // Attempt Supabase insert safely if user authenticated (without non-existent top-level video_url column)
      if (effectiveUserId) {
        try {
          const { data: insertedData, error: dbError } = await supabase
            .from('interview_sessions')
            .insert({
              id: sessionId,
              user_id: effectiveUserId,
              role: sessionRole,
              time_limit_minutes: Math.ceil(duration / 60) || 1,
              status: 'completed',
              interview_type: (collegeDrive || driveId) ? 'college_assessment' : 'pro_interview',
              interview_mode: interviewMode === 'coding' ? 'mixed' : 'pro_interview',
              transcript: serializedTranscript,
              total_duration_seconds: duration,
              created_at: new Date().toISOString(),
              overall_score: evaluation.score || 0,
              delivery_score: evaluation.metrics?.communication || 0,
              confidence_score: evaluation.metrics?.problem_solving || 0,
              feedback_summary: evaluation.feedback || "",
              whats_good: evaluation.strengths || [],
              whats_wrong: evaluation.weaknesses || [],
              six_q_score: evaluation.six_q_score || null,
              personality_cluster: evaluation.personality_cluster || null,
              body_language_summary: visionReport?.overallNonVerbalScore != null
                ? `Non-Verbal Score: ${visionReport.overallNonVerbalScore}%`
                : null,
              analysis_result: {
                ...evaluation,
                body_language_score: visionReport?.overallNonVerbalScore || null,
                vision_report: visionReport || null,
                video_url: uploadedVideoUrl || null
              }
            } as any)
            .select()
            .single();

          if (insertedData?.id) {
            sessionId = insertedData.id;
            sessionPayload.id = insertedData.id;
            try {
              localStorage.setItem(`voke_voice_session_${sessionId}`, JSON.stringify(sessionPayload));
              localStorage.setItem("voke_last_voice_session", JSON.stringify(sessionPayload));
            } catch { }
          } else if (dbError) {
            console.warn("[VoiceAssistant] DB insert notice:", dbError);
          }
        } catch (dbErr) {
          console.warn("[VoiceAssistant] Supabase session insert error:", dbErr);
        }
      }

      // Synchronize candidate score, transcript, and selection status to College Admin Portal (awaited!)
      const effectiveDriveId = collegeDrive?.id || driveId;
      if (effectiveDriveId) {
        setEvaluationStage("Syncing official assessment record to Placement Portal...");
        try {
          const finalScore = typeof evaluation.score === "number" ? Math.max(0, Math.min(100, Math.round(evaluation.score))) : 0;
          const benchmark = collegeDrive?.passingScore || 75;
          const isPassed = !isSevereFailure && antiCheatViolations < 3 && finalScore >= benchmark;
          const selectionVerdict: "SELECTED" | "NOT_SELECTED" = isPassed ? "SELECTED" : "NOT_SELECTED";

          const driveResultPayload = {
            driveId: effectiveDriveId,
            driveSnapshot: collegeDrive || {
              id: effectiveDriveId,
              collegeName: targetCompany,
              title: customRole || targetRole || "Placement Drive",
              targetRole: targetRole || "Candidate",
              interviewType: (isAmbassadorRole ? "campus_ambassador" : isRoleHiringDrive ? "role_hiring" : "technical_ai") as any,
              passingScore: benchmark,
            },
            studentEmail: activeEmail,
            studentName: candidateName,
            score: finalScore,
            isPassed,
            selectionVerdict,
            durationMinutes: Math.ceil(duration / 60) || 1,
            feedback: evaluation.feedback || (isPassed ? "Candidate exceeded institutional passing criteria with strong depth." : "Below benchmark score threshold."),
            detailedScores: {
              communication: evaluation.metrics?.communication,
              problemSolving: evaluation.metrics?.problem_solving,
              confidence: visionReport?.overallNonVerbalScore
            },
            transcript: serializedTranscript,
            visionReport: visionReport || undefined,
            antiCheatViolations,
            videoUrl: uploadedVideoUrl || undefined
          };

          const syncResult = await collegeService.recordStudentDriveResultAsync(driveResultPayload);

          // If upload exceeded 35s cap but finished in background, backfill videoUrl once done
          if (!uploadedVideoUrl && videoBlob && videoBlob.size > 0) {
            rawVideoUploadPromise.then((lateUrl) => {
              if (lateUrl) {
                void collegeService.recordStudentDriveResultAsync({
                  ...driveResultPayload,
                  videoUrl: lateUrl,
                });
              }
            }).catch(() => {});
          }

          if (!syncResult.synced) {
            toast.error("Your interview could not be saved to the Placement Portal. A copy is on this device; please tell your placement team.", { duration: 15000 });
          }

          try {
            const calSaved = localStorage.getItem("voke_user_calendar_events_v2");
            if (calSaved) {
              const calEvents = JSON.parse(calSaved);
              const filteredCal = calEvents.filter((e: any) =>
                e.id !== `college-drive-${effectiveDriveId}` &&
                e.id !== effectiveDriveId &&
                (!e.link || !e.link.includes(effectiveDriveId))
              );
              localStorage.setItem("voke_user_calendar_events_v2", JSON.stringify(filteredCal));
            }
          } catch (e) { }

          // For open-link sequential drives (Ambassador / Role Hiring): NEVER show score/evaluation to candidate (stored silently in Supabase)
          if (!isOpenSequentialProDrive) {
            toast.success(`Assessment Submitted! Recorded Score: ${finalScore}%. Your evaluation scorecard is ready.`, { duration: 6000 });
          }
        } catch (colSyncErr) {
          console.error("College sync error:", colSyncErr);
        }
      }

      if (!collegeDrive && !driveId) {
        await consumeCredit().catch(() => {});
      }

    } catch (error: any) {
      console.error("Error finalizing session:", error);
    } finally {
      setIsSaving(false);
      stopCamera();
      setCompletedSessionId(sessionId);
      // The compulsory feedback form is only for college drive interviews.
      if (isOpenSequentialProDrive) {
        toast.success("Interview completed! Please fill out the compulsory feedback form to finalize your submission.");
        setShowMandatoryFeedback(true);
      } else if (collegeDrive || driveId) {
        toast.success("Interview completed! Please submit feedback to view your official evaluation scorecard.");
        setShowMandatoryFeedback(true);
      } else {
        toast.success("Interview completed!");
        navigate(sessionId ? `/voice-interview/results/${sessionId}` : '/dashboard');
      }
    }
  };

  triggerEndInterviewRef.current = () => {
    if (logs.length > 0 && !isEndingRef.current && !isSaving) {
      void handleEndInterview();
    } else {
      disconnect();
    }
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    setCodeOutput("Executing code...\n");
    try {
      await executeCode(code, codeLanguage,
        (log) => setCodeOutput(prev => prev === "Executing code...\n" ? log : prev + log),
        () => { },
        ""
      );
    } catch (err: any) {
      setCodeOutput(`Error: ${err.message}`);
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmitCode = async () => {
    setIsSubmitting(true);
    try {
      const prompt = `USER SUBMITTED CODE (${codeLanguage}):\n\`\`\`${codeLanguage}\n${code}\n\`\`\`\n\nOUTPUT:\n${codeOutput}\n\nINSTRUCTION: Review this code. Do NOT simply accept it or say it's correct. Ask a SOCRATIC QUESTION about their implementation choices, efficiency, Big-O complexity, or edge cases. Engage in a realistic technical discussion.`;
      submittedCodeRef.current = `(${codeLanguage})\n${code}\nOutput: ${codeOutput || 'none'}`;
      await sendHiddenContext(prompt);
      toast.success("Code submitted for discussion with the interviewer!");
    } catch (e) {
      toast.error("Failed to submit code");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isConnected = status === LiveStatus.CONNECTED;
  const isConnecting = status === LiveStatus.CONNECTING;
  const isInCall = isConnected || isConnecting;

  const interviewerName = isAmbassadorRole
    ? "Campus Ambassador Lead"
    : isRoleHiringDrive
      ? `${collegeDrive?.targetRole || targetRole} Hiring Lead`
      : "AI interviewer";
  const interviewerMood: InterviewerMood = isAiSpeaking ? "speaking" : isThinking ? "thinking" : isConnected ? "listening" : "idle";

  // Subtitles follow whoever spoke last; the interviewer's line stays up until the candidate answers.
  const isYourLine = !isAiSpeaking && !!userCaption;
  const subtitle = {
    speaker: isYourLine ? "You" : interviewerName,
    text: (isYourLine ? userCaption : caption).replace(/[*_`#]+/g, "").trim(),
    isYou: isYourLine,
  };

  const lastQuestion = [...logs].reverse().find((l) => l.role === "assistant")?.text;

  const openCodeEditor = () => {
    setInterviewMode("coding");
    if ((!problemStatement || problemStatement.includes("Listen to the interviewer")) && lastQuestion) {
      const clean = lastQuestion.replace(/\[.*?\]/g, "").trim();
      if (clean) setProblemStatement(clean);
    }
  };

  useEffect(() => {
    if (isConnected) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(err => console.log("Fullscreen request failed", err));
      }
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(err => console.log("Exit fullscreen failed", err));
      }
    }
  }, [isConnected]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isConnected) {
        toast.warning("Warning: Window changed", {
          description: "Leaving the interview window is tracked. Please remain on this screen.",
          duration: 6000,
        });
      }
    };
    
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isConnected]);

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-x-clip bg-background font-sans text-foreground select-none",
        isInCall && interviewMode === "voice" ? "h-[100dvh] min-h-[600px]" : "min-h-[100dvh]"
      )}
    >
      <header className="z-30 flex h-16 w-full shrink-0 items-center justify-between gap-3 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to dashboard"
            title="Back to dashboard"
            onClick={() => {
              if (showMandatoryFeedback && !hasCompletedFeedback) {
                toast.error("Please complete the compulsory interview feedback before exiting.");
                return;
              }
              navigate('/dashboard');
            }}
            className="h-10 w-10 shrink-0 cursor-pointer rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-foreground">
              {isGeneralInterview ? "Pro Interview" : customRole.trim() || targetRole || "Interview"}
            </p>
            {!isGeneralInterview && (
              <p className="truncate text-[13px] text-muted-foreground">
                {isAmbassadorRole ? "Campus Ambassador interview" : `${targetCompany} interview`}
                {collegeDrive ? `, passing score ${collegeDrive.passingScore || 75}%` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {isConnected && (
            <>
              <span className="flex items-center gap-2 px-2 text-sm font-medium tabular-nums text-foreground" title="This interview is being recorded">
                <span className="h-2 w-2 rounded-full bg-[#D93A2F]" />
                <span className="sr-only">Recording</span>
                {formatTime(duration)}
              </span>
              {!collegeDrive && !driveId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.reload()}
                  className="h-10 cursor-pointer rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Leave without submitting and start over"
                >
                  <RefreshCw className="h-4 w-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Start over</span>
                </Button>
              )}
            </>
          )}
          <ThemeToggle />
        </div>
      </header>

      {/* Main Container Area */}
      <div className="relative z-10 flex min-h-0 w-full flex-1 flex-col">

        {/* Credits Gate / Loading / Single-Attempt Lock Screen */}
        {(checkingAttemptLock || loadingContext || (creditsLoading && !driveId && !collegeDrive)) ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 gap-4">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground font-medium animate-pulse">
              Preparing your interview room...
            </p>
          </div>
        ) : ambassadorSubmissionComplete ? (
          <div className="flex-1 flex items-center justify-center p-4 md:p-8">
            <div className="max-w-lg w-full bg-card border border-border rounded-3xl p-8 text-center shadow-xl space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-500">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs px-3 py-1">
                  Submission Complete
                </Badge>
                <h2 className="text-2xl font-bold text-foreground">Thank You for Your Interview!</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Your {isAmbassadorRole ? "Campus Ambassador" : (collegeDrive?.targetRole || targetRole)} interview recording and compulsory feedback for{" "}
                  <span className="font-semibold text-foreground">{collegeDrive?.collegeName || targetCompany}</span> have been submitted successfully. Our placement &amp; hiring team will review your responses and reach out shortly.
                </p>
              </div>
              <Button
                onClick={() => navigate("/dashboard")}
                className="w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Return to Dashboard
              </Button>
            </div>
          </div>
        ) : alreadyCompletedRecord ? (
          <div className="flex-1 flex items-center justify-center p-4 md:p-8">
            <div className="max-w-lg w-full bg-card border border-border rounded-3xl p-8 text-center shadow-xl space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-500">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-xs px-3 py-1">
                  Single Attempt Only
                </Badge>
                <h2 className="text-2xl font-bold text-foreground">Interview Already Completed</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  You have already submitted this assessment for{" "}
                  <span className="font-semibold text-foreground">{collegeDrive?.title || targetRole}</span>
                  {alreadyCompletedRecord.studentEmail ? ` as ${alreadyCompletedRecord.studentEmail}` : ""}.
                  Re-taking the interview from the same drive link is not permitted.
                </p>
              </div>
              {!isOpenSequentialProDrive && typeof alreadyCompletedRecord.score === "number" && (
                <div className="bg-muted/50 border border-border rounded-2xl p-4 flex items-center justify-around text-sm">
                  <div>
                    <div className="text-xs text-muted-foreground">Recorded Score</div>
                    <div className="text-xl font-bold text-foreground">{alreadyCompletedRecord.score}%</div>
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div>
                    <div className="text-xs text-muted-foreground">Status</div>
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      Submitted
                    </div>
                  </div>
                </div>
              )}
              <Button
                onClick={() => navigate("/dashboard")}
                className="w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Return to Dashboard
              </Button>
            </div>
          </div>
        ) : !canTakeInterview && !isSaving && !collegeDrive && !driveId ? (
          <div className="flex-1 flex items-center justify-center p-4 md:p-8">
            <InterviewGate
              credits={credits}
              hasGivenFeedback={hasGivenFeedback}
              isPremium={isPremium}
              onFeedbackSuccess={refreshCredits}
              grantFeedbackCredits={grantFeedbackCredits}
            />
          </div>
        ) : (

          !isInCall ? (
            <CallLobby
              name={candidateProfileName}
              videoRef={videoRef}
              stream={mediaStreamRef.current}
              isCameraOn={isCameraOn}
              hasCameraPermission={hasCameraPermission}
              onToggleCamera={toggleCamera}
              onRequestCamera={startCamera}
              onStart={handleStartConfiguredInterview}
            />
          ) : interviewMode === 'voice' ? (
            <CallRoom
              interviewerName={interviewerName}
              candidateName={candidateProfileName}
              mood={interviewerMood}
              isConnecting={isConnecting}
              isCandidateSpeaking={isUserSpeaking && interviewerMood === "listening"}
              subtitle={subtitle}
              videoRef={videoRef}
              isCameraOn={isCameraOn}
              hasCameraPermission={hasCameraPermission}
              onToggleCamera={toggleCamera}
              onRequestCamera={startCamera}
              onRepeat={() => lastQuestion && speakText(lastQuestion)}
              canRepeat={!!lastQuestion && !isAiSpeaking && !isThinking}
              onSendAnswer={submitCurrentSpeech}
              onOpenEditor={isOpenSequentialProDrive ? undefined : openCodeEditor}
              onEnd={handleEndInterview}
              isEnding={isSaving}
              isFinished={isAllQuestionsDone}
              feedback={feedback}
              overlay={<VisionTelemetryHUD telemetry={visionTelemetry} alerts={visionAlerts} />}
            />
            ) : (
              /* --- LIVE CODING SPLIT IDE STAGE --- */
              <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full flex-1 flex-col gap-3 px-3 pb-3 sm:px-5 sm:pb-4">

                {/* Top Coding Header & Controls */}
                <div className="flex items-center justify-between flex-wrap gap-3 rounded-2xl border border-border bg-card p-2.5">
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setInterviewMode('voice')}
                      className="rounded-xl text-xs font-semibold gap-1.5 border-border bg-secondary/50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to call</span>
                    </Button>

                    <div className="h-4 w-[1px] bg-border hidden sm:block" />

                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <Code2 className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                      <span>Coding round</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={codeLanguage}
                      onChange={(e) => setCodeLanguage(e.target.value as SupportedLanguage)}
                      className="text-xs px-2.5 py-1.5 rounded-xl bg-background border border-border font-medium focus:outline-none"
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
                      disabled={isRunning}
                      className="rounded-xl text-xs font-semibold border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 gap-1.5"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isRunning ? "Running..." : "Run Code"}</span>
                    </Button>

                    <Button
                      size="sm"
                      onClick={handleSubmitCode}
                      disabled={isSubmitting}
                      className="rounded-xl text-xs font-semibold bg-foreground text-background hover:bg-foreground/85 gap-1.5"
                    >
                      <Send className="w-3 h-3" />
                      <span>Submit and discuss</span>
                    </Button>
                  </div>
                </div>

                {/* Resizable Code & Challenge Workspace */}
                <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card">

                  {/* Left Panel: Problem Statement & Webcam Mini PiP */}
                  <ResizablePanel defaultSize={35} minSize={25} className="flex flex-col border-r border-border/80 bg-background/50">
                    {/* The call carries on beside the problem */}
                    <div className="grid h-36 shrink-0 grid-cols-2 gap-1.5 p-1.5">
                      <div className="relative overflow-hidden rounded-xl">
                        <InterviewerVoice compact mood={interviewerMood} words={isAiSpeaking ? caption : ""} isCandidateSpeaking={isUserSpeaking && interviewerMood === "listening"} />
                        <VoiceBars active={isAiSpeaking} className="absolute bottom-2.5 left-2.5 text-white" />
                      </div>
                      <div className="relative overflow-hidden rounded-xl bg-[#1C2B26]">
                        <video
                          ref={miniVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className={cn("h-full w-full -scale-x-100 object-cover", !(hasCameraPermission && isCameraOn) && "invisible")}
                        />
                        {hasCameraPermission && isCameraOn
                          ? <VisionTelemetryHUD telemetry={visionTelemetry} alerts={visionAlerts} variant="minimal" />
                          : <CameraOff name={candidateProfileName} compact />}
                        <VoiceBars active={isUserSpeaking && interviewerMood === "listening"} className="absolute bottom-2.5 left-2.5 text-white" />
                      </div>
                    </div>

                    {/* Problem Statement Text */}
                    <div className="flex-1 overflow-y-auto p-4 text-xs sm:text-sm text-foreground leading-relaxed space-y-4">
                      <div>
                        <h2 className="mb-2 flex items-center gap-2 text-base font-semibold text-foreground">
                          <BookOpen className="h-4 w-4 text-[#0F6B38] dark:text-emerald-400" /> Problem
                        </h2>
                        <div className="prose dark:prose-invert prose-xs max-w-none text-foreground whitespace-pre-wrap">
                          {problemStatement}
                        </div>
                      </div>

                      {feedback && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1 text-xs">
                            Interviewer Note:
                          </div>
                          <div className="prose dark:prose-invert prose-xs text-foreground">
                            <ReactMarkdown>{feedback}</ReactMarkdown>
                          </div>
                        </div>
                      )}
                    </div>
                  </ResizablePanel>

                  <ResizableHandle />

                  {/* Right Panel: Monaco Editor & Output Terminal */}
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
                          fontFamily: "JetBrains Mono, Menlo, Monaco, Consolas, monospace",
                          padding: { top: 14 },
                          scrollBeyondLastLine: false,
                          smoothScrolling: true,
                        }}
                      />
                    </div>

                    {/* Output Terminal */}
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
                        <pre className="whitespace-pre-wrap">{codeOutput || "Click 'Run Code' to execute and inspect output..."}</pre>
                      </ScrollArea>
                    </div>
                  </ResizablePanel>
                </ResizablePanelGroup>

                {/* Subtitles and call controls while coding */}
                <div className="flex min-h-[4.5rem] shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-border bg-card px-4 py-3">
                  <div className="min-w-0 flex-1 basis-72">
                    <p className="text-[13px] font-semibold text-[#0F6B38] dark:text-emerald-400">{subtitle.speaker}</p>
                    <div className="flex max-h-[2.9em] flex-col justify-end overflow-hidden text-sm leading-[1.45] text-foreground">
                      <p>{subtitle.text || (isThinking ? "Thinking about your answer" : "Explain your approach out loud as you code.")}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={submitCurrentSpeech}
                      disabled={isAiSpeaking || isThinking}
                      className="h-10 cursor-pointer rounded-full bg-[#0F6B38] px-5 text-sm font-semibold text-white hover:bg-[#0B572D]"
                    >
                      I've finished answering
                    </Button>
                    {!isAmbassadorRole && (
                      <Button
                        onClick={handleEndInterview}
                        disabled={isSaving}
                        className="h-10 cursor-pointer rounded-full bg-[#D93A2F] px-5 text-sm font-semibold text-white hover:bg-[#BD2D23]"
                      >
                        End interview
                      </Button>
                    )}
                  </div>
                </div>

              </div>
            )
        )}

      </div>

      {/* Finishing & Evaluating Modal Overlay */}
      <AnimatePresence>
        {isSaving && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/85 backdrop-blur-xl flex flex-col items-center justify-center p-4"
          >
            <div className="w-full max-w-md bg-card border border-border/80 rounded-3xl p-8 shadow-2xl text-center space-y-6 animate-in zoom-in-95 duration-200">
              {!retryScoring && <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#0F6B38] dark:text-emerald-400" />}

              <div className="space-y-2">
                <h3 className="text-xl font-bold tracking-tight text-foreground">
                  Preparing your report
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  {retryScoring
                    ? "Your interview could not be scored just now. Your answers are safe on this page, so please keep it open and try again."
                    : evaluationStage || "Analyzing dialogue transcript and generating comprehensive performance scorecard..."}
                </p>
                {retryScoring && (
                  <Button onClick={retryScoring} className="mt-3 rounded-xl">
                    <RefreshCw className="w-4 h-4 mr-2" /> Try again
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compulsory College Portal Feedback Dialog */}
      <FeedbackFormDialog
        open={showMandatoryFeedback}
        onOpenChange={(open) => {
          if (!open) {
            setShowMandatoryFeedback(false);
            if (isOpenSequentialProDrive) {
              setAmbassadorSubmissionComplete(true);
            } else if (completedSessionId) {
              navigate(`/voice-interview/results/${completedSessionId}`);
            } else {
              navigate('/dashboard');
            }
          }
        }}
        compulsory={true}
        compulsoryNotice={
          isOpenSequentialProDrive
            ? `Feedback is compulsory • Without submitting this form, your ${isAmbassadorRole ? "Campus Ambassador" : (collegeDrive?.targetRole || "interview")} submission is not completed.`
            : undefined
        }
        collegeContext={{
          collegeName: collegeDrive?.collegeName || "College Placement Cell",
          driveTitle: collegeDrive?.title || customRole || targetRole,
          studentEmail: userEmail || currentUser?.email || (collegeDrive?.targetEmails && collegeDrive.targetEmails[0]) || "student@voke.in",
          driveId: collegeDrive?.id || driveId || undefined,
        }}
        onSuccess={() => {
          setHasCompletedFeedback(true);
          setShowMandatoryFeedback(false);
          if (isOpenSequentialProDrive) {
            setAmbassadorSubmissionComplete(true);
            toast.success(
              isAmbassadorRole
                ? "Thank you! Your Campus Ambassador interview and feedback have been submitted."
                : `Thank you! Your ${collegeDrive?.targetRole || targetRole} interview and feedback have been submitted.`
            );
          } else if (completedSessionId) {
            navigate(`/voice-interview/results/${completedSessionId}`);
          } else {
            navigate('/dashboard');
          }
        }}
      />

      {/* Proctoring & Anti-Cheat Enforcement Modal / Terminated Lockout */}
      <AntiCheatOverlay />

    </div>
  );
};

export default VoiceAssistant;
