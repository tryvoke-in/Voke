import { useEffect, useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { fromInterviewRow, fromLegacyVideoRow } from "@/lib/interviewProgress";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Brain, LogOut, Upload, FileText, TrendingUp, Target, Award, Calendar,
  User, Briefcase, Activity, Sparkles, MessageSquare, BarChart3,
  Github, Code, Terminal, Zap, Shield, Crown, ChevronRight, Settings, Camera, Check,
  Loader2, Mic, ArrowRight, GraduationCap, Plus, Trash2, Globe, Mail, Phone, MapPin,
  Linkedin, CheckCircle2, AlertCircle, Save, ExternalLink, BookOpen, Layers, Link2
} from "lucide-react";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { motion, AnimatePresence, useAnimationControls } from "framer-motion";
import InterviewAnalytics from "@/components/InterviewAnalytics";
import AICoachChat from "@/components/AICoachChat";
import ResumeAnalyzer from "@/components/ResumeAnalyzer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { loadUserProfileContext, extractGithubUsername, fetchUserGithubRepos } from "@/utils/profileContext";
import { asSessionRow, collegeService, type MyCollegeResult } from "@/services/collegeService";
import MyCollegeResults from "@/components/college/MyCollegeResults";

interface ExperienceItem {
  id: string;
  role: string;
  company: string;
  duration: string;
  description: string;
}

interface EducationItem {
  id: string;
  degree: string;
  school: string;
  year: string;
  coursework?: string;
  location?: string;
}

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  link: string;
}

interface ResumeDataState {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  targetRole: string;
  linkedin: string;
  github: string;
  website: string;
  summary: string;
  skills: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  projects: ProjectItem[];
}

