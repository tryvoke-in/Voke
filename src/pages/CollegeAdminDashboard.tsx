import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { HumanInterviewList } from "@/components/college/HumanInterviews";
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
  Plus, Download, Search, ArrowUpRight, RefreshCw, UserPlus, Copy, Trash2, Edit3, Users, Target, Mic, TrendingUp, CalendarClock, Bot, Video
} from "lucide-react";
import {
  College, CollegeStudent, CollegeScheduledDrive, CollegeAnalytics,
  collegeService, isCollegeSessionExpired, StudentDetailedAssessmentReport
} from "@/services/collegeService";
import { CollegePortalShell, CollegePortalSection } from "@/components/college/CollegePortalShell";
import { ScheduleInterviewModal } from "@/components/college/ScheduleInterviewModal";
import { StudentReportPage } from "@/components/college/StudentReportPage";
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
  const [interviewKind, setInterviewKind] = useState<"ai" | "human">("ai");
  const [humanCounts, setHumanCounts] = useState({ total: 0, waiting: 0 });
  const navigate = useNavigate();
  const location = useLocation();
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

  // The open report lives in the browser history, so Back closes it and a refresh keeps it.
  const reportEmail = (location.state as { reportEmail?: string } | null)?.reportEmail;
  const selectedStudentForReport = reportEmail ? students.find(s => s.email === reportEmail) : undefined;
  const listScrollRef = useRef(0);
  const collegeId = college?.id;
  const [studentReportData, setStudentReportData] = useState<StudentDetailedAssessmentReport | null>(null);
  const [loadingReportData, setLoadingReportData] = useState(false);
  const [reportReloads, setReportReloads] = useState(0);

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

  // Runs before the page is drawn, so the last student's report never shows for a moment.
  useLayoutEffect(() => {
    setStudentReportData(null);
    if (reportEmail && collegeId) {
      let cancelled = false;
      setLoadingReportData(true);
      collegeService.getStudentDetailedReportAsync(reportEmail, collegeId)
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
  }, [reportEmail, collegeId, reportReloads]);

  const isReportOpen = !!selectedStudentForReport;
  useLayoutEffect(() => {
    window.scrollTo(0, isReportOpen ? 0 : listScrollRef.current);
  }, [isReportOpen]);

  const openReport = (student: CollegeStudent) => {
    listScrollRef.current = window.scrollY;
    navigate({ pathname: location.pathname, search: location.search }, { state: { reportEmail: student.email } });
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

  const scheduleModal = (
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
  );

  if (selectedStudentForReport) {
    return (
      <>
        <StudentReportPage
          student={selectedStudentForReport}
          displayName={formatDisplayName(selectedStudentForReport.fullName)}
          report={studentReportData}
          loading={loadingReportData}
          onRetry={() => setReportReloads(n => n + 1)}
          onBack={() => navigate(-1)}
          onSchedule={() => handleScheduleForSingleStudent(selectedStudentForReport.email)}
        />
        {scheduleModal}
      </>
    );
  }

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
                          onClick={() => openReport(student)}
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

      {/* Interviews: one Schedule button, then AI and real-interviewer lists on their own tabs */}
      {activeTab === "drives" && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label="Interview type" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/60 p-1 sm:flex">
            {([
              { id: "ai", label: "AI Interviews", Icon: Bot, count: drives.length, waiting: 0 },
              { id: "human", label: "Real Interviewer", Icon: Video, count: humanCounts.total, waiting: humanCounts.waiting }
            ] as const).map(({ id, label, Icon, count, waiting }) => (
              <button
                key={id}
                type="button"
                aria-pressed={interviewKind === id}
                onClick={() => setInterviewKind(id)}
                className={`flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 ${
                  interviewKind === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className={`hidden h-4 w-4 min-[420px]:block ${interviewKind === id ? (id === "ai" ? "text-voke-600 dark:text-voke-300" : "text-sky-700 dark:text-sky-300") : ""}`} />
                {label}
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${waiting ? TONE.warn : TONE.neutral}`} title={waiting ? `${waiting} to confirm` : undefined}>
                  {count}{waiting > 0 && <span className="sr-only">, {waiting} to confirm</span>}
                </span>
              </button>
            ))}
          </div>
          <Button
            onClick={() => {
              setEditingDrive(null);
              setPreSelectedEmailsForSchedule([]);
              setScheduleModalOpen(true);
            }}
            className="h-11 shrink-0 rounded-xl px-5 font-semibold"
          >
            <Plus />
            Schedule Interview
          </Button>
        </div>
      )}

      {activeTab === "drives" && (
        <HumanInterviewList key={String(scheduleModalOpen)} hidden={interviewKind !== "human"} onCounts={setHumanCounts} />
      )}

      {/* Scheduled placement drives */}
      {activeTab === "drives" && interviewKind === "ai" && (
        <section className="mt-5">
          <h2 className="text-base font-semibold">AI Interviews</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The AI interviews each student and scores them. Students can start any time in the window.
          </p>

          {drives.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <h3 className="text-base font-semibold">No AI Interviews Yet</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Click Schedule Interview to set up the first one for your students.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {drives.map(drive => (
                <li
                  key={drive.id}
                  onClick={() => navigate(`/college/drive/${drive.id}`)}
                  className="group grid cursor-pointer gap-5 rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)] transition-all duration-200 hover:border-primary/30 hover:shadow-md p-4 md:p-5 xl:grid-cols-[minmax(0,1fr)_280px_auto] xl:items-center xl:gap-8"
                >
                  <div className="flex min-w-0 gap-4">
                    <span className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:flex ${TONE.good}`}>
                      <Bot className="h-5 w-5" />
                    </span>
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
                      <span>{drive.interviewType === "business_thinking" ? "Business Thinking • AI-made questions" : drive.interviewType === "job_description" ? "Questions from your job description" : `${drive.customQuestions?.length || 0} Questions Selected`}</span>
                      <span>Window: {drive.scheduledDate} → {drive.deadlineDate}</span>
                    </p>
                    {drive.targetCompanies && drive.targetCompanies.length > 0 && (
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        Benchmarked against: <span className="text-foreground">{drive.targetCompanies.join(", ")}</span>
                      </p>
                    )}
                    </div>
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
                    onClick={() => openReport(student)}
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

      {scheduleModal}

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



    </CollegePortalShell>
  );
};

export default CollegeAdminDashboard;
