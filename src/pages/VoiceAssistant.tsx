import React, { useEffect, useRef, useState } from 'react';
import { useGroqVoice } from '@/hooks/useGroqVoice';
import { AudioVisualizerSimple } from '@/components/AudioVisualizerSimple';
import { LiveStatus, MessageLog } from '@/types/voice';
import {
  Mic, MicOff, X, MessageSquare, Sparkles, AlertCircle, ArrowLeft,
  Code2, Play, Send, Maximize2, Minimize2, FileText, LogOut, Video,
  VideoOff, Camera, User, Briefcase, Building2, Layers, Award, Target,
  Settings, ChevronRight, Check, Volume2, Radio, Terminal, RefreshCw,
  Clock, ShieldCheck, CheckCircle2, Bot, HelpCircle, ChevronDown, ChevronUp,
  Cpu, Zap, BookOpen, Laptop, Edit3
} from 'lucide-react';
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
import { motion, AnimatePresence } from "motion/react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { StandardVoiceBrain } from '@/services/voice/StandardVoiceBrain';
import { useInterviewVision } from '@/hooks/useInterviewVision';
import { VisionTelemetryHUD } from '@/components/vision/VisionTelemetryHUD';
import { useAntiCheat } from '@/hooks/useAntiCheat';

const PRESET_ROLES = [
  "Full Stack Developer",
  "Frontend Engineer",
  "Backend Engineer",
  "Software Engineer (SDE II)",
  "AI & Machine Learning Engineer",
  "System Design & Architecture",
];

const PRESET_COMPANIES = [
  "Google", "Amazon", "Microsoft", "Meta", "Uber", "High-Growth Startup"
];