const formatInterviewType = (type: string) => {
  if (!type) return "Mock";
  const t = type.toLowerCase().trim();
  if (t === 'pro_interview') return "Voice";
  if (t === 'elite_interview') return "Elite";
  if (t === 'general') return "Technical";
  return type
    .replace(/_/g, ' ')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

interface BasketballResumeUploaderProps {
  resumeFile: File | null;
  setResumeFile: (file: File | null) => void;
  handleResumeUpload: () => Promise<void> | void;
  saving: boolean;
  profile: any;
}

const BasketballResumeUploader = ({
  resumeFile,
  setResumeFile,
  handleResumeUpload,
  saving,
  profile,
}: BasketballResumeUploaderProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const controls = useAnimationControls();
  const [isShooting, setIsShooting] = useState(false);
  const [netSwish, setNetSwish] = useState(false);
  const [rimBounce, setRimBounce] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Smooth shot from release coordinates (startX, startY) directly into the rim
  const shootFrom = async (startX = 0, startY = 0) => {
    if (isShooting || saving || !resumeFile) return;
    setIsShooting(true);

    const midX = Math.round((startX + 200) / 2);
    const midY = Math.min(startY - 65, -125);

    controls.start({
      x: [startX, midX, 200, 200],
      y: [startY, midY, -60, -5],
      rotate: [-18, -10, 12, 0],
      scale: [1, 1.02, 0.85, 0.6],
      opacity: [1, 1, 1, 0],
      transition: {
        duration: 0.75,
        ease: [0.22, 1, 0.36, 1],
        times: [0, 0.45, 0.82, 1],
      },
    });

    // Swish moment at t=600ms
    setTimeout(async () => {
      setNetSwish(true);
      setRimBounce(true);
      setIsUploading(true);
      setUploadProgress(15);

      setTimeout(() => {
        setNetSwish(false);
        setRimBounce(false);
      }, 450);

      const t1 = setTimeout(() => setUploadProgress(35), 180);
      const t2 = setTimeout(() => setUploadProgress(65), 450);
      const t3 = setTimeout(() => setUploadProgress(88), 750);

      try {
        await handleResumeUpload();
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
        setUploadProgress(100);
        setTimeout(() => {
          setIsUploading(false);
          setUploadProgress(0);
          setIsShooting(false);
          controls.set({ x: 0, y: 0, rotate: -18, scale: 1, opacity: 1 });
        }, 500);
      } catch {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
        setIsUploading(false);
        setUploadProgress(0);
        setIsShooting(false);
        controls.set({ x: 0, y: 0, rotate: -18, scale: 1, opacity: 1 });
      }
    }, 600);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setResumeFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setResumeFile(file);
    }
  };

  // Trajectory dots along the shooting path
  const dots = [
    { cx: 70, cy: 160 },
    { cx: 100, cy: 120 },
    { cx: 135, cy: 85 },
    { cx: 170, cy: 55 },
    { cx: 210, cy: 40 },
    { cx: 240, cy: 50 },
    { cx: 250, cy: 68 },
  ];

  return (
    <Card className="bg-card/50 backdrop-blur-xl border border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
              Upload files
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground dark:text-zinc-400">
              Drag and drop, or take the shot.
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 text-xs px-3 py-1 font-semibold rounded-full"
          >
            Uploaded {profile?.resume_url || resumeFile ? "1" : "0"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Basketball Upload Canvas matching reference design */}
        <div
          className={`relative rounded-2xl border transition-all p-4 sm:p-6 overflow-hidden flex flex-col items-center justify-between select-none ${isDragOver
            ? "border-[#0F6B38] ring-4 ring-[#0F6B38]/15 bg-emerald-50/20 dark:bg-emerald-950/20"
            : "border-zinc-200/80 dark:border-zinc-800/80 bg-[#F4F6FA] dark:bg-zinc-900/40 shadow-xs"
            } ${!resumeFile ? "cursor-pointer" : ""}`}
          style={{ minHeight: "360px" }}
          onClick={() => {
            if (!resumeFile && !isShooting && !saving) {
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          {/* File Input (Completely hidden to avoid browser tooltip overlay) */}
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            title=""
            accept=".pdf,.doc,.docx"
            onChange={handleFileChange}
          />

          {/* Inner Dashed Box — Big, spacious dropzone enclosing the upload header, basketball hoop & file card */}
          <div className="w-full max-w-[580px] sm:max-w-[640px] bg-white dark:bg-zinc-800/95 rounded-2xl border-2 border-dashed border-zinc-300/90 dark:border-zinc-700 flex flex-col items-center pt-6 pb-4 px-4 sm:px-6 relative shadow-xs">
            {/* Top Heading inside dashed box */}
            <div className="flex flex-col items-center pointer-events-none text-center mb-1">
              {/* Upload Symbol */}
              <motion.div
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center text-[#0F6B38] dark:text-emerald-400 mb-1.5 shadow-2xs"
              >
                <Upload className="w-5 h-5 stroke-[2.2]" />
              </motion.div>

              {/* Title / File Name */}
              <h3
                className="text-sm font-bold text-zinc-800 dark:text-zinc-100 max-w-[320px] sm:max-w-[420px] truncate text-center px-2"
                title={resumeFile ? resumeFile.name : "Drop files here"}
              >
                {resumeFile ? resumeFile.name : "Drop files here"}
              </h3>

              {/* Subtitle */}
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                {resumeFile ? "Drag or click to upload" : "or take the shot"}
              </p>
            </div>

            {/* Basketball Stage: Hoop, Trajectory & File Card */}
            <div className="relative w-full max-w-[500px] h-[180px] mx-auto select-none">
              {/* SVG Hoop and Ball Arc */}
              <svg viewBox="0 0 500 180" className="w-full h-full pointer-events-none overflow-visible">
              {/* Ball trail dots */}
              {dots.map((dot, i) => (
                <circle
                  key={i}
                  cx={dot.cx}
                  cy={dot.cy}
                  r="4"
                  fill="#f97316"
                  opacity="0.65"
                />
              ))}

              {/* Clean White Backboard */}
              <rect
                x="195"
                y="0"
                width="110"
                height="72"
                rx="6"
                className="fill-white dark:fill-zinc-900 stroke-zinc-300 dark:stroke-zinc-600"
                strokeWidth="2.5"
              />

              {/* Backboard Inner Target Box */}
              <rect
                x="220"
                y="16"
                width="60"
                height="38"
                rx="4"
                fill="none"
                stroke="#f97316"
                strokeWidth="2.5"
              />

              {/* Rim Bracket Connector */}
              <rect x="243" y="62" width="14" height="8" fill="#f97316" rx="1" />

              {/* Net Group */}
              <motion.g
                animate={
                  netSwish
                    ? {
                      scaleY: [1, 1.35, 0.85, 1.1, 1],
                      scaleX: [1, 0.92, 1.08, 0.96, 1],
                    }
                    : {}
                }
                transition={{ duration: 0.55 }}
                style={{ transformOrigin: "250px 70px" }}
              >
                {/* Woven diamond net vertical strands */}
                <path d="M210,72 L218,100 L215,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M222,72 L228,100 L226,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M236,72 L240,100 L239,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M250,72 L250,100 L250,130" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M264,72 L260,100 L261,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M278,72 L272,100 L274,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M290,72 L282,100 L285,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />

                {/* Horizontal net loops */}
                <path d="M212,88 Q250,96 288,88" fill="none" stroke="#94a3b8" strokeWidth="1.4" opacity="0.8" />
                <path d="M218,104 Q250,112 282,104" fill="none" stroke="#94a3b8" strokeWidth="1.4" opacity="0.8" />
                <path d="M224,118 Q250,124 276,118" fill="none" stroke="#94a3b8" strokeWidth="1.5" opacity="0.9" />
                <path d="M230,130 Q250,135 270,130" fill="none" stroke="#94a3b8" strokeWidth="1.6" opacity="0.9" />
              </motion.g>

              {/* Bold Orange Rim Front Ring */}
              <motion.ellipse
                cx="250"
                cy="70"
                rx="48"
                ry="12"
                fill="none"
                stroke="#f97316"
                strokeWidth="4"
                animate={rimBounce ? { y: [0, 6, -3, 1, 0] } : {}}
                transition={{ duration: 0.4 }}
              />

              {/* Looping basketball animation — no file selected */}
              {!resumeFile && (
                <motion.g
                  animate={{
                    x: [70, 95, 126, 164, 206, 238, 250, 250, 250, 70],
                    y: [160, 120, 85, 55, 35, 45, 68, 95, 125, 160],
                    opacity: [0, 1, 1, 1, 1, 1, 1, 1, 0, 0],
                    scale: [0.9, 1, 1.05, 1.05, 1, 0.95, 0.88, 0.8, 0.72, 0.9],
                  }}
                  transition={{
                    duration: 2.4,
                    repeat: Infinity,
                    ease: "linear",
                    times: [0, 0.12, 0.25, 0.4, 0.54, 0.66, 0.76, 0.85, 0.93, 1],
                  }}
                  style={{ willChange: "transform, opacity" }}
                >
                  <circle cx="0" cy="0" r="14" fill="#f97316" />
                  <line x1="-14" y1="0" x2="14" y2="0" stroke="#c2410c" strokeWidth="1.6" />
                  <path d="M0,-14 Q8,0 0,14" fill="none" stroke="#c2410c" strokeWidth="1.6" />
                  <path d="M0,-14 Q-8,0 0,14" fill="none" stroke="#c2410c" strokeWidth="1.6" />
                  <ellipse cx="-4" cy="-5" rx="4" ry="2" fill="white" opacity="0.3" transform="rotate(-20 -4 -5)" />
                </motion.g>
              )}
            </svg>

            {/* Draggable file card — when file is selected */}
            {resumeFile && (
              <motion.div
                animate={controls}
                initial={{ x: 0, y: 0, rotate: -18, scale: 1, opacity: 1 }}
                drag={!isShooting && !isUploading}
                dragSnapToOrigin={true}
                dragTransition={{ bounceStiffness: 400, bounceDamping: 25 }}
                whileDrag={{ scale: 1.1, rotate: -25, cursor: "grabbing" }}
                whileHover={!isShooting ? { scale: 1.06, rotate: -14 } : {}}
                onDragEnd={(_, info) => {
                  if (info.offset.y < -35 || info.velocity.y < -80 || info.offset.x > 40) {
                    shootFrom(info.offset.x, info.offset.y);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isShooting && !isUploading) {
                    shootFrom(0, 0);
                  }
                }}
                style={{ willChange: "transform, opacity" }}
                className="absolute left-8 bottom-5 z-30 cursor-grab select-none group"
              >
                {/* Always-visible badge: Drag or click to upload */}
                <div className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap bg-zinc-900/90 dark:bg-zinc-100/90 text-white dark:text-zinc-900 text-[10px] font-bold px-3 py-1 rounded-full shadow-md pointer-events-none flex items-center border border-white/20">
                  <span>Drag or click to upload</span>
                </div>

                {/* File Document Card */}
                <div className="relative w-[76px] h-[90px] bg-white dark:bg-zinc-800 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-700 p-2 flex flex-col justify-between transition-transform">
                  {/* Remove / Cancel button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setResumeFile(null);
                    }}
                    className="absolute -top-2 -right-2 w-5 h-5 bg-zinc-800 text-white hover:bg-red-500 rounded-full flex items-center justify-center text-[10px] shadow-sm z-40 transition-colors cursor-pointer"
                    title="Remove file"
                  >
                    ✕
                  </button>

                  {/* Folded corner */}
                  <div className="absolute top-0 right-0 w-3.5 h-3.5 bg-zinc-100 dark:bg-zinc-700 rounded-bl-md border-b border-l border-zinc-200 dark:border-zinc-600" />

                  {/* Skeleton lines */}
                  <div className="space-y-1.5 pt-1">
                    <div className="h-1.5 w-9 bg-zinc-300 dark:bg-zinc-600 rounded-full" />
                    <div className="h-1.5 w-12 bg-zinc-200 dark:bg-zinc-700 rounded-full" />
                    <div className="h-1.5 w-8 bg-zinc-200 dark:bg-zinc-700 rounded-full" />
                  </div>

                  {/* Bottom Red PDF Tag */}
                  <div className="flex items-center justify-between mt-auto">
                    <span className="bg-red-500 text-white font-extrabold text-[8px] px-1.5 py-0.5 rounded shadow-xs">
                      PDF
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>

                  {/* Hand cursor icon */}
                  <div className="absolute -bottom-3 -right-2 transform rotate-6 pointer-events-none text-zinc-900 dark:text-zinc-100">
                    <svg className="w-6 h-6 drop-shadow-md" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M9 11.24V7.5a2.5 2.5 0 0 1 5 0v3.74c1.21-.81 2-2.18 2-3.74a4.5 4.5 0 0 0-9 0c0 1.56.79 2.93 2 3.74zm9.84 4.63l-4.54-2.26a1.5 1.5 0 0 0-1.42.06l-1.88.94V7.5a1.5 1.5 0 0 0-3 0v9.75l-2.45-1.23a1.5 1.5 0 0 0-2.07.67l-.38.76a1.5 1.5 0 0 0 .36 1.83l6.47 5.54c.56.48 1.28.74 2.02.74h4.11c1.47 0 2.72-1.06 2.96-2.51l.82-4.92a2.5 2.5 0 0 0-1-2.29z" />
                    </svg>
                  </div>
                </div>
              </motion.div>
            )}
            </div>

            {/* Format note inside dashed box */}
            <p className="text-center text-muted-foreground dark:text-zinc-400 text-[10px] pt-1">
              PDF, DOC, DOCX — Max 5MB
            </p>
          </div>
        </div>

        {/* Uploading loading bar — progresses when user shoots the file */}
        {isUploading && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm mx-auto p-3.5 bg-card border border-border/60 rounded-2xl shadow-sm space-y-2 mt-2"
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-2 text-foreground">
                <Loader2 className="w-4 h-4 animate-spin text-[#0F6B38] dark:text-emerald-400" />
                {uploadProgress >= 100 ? "Upload complete!" : "Uploading resume..."}
              </span>
              <span className="text-[#0F6B38] dark:text-emerald-400 font-bold">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2.5 bg-secondary/40 dark:bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-border/40">
              <div
                className="h-full bg-gradient-to-r from-[#0F6B38] via-emerald-500 to-emerald-400 rounded-full transition-all duration-300 ease-out"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </motion.div>
        )}

        {/* Browse Files link when no file is chosen yet */}
        {!resumeFile && !isUploading && (
          <div className="flex items-center justify-between text-[11px] text-muted-foreground dark:text-zinc-500 px-1">
            <span>Supports PDF, DOC, DOCX (Max 5MB)</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-semibold text-[#0F6B38] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Browse files
            </button>
          </div>
        )}

        {/* Existing Resume Verified Status */}
        {profile?.resume_url && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-emerald-500/10 dark:bg-emerald-500/10 border border-emerald-600/30 dark:border-emerald-500/20 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/20 rounded-lg">
                <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Resume Document Verified & Active
                </div>
                <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                  Linked to your AI interview assistant & profile
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="text-xs border-emerald-600/30 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 h-8 gap-1.5 shrink-0"
              onClick={() => window.open(profile.resume_url, "_blank")}
            >
              <ExternalLink className="w-3 h-3" />
              View Uploaded Resume
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const Profile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(location.state?.tab === "overview" ? "analytics" : (location.state?.tab || "analytics"));
  const [loading, setLoading] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);
  const [saving, setSaving] = useState(false);
  const [savingResume, setSavingResume] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [authUser, setAuthUser] = useState<any>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [diagLog, setDiagLog] = useState<string[]>([]);

  useEffect(() => {
    // Check for OAuth redirect errors or success in the URL hash or query
    const hashStr = window.location.hash;
    const searchStr = window.location.search;

    const hashParams = new URLSearchParams(hashStr.replace('#', '?'));
    const queryParams = new URLSearchParams(searchStr);

    const errorDesc = hashParams.get("error_description") || queryParams.get("error_description");
    const providerToken = hashParams.get("provider_token");

    if (errorDesc) {
      setTimeout(() => {
        toast.error(`GitHub Connection Failed: ${errorDesc.replace(/\\+/g, ' ')}`, {
          duration: 8000,
        });
      }, 500);
      window.history.replaceState(null, '', window.location.pathname);
    } else if (providerToken) {
      // Manual rescue of provider_token in case GoTrue drops it due to clock skew
      localStorage.setItem('voke_github_oauth_token', providerToken);

      const rescueGitHubAccount = async () => {
        try {
          toast.loading("Finalizing GitHub connection...");
          const res = await fetch("https://api.github.com/user", {
            headers: { Authorization: `Bearer ${providerToken}` }
          });
          if (res.ok) {
            const ghUser = await res.json();
            if (ghUser && ghUser.login) {
              const fullUrl = `https://github.com/${ghUser.login}`;
              localStorage.setItem('voke_github_username', ghUser.login);
              setFormData(prev => ({ ...prev, github_url: fullUrl }));

              const { data: { user } } = await supabase.auth.getUser();
              if (user) {
                await supabase.from('profiles').update({ github_url: fullUrl }).eq('id', user.id);
              }

              // Force fetch repos
              const repos = await fetchUserGithubRepos(ghUser.login);
              if (repos && repos.length > 0) {
                setUserRepos(repos);
              }
              toast.dismiss();
              toast.success(`Successfully connected @${ghUser.login} via OAuth!`);
            }
          }
        } catch (e) {
          console.error("Rescue failed", e);
          toast.dismiss();
        }
      };
      rescueGitHubAccount();

      // Clean URL
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const logDiag = (msg: string) => {
    setDiagLog(prev => [...prev, `${new Date().toLocaleTimeString()}: ${msg}`]);
  };
  const [formData, setFormData] = useState({
    full_name: "",
    codeforces_id: "",
    leetcode_id: "",
    github_url: "",
  });
  const [userRepos, setUserRepos] = useState<{ name: string; description: string; language: string; summary: string }[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  const [resumeData, setResumeData] = useState<ResumeDataState>(() => {
    try {
      const saved = localStorage.getItem('voke_resume_data');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          fullName: parsed.fullName || "",
          email: parsed.email || "",
          phone: parsed.phone || "",
          location: parsed.location || "",
          targetRole: parsed.targetRole || parsed.role || "",
          linkedin: parsed.linkedin || "",
          github: parsed.github || "",
          website: parsed.website || "",
          summary: parsed.summary || "",
          skills: parsed.skills || "",
          experience: Array.isArray(parsed.experience) ? parsed.experience : [],
          education: Array.isArray(parsed.education) ? parsed.education : [],
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        };
      }
    } catch (e) {
      console.error("Failed to parse saved resume data", e);
    }
    return {
      fullName: "",
      email: "",
      phone: "",
      location: "",
      targetRole: "",
      linkedin: "",
      github: "",
      website: "",
      summary: "",
      skills: "",
      experience: [
        {
          id: "exp-1",
          role: "",
          company: "",
          duration: "",
          description: "",
        }
      ],
      education: [
        {
          id: "edu-1",
          degree: "",
          school: "",
          year: "",
          coursework: "",
          location: "",
        }
      ],
      projects: [
        {
          id: "proj-1",
          name: "",
          description: "",
          link: "",
        }
      ],
    };
  });

  const suggestedSkills = [
    "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Python",
    "Java", "C++", "Go", "PostgreSQL", "MongoDB", "Redis", "Docker",
    "Kubernetes", "AWS", "GraphQL", "Tailwind CSS", "System Design", "Git", "REST APIs"
  ];

  const handleAddSkillTag = (skillName: string) => {
    const rawSkills = resumeData.skills ? resumeData.skills.split(",").map(s => s.trim()).filter(Boolean) : [];
    if (!rawSkills.some(s => s.toLowerCase() === skillName.toLowerCase())) {
      const nextSkills = [...rawSkills, skillName].join(", ");
      setResumeData(prev => ({ ...prev, skills: nextSkills }));
    }
  };

  const handleRemoveSkillTag = (skillToRemove: string) => {
    const rawSkills = resumeData.skills ? resumeData.skills.split(",").map(s => s.trim()).filter(Boolean) : [];
    const nextSkills = rawSkills.filter(s => s.toLowerCase() !== skillToRemove.toLowerCase()).join(", ");
    setResumeData(prev => ({ ...prev, skills: nextSkills }));
  };

  const handleAddExperience = () => {
    setResumeData(prev => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          id: Date.now().toString(),
          role: "",
          company: "",
          duration: "",
          description: "",
        }
      ]
    }));
  };

  const handleRemoveExperience = (id: string) => {
    setResumeData(prev => ({
      ...prev,
      experience: prev.experience.filter(exp => exp.id !== id)
    }));
  };

  const handleUpdateExperience = (id: string, field: keyof ExperienceItem, value: string) => {
    setResumeData(prev => ({
      ...prev,
      experience: prev.experience.map(exp => exp.id === id ? { ...exp, [field]: value } : exp)
    }));
  };

  const handleAddEducation = () => {
    setResumeData(prev => ({
      ...prev,
      education: [
        ...prev.education,
        {
          id: Date.now().toString(),
          degree: "",
          school: "",
          year: "",
          coursework: "",
          location: "",
        }
      ]
    }));
  };

  const handleRemoveEducation = (id: string) => {
    setResumeData(prev => ({
      ...prev,
      education: prev.education.filter(edu => edu.id !== id)
    }));
  };

  const handleUpdateEducation = (id: string, field: keyof EducationItem, value: string) => {
    setResumeData(prev => ({
      ...prev,
      education: prev.education.map(edu => edu.id === id ? { ...edu, [field]: value } : edu)
    }));
  };

  const handleAddProject = () => {
    setResumeData(prev => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id: Date.now().toString(),
          name: "",
          description: "",
          link: "",
        }
      ]
    }));
  };

  const handleRemoveProject = (id: string) => {
    setResumeData(prev => ({
      ...prev,
      projects: prev.projects.filter(proj => proj.id !== id)
    }));
  };

  const handleUpdateProject = (id: string, field: keyof ProjectItem, value: string) => {
    setResumeData(prev => ({
      ...prev,
      projects: prev.projects.map(proj => proj.id === id ? { ...proj, [field]: value } : proj)
    }));
  };

  const getResumeReadiness = () => {
    const checks = [
      { id: "contact", label: "Contact Info", isDone: Boolean(resumeData.fullName && resumeData.email && (resumeData.phone || resumeData.location)) },
      { id: "role", label: "Target Role", isDone: Boolean(resumeData.targetRole) },
      { id: "summary", label: "Summary", isDone: Boolean(resumeData.summary && resumeData.summary.trim().length >= 20) },
      { id: "skills", label: "Core Skills", isDone: Boolean(resumeData.skills && resumeData.skills.trim().length >= 3) },
      { id: "experience", label: "Experience", isDone: resumeData.experience.some(exp => Boolean(exp.role && exp.company)) },
      { id: "education", label: "Education", isDone: resumeData.education.some(edu => Boolean(edu.degree && edu.school)) },
      { id: "projects", label: "Projects", isDone: resumeData.projects.some(proj => Boolean(proj.name)) },
    ];

    const completed = checks.filter(c => c.isDone).length;
    const percentage = Math.round((completed / checks.length) * 100);
    return { checks, completed, total: checks.length, percentage };
  };

  const handleSaveResumeData = async () => {
    setSavingResume(true);
    try {
      // 1. Sync to local storage for ResumeBuilder
      let existingMerged: any = {};
      try {
        const existing = localStorage.getItem('voke_resume_data');
        if (existing) existingMerged = JSON.parse(existing);
      } catch (e) { }

      const updatedResume = {
        ...existingMerged,
        ...resumeData,
        fullName: resumeData.fullName || formData.full_name,
        email: resumeData.email || profile?.email,
        github: resumeData.github || formData.github_url,
        linkedin: resumeData.linkedin,
        leetcode: formData.leetcode_id,
        codeforces: formData.codeforces_id,
      };

      localStorage.setItem('voke_resume_data', JSON.stringify(updatedResume));

      // 2. Update Supabase profiles table
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from("profiles")
          .update({
            full_name: resumeData.fullName || formData.full_name,
            target_role: resumeData.targetRole,
            linkedin_url: resumeData.linkedin,
            github_url: resumeData.github || formData.github_url,
          })
          .eq("id", user.id);

        setProfile((prev: any) => ({
          ...prev,
          full_name: resumeData.fullName || formData.full_name,
          target_role: resumeData.targetRole,
          linkedin_url: resumeData.linkedin,
          github_url: resumeData.github || formData.github_url,
        }));
        setFormData(prev => ({
          ...prev,
          full_name: resumeData.fullName || prev.full_name,
          github_url: resumeData.github || prev.github_url,
        }));
      }

      toast.success("Resume details saved & synchronized!");
    } catch (error: any) {
      console.error("Error saving resume details:", error);
      toast.error("Failed to save resume details");
    } finally {
      setSavingResume(false);
    }
  };

  useEffect(() => {
    if (formData.github_url || profile?.github_url) {
      setLoadingRepos(true);
      loadUserProfileContext().then(ctx => {
        if (ctx.githubRepos) {
          setUserRepos(ctx.githubRepos);
        }
        setLoadingRepos(false);
      });
    }
  }, [formData.github_url, profile?.github_url]);
  const [codingStats, setCodingStats] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [stats, setStats] = useState({
    totalInterviews: 0,
    completedSessions: 0,
    averageScore: 0,
    peerSessions: 0,
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [collegeResults, setCollegeResults] = useState<MyCollegeResult[]>([]);
  const [skillGaps, setSkillGaps] = useState<any[]>([]);


  useEffect(() => {
    // Safety watchdog: force-disable loading screen after 1.5 seconds if auth or query hangs
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1500);

    const initialize = async () => {
      try {
        logDiag("Starting init...");
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!session) {
          logDiag("No session found, redirecting to /auth...");
          navigate("/auth");
          return;
        }

        const userId = session.user.id;
        logDiag(`Session verified for user ID: ${userId}`);

        logDiag("Loading profile...");
        await loadProfile(userId, session.user);
        logDiag("Profile loaded successfully!");

        logDiag("Loading stats...");
        await loadStats(userId);
        logDiag("Stats loaded successfully!");

        logDiag("Loading recent activity...");
        await loadRecentActivity(userId);
        logDiag("Recent activity loaded successfully!");

        logDiag("Loading skill gaps...");
        await loadSkillGaps(userId);
        logDiag("Skill gaps loaded successfully!");

      } catch (err: any) {
        logDiag(`Init error: ${err.message || String(err)}`);
        console.error("[Profile Init] Error initializing profile page:", err);
        setInitError(err.message || String(err));
      } finally {
        logDiag("Init finished!");
        setLoading(false);
      }
    };

    initialize();

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (location.state?.tab) {
      const tab = location.state.tab;
      setActiveTab(tab === "overview" ? "analytics" : tab);
    }
  }, [location.state]);

  const loadProfile = async (userId?: string, user?: any) => {
    try {
      let activeUserId = userId;
      let activeUser = user;

      if (!activeUserId || !activeUser) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          activeUserId = session.user.id;
          activeUser = session.user;
        }
      }

      if (!activeUserId) {
        console.warn("[loadProfile] No active user ID found, aborting load.");
        return;
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", activeUserId)
        .maybeSingle();

      let loadedProfile: any = null;
      const userMetadata = activeUser?.user_metadata || {};

      if (profileData) {
        loadedProfile = { ...profileData };
      } else {
        // Fallback: create profile locally from userMetadata
        loadedProfile = {
          id: activeUserId,
          full_name: "",
          avatar_url: null,
          created_at: new Date().toISOString()
        };
      }

      // Populate email
      if (!loadedProfile.email && activeUser?.email) {
        loadedProfile.email = activeUser.email;
      }

      // Fallback to Google Avatar/Name if not set in profile
      if (!loadedProfile.avatar_url && userMetadata?.avatar_url) {
        loadedProfile.avatar_url = userMetadata.avatar_url;
      }
      if ((!loadedProfile.full_name || loadedProfile.full_name === "Anonymous User") && (userMetadata?.full_name || userMetadata?.name)) {
        loadedProfile.full_name = userMetadata.full_name || userMetadata.name;
      }

      // If full_name is still empty or "Anonymous User", let's use email prefix
      if (!loadedProfile.full_name || loadedProfile.full_name === "Anonymous User") {
        loadedProfile.full_name = activeUser?.email?.split('@')[0] || "Anonymous User";
      }

      setProfile(loadedProfile);
      setAuthUser(activeUser);
      setFormData({
        full_name: loadedProfile.full_name || "",
        codeforces_id: loadedProfile.codeforces_id || "",
        leetcode_id: loadedProfile.leetcode_id || "",
        github_url: loadedProfile.github_url || "",
      });
      setResumeData(prev => ({
        ...prev,
        fullName: prev.fullName || loadedProfile.full_name || "",
        email: prev.email || loadedProfile.email || activeUser?.email || "",
        targetRole: prev.targetRole || loadedProfile.target_role || loadedProfile.role || "",
        github: prev.github || loadedProfile.github_url || "",
        linkedin: prev.linkedin || loadedProfile.linkedin_url || "",
      }));
      if (loadedProfile.coding_stats) {
        setCodingStats(loadedProfile.coding_stats);
      }

      // Sync student with matching college partner
      const studentEmail = loadedProfile.email || activeUser?.email;
      if (studentEmail) {
        collegeService.recordStudentRegistration({
          email: studentEmail,
          fullName: loadedProfile.full_name || studentEmail.split('@')[0],
          targetRole: loadedProfile.target_role || loadedProfile.role || undefined
        });
      }



      // If the row was missing in the database, attempt to create it on the fly so it persists
      if (!profileData) {
        await supabase
          .from("profiles")
          .insert([{
            id: activeUserId,
            email: loadedProfile.email,
            full_name: loadedProfile.full_name,
            avatar_url: loadedProfile.avatar_url
          }]);
      }
    } catch (error: any) {
      console.error("Error loading profile:", error);
      setProfileError(error.message || String(error));
    }
  };

  const loadStats = async (userId: string) => {
    try {
      const [collegeReports, textRes, videoRes, peerRes] = await Promise.all([
        collegeService.getMyResultsAsync().catch((err) => { console.warn("Could not load your college reports:", err); return []; }),
        supabase.from("interview_sessions").select("overall_score, status, completed_at").eq("user_id", userId),
        supabase.from("video_interview_sessions").select("overall_score, status, analyzed_at").eq("user_id", userId),
        supabase.from("peer_interview_sessions").select("*").or(`host_user_id.eq.${userId},guest_user_id.eq.${userId}`)
      ]);

      setCollegeResults(collegeReports);
      const text = [...(textRes.data || []), ...collegeReports.map(asSessionRow)];
      const video = videoRes.data || [];
      const peer = (peerRes.data || []).filter((p: any) => p.status === 'completed');

      const totalInterviews = text.length + video.length + peer.length;

      const completedSessions =
        text.filter(s => s.status === 'completed' || s.completed_at || (s.overall_score !== null && s.overall_score > 0)).length +
        video.filter(s => s.status === 'completed' || s.analyzed_at || (s.overall_score !== null && s.overall_score > 0)).length +
        peer.length;

      let totalScore = 0;
      let scoredCount = 0;

      text.forEach(s => {
        if (s.overall_score !== null && s.overall_score !== undefined && Number(s.overall_score) > 0) {
          totalScore += Number(s.overall_score);
          scoredCount++;
        }
      });

      video.forEach(s => {
        if (s.overall_score !== null && s.overall_score !== undefined && Number(s.overall_score) > 0) {
          totalScore += Number(s.overall_score);
          scoredCount++;
        }
      });

      peer.forEach((p: any) => {
        const myRating = p.peer_interview_ratings?.find((r: any) => r.rated_user_id === userId);
        if (myRating && myRating.overall_score) {
          totalScore += Number(myRating.overall_score) * 20;
          scoredCount++;
        }
      });

      const averageScore = scoredCount > 0 ? Math.round(totalScore / scoredCount) : 0;

      setStats({
        totalInterviews,
        completedSessions,
        averageScore,
        peerSessions: peer.length,
      });
    } catch (error: any) {
      console.error("Error loading stats:", error);
      setStatsError(error.message || String(error));
    }
  };

  const loadRecentActivity = async (userId: string) => {
    try {
      const [textRes, videoRes] = await Promise.all([
        supabase
          .from("interview_sessions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("video_interview_sessions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(5)
      ]);

      const textSessions = textRes.data || [];
      const videoSessions = videoRes.data || [];

      const combined = [
        ...textSessions.map(s => ({ ...s, type: 'Text' })),
        ...videoSessions.map(s => ({ ...s, type: 'Video', total_duration_seconds: s.duration_seconds }))
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setRecentActivity(combined.slice(0, 5));
    } catch (error) {
      console.error("Error loading recent activity:", error);
    }
  };

  const loadSkillGaps = async (userId: string) => {
    try {
      const { data: recommendations } = await supabase
        .from("user_career_recommendations")
        .select("skill_gaps")
        .eq("user_id", userId)
        .maybeSingle();

      if (recommendations?.skill_gaps) {
        setSkillGaps(recommendations.skill_gaps as any[] || []);
      }
    } catch (error) {
      console.error("Error loading skill gaps:", error);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Sanitize handles (remove URL parts if present)
      const sanitizedData = { ...formData };

      const sanitizeHandle = (handle: string, domain: string) => {
        if (!handle) return "";
        let clean = handle.trim();
        if (clean.endsWith('/')) clean = clean.slice(0, -1);
        if (clean.includes(domain)) {
          const parts = clean.split('/');
          return parts[parts.length - 1];
        }
        return clean;
      };

      sanitizedData.leetcode_id = sanitizeHandle(sanitizedData.leetcode_id, "leetcode.com");
      sanitizedData.codeforces_id = sanitizeHandle(sanitizedData.codeforces_id, "codeforces.com");

      // Update state with sanitized values to reflect in UI immediately
      setFormData(prev => ({
        ...prev,
        leetcode_id: sanitizedData.leetcode_id,
        codeforces_id: sanitizedData.codeforces_id
      }));

      const { error } = await supabase
        .from("profiles")
        .update(sanitizedData)
        .eq("id", user.id);

      if (error) throw error;

      toast.success("Profile updated successfully!");
      loadProfile(user.id, user);
    } catch (error) {
      console.error("Error saving profile:", error);
      toast.error("Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm("Are you sure you want to delete your account? This action cannot be undone and all your data will be lost.")) {
      return;
    }

    const userInput = window.prompt("Type 'DELETE' to confirm account deletion:");
    if (userInput !== "DELETE") {
      toast.error("Deletion cancelled");
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      console.log("Starting account deletion via Edge Function...");

      const { error: funcError } = await supabase.functions.invoke('delete-user-account');

      if (funcError) {
        throw new Error(funcError.message || "Failed to invoke deletion function");
      }

      console.log("Deletion complete. Signing out...");
      await supabase.auth.signOut();
      toast.success("Account deleted successfully");
      navigate("/");

    } catch (error: any) {
      console.error("Error deleting account:", error);
      toast.error(`Failed to delete account: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncStats = async () => {
    if (!formData.codeforces_id && !formData.leetcode_id) {
      toast.error("Please enter Codeforces or LeetCode handle first");
      return;
    }

    setSyncing(true);
    const newStats: any = { ...codingStats };

    try {
      if (formData.codeforces_id) {
        try {
          const { data, error } = await supabase.functions.invoke('fetch-codeforces-data', {
            body: { handle: formData.codeforces_id }
          });
          if (error) throw error;
          if (data.error) throw new Error(data.error);
          newStats.codeforces = data;
          toast.success("Codeforces stats synced!");
        } catch (e: any) {
          console.error("Codeforces sync error:", e);
          toast.error(`Codeforces: ${e.message || "Failed to sync"}`);
        }
      }

      if (formData.leetcode_id) {
        try {
          const { data, error } = await supabase.functions.invoke('fetch-leetcode-data', {
            body: { username: formData.leetcode_id }
          });
          if (error) throw error;
          if (data.error) throw new Error(data.error);
          newStats.leetcode = data;
          toast.success("LeetCode stats synced!");
        } catch (e: any) {
          console.error("LeetCode sync error:", e);
          toast.error(`LeetCode: ${e.message || "Failed to sync"}`);
        }
      }

      setCodingStats(newStats);

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const updateData: any = {
          coding_stats: newStats,
          codeforces_id: formData.codeforces_id,
          leetcode_id: formData.leetcode_id
        };

        const { error: updateError } = await supabase
          .from("profiles")
          .update(updateData)
          .eq("id", user.id);

        if (updateError) throw updateError;
      }

    } catch (error: any) {
      console.error("Error syncing stats:", error);
      toast.error(`Sync failed: ${error.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleResumeUpload = async () => {
    if (!resumeFile) {
      toast.error("Please select a file first");
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const fileExt = resumeFile.name.split(".").pop();
      const fileName = `${user.id}/resume.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("resumes")
        .upload(fileName, resumeFile, {
          upsert: true,
          contentType: resumeFile.type,
          cacheControl: '3600'
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("resumes")
        .getPublicUrl(fileName);

      const separator = publicUrl.includes('?') ? '&' : '?';
      const publicUrlWithTimestamp = `${publicUrl}${separator}t=${new Date().getTime()}`;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ resume_url: publicUrlWithTimestamp })
        .eq("id", user.id);

      if (updateError) throw updateError;

      toast.success("Resume uploaded successfully!");
      loadProfile(user.id, user);
      setResumeFile(null);
    } catch (error) {
      console.error("Error uploading resume:", error);
      toast.error("Failed to upload resume");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      if (!event.target.files || event.target.files.length === 0) {
        return;
      }
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });

      if (uploadError) {
        throw uploadError;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      const publicUrlWithTimestamp = `${publicUrl}?t=${new Date().getTime()}`;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrlWithTimestamp } as any)
        .eq('id', user.id);

      if (updateError) {
        throw updateError;
      }

      setProfile({ ...profile, avatar_url: publicUrlWithTimestamp });
      toast.success('Avatar updated!');
    } catch (error: any) {
      console.error("Avatar upload error:", error);
      toast.error('Error uploading avatar: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-emerald-500/30">
      <div className="relative">
        {/* Navigation Bar */}
        <header className={`fixed z-50 backdrop-blur-xl transition-all duration-500 ${isScrolled ? "top-1 left-[2%] right-[2%] bg-background/80 border border-border/60 rounded-full shadow-lg shadow-black/5 dark:shadow-black/20" : "top-0 left-0 right-0 bg-background/80 border-b border-border/40"}`}>
          <div className={`container mx-auto px-4 flex items-center justify-between transition-all duration-500 ${isScrolled ? "h-14" : "h-16"}`}>
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/dashboard")}>
              <img
                src="/images/voke_logo.png"
                alt="Voke Logo"
                className="w-10 h-10 object-contain"
              />
              <span className="font-bold text-lg tracking-tight">Voke</span>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
        </header>

        {/* Main Content Layout */}
        <div className="container mx-auto px-4 pt-24 pb-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

            {/* Identity Sidebar */}
            <div className="lg:col-span-4 space-y-6">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative group"
              >
                <Card className="bg-card/50 backdrop-blur-xl border-border/50 overflow-hidden relative">
                  <div className="h-32 bg-gradient-to-br from-[#003B2D] via-[#0F6B38] to-emerald-500/40 border-b border-border/40 relative overflow-hidden" />
                  <div className="px-6 pb-6 relative">
                    <div className="relative -mt-16 mb-4 flex justify-center lg:justify-start">
                      <div className="relative w-32 h-32 group/avatar">
                        <div className="w-full h-full rounded-3xl bg-card p-1 ring-4 ring-background/50 shadow-2xl overflow-hidden relative">
                          {profile?.avatar_url ? (
                            <img src={profile.avatar_url} crossOrigin="anonymous" alt="Avatar" className="w-full h-full object-cover rounded-2xl" />
                          ) : (
                            <div className="w-full h-full rounded-2xl bg-secondary flex items-center justify-center">
                              <span className="text-4xl font-bold text-foreground">
                                {profile?.full_name?.charAt(0) || "U"}
                              </span>
                            </div>
                          )}

                          {/* Upload Overlay */}
                          <label className="absolute inset-0 bg-black/50 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex items-center justify-center cursor-pointer rounded-2xl">
                            <Camera className="w-8 h-8 text-white/80" />
                            <input type="file" className="hidden" accept="image/*" onChange={handleAvatarUpload} disabled={saving} />
                          </label>
                        </div>
                        <div className="absolute bottom-0 right-0 bg-green-500 w-5 h-5 rounded-full border-4 border-background shadow-lg z-10"></div>
                      </div>
                    </div>

                    <div className="text-center lg:text-left space-y-1">
                      <h2 className="text-2xl font-bold text-foreground">{resumeData.fullName || profile?.full_name || "Anonymous User"}</h2>
                      <p className="text-muted-foreground flex items-center justify-center lg:justify-start gap-2 text-sm">
                        <Briefcase className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                        {resumeData.targetRole || profile?.target_role || "Software Engineer"}
                      </p>
                    </div>

                    {/* <div className="mt-6 flex flex-wrap gap-2 justify-center lg:justify-start">
                      <Badge variant="outline" className="bg-emerald-500/10 text-[#0F6B38] dark:text-emerald-400 border-emerald-500/20 px-3 py-1">
                        LEVEL {Math.floor(((stats.completedSessions * 500) + (stats.peerSessions * 300)) / 2000) + 1}
                      </Badge>
                      <Badge variant="outline" className="bg-emerald-500/10 text-[#0F6B38] dark:text-emerald-400 border-emerald-500/20 px-3 py-1">
                        {Math.floor(((stats.completedSessions * 500) + (stats.peerSessions * 300)) / 2000) + 1 >= 5 ? 'MASTER' : 'SCHOLAR'}
                      </Badge>
                    </div> */}

                    <div className="mt-8 space-y-4">
                      {(() => {
                        const xp = (stats.completedSessions * 500) + (stats.peerSessions * 300);
                        const level = Math.floor(xp / 2000) + 1;
                        const nextLevelXp = level * 2000;
                        const currentLevelStartXp = (level - 1) * 2000;
                        const progress = ((xp - currentLevelStartXp) / (nextLevelXp - currentLevelStartXp)) * 100;

                        return (
                          <>
                            {/* <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">XP Progress</span>
                              <span className="text-foreground font-mono">{xp.toLocaleString()} / {nextLevelXp.toLocaleString()}</span>
                            </div>
                            <Progress value={progress} className="h-2" /> */}
                          </>
                        );
                      })()}
                    </div>

                    {/* Social/External Links */}
                    <div className="mt-6 pt-5 border-t border-border/50 space-y-2.5">
                      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-0.5">
                        Integrations
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* GitHub Card */}
                        <button
                          className={`w-full h-11 px-3 py-2 rounded-xl border flex items-center justify-between transition-all group ${formData.github_url || profile?.github_url
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-500/50 shadow-xs'
                            : 'border-border/60 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70'
                            }`}
                          onClick={() => window.open(formData.github_url || profile?.github_url || 'https://github.com', '_blank')}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Github className={`w-4 h-4 shrink-0 ${formData.github_url || profile?.github_url ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground group-hover:text-foreground'}`} />
                            <span className={`text-xs font-semibold truncate ${formData.github_url || profile?.github_url ? 'text-emerald-950 dark:text-emerald-200' : 'text-foreground'}`}>GitHub</span>
                          </div>
                        </button>

                        {/* LeetCode Card */}
                        <button
                          className={`w-full h-11 px-3 py-2 rounded-xl border flex items-center justify-between transition-all group ${profile?.leetcode_id
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-500/50 shadow-xs'
                            : 'border-border/60 bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70'
                            }`}
                          onClick={() => {
                            if (profile?.leetcode_id) {
                              const url = profile.leetcode_id.includes('http')
                                ? profile.leetcode_id
                                : `https://leetcode.com/u/${profile.leetcode_id}/`;
                              window.open(url, '_blank');
                            } else {
                              window.open('https://leetcode.com', '_blank');
                            }
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Terminal className={`w-4 h-4 shrink-0 ${profile?.leetcode_id ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground group-hover:text-foreground'}`} />
                            <span className={`text-xs font-semibold truncate ${profile?.leetcode_id ? 'text-emerald-950 dark:text-emerald-200' : 'text-foreground'}`}>LeetCode</span>
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>

              {/* Quick Stats Grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Interviews", value: stats.totalInterviews, icon: Target, color: "text-[#0F6B38] dark:text-emerald-400" },
                  { label: "Completed", value: stats.completedSessions, icon: Award, color: "text-green-500" },
                  { label: "Avg Score", value: `${stats.averageScore}%`, icon: TrendingUp, color: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Peers", value: stats.peerSessions, icon: User, color: "text-orange-500" },
                ].map((stat, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.2 + (i * 0.1) }}
                  >
                    <Card className="bg-card/50 border-border/50 hover:bg-secondary/20 transition-colors">
                      <CardContent className="p-4 flex flex-col gap-2">
                        <stat.icon className={`w-5 h-5 ${stat.color}`} />
                        <div>
                          <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                          <div className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{stat.label}</div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Main Content Area */}
            <div className="lg:col-span-8">
              {((!formData.github_url && !profile?.github_url) || !profile?.resume_url) && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="relative overflow-hidden rounded-2xl bg-white dark:bg-card border border-emerald-600/20 dark:border-emerald-500/20 p-4 mb-6 shadow-xs hover:shadow-sm transition-all text-card-foreground"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#EAF3ED] dark:bg-emerald-500/15 border border-[#CFDDD2] dark:border-emerald-500/30 flex items-center justify-center text-[#0F6B38] dark:text-emerald-400 shrink-0">
                        <Link2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                          <span>Complete Profile Integrations</span>
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-[#EAF3ED] dark:bg-emerald-500/15 text-[#0F6B38] dark:text-emerald-400 border border-[#CFDDD2] dark:border-emerald-500/30">
                            RECOMMENDED
                          </span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          Connect your {(!formData.github_url && !profile?.github_url) ? 'GitHub account' : ''}{((!formData.github_url && !profile?.github_url) && !profile?.resume_url) ? ' & ' : ''}{!profile?.resume_url ? 'Resume' : ''} in the{' '}
                          <button type="button" onClick={() => setActiveTab("settings")} className="text-[#0F6B38] dark:text-emerald-400 font-semibold underline hover:text-[#0B572D] cursor-pointer">Settings</button>{' '}
                          &{' '}
                          <button type="button" onClick={() => setActiveTab("resume")} className="text-[#0F6B38] dark:text-emerald-400 font-semibold underline hover:text-[#0B572D] cursor-pointer">Resume</button>{' '}
                          tabs to enable tailored mock interviews.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                      <Button
                        size="sm"
                        onClick={() => setActiveTab("settings")}
                        className="bg-[#0F6B38] hover:bg-[#0B572D] text-white font-semibold rounded-xl text-xs h-9 px-4 shadow-sm shadow-[#0F6B38]/25 hover:shadow-md hover:shadow-[#0F6B38]/35 flex items-center gap-1 transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
                      >
                        <span>Go to Settings</span>
                        <ChevronRight className="w-4 h-4 ml-0.5" />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}

              <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList className="bg-card/50 border border-border/50 p-1 rounded-xl w-full flex overflow-x-auto">
                  {[
                    { id: "analytics", label: "Analytics", icon: BarChart3 },
                    { id: "resume", label: "Resume", icon: FileText },
                    { id: "skills", label: "Skills", icon: Brain },
                    { id: "settings", label: "Settings", icon: Settings },
                  ].map(tab => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className="flex-1 min-w-[100px] gap-2 rounded-lg data-[state=active]:bg-[#0F6B38] dark:data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
                    >
                      <tab.icon className="w-4 h-4" />
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <AnimatePresence mode="wait">
                  {/* ANALYTICS TAB */}
                  <TabsContent value="analytics" className="space-y-6 outline-none">
                    <InterviewAnalytics userId={profile?.id || ""} />

                    <MyCollegeResults results={collegeResults} />

                    {/* Recent Activity Card */}
                    <Card className="bg-card/50 backdrop-blur-xl border border-border/50 rounded-2xl shadow-sm">
                      <CardHeader className="pb-4">
                        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                          <Activity className="w-5 h-5 text-[#0F6B38] dark:text-emerald-400" />
                          Recent Activity
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground">
                          Your most recent practice sessions and mock interviews.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {recentActivity.length === 0 ? (
                          <div className="text-center py-8 text-muted-foreground text-sm">
                            No recent activity found.
                          </div>
                        ) : (
                          recentActivity.map((activity) => {
                            const isCompleted = activity.status === 'completed';
                            const title = formatInterviewType(activity.interview_type || activity.type || 'Mock');

                            return (
                              <div
                                key={activity.id}
                                className="flex items-center justify-between p-4 rounded-xl bg-secondary/10 hover:bg-secondary/20 transition-colors border border-border/40"
                              >
                                <div className="flex items-center gap-4">
                                  <div className={`p-2.5 rounded-xl ${isCompleted ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'}`}>
                                    <Target className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <h4 className="font-bold text-sm text-foreground">{title} Interview</h4>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                      {new Date(activity.created_at || activity.date).toLocaleDateString()} • {activity.total_duration_seconds ? Math.max(1, Math.round(activity.total_duration_seconds / 60)) + ' mins' : (isCompleted ? 'Completed' : 'Incomplete')}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3">
                                  <Badge
                                    className={`text-[10px] px-2 py-0.5 font-bold uppercase tracking-wider ${isCompleted ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30' : 'bg-amber-500/10 text-amber-600 border border-amber-500/30'}`}
                                    variant="outline"
                                  >
                                    {activity.status === 'recording' ? 'in_progress' : activity.status}
                                  </Badge>

                                  {isCompleted && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        const p = activity.type === 'Video' ? fromLegacyVideoRow(activity) : fromInterviewRow(activity);
                                        navigate(p.resultPath || "/progress-analytics");
                                      }}
                                      className="h-8 text-xs text-[#0F6B38] dark:text-emerald-400 hover:text-[#0B572D] dark:hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg font-semibold cursor-pointer"
                                    >
                                      View Results
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* RESUME TAB */}
                  <TabsContent value="resume" className="space-y-6 outline-none">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

                      {/* RESUME PROFILE READINESS BANNER */}
                      {(() => {
                        const { checks, completed, total, percentage } = getResumeReadiness();
                        return (
                          <Card className="bg-card/60 backdrop-blur-sm border border-border/70 rounded-2xl overflow-hidden shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/40 bg-secondary/10">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-[#0F6B38] dark:text-emerald-400 font-bold">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <CardTitle className="text-lg font-bold text-foreground">
                                        Resume & Career Profile
                                      </CardTitle>

                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => navigate('/resume-builder')}
                                    className="h-9 text-xs rounded-xl gap-1.5 border-border/80"
                                  >
                                    Open in Resume Builder
                                    <ExternalLink className="w-3 h-3" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={handleSaveResumeData}
                                    disabled={savingResume}
                                    className="h-9 px-4 text-xs font-semibold rounded-xl gap-1.5 bg-[#0F6B38] hover:bg-[#0B572D] text-white shadow-sm shadow-[#0F6B38]/20 transition-all cursor-pointer"
                                  >
                                    {savingResume ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        Saving...
                                      </>
                                    ) : (
                                      <>
                                        <Save className="w-3.5 h-3.5" />
                                        Save Details
                                      </>
                                    )}
                                  </Button>
                                </div>
                              </div>

                              {/* Progress bar and section chips */}
                              <div className="mt-4 space-y-2.5">

                                <Progress value={percentage} className="h-2" />

                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {/* {checks.map((check) => (
                                    <span
                                      key={check.id}
                                      className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 transition-colors ${
                                        check.isDone
                                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                          : 'bg-secondary/40 text-muted-foreground border-border/50'
                                      }`}
                                    >
                                      {check.isDone ? (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                                      ) : (
                                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 shrink-0" />
                                      )}
                                      {check.label}
                                    </span>
                                  ))} */}
                                </div>
                              </div>
                            </CardHeader>
                          </Card>
                        );
                      })()}

                      {/* RESUME DOCUMENT UPLOAD & VERIFICATION — Basketball Shooting Style 🏀 */}
                      <BasketballResumeUploader
                        resumeFile={resumeFile}
                        setResumeFile={setResumeFile}
                        handleResumeUpload={handleResumeUpload}
                        saving={saving}
                        profile={profile}
                      />

                      {/* 1. PERSONAL & CONTACT DETAILS */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                            <User className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                            1. Personal & Contact Information
                          </CardTitle>
                          <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                            Your full name, target role headline, and primary contact methods.
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Full Name *</Label>
                              <Input
                                placeholder="e.g. Alex Morgan"
                                value={resumeData.fullName}
                                onChange={(e) => setResumeData({ ...resumeData, fullName: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Target Job Role / Headline *</Label>
                              <Input
                                placeholder="e.g. Full Stack Software Engineer"
                                value={resumeData.targetRole}
                                onChange={(e) => setResumeData({ ...resumeData, targetRole: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Email Address *</Label>
                              <Input
                                placeholder="e.g. alex.morgan@example.com"
                                value={resumeData.email}
                                onChange={(e) => setResumeData({ ...resumeData, email: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Phone Number</Label>
                              <Input
                                placeholder="e.g. +1 (555) 234-5678"
                                value={resumeData.phone}
                                onChange={(e) => setResumeData({ ...resumeData, phone: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Location</Label>
                              <Input
                                placeholder="e.g. San Francisco, CA / Remote"
                                value={resumeData.location}
                                onChange={(e) => setResumeData({ ...resumeData, location: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">LinkedIn Profile URL</Label>
                              <Input
                                placeholder="e.g. https://linkedin.com/in/alexmorgan"
                                value={resumeData.linkedin}
                                onChange={(e) => setResumeData({ ...resumeData, linkedin: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">GitHub Profile URL</Label>
                              <Input
                                placeholder="e.g. https://github.com/alexmorgan"
                                value={resumeData.github}
                                onChange={(e) => setResumeData({ ...resumeData, github: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Personal Portfolio / Website</Label>
                              <Input
                                placeholder="e.g. https://alexmorgan.dev"
                                value={resumeData.website}
                                onChange={(e) => setResumeData({ ...resumeData, website: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-10 text-sm"
                              />
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* 2. PROFESSIONAL SUMMARY */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                              <BookOpen className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                              2. Professional Summary
                            </CardTitle>
                            <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-secondary/50 dark:bg-zinc-800 text-muted-foreground dark:text-zinc-300 border border-border/50 dark:border-zinc-700">
                              {resumeData.summary?.length || 0} chars
                            </span>
                          </div>
                          <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                            A brief 2–4 sentence overview highlighting your background, core strengths, and career impact.
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                          <Textarea
                            placeholder="e.g. Product-focused Software Engineer with 3+ years of experience in distributed systems and React architecture. Led the development of high-scale APIs supporting 100k+ daily requests, optimizing performance by 35%."
                            value={resumeData.summary}
                            onChange={(e) => setResumeData({ ...resumeData, summary: e.target.value })}
                            className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 min-h-[95px] text-sm leading-relaxed focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors"
                          />
                          <p className="text-xs text-muted-foreground dark:text-zinc-300 flex items-center gap-1.5">
                            <span className="text-[#0F6B38] dark:text-emerald-400 font-semibold">Tip:</span> Include years of experience, primary technologies, and one notable accomplishment.
                          </p>
                        </CardContent>
                      </Card>

                      {/* 3. CORE SKILLS & TECH STACK */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                            <Code className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                            3. Core Skills & Technologies
                          </CardTitle>
                          <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                            List your technical and domain skills (comma-separated or click tags below to add).
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3.5">
                          <Input
                            placeholder="e.g. JavaScript, TypeScript, React, Node.js, Python, PostgreSQL, Docker, AWS, System Design"
                            value={resumeData.skills}
                            onChange={(e) => setResumeData({ ...resumeData, skills: e.target.value })}
                            className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 h-10 text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors"
                          />

                          {/* Quick Suggested Tags */}
                          <div className="space-y-2">
                            <div className="text-[11px] font-bold text-muted-foreground dark:text-zinc-300 uppercase tracking-wider">
                              Click to quick-add common skills:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {suggestedSkills.map((skill) => {
                                const isAdded = resumeData.skills
                                  ?.split(",")
                                  .map(s => s.trim().toLowerCase())
                                  .includes(skill.toLowerCase());
                                return (
                                  <button
                                    key={skill}
                                    type="button"
                                    onClick={() => isAdded ? handleRemoveSkillTag(skill) : handleAddSkillTag(skill)}
                                    className={`text-xs px-2.5 py-1 rounded-lg border transition-all ${isAdded
                                      ? 'bg-emerald-500/15 dark:bg-emerald-500/25 text-[#0F6B38] dark:text-emerald-300 border-emerald-500/50 font-semibold shadow-2xs'
                                      : 'bg-gray/40 dark:bg-zinc-800/80 hover:bg-gray/70 dark:hover:bg-zinc-700 text-foreground/80 dark:text-zinc-200 border-border/70 dark:border-zinc-700 hover:border-emerald-500/50 hover:text-foreground font-medium shadow-2xs'
                                      }`}
                                  >
                                    {isAdded ? '✓ ' : '+ '}{skill}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* 4. WORK & INTERNSHIP EXPERIENCE */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                                <Briefcase className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                                4. Work & Internship Experience
                              </CardTitle>
                              <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                                Your past employment, internships, and professional roles.
                              </CardDescription>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleAddExperience}
                              className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 text-foreground"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Role
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {resumeData.experience.length === 0 ? (
                            <div className="text-center py-6 border border-dashed border-zinc/60 dark:-zinc-800 rounded-xl bg-zinc/10 dark:bg-zinc-900/30">
                              <p className="text-xs text-muted-foreground dark:text-zinc-300 mb-3">No work experience added yet.</p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddExperience}
                                className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800 text-foreground"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Experience
                              </Button>
                            </div>
                          ) : (
                            resumeData.experience.map((exp, index) => (
                              <div
                                key={exp.id}
                                className="p-4 rounded-xl border border-border/60 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3 relative group"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-md bg-emerald-500/10 text-[#0F6B38] dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                                      {index + 1}
                                    </span>
                                    {exp.role || exp.company ? `${exp.role || 'Role'} at ${exp.company || 'Company'}` : `Experience Entry #${index + 1}`}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveExperience(exp.id)}
                                    className="h-7 w-7 p-0 text-muted-foreground dark:text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Job Title / Role *</Label>
                                    <Input
                                      placeholder="e.g. Software Engineer"
                                      value={exp.role}
                                      onChange={(e) => handleUpdateExperience(exp.id, 'role', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Company Name *</Label>
                                    <Input
                                      placeholder="e.g. Google / Microsoft"
                                      value={exp.company}
                                      onChange={(e) => handleUpdateExperience(exp.id, 'company', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Duration / Dates</Label>
                                    <Input
                                      placeholder="e.g. Jun 2023 - Present"
                                      value={exp.duration}
                                      onChange={(e) => handleUpdateExperience(exp.id, 'duration', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Key Achievements & Impact (Bullet Points)</Label>
                                  <Textarea
                                    placeholder="• Designed and deployed scalable REST/GraphQL APIs serving 50k+ daily users&#10;• Reduced latency by 40% through Redis caching and query indexing&#10;• Collaborated with product designers to ship 4 major feature sets"
                                    value={exp.description}
                                    onChange={(e) => handleUpdateExperience(exp.id, 'description', e.target.value)}
                                    className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors min-h-[75px] text-xs leading-relaxed"
                                  />
                                </div>
                              </div>
                            ))
                          )}
                        </CardContent>
                      </Card>

                      {/* 5. EDUCATION */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                                <GraduationCap className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                                5. Education
                              </CardTitle>
                              <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                                Degrees, universities, graduation years, and relevant coursework.
                              </CardDescription>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleAddEducation}
                              className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 text-foreground"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Degree
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {resumeData.education.length === 0 ? (
                            <div className="text-center py-6 border border-dashed border-border/60 dark:border-zinc-800 rounded-xl bg-secondary/10 dark:bg-zinc-900/30">
                              <p className="text-xs text-muted-foreground dark:text-zinc-300 mb-3">No education details added yet.</p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddEducation}
                                className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800 text-foreground"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Education
                              </Button>
                            </div>
                          ) : (
                            resumeData.education.map((edu, index) => (
                              <div
                                key={edu.id}
                                className="p-4 rounded-xl border border-border/60 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3 relative group"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-md bg-emerald-500/10 text-[#0F6B38] dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                                      {index + 1}
                                    </span>
                                    {edu.degree || edu.school ? `${edu.degree || 'Degree'} - ${edu.school || 'School'}` : `Education Entry #${index + 1}`}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveEducation(edu.id)}
                                    className="h-7 w-7 p-0 text-muted-foreground dark:text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Degree / Major *</Label>
                                    <Input
                                      placeholder="e.g. B.Tech in Computer Science"
                                      value={edu.degree}
                                      onChange={(e) => handleUpdateEducation(edu.id, 'degree', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">School / University *</Label>
                                    <Input
                                      placeholder="e.g. Stanford University"
                                      value={edu.school}
                                      onChange={(e) => handleUpdateEducation(edu.id, 'school', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Graduation Year</Label>
                                    <Input
                                      placeholder="e.g. 2020 - 2024"
                                      value={edu.year}
                                      onChange={(e) => handleUpdateEducation(edu.id, 'year', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">GPA / Relevant Coursework</Label>
                                  <Input
                                    placeholder="e.g. GPA: 3.9/4.0 • Data Structures, Algorithms, Operating Systems, Computer Networks"
                                    value={edu.coursework || ''}
                                    onChange={(e) => handleUpdateEducation(edu.id, 'coursework', e.target.value)}
                                    className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                  />
                                </div>
                              </div>
                            ))
                          )}
                        </CardContent>
                      </Card>

                      {/* 6. FEATURED PROJECTS */}
                      <Card className="bg-card/50 backdrop-blur-xl border border-border/50 dark:border-zinc-800">
                        <CardHeader className="pb-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                                <Layers className="w-4 h-4 text-[#0F6B38] dark:text-emerald-400" />
                                6. Featured Projects
                              </CardTitle>
                              <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                                Key software and technical projects demonstrating your hands-on engineering skills.
                              </CardDescription>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleAddProject}
                              className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 text-foreground"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Project
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {resumeData.projects.length === 0 ? (
                            <div className="text-center py-6 border border-dashed border-border/60 dark:border-zinc-800 rounded-xl bg-secondary/10 dark:bg-zinc-900/30">
                              <p className="text-xs text-muted-foreground dark:text-zinc-300 mb-3">No projects added yet.</p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddProject}
                                className="h-8 text-xs rounded-xl gap-1 border-border/80 dark:border-zinc-700 dark:bg-zinc-800 text-foreground"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Project
                              </Button>
                            </div>
                          ) : (
                            resumeData.projects.map((proj, index) => (
                              <div
                                key={proj.id}
                                className="p-4 rounded-xl border border-border/60 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3 relative group"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-md bg-emerald-500/10 text-[#0F6B38] dark:text-emerald-400 flex items-center justify-center text-[10px] font-bold">
                                      {index + 1}
                                    </span>
                                    {proj.name || `Project #${index + 1}`}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveProject(proj.id)}
                                    className="h-7 w-7 p-0 text-muted-foreground dark:text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Project Name *</Label>
                                    <Input
                                      placeholder="e.g. AI Code Assistant"
                                      value={proj.name}
                                      onChange={(e) => handleUpdateProject(proj.id, 'name', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Live URL or GitHub Link</Label>
                                    <Input
                                      placeholder="e.g. https://github.com/username/project"
                                      value={proj.link}
                                      onChange={(e) => handleUpdateProject(proj.id, 'link', e.target.value)}
                                      className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-9 text-xs"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Tech Stack & Description</Label>
                                  <Textarea
                                    placeholder="e.g. Built with React, Next.js, Node.js, and Supabase. Implemented real-time synchronization, reducing state latency by 50% and supporting 1,000+ active users."
                                    value={proj.description}
                                    onChange={(e) => handleUpdateProject(proj.id, 'description', e.target.value)}
                                    className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors min-h-[65px] text-xs leading-relaxed"
                                  />
                                </div>
                              </div>
                            ))
                          )}
                        </CardContent>
                      </Card>



                    </motion.div>
                  </TabsContent>

                  {/* SETTINGS TAB */}
                  <TabsContent value="settings" className="space-y-6 outline-none">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                      <Card className="bg-card/50 backdrop-blur-xl border-border/50 dark:border-zinc-800">
                        <CardHeader>
                          <CardTitle className="text-foreground">Profile Details</CardTitle>
                          <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">Manage your personal information and connections.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Full Name</Label>
                              <Input
                                value={formData.full_name}
                                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-11"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Email</Label>
                              <Input value={profile?.email} disabled className="bg-background/30 dark:bg-zinc-900/30 border-input dark:border-zinc-800 text-muted-foreground dark:text-zinc-400 h-11" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">GitHub Integration</Label>
                              <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 dark:bg-zinc-900/50 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-[#0F6B38] dark:text-emerald-400">
                                      <Github className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <div className="text-xs font-bold text-foreground">GitHub Account</div>
                                      <div className="text-[11px] text-muted-foreground dark:text-zinc-300">
                                        {(authUser?.identities?.find((i: any) => i.provider === 'github') || formData.github_url || profile?.github_url) ? ((formData.github_url || profile?.github_url) ? `@${(formData.github_url || profile?.github_url || '').replace(/\/$/, '').split('/').pop()} linked` : 'Account linked') : 'Connect or enter your GitHub handle'}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 self-start sm:self-auto">
                                    {(authUser?.identities?.find((i: any) => i.provider === 'github') || formData.github_url || profile?.github_url) && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            toast.loading("Disconnecting GitHub...");
                                            const githubIdentity = authUser?.identities?.find((i: any) => i.provider === 'github');
                                            if (githubIdentity) {
                                              await supabase.auth.unlinkIdentity(githubIdentity);
                                            }
                                            if (authUser) {
                                              await supabase.from('profiles').update({ github_url: null }).eq('id', authUser.id);
                                            }
                                            localStorage.removeItem('voke_github_oauth_token');
                                            localStorage.removeItem('voke_github_username');
                                            setFormData(prev => ({ ...prev, github_url: '' }));
                                            setUserRepos([]);

                                            const { data: { user } } = await supabase.auth.getUser();
                                            setAuthUser(user);

                                            toast.dismiss();
                                            toast.success("GitHub account disconnected!");
                                          } catch (err: any) {
                                            toast.dismiss();
                                            toast.error(err.message || 'Error disconnecting');
                                          }
                                        }}
                                        className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1.5 cursor-pointer transition-colors bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20 hover:bg-red-500/20"
                                      >
                                        Disconnect
                                      </button>
                                    )}
                                    {!(authUser?.identities?.find((i: any) => i.provider === 'github') || formData.github_url || profile?.github_url) && (<button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          const { data: { session } } = await supabase.auth.getSession();
                                          if (session?.user) {
                                            const { data, error } = await supabase.auth.linkIdentity({
                                              provider: 'github',
                                              options: {
                                                scopes: 'user:email read:user repo read:org',
                                                redirectTo: `${window.location.origin}/profile`,
                                                queryParams: { prompt: 'select_account' }
                                              }
                                            });

                                            if (error) {
                                              toast.error(`Linking failed: ${error.message}`);
                                              return;
                                            }

                                            if (data?.url) {
                                              window.location.href = data.url;
                                              return;
                                            }
                                          }

                                          // Only reachable if there is NO session
                                          const { error } = await supabase.auth.signInWithOAuth({
                                            provider: 'github',
                                            options: {
                                              scopes: 'user:email read:user repo read:org',
                                              redirectTo: `${window.location.origin}/profile`,
                                              queryParams: { prompt: 'select_account' }
                                            }
                                          });
                                          if (error) toast.error(error.message);
                                        } catch (err: any) {
                                          toast.error(err.message || 'OAuth error');
                                        }
                                      }}
                                      className="text-xs font-bold text-[#0F6B38] dark:text-emerald-400 hover:text-[#0B572D] dark:hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer transition-colors bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 hover:bg-emerald-500/20"
                                    >
                                      <Github className="w-3.5 h-3.5" /> Connect via OAuth
                                    </button>)}
                                  </div>
                                </div>

                                {!(authUser?.identities?.find((i: any) => i.provider === 'github') || formData.github_url || profile?.github_url) && (<div className="flex gap-2 items-center pt-2 border-t border-border/40">
                                  <Input
                                    placeholder="Enter username or URL (e.g. alexmorgan or github.com/alexmorgan)"
                                    value={formData.github_url}
                                    onChange={(e) => setFormData({ ...formData, github_url: e.target.value })}
                                    className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground text-xs h-9"
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                      const clean = extractGithubUsername(formData.github_url);
                                      if (!clean) {
                                        toast.error("Please enter a valid GitHub username or URL");
                                        return;
                                      }
                                      const fullUrl = `https://github.com/${clean}`;
                                      setFormData(prev => ({ ...prev, github_url: fullUrl }));
                                      localStorage.setItem('voke_github_username', clean);
                                      const { data: { user } } = await supabase.auth.getUser();
                                      if (user) {
                                        await supabase.from('profiles').update({ github_url: fullUrl }).eq('id', user.id);
                                      }
                                      toast.loading("Syncing repositories from GitHub...");
                                      const repos = await fetchUserGithubRepos(clean);
                                      toast.dismiss();
                                      if (repos && repos.length > 0) {
                                        setUserRepos(repos);
                                        toast.success(`Successfully connected @${clean} (${repos.length} repositories loaded)!`);
                                      } else {
                                        toast.success(`Saved GitHub handle @${clean}!`);
                                      }
                                    }}
                                    className="h-9 px-3 text-xs font-bold bg-[#0F6B38] hover:bg-[#0B572D] text-white shrink-0 rounded-xl shadow-sm shadow-[#0F6B38]/20 transition-all cursor-pointer"
                                  >
                                    Save & Sync
                                  </Button>
                                </div>)}
                              </div>
                            </div>
                            <div className="space-y-2">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">LeetCode Username</Label>
                              <Input
                                value={formData.leetcode_id}
                                onChange={(e) => setFormData({ ...formData, leetcode_id: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-11"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-xs font-semibold text-foreground/90 dark:text-zinc-200">Codeforces Handle</Label>
                              <Input
                                value={formData.codeforces_id}
                                onChange={(e) => setFormData({ ...formData, codeforces_id: e.target.value })}
                                className="bg-background/80 dark:bg-zinc-900/60 border-input dark:border-zinc-700/70 text-foreground placeholder:text-muted-foreground/60 dark:placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-colors h-11"
                              />
                            </div>
                          </div>

                          <div className="pt-6 border-t border-border/50 dark:border-zinc-800 flex flex-col sm:flex-row gap-4 justify-between items-center">
                            <Button
                              variant="destructive"
                              onClick={handleDeleteAccount}
                              className="bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20"
                            >
                              Delete Account
                            </Button>
                            <div className="flex gap-4 w-full sm:w-auto">
                              <Button
                                variant="outline"
                                onClick={handleSyncStats}
                                disabled={syncing}
                                className="border-input dark:border-zinc-700 bg-secondary/20 dark:bg-zinc-800/60 hover:bg-secondary/40 text-foreground flex-1 sm:flex-none"
                              >
                                {syncing ? "Syncing..." : "Sync Stats"}
                              </Button>
                              <Button
                                onClick={handleSave}
                                disabled={saving}
                                className="bg-[#0F6B38] hover:bg-[#0B572D] text-white flex-1 sm:flex-none shadow-sm shadow-[#0F6B38]/20 transition-all cursor-pointer font-semibold rounded-xl"
                              >
                                {saving ? "Saving..." : "Save Changes"}
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* CONNECTED GITHUB REPOSITORIES GRID CARD */}
                      <Card className="bg-card/50 backdrop-blur-xl border-border/50 dark:border-zinc-800 shadow-xl overflow-hidden mt-6">
                        <CardHeader className="border-b border-border/50 dark:border-zinc-800 dark:bg-zinc-900/30 pb-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-[#0F6B38] dark:text-emerald-400 font-bold">
                                <Github className="w-5 h-5" />
                              </div>
                              <div>
                                <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-2">
                                  Connected GitHub Repositories
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">
                                  All public repositories linked to your account for AI technical evaluation
                                </CardDescription>
                              </div>
                            </div>
                            <Badge variant="outline" className="border-emerald-500/30 dark:text-emerald-300 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs px-3 py-1 font-bold">
                              {userRepos.length} Repositories
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="p-6">
                          {loadingRepos ? (
                            <div className="py-8 text-center text-xs text-muted-foreground dark:text-zinc-300 font-mono flex items-center justify-center gap-2">
                              <Loader2 className="w-4 h-4 text-primary animate-spin" />
                              Fetching public repositories from GitHub...
                            </div>
                          ) : userRepos.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-96 overflow-y-auto pr-1">
                              {userRepos.map((repo) => {
                                const username = (formData.github_url || profile?.github_url || '').replace(/\/$/, '').split('/').pop() || '';
                                const repoUrl = `https://github.com/${username}/${repo.name}`;
                                return (
                                  <div
                                    key={repo.name}
                                    className="p-4 rounded-2xl border border-border/50 bg-[#f5f1e9] hover:bg-white/20 dark:border-zinc-800 dark:bg-zinc-900/50 hover:border-emerald-500/40 transition-all flex flex-col justify-between group"
                                  >
                                    <div>
                                      <div className="flex items-start justify-between gap-2 mb-2">
                                        <h4 className="text-xs font-bold text-foreground transition-colors tracking-wide truncate">
                                          {repo.name}
                                        </h4>
                                        <Badge variant="outline" className="text-[9px] font-mono border-emerald-500/20 dark:text-emerald-300 text-emerald-800 dark:text-emerald-300 px-1.5 py-0">
                                          {repo.language || 'Code'}
                                        </Badge>
                                      </div>
                                      <p className="text-xs text-muted-foreground dark:text-zinc-300 line-clamp-2 leading-relaxed">
                                        {repo.description || 'GitHub repository project'}
                                      </p>
                                    </div>
                                    <div className="pt-3 mt-3 border-t border-border/30 dark:border-zinc-800 flex items-center justify-between text-[10px]">
                                      <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" /> Active Target
                                      </span>
                                      <a
                                        href={repoUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#0F6B38] dark:text-emerald-400 dark:hover:text-emerald-300 hover:text-[#0B572D] font-bold flex items-center gap-1"
                                      >
                                        View on GitHub <ChevronRight className="w-3 h-3" />
                                      </a>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="py-8 text-center text-xs text-muted-foreground dark:text-zinc-300">
                              No public repositories found for @{(formData.github_url || profile?.github_url || '').split('/').pop()}.
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </motion.div>
                  </TabsContent>

                  {/* SKILLS TAB */}
                  <TabsContent value="skills" className="outline-none">
                    <Card className="bg-card/50 backdrop-blur-xl border-border/50 dark:border-zinc-800">
                      <CardHeader>
                        <CardTitle className="text-foreground">Skill Gap Analysis</CardTitle>
                        <CardDescription className="text-xs text-muted-foreground dark:text-zinc-300">Areas for improvement based on your interview performance.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {skillGaps.length === 0 ? (
                          <div className="text-center py-12">
                            <div className="inline-block p-4 rounded-full bg-secondary/20 dark:bg-zinc-800 mb-4">
                              <Target className="w-8 h-8 text-muted-foreground dark:text-zinc-300" />
                            </div>
                            <h3 className="text-xl font-bold text-foreground mb-2">No Gaps Detected Yet</h3>
                            <p className="text-muted-foreground dark:text-zinc-300 text-sm">Complete more interviews to generate a skill analysis.</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {skillGaps.map((gap: any, i) => (
                              <div key={i} className="p-4 rounded-xl bg-secondary/10 dark:bg-zinc-900/40 border border-border/50 dark:border-zinc-800 hover:bg-secondary/20 transition-colors">
                                <div className="flex justify-between items-start mb-2">
                                  <h4 className="font-bold text-foreground text-lg">{gap.skill}</h4>
                                  <Badge variant={gap.importance === 'High' ? 'destructive' : 'default'}>{gap.importance}</Badge>
                                </div>
                                <p className="text-muted-foreground dark:text-zinc-300 text-sm mb-4">{gap.learning_resource}</p>
                                <div className="flex items-center gap-3 text-sm">
                                  <Progress value={Math.random() * 60 + 20} className="h-1.5" />
                                  <span className="text-muted-foreground dark:text-zinc-300 font-mono">In Progress</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>

                </AnimatePresence>
              </Tabs>
            </div>
          </div>
        </div>



      </div>
    </div>
  );
};

export default Profile;
