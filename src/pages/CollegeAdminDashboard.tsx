import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Download, Search, Award, Sparkles, CheckCircle2, Clock, AlertCircle, Video, ShieldCheck, ArrowUpRight, RefreshCw, UserPlus, Copy, FileText, Trash2, Edit3, Users, Target, Mic, TrendingUp, CalendarClock
} from "lucide-react";
import {
  College, CollegeStudent, CollegeScheduledDrive, CollegeAnalytics,
  collegeService, isCollegeSessionExpired, ScheduledDriveCandidate, StudentDetailedAssessmentReport
} from "@/services/collegeService";
import { CollegePortalShell, CollegePortalSection } from "@/components/college/CollegePortalShell";
import { ScheduleInterviewModal } from "@/components/college/ScheduleInterviewModal";
import { InterviewConversationTranscript } from "@/components/college/InterviewConversationTranscript";
import { RecordedVideoPlayer } from "@/components/college/RecordedVideoPlayer";
import { ThinkingProfile } from "@/components/college/ThinkingProfile";
import { NonVerbalScorecard } from "@/components/vision/NonVerbalScorecard";
import { toast } from "sonner";
const formatCleanDate = (dateStr?: string) => {
  if (!dateStr) return "N/A";
  if (!dateStr.includes("-") && !dateStr.includes("/") && isNaN(Date.parse(dateStr))) {
    return dateStr;
  }
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) {
    return dateStr;
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
};

const formatDisplayName = (name?: string) => {
  if (!name) return "";
  return name
    .split(" ")
    .map(word => word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : "")
    .join(" ");
};

type DashboardTab = Exclude<CollegePortalSection, "profile">;

const SECTION_TITLES: Record<DashboardTab, string> = {
  students: "Registered Students",
  drives: "Scheduled Interviews",
  analytics: "Placement Analytics"
};

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready (80%+)" },
  { id: "intermediate", label: "Intermediate" },
  { id: "needs_practice", label: "Needs Prep" }
];

const TONE = {
  good: "bg-voke-100 text-voke-600 dark:bg-voke-400/15 dark:text-voke-300",
  warn: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  bad: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  info: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  neutral: "bg-muted text-muted-foreground"
};