const PRESET_EXPERIENCE = [
  { id: "Fresh Graduate / Entry", label: "Fresher / Entry (0-1 yr)" },
  { id: "Mid-Level (2-5 yrs)", label: "Mid-Level (2-5 yrs)" },
  { id: "Senior / Lead (5+ yrs)", label: "Senior (5+ yrs)" },
];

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
    volume,
    logs,
    errorDetails,
    sendHiddenContext,
    submitCurrentSpeech,
    speakText
  } = useGroqVoice({ brain: standardBrainRef.current });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { credits, hasGivenFeedback, isPremium, canTakeInterview, loading: creditsLoading, consumeCredit, refreshCredits, grantFeedbackCredits } = useInterviewCredits('voice');
  const { startTracking, stopTracking, resetCounter } = useTokenCounter();
  const [userContext, setUserContext] = useState<string>('');
  const [loadingContext, setLoadingContext] = useState(true);
  const [interviewMode, setInterviewMode] = useState<'voice' | 'coding'>('voice');

  // Interview Target Context State
  const [targetRole, setTargetRole] = useState<string>(() => searchParams.get("role") || "Full Stack Developer");
  const [customRole, setCustomRole] = useState<string>(() => searchParams.get("topic") || searchParams.get("customRole") || "");
  const [selectedDomain, setSelectedDomain] = useState<string>("Full Stack & Web Development");
  const [interviewType, setInterviewType] = useState<string>(() => searchParams.get("type") || "Comprehensive Technical & Behavioral Mock");
  const [targetCompany, setTargetCompany] = useState<string>("Google");
  const [customCompany, setCustomCompany] = useState<string>("");
  const [experienceLevel, setExperienceLevel] = useState<string>("Mid-Level (2-5 yrs)");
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

  // Video & Camera state
  const videoRef = useRef<HTMLVideoElement>(null);
  const miniVideoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);

  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean>(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState<boolean>(true);

  // Vision & Non-Verbal Telemetry Engine
  const activeVisionVideoRef = interviewMode === 'coding' ? miniVideoRef : videoRef;
  const {
    telemetry: visionTelemetry,
    alerts: visionAlerts,
    getFinalVisionReport
  } = useInterviewVision({
    videoRef: activeVisionVideoRef,
    isActive: isCameraOn && status === LiveStatus.CONNECTED,
    config: {
      enableReadingDetection: true,
      enablePostureAlerts: true,
      targetFPS: 7
    }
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

  // Detailed Feedback State
  const [feedback, setFeedback] = useState<string | null>(null);

  // Mandatory College Interview Feedback State
  const [showMandatoryFeedback, setShowMandatoryFeedback] = useState(false);
  const [completedSessionId, setCompletedSessionId] = useState<string | null>(null);
  const [hasCompletedFeedback, setHasCompletedFeedback] = useState(false);
  const [ambassadorSubmissionComplete, setAmbassadorSubmissionComplete] = useState(false);
  const [isAllQuestionsDone, setIsAllQuestionsDone] = useState(false);
  const hasNotifiedCompletionRef = useRef(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [logs]);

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

  useEffect(() => {
    if (videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
    if (miniVideoRef.current && mediaStreamRef.current) {
      miniVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [hasCameraPermission, interviewMode, status]);

  // Handle recording trigger on status change
  useEffect(() => {
    if (status === LiveStatus.CONNECTED) {
      startVideoRecording();
    } else if (status === LiveStatus.DISCONNECTED) {
      stopVideoRecordingAsync();
    }
  }, [status]);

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
        // Do NOT auto-terminate: prompt the candidate to click the red End Interview button on screen.
        if (
          lastMsg.text.includes('[INTERVIEW_COMPLETE]') ||
          lastMsg.text.includes('[VERDICT:PASS]') ||
          lastMsg.text.includes('[VERDICT:FAIL]')
        ) {
          setIsAllQuestionsDone(true);
          if (!hasNotifiedCompletionRef.current) {
            hasNotifiedCompletionRef.current = true;
            toast.success("All interview questions complete! Please click the red 'End Interview' button on screen to finish and submit.", {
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
            setGithubProjectsText(profileCtx.context);
          }
          if (profileCtx.targetRole) {
            setTargetRole(profileCtx.targetRole);
          }
        }
      }

      // Check if launched for a College Placement Drive (always prefer fresh remote drive from Supabase)
      if (driveId) {
        let drive = await collegeService.getDriveByIdAsync(driveId, true);
        if (!drive) {
          const drives = await collegeService.getCollegeDrivesAsync("college-nst");
          drive = drives.find(d => d.id === driveId);
        }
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

    isEndingRef.current = false;
    setIsAllQuestionsDone(false);
    hasNotifiedCompletionRef.current = false;
    // Auto-start token tracking fresh every interview
    resetCounter();
    startTracking();

    const activeRole = customRole.trim() || targetRole;
    const activeCompany = customCompany.trim() || targetCompany;

    let context = `Candidate Name: ${candidateProfileName}\n`;
    context += `TARGET JOB ROLE: ${activeRole}\n`;
    context += `DOMAIN/SPECIALIZATION: ${selectedDomain}\n`;
    context += `INTERVIEW FOCUS: ${interviewType}\n`;
    context += `TARGET COMPANY: ${activeCompany}\n`;
    context += `EXPERIENCE LEVEL: ${experienceLevel}\n`;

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

    context += `\nINSTRUCTION: You are an expert lead interviewer at ${activeCompany}. You are conducting a realistic ${interviewType} for ${candidateProfileName} applying as a ${experienceLevel} ${activeRole} specializing in ${selectedDomain}.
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

    const greeting = `Welcome ${candidateProfileName}! Thanks for joining today's technical interview for the ${activeRole} position at ${activeCompany}. To get started, please introduce yourself, tell me about your technical background, and give me a brief overview of the main projects on your resume.`;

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
    const activeCompany = customCompany.trim() || targetCompany;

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

      // Rigorous Candidate Response Quality Analysis: Detect "don't know", evasive, gibberish, or empty answers
      const DONT_KNOW_PATTERNS = [
        "don't know", "dont know", "no idea", "not sure", "idk", "have no idea", 
        "skip", "pass", "cannot answer", "can't answer", "cant answer", 
        "no clue", "haven't studied", "haven't prepared", "don't remember", 
        "dont remember", "no answer", "leave this", "leave it"
      ];

      let dontKnowCount = 0;
      let shortResponseCount = 0;
      let substantiveCount = 0;

      for (const text of userResponses) {
        const lower = text.toLowerCase();
        const words = text.split(/\s+/).filter(Boolean);
        const hasDontKnow = DONT_KNOW_PATTERNS.some(p => lower.includes(p));
        if (hasDontKnow) {
          dontKnowCount++;
        } else if (words.length <= 4 || text.length < 15) {
          shortResponseCount++;
        } else {
          substantiveCount++;
        }
      }

      const totalResponses = userResponses.length;
      const isSevereFailure = totalResponses === 0 || 
        dontKnowCount >= Math.max(1, Math.ceil(totalResponses * 0.35)) || 
        (substantiveCount === 0 && totalResponses > 0);

      // Baseline evaluation: if candidate repeatedly said "don't know", give an authentic failing score
      let calculatedScore = 0;
      if (totalResponses === 0) {
        calculatedScore = 0;
      } else if (isSevereFailure) {
        // Severe failure: repeated "I don't know" or zero substantive answers
        calculatedScore = Math.min(28, Math.max(5, Math.round(15 - dontKnowCount * 3 + substantiveCount * 4)));
      } else if (dontKnowCount > 0) {
        // Minor failure: some "I don't know" but some substantive answers
        calculatedScore = Math.min(52, Math.max(25, 40 + substantiveCount * 4 - dontKnowCount * 12));
      } else {
        // Genuine substantive attempts
        calculatedScore = Math.min(88, Math.max(58, 62 + substantiveCount * 4));
      }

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

      if (antiCheatViolations > 0) {
        evaluation.antiCheatViolations = antiCheatViolations;
        evaluation.score = Math.max(10, evaluation.score - (antiCheatViolations * 12));
        evaluation.weaknesses = [
          ...(evaluation.weaknesses || []),
          `Candidate triggered ${antiCheatViolations} proctoring alert${antiCheatViolations > 1 ? 's' : ''} (tab switching or losing window focus during questions).`
        ];
      }

      // Safely attempt remote AI evaluation
      try {
        if (userResponses.length > 0 && userSpeechLength > 0) {
          const formattedMessages = logs.map(log => ({
            role: log.role,
            content: log.text
          }));

          const { data: remoteEval, error: evalError } = await supabase.functions.invoke('evaluate-interview', {
            body: {
              messages: formattedMessages,
              interview_type: `Pro Interview - ${activeRole}`,
              visionTelemetry: visionReport
            }
          });

          if (!evalError && remoteEval) {
            let finalScoreVal = typeof remoteEval.score === "number" ? remoteEval.score : (remoteEval.overall_score ?? evaluation.score);
            
            // STRICT ENFORCEMENT: If candidate said "don't know" repeatedly or gave no substantive answers,
            // cap score strictly to prevent false positive pass verdicts!
            if (isSevereFailure) {
              finalScoreVal = Math.min(finalScoreVal, 28);
            } else if (dontKnowCount > 0) {
              finalScoreVal = Math.min(finalScoreVal, 55);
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
        }
      } catch (evalErr) {
        console.warn("[VoiceAssistant] Remote evaluation skipped/failed:", evalErr);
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
        role: `${activeRole} (${activeCompany})`,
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
              role: `${activeRole} (${activeCompany})`,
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
          const isPassed = !isSevereFailure && finalScore >= benchmark && dontKnowCount === 0;
          const selectionVerdict: "SELECTED" | "NOT_SELECTED" = isPassed ? "SELECTED" : "NOT_SELECTED";

          const driveResultPayload = {
            driveId: effectiveDriveId,
            driveSnapshot: collegeDrive || {
              id: effectiveDriveId,
              collegeName: (targetCompany && targetCompany !== "Google") ? targetCompany : "Tryvoke",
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
            toast.warning("Saved locally — retrying sync with Placement Portal...");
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
      if (isOpenSequentialProDrive) {
        toast.success("Interview completed! Please fill out the compulsory feedback form to finalize your submission.");
      } else {
        toast.success("Interview completed! Please submit feedback to view your official evaluation scorecard.");
      }
      setShowMandatoryFeedback(true);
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
      await sendHiddenContext(prompt);
      toast.success("Code submitted for discussion with the interviewer!");
    } catch (e) {
      toast.error("Failed to submit code");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isConnected = status === LiveStatus.CONNECTED;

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
    <div className="min-h-screen bg-background text-foreground flex flex-col relative overflow-x-clip font-sans select-none">

      {/* Atmospheric Theme Gradient Glows */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-32 left-1/4 w-[500px] h-[500px] bg-primary/10 dark:bg-primary/15 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-32 w-[600px] h-[600px] bg-sky-500/10 dark:bg-sky-600/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-[500px] h-[500px] bg-cyan-500/10 dark:bg-cyan-500/10 rounded-full blur-3xl" />
      </div>

      {/* Top Floating Controls (No Header Bar) */}
      <div className="w-full px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between z-30 select-none">
        {/* Dashboard Button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (showMandatoryFeedback && !hasCompletedFeedback) {
              toast.error("Please complete the compulsory interview feedback before exiting.");
              return;
            }
            navigate('/dashboard');
          }}
          className="rounded-xl px-2.5 py-1.5 text-xs sm:text-sm font-medium hover:bg-muted text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </Button>

        {/* Right Actions: Connected controls (if active) + Theme Toggle */}
        <div className="flex items-center gap-2">
          {isConnected && (
            <>
              {!collegeDrive && !driveId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.reload()}
                  className="rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 h-8.5 px-3"
                  title="Cancel Session & Start Over"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleEndInterview}
                disabled={isSaving}
                className={`rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 h-8.5 px-3.5 ${
                  isAllQuestionsDone
                    ? "bg-red-600 hover:bg-red-700 text-white border-red-500 ring-2 ring-red-400 animate-pulse"
                    : "bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30"
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>End Interview</span>
              </Button>
            </>
          )}

          {/* Theme Toggle */}
          <ThemeToggle />
        </div>
      </div>

      {/* Main Container Area */}
      <div className="z-10 flex-1 flex flex-col w-full relative">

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

          /* =========================================================================
             DIRECT INTERVIEW ROOM (VOICE OR CODING MODE)
             ========================================================================= */
          <div className="flex-1 flex flex-col w-full max-w-6xl mx-auto p-3 sm:p-5 md:p-6 gap-4 animate-in fade-in duration-300">

            {interviewMode === 'voice' ? (
              /* --- VOICE & VIDEO 1-ON-1 CALL STAGE --- */
              <div className="flex-1 flex flex-col gap-4">

                {/* Subheader / Role Context Banner */}
                <div className="flex items-center justify-between flex-wrap gap-2 px-1">
                  {collegeDrive && (
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs px-2.5 py-1">
                      Passing Benchmark: {collegeDrive.passingScore || 75}%
                    </Badge>
                  )}
                  {isAmbassadorRole ? (
                    <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30 text-xs px-2.5 py-1">
                      Campus Ambassador Track (Non-Technical)
                    </Badge>
                  ) : isRoleHiringDrive ? (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs px-2.5 py-1">
                      {collegeDrive?.targetRole || targetRole} • Open Hiring Track
                    </Badge>
                  ) : null}
                </div>

                {/* 1-on-1 Video Grid (Interviewer vs Candidate) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 flex-1 min-h-[340px] items-stretch">

                  {/* Card 1: AI Interviewer */}
                  <div className="relative bg-card/90 dark:bg-card/70 border border-border/80 rounded-3xl overflow-hidden backdrop-blur-2xl shadow-xl flex flex-col items-center justify-center min-h-[320px] p-6 group transition-all">

                    {/* Top Status Header Pill */}
                    <div className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-background/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-border/80 text-xs font-bold text-foreground shadow-xs">
                      <div className="w-2 h-2 rounded-full bg-[#0F6B38] animate-pulse" />
                      <span>
                        {isAmbassadorRole
                          ? "Campus Ambassador Lead"
                          : isRoleHiringDrive
                            ? `${collegeDrive?.targetRole || targetRole} Hiring Lead`
                            : "AI Lead Interviewer"}
                      </span>
                    </div>

                    {/* Connecting State */}
                    {status === LiveStatus.CONNECTING && (
                      <div className="absolute inset-0 flex items-center justify-center z-30 bg-background/80 backdrop-blur-sm">
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-9 h-9 border-4 border-[#0F6B38] border-t-transparent rounded-full animate-spin" />
                          <span className="text-xs font-bold text-foreground">
                            Connecting AI interviewer...
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Center: Audio Visualizer */}
                    <AudioVisualizerSimple
                      isUserSpeaking={isUserSpeaking}
                      isAiSpeaking={isAiSpeaking}
                      volume={volume}
                      size="lg"
                    />

                    {/* Dynamic AI Status Footer */}
                    <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                      <div className={`text-xs font-bold px-3.5 py-1 rounded-full border flex items-center gap-2 transition-all ${isAiSpeaking
                          ? 'bg-[#F5F1E9]/15 dark:bg-[#F5F1E9]/10 text-black dark:text-white border-[#D8D3C9] dark:border-[#BDB8AD]/30 shadow-xs'
                          : isUserSpeaking
                            ? 'bg-[#F5F1E9]/15 dark:bg-[#F5F1E9]/10 text-black dark:text-white border-[#D8D3C9] dark:border-[#BDB8AD]/30 shadow-xs'
                            : 'bg-[#F5F1E9] dark:bg-[#F5F1E9]/10 text-black dark:text-white border-[#D8D3C9] dark:border-[#BDB8AD]/30 shadow-xs'
                        }`}>
                        <div className={`w-2 h-2 rounded-full ${isAiSpeaking
                            ? 'bg-blue-500 animate-ping'
                            : isUserSpeaking
                              ? 'bg-blue-500 animate-ping'
                              : 'bg-emerald-500'
                          }`} />
                        <span>
                          {isAiSpeaking ? "Interviewer Speaking..." : isUserSpeaking ? "Listening to you..." : isConnected ? "Ready & Listening" : "Standby • Click Start Below"}
                        </span>
                      </div>

                      {/* {logs.some(l => l.role === 'assistant') && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const lastAssistantMsg = [...logs].reverse().find(l => l.role === 'assistant');
                            if (lastAssistantMsg) speakText(lastAssistantMsg.text);
                          }}
                          className="text-[11px] h-6 px-3 rounded-full border-border bg-secondary/50 text-foreground hover:bg-primary hover:text-primary-foreground transition-all shadow-xs flex items-center gap-1"
                        >
                          <Volume2 className="w-3 h-3" /> Replay Voice
                        </Button>
                      )} */}
                    </div>
                  </div>

                  {/* Card 2: Candidate Video Feed (Webcam) */}
                  <div className="relative bg-card/90 dark:bg-card/70 border border-border/80 rounded-3xl overflow-hidden backdrop-blur-2xl shadow-xl flex flex-col items-center justify-center min-h-[320px] transition-all">

                    {/* Top Left: Candidate Badge */}
                    <div className="absolute top-4 left-4 z-20 flex items-center gap-2 bg-background/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-border/80 text-xs font-bold text-foreground shadow-xs">
                      <User className="w-3.5 h-3.5 text-primary" />
                      <span>{candidateProfileName}</span>
                    </div>

                    {/* Top Right: Live Recording Pill */}
                    {isConnected && (
                      <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-red-600 text-white backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md animate-pulse">
                        REC
                      </div>
                    )}

                    {/* Video Element / Fallback */}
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
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-3 p-8 text-center min-h-[320px]">
                        <div className="w-16 h-16 rounded-2xl bg-[#D8D3C9] dark:bg-[#D8D3C9]/10 border border-border flex items-center justify-center text-muted-foreground">
                          <VideoOff className="w-7 h-7" />
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-muted-foreground">
                          Camera feed is disabled
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={startCamera}
                          className="text-xs rounded-xl gap-2 font-semibold border-border bg-card text-foreground"
                        >
                          <Camera className="w-3.5 h-3.5 text-primary" /> Enable Camera
                        </Button>
                      </div>
                    )}

                    {/* Bottom Video Controls Overlay */}
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-background/90 hover:bg-[#D8D3C9] cursor-pointer backdrop-blur-md p-1.5 px-3 rounded-full border border-border/80 shadow-md">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={toggleCamera}
                        className="h-7 w-7 rounded-full text-foreground hover:bg-transparent hover:text-foreground"
                        title={isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                      >
                        {isCameraOn ? <Video className="w-4 h-4 text-emerald-500" /> : <VideoOff className="w-4 h-4 text-red-500" />}
                      </Button>
                    </div>
                  </div>

                </div>

                {/* Floating Interactive Bottom Dock (sticky so controls + End Interview stay visible without scrolling) */}
                <div className={isConnected ? "sticky bottom-3 z-30 flex flex-col items-center gap-2 my-1" : "flex items-center justify-center my-1 z-20"}>
                  {!isConnected ? (
                    <Button
                      onClick={handleStartConfiguredInterview}
                      disabled={status === LiveStatus.CONNECTING || loadingContext}
                      size="lg"
                      className="h-14 px-8 rounded-2xl bg-[#0F6B38] hover:bg-[#0B572D] text-white font-bold text-sm shadow-xl shadow-[#0F6B38]/30 transition-all hover:scale-105 active:scale-95 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Mic className="w-5 h-5 text-white" />
                      <span>Start Pro Interview</span>
                    </Button>
                  ) : (
                    <>
                      {isAllQuestionsDone && (
                        <div className="px-4 py-1.5 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/40 backdrop-blur-xl text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
                          <span>All questions completed! Click the red End Interview button below to submit.</span>
                        </div>
                      )}
                      <div className="p-2 px-3 sm:px-4 rounded-2xl bg-card/95 dark:bg-card/85 backdrop-blur-2xl border border-border/80 shadow-2xl flex items-center gap-2 sm:gap-3 flex-wrap justify-center">

                        {/* 1. Quick Speech Submit Button */}
                        <Button
                          onClick={submitCurrentSpeech}
                          variant="outline"
                          size="sm"
                          className="h-10 rounded-xl bg-[#0F6B38]/10 hover:bg-[#0F6B38]/20 text-[#0F6B38] dark:text-emerald-400 border-[#0F6B38]/30 font-semibold text-xs gap-1.5 transition-all"
                          title="Submit current answer immediately (or press Enter)"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Speech (Enter ↵)</span>
                        </Button>

                        <div className="h-5 w-[1px] bg-border/80 hidden sm:block" />

                        {/* 2. Camera Toggle */}
                        <Button
                          onClick={toggleCamera}
                          variant="outline"
                          size="sm"
                          className="h-10 rounded-xl dark:bg-secondary/60 bg-[#E3DFD6] hover:bg-transparent text-foreground border-border font-semibold text-xs gap-1.5 transition-all"
                          title="Toggle Webcam"
                        >
                          {isCameraOn ? <Video className="w-3.5 h-3.5 text-emerald-500" /> : <VideoOff className="w-3.5 h-3.5 text-red-500" />}
                          <span className="hidden sm:inline">{isCameraOn ? "Camera On" : "Camera Off"}</span>
                        </Button>

                        {/* 3. Code Editor Toggle (Hidden for open-link sequential drives) */}
                        {!isOpenSequentialProDrive && (
                          <Button
                            onClick={() => {
                              const nextMode = interviewMode === 'coding' ? 'voice' : 'coding';
                              setInterviewMode(nextMode);
                              if (nextMode === 'coding') {
                                toast.info("💻 Code Editor opened.");
                                if (!problemStatement || problemStatement.includes("Listen to the interviewer")) {
                                  const assistantLogs = logs.filter(l => l.role === 'assistant');
                                  const lastAssistant = assistantLogs[assistantLogs.length - 1];
                                  if (lastAssistant) {
                                    const clean = lastAssistant.text
                                      .replace(/\[START_CODING\]/gi, '')
                                      .replace(/\[Coding Challenge.*?\]:?/gi, '')
                                      .replace(/\[Coding Question.*?\]:?/gi, '')
                                      .replace(/\[.*?\]/g, '')
                                      .trim();
                                    if (clean) setProblemStatement(clean);
                                  }
                                }
                              }
                            }}
                            variant="outline"
                            size="sm"
                            className="h-10 rounded-xl dark:bg-secondary/60 bg-[#E3DFD6] hover:bg-transparent text-foreground border-border font-semibold text-xs gap-1.5 transition-all shadow-xs"
                            title="Toggle Interactive Code Editor"
                          >
                            <Code2 className="w-3.5 h-3.5 text-primary" />
                            <span>Code Editor</span>
                          </Button>
                        )}

                        <div className="h-5 w-[1px] bg-border/80 hidden sm:block" />

                        {/* 4. Always-Visible Red End Interview Button (No scrolling needed) */}
                        <Button
                          data-testid="dock-end-interview-btn"
                          onClick={handleEndInterview}
                          disabled={isSaving}
                          size="sm"
                          className={`h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs gap-1.5 shadow-lg shadow-red-600/25 transition-all cursor-pointer ${
                            isAllQuestionsDone ? "ring-2 ring-red-400 animate-pulse scale-105" : ""
                          }`}
                          title="Finish and submit your interview"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{isSaving ? "Submitting..." : "End Interview"}</span>
                        </Button>

                      </div>
                    </>
                  )}
                </div>

                {/* Live Conversation Transcript Drawer */}
                <div className="w-full max-w-6xl mx-auto rounded-3xl bg-card/90 dark:bg-card/60 backdrop-blur-2xl border border-border/80 shadow-xl overflow-hidden">
                  <div
                    className="p-3.5 px-5 flex items-center justify-between border-b border-border/60 cursor-pointer dark:bg-secondary/20 dark:hover:bg-secondary/40 bg-[#D8D3C9]/50 hover:bg-[#D8D3C9]/80 transition-colors"
                    onClick={() => setIsTranscriptOpen(!isTranscriptOpen)}
                  >
                    <span className="text-xs font-bold text-foreground flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-primary" /> Live Interview Dialogue Transcript
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">
                        {logs.length} exchange{logs.length === 1 ? '' : 's'}
                      </span>
                      {isTranscriptOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </div>

                  {isTranscriptOpen && (
                    <div className="max-h-56 overflow-y-auto p-4 space-y-3">
                      {logs.length === 0 ? (
                        <div className="py-8 text-center text-xs text-muted-foreground font-medium">
                          Conversation dialogue will appear here in real-time as you and the AI speak.
                        </div>
                      ) : (
                        logs.map((log) => (
                          <div
                            key={log.id}
                            className={`flex ${log.role === 'user' ? 'justify-end' : 'justify-start'}`}
                          >
                            <div className={`
                              max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm shadow-xs flex items-start gap-2.5
                              ${log.role === 'user'
                                ? 'bg-primary text-primary-foreground rounded-br-sm'
                                : 'bg-[#E5E1DA]/70 dark:bg-zinc-800/80 text-foreground border border-border/70 rounded-bl-sm'
                              }
                            `}>
                              <div className="flex-1 leading-relaxed">
                                <span className="text-[10px] font-bold opacity-75 block mb-0.5 uppercase tracking-wider">
                                  {log.role === 'user' ? candidateProfileName : 'AI Interviewer'}
                                </span>
                                <div className="prose dark:prose-invert prose-xs text-inherit max-w-none">
                                  <ReactMarkdown>
                                    {log.text
                                      .replace('[START_CODING]', '')
                                      .replace('[END_CODING]', '')
                                      .replace(/\[INTERVIEW_COMPLETE\]/gi, '')
                                      .replace(/\[VERDICT:[^\]]*\]/gi, '')
                                      .split('[DETAILED_FEEDBACK]')[0]}
                                  </ReactMarkdown>
                                </div>
                              </div>
                              {log.role === 'assistant' && (
                                <button
                                  onClick={() => speakText(log.text)}
                                  title="Listen to AI voice"
                                  className="p-1 rounded-md text-primary hover:bg-primary/20 transition-all shrink-0 mt-0.5"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                {/* Socratic Feedback Alert (if generated) */}
                {feedback && (
                  <div className="w-full max-w-6xl mx-auto bg-card/90 dark:bg-card/60 border border-emerald-500/30 rounded-2xl p-4 shadow-xl animate-in slide-in-from-bottom-5">
                    <h3 className="text-emerald-600 dark:text-emerald-300 font-bold mb-2 flex items-center gap-2 text-xs uppercase tracking-wider">
                      <Sparkles className="w-4 h-4" /> Interviewer Assessment on Last Challenge
                    </h3>
                    <ScrollArea className="h-28 rounded-xl bg-secondary/30 dark:bg-black/20 p-3">
                      <div className="prose dark:prose-invert prose-xs text-foreground leading-relaxed">
                        <ReactMarkdown>{feedback}</ReactMarkdown>
                      </div>
                    </ScrollArea>
                  </div>
                )}

              </div>
            ) : (
              /* --- LIVE CODING SPLIT IDE STAGE --- */
              <div className="flex-1 flex flex-col h-[calc(100vh-6rem)] gap-3">

                {/* Top Coding Header & Controls */}
                <div className="flex items-center justify-between bg-card/80 backdrop-blur-xl border border-border/80 rounded-2xl p-3 px-4 shadow-md">
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setInterviewMode('voice')}
                      className="rounded-xl text-xs font-semibold gap-1.5 border-border bg-secondary/50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to 1-on-1 Video</span>
                    </Button>

                    <div className="h-4 w-[1px] bg-border hidden sm:block" />

                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <Code2 className="w-4 h-4 text-primary" />
                      <span>Interactive Coding Assessment</span>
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
                      className="rounded-xl text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shadow-md shadow-primary/20"
                    >
                      <Send className="w-3 h-3" />
                      <span>Submit & Discuss</span>
                    </Button>
                  </div>
                </div>

                {/* Resizable Code & Challenge Workspace */}
                <ResizablePanelGroup direction="horizontal" className="flex-1 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-xl overflow-hidden shadow-2xl">

                  {/* Left Panel: Problem Statement & Webcam Mini PiP */}
                  <ResizablePanel defaultSize={35} minSize={25} className="flex flex-col border-r border-border/80 bg-background/50">
                    <div className="p-3 border-b border-border/60 bg-secondary/30 flex items-center justify-between text-xs font-bold text-foreground">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-primary" /> Problem Description
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        REC {formatTime(duration)}
                      </span>
                    </div>

                    {/* Mini Candidate Video Stream */}
                    <div className="relative w-full h-32 bg-black border-b border-border/60 overflow-hidden">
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
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
                          Camera stream paused
                        </div>
                      )}
                      <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-[10px] px-2 py-0.5 rounded text-white font-mono flex items-center gap-1">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        Candidate Cam
                      </div>
                    </div>

                    {/* Problem Statement Text */}
                    <div className="flex-1 overflow-y-auto p-4 text-xs sm:text-sm text-foreground leading-relaxed space-y-4">
                      <div className="p-3 rounded-xl bg-card border border-border/60 shadow-xs">
                        <div className="font-bold text-primary mb-1.5 text-xs uppercase tracking-wider">
                          Challenge Prompt
                        </div>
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

                {/* Bottom Voice Bar during Coding */}
                <div className="h-14 bg-card/90 backdrop-blur-xl border border-border/80 rounded-2xl flex items-center px-4 justify-between shadow-xl">
                  <div className="flex items-center gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full ${isAiSpeaking ? 'bg-blue-500 animate-ping' : isUserSpeaking ? 'bg-cyan-500 animate-ping' : 'bg-emerald-500'}`} />
                    <span className="text-xs font-bold text-foreground">
                      {isAiSpeaking ? "Interviewer speaking..." : isUserSpeaking ? "Listening to your explanation..." : "Voice session active"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      onClick={submitCurrentSpeech}
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs font-semibold bg-primary/10 text-primary border-primary/30"
                    >
                      <Send className="w-3 h-3 mr-1" /> Send Speech
                    </Button>
                    {!isAmbassadorRole && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={handleEndInterview}
                        className="rounded-xl text-xs font-semibold"
                      >
                        <LogOut className="w-3.5 h-3.5 mr-1" /> End Interview
                      </Button>
                    )}
                  </div>
                </div>

              </div>
            )}

          </div>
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
              <div className="w-16 h-16 rounded-3xl bg-primary/15 border border-primary/30 mx-auto flex items-center justify-center text-primary shadow-lg">
                <Sparkles className="w-8 h-8 animate-spin" style={{ animationDuration: '3s' }} />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold tracking-tight text-foreground">
                  Finalizing Pro Interview
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium animate-pulse">
                  {evaluationStage || "Analyzing dialogue transcript and generating comprehensive performance scorecard..."}
                </p>
              </div>

              <div className="w-full bg-secondary h-2 rounded-full overflow-hidden">
                <div className="h-full bg-primary animate-pulse w-3/4 rounded-full" />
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