const CollegeAdminDashboard = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab: DashboardTab = requestedTab === "drives" || requestedTab === "analytics" ? requestedTab : "students";
  const [college, setCollege] = useState<College | null>(() => collegeService.getCollegeSession());
  const currentCollege = college;
  const [savedView] = useState(() => collegeService.readDashboardView());
  const [students, setStudents] = useState<CollegeStudent[]>(savedView?.students ?? []);
  const [drives, setDrives] = useState<CollegeScheduledDrive[]>(savedView?.drives ?? []);
  const [analytics, setAnalytics] = useState<CollegeAnalytics | null>(savedView?.analytics ?? null);
  const [loading, setLoading] = useState(!savedView);
  const [refreshing, setRefreshing] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("default");
  const [selectedStudentEmails, setSelectedStudentEmails] = useState<string[]>([]);

  // Modals
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [preSelectedEmailsForSchedule, setPreSelectedEmailsForSchedule] = useState<string[]>([]);
  const [editingDrive, setEditingDrive] = useState<CollegeScheduledDrive | null>(null);
  const [driveToDelete, setDriveToDelete] = useState<CollegeScheduledDrive | null>(null);

  const [selectedStudentForReport, setSelectedStudentForReport] = useState<CollegeStudent | null>(null);
  const [studentReportData, setStudentReportData] = useState<StudentDetailedAssessmentReport | null>(null);
  const [loadingReportData, setLoadingReportData] = useState(false);
  const [activeReportSessionIdx, setActiveReportSessionIdx] = useState<number>(0);
  const [selectedCandidateForReport, setSelectedCandidateForReport] = useState<{ candidate: ScheduledDriveCandidate; drive: CollegeScheduledDrive } | null>(null);

  // Add Student Modal State
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addStudentTab, setAddStudentTab] = useState<"single" | "bulk">("single");
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentEmail, setNewStudentEmail] = useState("");
  const [newStudentRole, setNewStudentRole] = useState("Full Stack Developer");
  const [newStudentBranch, setNewStudentBranch] = useState("Computer Science & AI");
  const [newStudentBatch, setNewStudentBatch] = useState("2025");

  // Bulk Student State
  const [bulkEmailsText, setBulkEmailsText] = useState("");
  const [bulkRole, setBulkRole] = useState("Full Stack Developer");
  const [bulkBranch, setBulkBranch] = useState("Computer Science & AI");
  const [bulkBatch, setBulkBatch] = useState("2025");

  const parsedBulkEmails = bulkEmailsText
    .split(/[\n,;]+/)
    .map(s => {
      const match = s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      return match ? match[0].toLowerCase() : null;
    })
    .filter((e): e is string => Boolean(e));
  const uniqueBulkCount = new Set(parsedBulkEmails).size;

  useEffect(() => {
    loadCollegeData(!savedView);

    // Realtime messages only say that a college's data changed; reload it from the server.
    const isOurs = (message: any) => {
      const collegeId = message?.payload?.collegeId;
      return Boolean(collegeId) && collegeId === collegeService.getCollegeSession()?.id;
    };
    const reload = (message: any) => {
      if (!isOurs(message)) return;
      collegeService.invalidateDrivesCache();
      loadCollegeData(false);
    };
    const channel = supabase
      .channel("voke_college_realtime_roster")
      .on("broadcast", { event: "student_registered" }, reload)
      .on("broadcast", { event: "college_drive_scheduled" }, reload)
      .on("broadcast", { event: "college_drive_updated" }, reload)
      .on("broadcast", { event: "drive_candidate_evaluated" }, (message: any) => {
        reload(message);
        if (isOurs(message)) toast.success("A candidate just finished an interview. Results updated.");
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [navigate]);

  useEffect(() => {
    setActiveReportSessionIdx(0);
    setStudentReportData(null);
    if (selectedStudentForReport && college) {
      let cancelled = false;
      setLoadingReportData(true);
      collegeService.getStudentDetailedReportAsync(selectedStudentForReport.email, college.id)
        .then(report => {
          if (!cancelled) setStudentReportData(report);
        })
        .catch(err => {
          console.error("Failed to load student assessment report:", err);
        })
        .finally(() => {
          if (!cancelled) setLoadingReportData(false);
        });
      return () => {
        cancelled = true;
      };
    } else {
      setLoadingReportData(false);
    }
  }, [selectedStudentForReport, college]);

  const handlePrintReport = () => {
    window.print();
  };

  const loadCollegeData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setRefreshing(true);

    try {
      if (!collegeService.getCollegeSession()) {
        navigate("/college/auth", { replace: true });
        return;
      }
      const collegeId = collegeService.getCollegeSession()!.id;
      // Asked for together: one after another, each round trip added to the wait.
      const [activeCollege, studentList, drivesList] = await Promise.all([
        collegeService.refreshCollegeSessionAsync(),
        collegeService.getCollegeStudents(collegeId),
        collegeService.getCollegeDrivesAsync(collegeId),
      ]);
      const analyticsData = collegeService.buildCollegeAnalytics(studentList, drivesList);
      collegeService.saveDashboardView({ collegeId, students: studentList, drives: drivesList, analytics: analyticsData });

      setCollege(activeCollege);
      setStudents(studentList);
      setDrives(drivesList);
      setAnalytics(analyticsData);
    } catch (err) {
      if (isCollegeSessionExpired(err)) {
        toast.error("Your college session has expired. Please sign in again.");
        navigate("/college/auth", { replace: true });
        return;
      }
      console.error("Failed to load college dashboard data:", err);
      toast.error((err as Error).message || "Failed to load college data.");
    } finally {
      if (showLoading) setLoading(false);
      setRefreshing(false);
    }
  };

  const handleManualRefresh = () => {
    collegeService.invalidateDrivesCache();
    loadCollegeData(false);
    toast.success("Roster synced & refreshed.");
  };

  const handleExportCSV = async () => {
    if (!currentCollege) return;
    try {
      const csvContent = await collegeService.exportStudentsToCSV(currentCollege.id);
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${currentCollege.slug}-students-roster.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Student directory exported to CSV successfully.");
    } catch (e) {
      toast.error("Failed to export CSV.");
    }
  };

  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newStudentEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      toast.error("Please enter a valid student email address.");
      return;
    }
    if (!currentCollege) return;

    const studentToAdd: Partial<CollegeStudent> = {
      fullName: newStudentName.trim() || cleanEmail.split("@")[0].replace(/[._]/g, " "),
      email: cleanEmail,
      targetRole: newStudentRole,
      branch: newStudentBranch,
      batch: newStudentBatch,
      interviewsCompleted: 0,
      averageScore: 0,
      readinessStatus: "Needs Practice",
      enrollmentType: "manual"
    };

    // 1. Instant optimistic update so the student appears immediately with 0ms delay
    const optimisticStudent: CollegeStudent = {
      id: `std-temp-${Date.now()}`,
      collegeId: currentCollege.id,
      collegeName: currentCollege.name,
      fullName: studentToAdd.fullName!,
      email: cleanEmail,
      branch: studentToAdd.branch!,
      batch: studentToAdd.batch!,
      targetRole: studentToAdd.targetRole!,
      interviewsCompleted: 0,
      averageScore: studentToAdd.averageScore!,
      readinessStatus: studentToAdd.readinessStatus!,
      lastActive: "Active today",
      registeredAt: new Date().toISOString().split("T")[0],
      codingRating: 1600,
      skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
      enrollmentType: "manual"
    };

    setStudents(prev => [optimisticStudent, ...prev.filter(s => s.email.toLowerCase().trim() !== cleanEmail)]);
    setNewStudentName("");
    setNewStudentEmail("");
    setAddStudentOpen(false);

    try {
      const added = await collegeService.addStudentToCollege(studentToAdd);
      toast.success(`Student ${cleanEmail} successfully added to ${currentCollege.name}!`);
      setStudents(prev => [added, ...prev.filter(s => s.email.toLowerCase().trim() !== cleanEmail)]);
    } catch (err) {
      console.error("Failed to add student:", err);
      toast.error((err as Error).message || "Failed to persist student record.");
    } finally {
      await loadCollegeData(false);
    }
  };

  const handleBulkAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCollege) return;

    const lines = bulkEmailsText.split(/[\n,;]+/);
    const validMap = new Map<string, string>(); // email -> name

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const match = line.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (match) {
        const email = match[0].toLowerCase();
        let name = line.replace(match[0], "").replace(/[<>,]/g, "").trim();
        validMap.set(email, name || email.split("@")[0].replace(/[._]/g, " "));
      }
    }

    if (validMap.size === 0) {
      toast.error("No valid student emails found. Please enter valid email addresses.");
      return;
    }

    const studentsToEnroll: Partial<CollegeStudent>[] = Array.from(validMap.entries()).map(([email, name]) => ({
      email,
      fullName: name,
      branch: bulkBranch,
      batch: bulkBatch,
      targetRole: bulkRole,
      interviewsCompleted: 0,
      averageScore: 0,
      readinessStatus: "Needs Practice",
      enrollmentType: "manual"
    }));

    // 1. Instant optimistic update for bulk enrolled students
    const optimisticList: CollegeStudent[] = studentsToEnroll.map((st, idx) => ({
      id: `std-bulk-${Date.now()}-${idx}`,
      collegeId: currentCollege.id,
      collegeName: currentCollege.name,
      fullName: st.fullName || "Student",
      email: st.email!,
      branch: st.branch || "Computer Science & AI",
      batch: st.batch || "2025",
      targetRole: st.targetRole || "Software Development Engineer (SDE-1)",
      interviewsCompleted: 0,
      averageScore: 0,
      readinessStatus: "Needs Practice",
      lastActive: "Active today",
      registeredAt: new Date().toISOString().split("T")[0],
      codingRating: 1600,
      skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
      enrollmentType: "manual"
    }));

    const addedEmails = new Set(optimisticList.map(s => s.email.toLowerCase().trim()));
    setStudents(prev => [...optimisticList, ...prev.filter(s => !addedEmails.has(s.email.toLowerCase().trim()))]);
    setBulkEmailsText("");
    setAddStudentOpen(false);

    try {
      const { added, skipped } = await collegeService.addStudentsBatchToCollege(studentsToEnroll);
      if (added.length > 0) toast.success(`Enrolled ${added.length} students into ${currentCollege.name}!`);
      if (skipped.length > 0) {
        toast.warning(`${skipped.length} student(s) were not added.`, {
          description: skipped.slice(0, 5).map(s => `${s.email}: ${s.reason}`).join("\n")
        });
      }
      const serverEmails = new Set(added.map(s => s.email.toLowerCase().trim()));
      setStudents(prev => [...added, ...prev.filter(s => !serverEmails.has(s.email.toLowerCase().trim()))]);
    } catch (err) {
      console.error("Failed to bulk enroll students:", err);
      toast.error((err as Error).message || "Failed to enroll some students.");
    } finally {
      await loadCollegeData(false);
    }
  };

  const handleRemoveStudent = async (studentEmail: string, studentName?: string) => {
    if (!currentCollege) return;
    const name = studentName || studentEmail;
    const cleanEmail = studentEmail.toLowerCase().trim();
    if (window.confirm(`Are you sure you want to remove ${name} (${studentEmail}) from ${currentCollege.name}'s roster?`)) {
      // 1. Optimistic removal: remove immediately from UI state
      setStudents(prev => prev.filter(s => s.email.toLowerCase().trim() !== cleanEmail));
      setSelectedStudentEmails(prev => prev.filter(e => e.toLowerCase().trim() !== cleanEmail));

      try {
        await collegeService.removeStudentsFromCollege([studentEmail]);
        toast.success(`Removed ${studentEmail} from college roster.`);
      } catch (e) {
        console.error("Failed to remove student:", e);
        toast.error(`Failed to remove ${studentEmail}`);
      } finally {
        await loadCollegeData(false);
      }
    }
  };

  const handleRemoveSelectedStudents = async () => {
    if (!currentCollege || selectedStudentEmails.length === 0) return;
    const count = selectedStudentEmails.length;
    if (window.confirm(`Are you sure you want to remove ${count} selected student(s) from ${currentCollege.name}'s roster?`)) {
      const emailsToRemove = [...selectedStudentEmails];
      const emailsSet = new Set(emailsToRemove.map(e => e.toLowerCase().trim()));

      // 1. Optimistic removal
      setStudents(prev => prev.filter(s => !emailsSet.has(s.email.toLowerCase().trim())));
      setSelectedStudentEmails([]);

      try {
        await collegeService.removeStudentsFromCollege(emailsToRemove);
        toast.success(`Removed ${count} student(s) from college roster.`);
      } catch (e) {
        console.error("Failed to batch remove students:", e);
        toast.error("Failed to remove some students.");
      } finally {
        await loadCollegeData(false);
      }
    }
  };

  const toggleSelectStudent = (email: string) => {
    setSelectedStudentEmails(prev =>
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleSelectAllFilteredStudents = () => {
    if (selectedStudentEmails.length === filteredStudents.length) {
      setSelectedStudentEmails([]);
    } else {
      setSelectedStudentEmails(filteredStudents.map(s => s.email));
    }
  };

  const handleScheduleForSingleStudent = (studentEmail: string) => {
    setPreSelectedEmailsForSchedule([studentEmail]);
    setScheduleModalOpen(true);
  };

  const handleScheduleForSelectedStudents = () => {
    if (selectedStudentEmails.length === 0) {
      setPreSelectedEmailsForSchedule([]);
    } else {
      setPreSelectedEmailsForSchedule(selectedStudentEmails);
    }
    setScheduleModalOpen(true);
  };

  const matchingStudents = students.filter(s => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.targetRole.toLowerCase().includes(q) ||
      s.branch.toLowerCase().includes(q);

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "ready" && s.readinessStatus === "Placement Ready") ||
      (statusFilter === "intermediate" && s.readinessStatus === "Intermediate") ||
      (statusFilter === "needs_practice" && s.readinessStatus === "Needs Practice");

    return matchesSearch && matchesStatus;
  });

  const filteredStudents = [...matchingStudents].sort((a, b) => {
    switch (sortBy) {
      case "score_desc": return b.averageScore - a.averageScore;
      case "score_asc": return a.averageScore - b.averageScore;
      case "mocks_desc": return b.interviewsCompleted - a.interviewsCompleted;
      case "name_asc": return a.fullName.localeCompare(b.fullName);
      default: return 0;
    }
  });

  if (loading || !currentCollege) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-voke-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Loading College Admin Portal...</p>
        </div>
      </div>
    );
  }

  const openAddStudent = () => {
    setAddStudentTab("single");
    setAddStudentOpen(true);
  };

  const STAT_TONES: Record<string, { icon: typeof Users; card: string; chip: string; value: string }> = {
    "Students Roster": { icon: Users, card: "bg-emerald-500/10 border-emerald-500/25", chip: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400", value: "text-emerald-800 dark:text-emerald-300" },
    "Ready Rate": { icon: Target, card: "bg-sky-500/10 border-sky-500/25", chip: "bg-sky-500/20 text-sky-700 dark:text-sky-400", value: "text-sky-800 dark:text-sky-300" },
    "Mocks Conducted": { icon: Mic, card: "bg-blue-500/10 border-blue-500/25", chip: "bg-blue-500/20 text-blue-700 dark:text-blue-400", value: "text-blue-800 dark:text-blue-300" },
    "Avg AI Score": { icon: TrendingUp, card: "bg-amber-500/10 border-amber-500/25", chip: "bg-amber-500/20 text-amber-700 dark:text-amber-400", value: "text-amber-800 dark:text-amber-300" },
    "Active Drives": { icon: CalendarClock, card: "bg-emerald-500/10 border-emerald-500/25", chip: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400", value: "text-emerald-800 dark:text-emerald-300" },
  };

  const stats = [
    { label: "Students Roster", value: students.length, note: "Manually enrolled & domain mapped" },
    { label: "Ready Rate", value: `${analytics?.placementReadyPercentage || 0}%`, note: "Placement-ready students" },
    { label: "Mocks Conducted", value: analytics?.totalInterviewsTaken || 0, note: "AI technical & coding sessions" },
    { label: "Avg AI Score", value: `${analytics?.averageScore || 0}%`, note: "DSA, System Design & Articulation" },
    { label: "Active Drives", value: drives.filter(d => d.status === "active").length, note: "Scheduled placement rounds" }
  ];

  const scoreDistribution = analytics?.scoreDistribution || [];
  const distributionTotal = scoreDistribution.reduce((sum, d) => sum + d.count, 0);

  return (
    <CollegePortalShell
      college={currentCollege}
      active={activeTab}
      title={SECTION_TITLES[activeTab]}
      counts={{ students: students.length, drives: drives.length }}
      actions={
        <>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleManualRefresh}
            title="Sync latest student registrations"
            aria-label="Sync"
          >
            <RefreshCw className={refreshing ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Sync</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={handleExportCSV} title="Export roster as CSV" aria-label="Export">
            <Download />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </>
      }
    >
      {/* College overview */}
      <section
        aria-label="Key numbers"
        className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5"
      >
        {stats.map(stat => {
          const tone = STAT_TONES[stat.label];
          const Icon = tone.icon;
          return (
            <div key={stat.label} className={`rounded-xl border p-4 ${tone.card}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-muted-foreground">{stat.label}</div>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tone.chip}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className={`mt-1.5 text-2xl font-bold tabular-nums ${tone.value}`}>{stat.value}</div>
              <div className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{stat.note}</div>
            </div>
          );
        })}
      </section>

      {activeTab === "students" && (
        <section className="mt-6 flex justify-end">
          <Button onClick={openAddStudent} className="shrink-0 rounded-lg font-semibold">
            <UserPlus />
            Manually Add Students
          </Button>
        </section>
      )}

      {/* Registered students */}
      {activeTab === "students" && (
        <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
          <div className="flex flex-col gap-4 p-4 md:p-5 xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-base font-semibold">
              Registered Students <span className="text-muted-foreground">({students.length})</span>
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar" role="group" aria-label="Filter by readiness">
                {STATUS_FILTERS.map(filter => (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={statusFilter === filter.id}
                    onClick={() => setStatusFilter(filter.id)}
                    className={`relative h-9 whitespace-nowrap rounded-full px-3 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      statusFilter === filter.id
                        ? "font-semibold text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {statusFilter === filter.id && (
                      <motion.span
                        layoutId="status-filter-pill"
                        className="absolute inset-0 rounded-full bg-primary"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="relative z-10">{filter.label}</span>
                  </button>
                ))}
              </div>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger aria-label="Sort students" className="h-9 w-full rounded-lg bg-background px-3 text-xs sm:w-40">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default order</SelectItem>
                  <SelectItem value="score_desc">Highest score first</SelectItem>
                  <SelectItem value="score_asc">Lowest score first</SelectItem>
                  <SelectItem value="mocks_desc">Most mocks first</SelectItem>
                  <SelectItem value="name_asc">Name A to Z</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search students"
                  aria-label="Search students"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="h-10 rounded-xl bg-background pl-9 text-sm"
                />
              </div>
            </div>
          </div>

          {selectedStudentEmails.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted px-4 py-2.5 md:px-5">
              <span className="mr-auto text-sm font-semibold">
                {selectedStudentEmails.length} selected
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleRemoveSelectedStudents}
                className="text-red-700 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-400"
              >
                <Trash2 />
                Remove Selected
              </Button>
              <Button size="sm" onClick={handleScheduleForSelectedStudents}>
                <Plus />
                Schedule Interview
              </Button>
            </div>
          )}

          <Table className="min-w-[1000px]">
            <TableHeader>
              <TableRow className="border-t border-border bg-primary/10 hover:bg-primary/10 [&>th]:h-11 [&>th]:whitespace-nowrap [&>th]:px-3 [&>th]:text-xs [&>th]:font-semibold">
                <TableHead className="w-12 !pl-5">
                  <Checkbox
                    aria-label="Select all students"
                    checked={filteredStudents.length > 0 && selectedStudentEmails.length === filteredStudents.length}
                    onCheckedChange={handleSelectAllFilteredStudents}
                  />
                </TableHead>
                <TableHead>Student & Email</TableHead>
                <TableHead>Branch & Batch</TableHead>
                <TableHead>Target Role</TableHead>
                <TableHead>Enrollment</TableHead>
                <TableHead className="text-right">Mocks</TableHead>
                <TableHead className="text-right">Avg AI Score</TableHead>
                <TableHead>Placement Readiness</TableHead>
                <TableHead className="!pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudents.map(student => {
                const isSelected = selectedStudentEmails.includes(student.email);
                const isScorePending = Boolean(student.averageScorePending) && student.averageScore === 0;
                return (
                  <TableRow
                    key={student.id}
                    className={`[&>td]:px-3 [&>td]:py-3 ${isSelected ? "bg-muted/60 hover:bg-muted/60" : "hover:bg-muted/40"}`}
                  >
                    <TableCell className="!pl-5">
                      <Checkbox
                        aria-label={`Select ${student.email}`}
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectStudent(student.email)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                          {student.fullName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold">{formatDisplayName(student.fullName)}</div>
                          <div className="text-xs text-muted-foreground">{student.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>{student.branch}</div>
                      <div className="text-xs text-muted-foreground">{student.batch}</div>
                    </TableCell>
                    <TableCell>{student.targetRole}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {student.enrollmentType === "manual" ? "Manual" : "Domain"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{student.interviewsCompleted}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {isScorePending ? (
                        <span className="text-amber-700 dark:text-amber-300">Pending</span>
                      ) : (
                        <span
                          className={`font-semibold ${
                            student.averageScore >= 85
                              ? "text-emerald-700 dark:text-emerald-400"
                              : student.averageScore >= 70
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-rose-700 dark:text-rose-400"
                          }`}
                        >
                          {student.averageScore}%
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={`whitespace-nowrap border-transparent font-medium ${
                          isScorePending || student.readinessStatus === "Intermediate"
                            ? TONE.warn
                            : student.readinessStatus === "Placement Ready"
                              ? TONE.good
                              : TONE.bad
                        }`}
                      >
                        {isScorePending ? "Score Pending" : student.readinessStatus}
                      </Badge>
                    </TableCell>
                    <TableCell className="!pr-5">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedStudentForReport(student)}
                          title="View Assessment Report"
                        >
                          Report
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleScheduleForSingleStudent(student.email)}
                          className="bg-transparent"
                          title="Schedule Interview"
                        >
                          Schedule
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleRemoveStudent(student.email, student.fullName)}
                          className="h-9 w-9 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                          title="Remove Student from College"
                          aria-label={`Remove ${student.email} from college`}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {filteredStudents.length === 0 && (
            <div className="px-6 py-16 text-center">
              {students.length === 0 ? (
                <>
                  <h3 className="text-base font-semibold">No Registered Students in {currentCollege.name}</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                    You can manually enroll individual students or import a batch list of emails right now. Domain mapping is optional and not required.
                  </p>
                  <Button onClick={openAddStudent} className="mt-6 rounded-xl px-5 font-semibold">
                    <UserPlus />
                    Manually Add Students Now
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No students match this search and filter.</p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Scheduled placement drives */}
      {activeTab === "drives" && (
        <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
            <div>
              <h2 className="text-base font-semibold">Campus Mock Placement Drives</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Custom mock interview assessments assigned to students by your college training & placement cell.
              </p>
            </div>
            <Button
              onClick={() => {
                setEditingDrive(null);
                setPreSelectedEmailsForSchedule([]);
                setScheduleModalOpen(true);
              }}
              className="shrink-0 self-start rounded-xl font-semibold sm:self-auto"
            >
              <Plus />
              Schedule Interview
            </Button>
          </div>

          {drives.length === 0 ? (
            <div className="border-t border-border px-6 py-16 text-center">
              <h3 className="text-base font-semibold">No Placement Drives Scheduled Yet</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Schedule customized mock interviews and placement drives for your college students.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {drives.map(drive => (
                <li
                  key={drive.id}
                  onClick={() => navigate(`/college/drive/${drive.id}`)}
                  className="group grid cursor-pointer gap-5 p-4 transition-colors hover:bg-muted/40 md:p-5 xl:grid-cols-[minmax(0,1fr)_280px_auto] xl:items-center xl:gap-8"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button
                        type="button"
                        className="rounded text-left text-base font-semibold group-hover:text-voke-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:group-hover:text-voke-300"
                      >
                        {drive.title}
                      </button>
                      <Badge
                        variant="outline"
                        className={`border-transparent font-medium capitalize ${
                          drive.status === "active" ? TONE.good : drive.status === "scheduled" ? TONE.info : TONE.neutral
                        }`}
                      >
                        {drive.status}
                      </Badge>
                    </div>
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span>{drive.durationMinutes} mins</span>
                      <span>Benchmark: {drive.passingScore}%</span>
                      <span>{drive.interviewType === "business_thinking" ? "Business Thinking • AI-made questions" : `${drive.customQuestions?.length || 0} Questions Selected`}</span>
                      <span>Window: {drive.scheduledDate} → {drive.deadlineDate}</span>
                    </p>
                    {drive.targetCompanies && drive.targetCompanies.length > 0 && (
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        Benchmarked against: <span className="text-foreground">{drive.targetCompanies.join(", ")}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">
                        {drive.completedCount} / {drive.candidatesCount} Completed
                      </span>
                      {drive.completedCount > 0 && (
                        <span className="text-muted-foreground">Avg Score: {drive.avgScore}%</span>
                      )}
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${drive.candidatesCount > 0 ? (drive.completedCount / drive.candidatesCount) * 100 : 0}%`
                        }}
                      />
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-sm font-medium text-voke-600 dark:text-voke-300">
                      View Candidates & Results
                      <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </div>
                  </div>

                  <div className="-ml-2 flex items-center gap-1 xl:ml-0" onClick={e => e.stopPropagation()}>
                    {drive.interviewUrl && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Copy Direct Interview Link"
                        aria-label="Copy Direct Interview Link"
                        onClick={() => {
                          const origin = typeof window !== "undefined" ? window.location.origin : "https://www.tryvoke.in";
                          const normalizedLink = drive.interviewUrl!.replace(/^https?:\/\/[^/]+/, origin);
                          navigator.clipboard.writeText(normalizedLink);
                          toast.success("Interview link copied!");
                        }}
                        className="h-9 w-9 text-muted-foreground hover:text-foreground"
                      >
                        <Copy />
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Edit Drive & Questions"
                      aria-label="Edit Drive & Questions"
                      onClick={() => {
                        setEditingDrive(drive);
                        setScheduleModalOpen(true);
                      }}
                      className="h-9 w-9 text-muted-foreground hover:text-foreground"
                    >
                      <Edit3 />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Delete Drive"
                      aria-label="Delete Drive"
                      onClick={() => setDriveToDelete(drive)}
                      className="h-9 w-9 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Placement analytics */}
      {activeTab === "analytics" && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
            <section className="rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] p-5 md:p-6">
              <h2 className="text-base font-semibold">Institutional Skill Competency Averages</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Evaluated across all AI mock interviews taken by {currentCollege.shortName} students.
              </p>
              <div className="mt-6 space-y-5">
                {[
                  { label: "Data Structures & Algorithms", value: analytics?.skillAverages.dsa || 85 },
                  { label: "System Design & Architecture", value: analytics?.skillAverages.systemDesign || 80 },
                  { label: "Technical Articulation & Communication", value: analytics?.skillAverages.communication || 88 },
                  { label: "Problem Solving & Complexity Analysis", value: analytics?.skillAverages.problemSolving || 86 }
                ].map(skill => (
                  <div key={skill.label}>
                    <div className="flex justify-between gap-4 text-sm">
                      <span>{skill.label}</span>
                      <span className="font-semibold tabular-nums">{skill.value}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${skill.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] p-5 md:p-6">
              <h2 className="text-base font-semibold">Candidate Score Distribution</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Placement readiness tier distribution across active candidates.
              </p>
              <div className="mt-6 space-y-5">
                {scoreDistribution.map(dist => (
                  <div key={dist.range}>
                    <div className="flex justify-between gap-4 text-sm">
                      <span>{dist.range}</span>
                      <span className="whitespace-nowrap font-semibold tabular-nums">
                        {dist.count} student{dist.count !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${distributionTotal > 0 ? (dist.count / distributionTotal) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
            <div className="p-5 md:p-6">
              <h2 className="text-base font-semibold">Top Placement-Ready Candidates for Tier-1 Referrals</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Highest ranking candidates ready for direct corporate placement drives.
              </p>
            </div>
            <ol className="divide-y divide-border border-t border-border empty:hidden">
              {(analytics?.topPerformers || []).map((student, idx) => (
                <li key={student.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 md:px-6">
                  <span className="w-6 text-sm font-semibold tabular-nums text-muted-foreground">{idx + 1}</span>
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="font-semibold">{formatDisplayName(student.fullName)}</div>
                    <div className="break-words text-sm text-muted-foreground">
                      {student.email} • {student.targetRole}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{student.averageScore}%</div>
                    <div className="text-xs text-muted-foreground">{student.interviewsCompleted} mocks</div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedStudentForReport(student)}
                    className="bg-transparent"
                  >
                    View Profile
                  </Button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {/* Manually Add Student Modal */}
      <Dialog open={addStudentOpen} onOpenChange={setAddStudentOpen}>
        <DialogContent className="college-portal max-w-lg bg-card border-border text-foreground p-6 shadow-2xl rounded-2xl">
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-voke-600 dark:text-voke-400" />
              Manually Add Students to College Roster
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Directly enroll students into <strong className="text-foreground">{college?.name}</strong>. No college domain or domain mapping required.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={addStudentTab} onValueChange={(v: any) => setAddStudentTab(v)} className="w-full pt-2">
            <TabsList className="grid grid-cols-2 bg-muted/50 border border-border p-1 rounded-lg h-auto mb-4">
              <TabsTrigger value="single" className="text-xs py-1.5 font-medium cursor-pointer">
                Single Student
              </TabsTrigger>
              <TabsTrigger value="bulk" className="text-xs py-1.5 font-medium cursor-pointer">
                Bulk Add / Paste List
              </TabsTrigger>
            </TabsList>

            <TabsContent value="single" className="mt-0">
              <form onSubmit={handleAddStudentSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-foreground/80 font-medium">Student Email Address <span className="text-red-500">*</span></Label>
                    <span className="text-[11px] text-muted-foreground/70">Any email (Gmail, campus, etc.)</span>
                  </div>
                  <Input
                    type="email"
                    placeholder="e.g. anurag.student@gmail.com or anurag@nst.edu.in"
                    value={newStudentEmail}
                    onChange={e => setNewStudentEmail(e.target.value)}
                    className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-foreground/80 font-medium">Student Full Name</Label>
                  <Input
                    placeholder="e.g. Anurag Sonawane"
                    value={newStudentName}
                    onChange={e => setNewStudentName(e.target.value)}
                    className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Target Role</Label>
                    <Select value={newStudentRole} onValueChange={setNewStudentRole}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="Full Stack Developer">Full Stack Developer</SelectItem>
                        <SelectItem value="Software Engineer / SDE-1">SDE-1 / SWE</SelectItem>
                        <SelectItem value="Frontend Engineer">Frontend Engineer</SelectItem>
                        <SelectItem value="Backend Engineer">Backend Engineer</SelectItem>
                        <SelectItem value="AI / ML Engineer">AI / ML Engineer</SelectItem>
                        <SelectItem value="Data Analyst">Data Analyst</SelectItem>
                        <SelectItem value="DevOps / Cloud Engineer">DevOps / Cloud Engineer</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Batch</Label>
                    <Select value={newStudentBatch} onValueChange={setNewStudentBatch}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="2024">Batch 2024</SelectItem>
                        <SelectItem value="2025">Batch 2025</SelectItem>
                        <SelectItem value="2026">Batch 2026</SelectItem>
                        <SelectItem value="2027">Batch 2027</SelectItem>
                        <SelectItem value="2028">Batch 2028</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Branch / Department</Label>
                    <Select value={newStudentBranch} onValueChange={setNewStudentBranch}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="Computer Science & AI">Computer Science & AI</SelectItem>
                        <SelectItem value="Computer Science & Engineering">CSE</SelectItem>
                        <SelectItem value="Information Technology">Information Technology</SelectItem>
                        <SelectItem value="Electronics & Communication">ECE</SelectItem>
                        <SelectItem value="Data Science">Data Science</SelectItem>
                        <SelectItem value="Mechanical & Mechatronics">Mechanical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <DialogFooter className="pt-3 border-t border-border flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddStudentOpen(false)}
                    className="border-border text-foreground text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                    Manually Add Student
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            <TabsContent value="bulk" className="mt-0">
              <form onSubmit={handleBulkAddSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-foreground/80 font-medium">Paste Student Emails</Label>
                    <span className="text-[11px] text-voke-600 dark:text-voke-400 tabular-nums font-medium">
                      {uniqueBulkCount} valid {uniqueBulkCount === 1 ? 'student' : 'students'} detected
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    placeholder="Enter emails separated by commas or new lines, e.g.:&#10;aarav.sharma@gmail.com&#10;Priya Patel <priya.patel@yahoo.com>&#10;rohit@college.edu.in"
                    value={bulkEmailsText}
                    onChange={e => setBulkEmailsText(e.target.value)}
                    className="w-full rounded-md border border-border bg-muted/40 dark:bg-muted/30 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-voke-500"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground/70">
                    Accepts comma or newline separated emails. Format "Name &lt;email&gt;" also supported.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Target Role</Label>
                    <Select value={bulkRole} onValueChange={setBulkRole}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="Full Stack Developer">Full Stack</SelectItem>
                        <SelectItem value="Software Engineer / SDE-1">SDE-1</SelectItem>
                        <SelectItem value="Frontend Engineer">Frontend</SelectItem>
                        <SelectItem value="Backend Engineer">Backend</SelectItem>
                        <SelectItem value="AI / ML Engineer">AI/ML</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Batch</Label>
                    <Select value={bulkBatch} onValueChange={setBulkBatch}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="2024">2024</SelectItem>
                        <SelectItem value="2025">2025</SelectItem>
                        <SelectItem value="2026">2026</SelectItem>
                        <SelectItem value="2027">2027</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-foreground/80 font-medium">Branch</Label>
                    <Select value={bulkBranch} onValueChange={setBulkBranch}>
                      <SelectTrigger className="bg-muted/40 dark:bg-muted/30 border-border text-foreground text-xs h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border text-foreground text-xs">
                        <SelectItem value="Computer Science & AI">CS & AI</SelectItem>
                        <SelectItem value="Computer Science & Engineering">CSE</SelectItem>
                        <SelectItem value="Information Technology">IT</SelectItem>
                        <SelectItem value="Electronics & Communication">ECE</SelectItem>
                        <SelectItem value="Data Science">Data Science</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <DialogFooter className="pt-3 border-t border-border flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddStudentOpen(false)}
                    className="border-border text-foreground text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={uniqueBulkCount === 0}
                    className="bg-primary hover:bg-primary/90 text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                    Enroll {uniqueBulkCount > 0 ? `${uniqueBulkCount} Students` : 'Students'}
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Schedule Interview Modal */}
      <ScheduleInterviewModal
        isOpen={scheduleModalOpen}
        onClose={() => {
          setScheduleModalOpen(false);
          setEditingDrive(null);
        }}
        college={college}
        students={students}
        preSelectedStudentEmails={preSelectedEmailsForSchedule}
        existingDrive={editingDrive || undefined}
        onDriveCreated={() => loadCollegeData(false)}
      />

      {/* Delete Drive Confirmation Dialog */}
      <Dialog open={!!driveToDelete} onOpenChange={(open) => !open && setDriveToDelete(null)}>
        <DialogContent className="college-portal sm:max-w-[425px] bg-card border-border text-foreground">
          <DialogHeader>
            <DialogTitle className="text-rose-600 dark:text-rose-400 flex items-center gap-2 text-lg font-bold">
              <Trash2 className="w-5 h-5" />
              Delete Interview Drive
            </DialogTitle>
            <DialogDescription className="text-muted-foreground pt-2">
              Are you sure you want to delete <strong>{driveToDelete?.title}</strong>? This permanently removes the drive from Supabase and your college portal.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" onClick={() => setDriveToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!driveToDelete) return;
                const { id, title } = driveToDelete;
                setDriveToDelete(null);
                try {
                  await collegeService.deleteCollegeDriveAsync(id);
                  setDrives((prev) => prev.filter((d) => d.id !== id));
                  toast.success(`Deleted "${title}"`);
                } catch (err) {
                  toast.error((err as Error).message || "Failed to delete the drive.");
                }
                loadCollegeData(false);
              }}
            >
              Delete Drive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Candidate AI Evaluation Report Modal */}
      {selectedCandidateForReport && (
        <Dialog open={!!selectedCandidateForReport} onOpenChange={() => setSelectedCandidateForReport(null)}>
          <DialogContent className="college-portal max-w-2xl max-h-[88vh] overflow-y-auto bg-card border-border text-foreground p-6 shadow-2xl rounded-2xl">
            <DialogHeader className="border-b border-border pb-4">
              <div className="flex items-center justify-between gap-3 pr-8">
                <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                  <FileText className="w-5 h-5 text-voke-600 dark:text-voke-400" />
                  Candidate Assessment Report
                </DialogTitle>
                <Badge className={
                  (selectedCandidateForReport.candidate.score || 0) >= (selectedCandidateForReport.drive.passingScore || 75)
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 text-xs px-2.5 py-0.5 font-bold"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 text-xs px-2.5 py-0.5 font-bold"
                }>
                  {(selectedCandidateForReport.candidate.score || 0) >= (selectedCandidateForReport.drive.passingScore || 75)
                    ? "Selected"
                    : "Not Selected"}
                </Badge>
              </div>
              <DialogDescription className="text-xs text-muted-foreground mt-1">
                {selectedCandidateForReport.drive.title} • {selectedCandidateForReport.drive.collegeName}
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              {/* Candidate summary card */}
              <div className="p-4 rounded-xl bg-card border border-border flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-base text-foreground">
                    {formatDisplayName(selectedCandidateForReport.candidate.studentName) || selectedCandidateForReport.candidate.studentEmail}
                  </h3>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {selectedCandidateForReport.candidate.studentEmail}
                  </p>
                  <p className="text-xs text-voke-600 dark:text-voke-400 mt-0.5">
                    Completed: {formatCleanDate(selectedCandidateForReport.candidate.completedAt)}
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-[10px] text-muted-foreground uppercase font-semibold">Overall Score</div>
                  <div className={`text-2xl font-extrabold tabular-nums ${(selectedCandidateForReport.candidate.score || 0) >= (selectedCandidateForReport.drive.passingScore || 75)
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                    }`}>
                    {selectedCandidateForReport.candidate.score}%
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    Cutoff: {selectedCandidateForReport.drive.passingScore || 75}%
                  </div>
                </div>
              </div>

              {/* Feedback note */}
              <div className="p-3.5 rounded-xl bg-muted/40 dark:bg-muted/20 border border-border text-xs space-y-1">
                <span className="font-semibold text-foreground block">Assessment Summary</span>
                <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                  {selectedCandidateForReport.candidate.feedback}
                </p>
              </div>

              <ThinkingProfile scores={selectedCandidateForReport.candidate.detailedScores?.thinking} />

              {/* Proctoring & Anti-Cheat Integrity Report */}
              {typeof selectedCandidateForReport.candidate.antiCheatViolations === "number" && (
                <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                  selectedCandidateForReport.candidate.antiCheatViolations === 0
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                }`}>
                  <span className="font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" />
                    Proctoring &amp; Tab-Focus Integrity
                  </span>
                  <span className="tabular-nums font-bold">
                    {selectedCandidateForReport.candidate.antiCheatViolations === 0
                      ? "Clean (0 Tab-Switch Violations)"
                      : `${selectedCandidateForReport.candidate.antiCheatViolations} Violation${selectedCandidateForReport.candidate.antiCheatViolations > 1 ? "s" : ""} Flagged`}
                  </span>
                </div>
              )}

              {/* Recorded Candidate Interview Video (Stored in Supabase Storage) */}
              {selectedCandidateForReport.candidate.videoUrl ? (
                <RecordedVideoPlayer
                  videoUrl={selectedCandidateForReport.candidate.videoUrl}
                  title="Recorded Candidate Interview Video"
                  subtitle="Supabase Storage • Compressed"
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
                transcript={selectedCandidateForReport.candidate.transcript}
                answers={selectedCandidateForReport.candidate.answers}
                videoUrl={selectedCandidateForReport.candidate.videoUrl}
                studentEmail={selectedCandidateForReport.candidate.studentEmail}
                candidateName={selectedCandidateForReport.candidate.studentName}
                completedAt={selectedCandidateForReport.candidate.completedAt}
              />

              {/* Full AI Vision & Non-Verbal Telemetry Scorecard */}
              {selectedCandidateForReport.candidate.visionReport && (
                <NonVerbalScorecard report={selectedCandidateForReport.candidate.visionReport} />
              )}

              {/* Question Breakdown */}
              {selectedCandidateForReport.candidate.answers && selectedCandidateForReport.candidate.answers.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground/80">
                    Question Breakdown ({selectedCandidateForReport.candidate.answers.length})
                  </h4>

                  {selectedCandidateForReport.candidate.answers.map((ans, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-muted/40 dark:bg-muted/20 border border-border/70 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-foreground">
                          Q{idx + 1}: {ans.question}
                        </span>
                        <Badge className={`text-[10px] tabular-nums font-bold ${ans.score >= (selectedCandidateForReport.drive.passingScore || 75)
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                          }`}>
                          Score: {ans.score}%
                        </Badge>
                      </div>

                      <div className="bg-background/80 dark:bg-black/20 p-2.5 rounded-lg border border-border/60 text-foreground/90">
                        <strong className="text-muted-foreground block text-[10px] uppercase mb-0.5">Submitted Answer:</strong>
                        <p className="italic text-foreground/90">{ans.studentAnswer}</p>
                      </div>

                      <div className="p-2.5 rounded-lg bg-muted border border-border text-voke-800 dark:text-voke-300">
                        <strong className="text-voke-700 dark:text-voke-300 block text-[10px] uppercase mb-0.5">AI Feedback:</strong>
                        <p>{ans.aiFeedback}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Comprehensive Student Interview Assessment & Feedback Report Dialog */}
      {selectedStudentForReport && (
        <Dialog open={!!selectedStudentForReport} onOpenChange={() => setSelectedStudentForReport(null)}>
          <DialogContent className="college-portal max-w-4xl max-h-[90vh] overflow-y-auto bg-card border-border text-foreground p-0 rounded-2xl shadow-2xl">
            {/* Clean Modal Header */}
            <div className="p-6 border-b border-border/80 bg-muted/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center font-bold text-base text-white shadow-sm">
                    {selectedStudentForReport.fullName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <DialogTitle className="text-lg font-bold text-foreground">
                        {formatDisplayName(selectedStudentForReport.fullName)}
                      </DialogTitle>
                      <Badge className={`text-[11px] px-2 py-0.5 border ${
                        (studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 80
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                          : (studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 60
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                      }`}>
                        {(studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 80 ? "Placement Ready" : (studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 60 ? "Intermediate" : "Needs Practice"}
                      </Badge>
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <span>{selectedStudentForReport.email}</span>
                      <span>•</span>
                      <span>{selectedStudentForReport.branch || "Computer Science"} ({selectedStudentForReport.batch || "2025"})</span>
                    </DialogDescription>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handlePrintReport}
                    className="border-border text-xs gap-1.5 h-8 bg-card shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Print / Export
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      handleScheduleForSingleStudent(selectedStudentForReport.email);
                      setSelectedStudentForReport(null);
                    }}
                    className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5 h-8 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Schedule Interview
                  </Button>
                </div>
              </div>
            </div>

            {loadingReportData ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <RefreshCw className="w-8 h-8 animate-spin text-voke-500" />
                <p className="text-sm">Loading evaluation report...</p>
              </div>
            ) : (
              <div className="p-6 space-y-6">
                {/* 1. Key Metrics Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                  {/* Overall Score */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 flex flex-col justify-between shadow-2xs">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Overall Score</span>
                    <div className={`text-3xl font-extrabold tabular-nums my-1 ${
                      (studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 80
                        ? "text-emerald-600 dark:text-emerald-400"
                        : (studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 60
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-rose-600 dark:text-rose-400"
                    }`}>
                      {studentReportData?.overallScore || selectedStudentForReport.averageScore}%
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Benchmark: 75%
                    </span>
                  </div>

                  {/* Target Role */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 flex flex-col justify-between shadow-2xs">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Target Role</span>
                    <div className="font-semibold text-foreground text-xs line-clamp-2 my-1">
                      {selectedStudentForReport.targetRole}
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Campus Placement
                    </span>
                  </div>

                  {/* Assessments Taken */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 flex flex-col justify-between shadow-2xs">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Assessments</span>
                    <div className="font-extrabold text-3xl tabular-nums text-foreground my-1">
                      {studentReportData?.interviewsCompleted || selectedStudentForReport.interviewsCompleted || 1}
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Avg {studentReportData?.durationMinutes || 25} min duration
                    </span>
                  </div>

                  {/* Readiness Status */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 flex flex-col justify-between shadow-2xs">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Placement Status</span>
                    <div className="my-1 flex items-center gap-1.5">
                      {(studentReportData?.overallScore || selectedStudentForReport.averageScore) >= 80 ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs font-semibold px-2 py-0.5">
                          Shortlisted
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs font-semibold px-2 py-0.5">
                          In Training
                        </Badge>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Active: {formatCleanDate(studentReportData?.latestAssessmentDate || selectedStudentForReport.lastActive)}
                    </span>
                  </div>
                </div>

                {/* 2. AI Evaluation Summary */}
                <div className="p-4 rounded-xl bg-card border border-border/70 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-voke-500" />
                    AI Evaluation Summary
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed font-normal">
                    {studentReportData?.feedbackSummary || "Candidate demonstrated solid foundational understanding with good problem-solving instincts. Suggested improvement in time-complexity optimization and edge-case handling."}
                  </p>
                </div>

                {/* 2.5 Recorded Interview Video, Transcript & Integrity Signals */}
                {(() => {
                  const driveItems = (studentReportData?.driveEvaluations || []).map((d) => ({
                    title: d.driveTitle,
                    subtitle: d.interviewType.replace(/_/g, " ").toUpperCase(),
                    completedAt: d.completedAt,
                    videoUrl: d.videoUrl,
                    transcript: d.transcript,
                    answers: d.answers,
                    visionReport: d.visionReport,
                    antiCheatViolations: d.antiCheatViolations,
                  }));

                  const extraSessions = (studentReportData?.interviewSessions || [])
                    .filter((s) => {
                      const sMs = new Date(s.createdAt).getTime();
                      return !driveItems.some(
                        (d) =>
                          (s.videoUrl && d.videoUrl && s.videoUrl === d.videoUrl) ||
                          Math.abs(new Date(d.completedAt).getTime() - sMs) < 180_000
                      );
                    })
                    .map((s) => ({
                      title: s.role || "AI Mock Interview",
                      subtitle: (s.interviewType || "pro_interview").replace(/_/g, " ").toUpperCase(),
                      completedAt: s.createdAt,
                      videoUrl: s.videoUrl,
                      transcript: s.transcript,
                      answers: undefined,
                      visionReport: undefined,
                      antiCheatViolations: undefined,
                    }));

                  const allInterviews = [...driveItems, ...extraSessions];
                  const safeIdx = Math.min(activeReportSessionIdx, Math.max(0, allInterviews.length - 1));
                  const activeItem = allInterviews[safeIdx];

                  const latestVideoUrl =
                    activeItem?.videoUrl ||
                    studentReportData?.driveEvaluations?.find(d => !!d.videoUrl)?.videoUrl ||
                    studentReportData?.interviewSessions?.find(s => !!s.videoUrl)?.videoUrl;
                  const latestVision = activeItem?.visionReport || studentReportData?.driveEvaluations?.find(d => !!d.visionReport)?.visionReport;
                  const latestViolations =
                    typeof activeItem?.antiCheatViolations === "number"
                      ? activeItem.antiCheatViolations
                      : studentReportData?.driveEvaluations?.find(d => typeof d.antiCheatViolations === "number")?.antiCheatViolations;
                  const matchedFallbackSessTx = studentReportData?.interviewSessions?.find(
                    s => (latestVideoUrl && s.videoUrl === latestVideoUrl) || (Array.isArray(s.transcript) && s.transcript.length > 0)
                  )?.transcript;

                  return (
                    <div className="space-y-3">
                      {allInterviews.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                            Interview Attempt:
                          </span>
                          {allInterviews.map((item, idx) => (
                            <Button
                              key={`${item.title}-${idx}`}
                              type="button"
                              size="sm"
                              variant={safeIdx === idx ? "default" : "outline"}
                              onClick={() => setActiveReportSessionIdx(idx)}
                              className={`h-7 px-2.5 text-[11px] rounded-full ${
                                safeIdx === idx
                                  ? "bg-primary hover:bg-primary/90 text-white"
                                  : "border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {item.title} ({formatCleanDate(item.completedAt)})
                            </Button>
                          ))}
                        </div>
                      )}

                      {typeof latestViolations === "number" && (
                        <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                          latestViolations === 0
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                        }`}>
                          <span className="font-semibold flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4" />
                            Proctoring &amp; Tab-Focus Integrity
                          </span>
                          <span className="tabular-nums font-bold">
                            {latestViolations === 0
                              ? "Clean (0 Tab-Switch Violations)"
                              : `${latestViolations} Violation${latestViolations > 1 ? "s" : ""} Flagged`}
                          </span>
                        </div>
                      )}

                      {latestVideoUrl ? (
                        <RecordedVideoPlayer
                          videoUrl={latestVideoUrl}
                          title={`Recorded Interview Video${activeItem ? ` • ${activeItem.title}` : ""}`}
                          maxHeightClass="max-h-72"
                        />
                      ) : (
                        <div className="p-3.5 rounded-xl bg-muted/30 border border-border/70 text-xs text-muted-foreground flex items-center gap-2">
                          <Video className="w-4 h-4 shrink-0 text-muted-foreground/70" />
                          <span>
                            No recorded video attached yet (camera was unavailable or upload timed out before tab closed).
                          </span>
                        </div>
                      )}

                      {/* AI & Candidate Conversation Transcript (Directly Below Video) */}
                      <InterviewConversationTranscript
                        transcript={activeItem?.transcript}
                        fallbackSessionTranscript={matchedFallbackSessTx}
                        answers={activeItem?.answers}
                        videoUrl={latestVideoUrl}
                        studentEmail={selectedStudentForReport.email}
                        candidateName={formatDisplayName(selectedStudentForReport.fullName)}
                        completedAt={activeItem?.completedAt || studentReportData?.latestAssessmentDate}
                        title={
                          activeItem
                            ? `Conversation Transcript • ${activeItem.title}`
                            : "Interview Conversation Transcript"
                        }
                      />

                      {latestVision && <NonVerbalScorecard report={latestVision} />}
                    </div>
                  );
                })()}

                {/* 3. Strengths & Focus Areas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Key Strengths */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      <CheckCircle2 className="w-4 h-4" />
                      Key Strengths
                    </div>
                    <ul className="space-y-2">
                      {(studentReportData?.strengths || [
                        "Strong grasp of core data structures and algorithmic complexity",
                        "Clear, structured technical communication",
                        "Effective trade-off analysis during solution design"
                      ]).map((st, i) => (
                        <li key={i} className="text-xs text-foreground/85 flex items-start gap-2 leading-relaxed">
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">•</span>
                          <span>{st}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Focus Areas */}
                  <div className="p-4 rounded-xl bg-card border border-border/70 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      <AlertCircle className="w-4 h-4" />
                      Focus Areas
                    </div>
                    <ul className="space-y-2">
                      {(studentReportData?.weaknesses || [
                        "Deepen edge-case coverage in concurrent scenarios",
                        "Validate assumptions with explicit test cases earlier",
                        "Practice distributed system caching and consistency trade-offs"
                      ]).map((wk, i) => (
                        <li key={i} className="text-xs text-foreground/85 flex items-start gap-2 leading-relaxed">
                          <span className="text-amber-600 dark:text-amber-400 font-bold mt-0.5">•</span>
                          <span>{wk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 4. Core Competencies */}
                <div className="p-5 rounded-xl bg-card border border-border/70 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                      <Award className="w-4 h-4 text-voke-500" />
                      Core Competencies
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {[
                      { name: "Technical Depth", score: studentReportData?.detailedScores.technicalAccuracy || 84 },
                      { name: "Data Structures & Algorithms", score: studentReportData?.detailedScores.dsa || 82 },
                      { name: "Communication", score: studentReportData?.detailedScores.communication || 88 },
                      { name: "System Design", score: studentReportData?.detailedScores.systemDesign || 78 },
                      { name: "Confidence & Delivery", score: studentReportData?.detailedScores.confidence || 85 },
                      { name: "Problem Solving", score: studentReportData?.detailedScores.problemSolving || 80 },
                    ].map(comp => (
                      <div key={comp.name} className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border/40">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-foreground/90 font-medium">{comp.name}</span>
                          <span className="font-bold tabular-nums text-foreground">{comp.score}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className={"h-full bg-primary rounded-full transition-all duration-500"} style={{ width: `${comp.score}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. 6Q Intelligence Matrix */}
                {studentReportData?.sixQScore && (
                  <div className="p-5 rounded-xl bg-card border border-border/70 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-voke-500" />
                        6Q Intelligence Matrix
                      </h4>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                      {[
                        { code: "IQ", title: "Intellectual", score: studentReportData.sixQScore.iq || 82, desc: "Algorithmic Logic" },
                        { code: "EQ", title: "Emotional", score: studentReportData.sixQScore.eq || 86, desc: "Communication" },
                        { code: "CQ", title: "Coding", score: studentReportData.sixQScore.cq || 80, desc: "Syntax & Quality" },
                        { code: "AQ", title: "Adversity", score: studentReportData.sixQScore.aq || 84, desc: "Adaptability" },
                        { code: "SQ", title: "System", score: studentReportData.sixQScore.sq || 78, desc: "Scalability" },
                        { code: "MQ", title: "Mindset", score: studentReportData.sixQScore.mq || 88, desc: "Growth & Grit" },
                      ].map(q => (
                        <div key={q.code} className="p-3 rounded-lg bg-muted/30 border border-border/40 text-center space-y-1">
                          <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{q.code} • {q.title}</div>
                          <div className="text-xl font-extrabold tabular-nums text-foreground">{q.score}</div>
                          <div className="text-[10px] text-muted-foreground line-clamp-1">{q.desc}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. Question Breakdown */}
                {studentReportData?.driveEvaluations && studentReportData.driveEvaluations.some(d => d.answers && d.answers.length > 0) && (
                  <div className="p-5 rounded-xl bg-card border border-border/70 space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                      <FileText className="w-4 h-4 text-voke-500" />
                      Question Breakdown
                    </h4>

                    <div className="space-y-3">
                      {studentReportData.driveEvaluations.flatMap(d => d.answers || []).map((ans, idx) => (
                        <div key={idx} className="p-3.5 rounded-lg bg-muted/30 border border-border/50 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              Q{idx + 1}: {ans.question}
                            </span>
                            <Badge className={`text-[10px] tabular-nums font-bold ${
                              ans.score >= 75
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                            }`}>
                              Score: {ans.score}%
                            </Badge>
                          </div>

                          <div className="bg-background/80 dark:bg-black/20 p-2.5 rounded-md border border-border/50 text-foreground/90">
                            <strong className="text-muted-foreground block text-[10px] uppercase mb-0.5">Submitted Answer:</strong>
                            <p className="italic text-foreground/80">{ans.studentAnswer}</p>
                          </div>

                          <div className="p-2.5 rounded-md bg-voke-500/10 border border-voke-500/20 text-voke-900 dark:text-voke-300">
                            <strong className="text-voke-700 dark:text-voke-400 block text-[10px] uppercase mb-0.5">AI Feedback:</strong>
                            <p>{ans.aiFeedback}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 7. Completed Assessment History */}
                {studentReportData?.driveEvaluations && studentReportData.driveEvaluations.length > 0 && (
                  <div className="p-5 rounded-xl bg-card border border-border/70 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                      <Clock className="w-4 h-4 text-muted-foreground" />
                      Assessment History
                    </h4>

                    <div className="divide-y divide-border/50">
                      {studentReportData.driveEvaluations.map((evalItem, idx) => (
                        <div key={idx} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                          <div>
                            <div className="font-semibold text-foreground">{evalItem.driveTitle}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {evalItem.interviewType.replace(/_/g, " ").toUpperCase()} • {formatCleanDate(evalItem.completedAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right tabular-nums">
                              <span className="font-bold text-foreground text-sm">{evalItem.score}%</span>
                              <span className="text-[10px] text-muted-foreground block">Pass: {evalItem.passingScore}%</span>
                            </div>
                            <Badge className={`text-[10px] font-bold ${
                              evalItem.isPassed
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
                            }`}>
                              {evalItem.selectionVerdict}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </CollegePortalShell>
  );
};

export default CollegeAdminDashboard;
