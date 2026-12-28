import { supabase } from "@/integrations/supabase/client";
import type { FinalVisionReport } from "@/types/vision";
import type { ProctoringReport } from "@/types/proctoring";

export interface College {
  id: string;
  name: string;
  shortName: string;
  slug: string;
  domains: string[]; // e.g. ["nst.rishihood.edu.in", "rishihood.edu.in", "nst.edu.in"]
  adminEmail: string;
  adminName: string;
  logoUrl?: string;
  tier: string;
  contractPeriod: string;
  totalStudentSlots: number;
  location: string;
  establishedYear?: number;
  contactPhone?: string;
}

export interface CollegeStudent {
  id: string;
  collegeId: string;
  collegeName: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  branch: string;
  batch: string; // e.g. "2025" or "2026"
  targetRole: string;
  interviewsCompleted: number;
  averageScore: number;
  averageScorePending?: boolean;
  readinessStatus: "Placement Ready" | "Intermediate" | "Needs Practice" | "Not Started";
  lastActive: string;
  registeredAt: string;
  codingRating?: number;
  skills: { [skill: string]: number };
  enrollmentType?: "manual" | "domain_mapped";
}

export interface CollegeCustomQuestion {
  id: string;
  question: string;
  type?: "theoretical" | "coding" | "technical" | "system_design" | "behavioral";
  difficulty?: "Easy" | "Medium" | "Hard";
  expectedAnswerOrKeyPoints?: string;
  category?: string;
}

export interface InterviewTranscriptEntry {
  id?: string;
  role: "assistant" | "user";
  text: string;
  timestamp?: string;
}

/** An interview and its saved session are written within this long of each other. */
const SAME_INTERVIEW_WINDOW_MS = 60 * 60 * 1000;

export function normalizeTranscriptEntries(raw: any): InterviewTranscriptEntry[] {
  if (!raw) return [];
  let list: any[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        // Treat plain string below
      }
    }
    if (list.length === 0) {
      return [{ id: "tx-0", role: "user", text: trimmed }];
    }
  } else {
    return [];
  }

  return list
    .map((item: any, idx: number): InterviewTranscriptEntry | null => {
      if (!item) return null;
      const rawText = String(item.text ?? item.content ?? item.message ?? "").trim();
      if (!rawText) return null;
      const rawRole = String(item.role ?? item.speaker ?? item.sender ?? "assistant").toLowerCase();
      const role: "assistant" | "user" =
        rawRole === "user" || rawRole === "candidate" || rawRole === "student"
          ? "user"
          : "assistant";
      let ts: string | undefined;
      if (item.timestamp instanceof Date) {
        ts = item.timestamp.toISOString();
      } else if (item.timestamp || item.created_at) {
        ts = String(item.timestamp || item.created_at);
      }
      return {
        id: item.id ? String(item.id) : `tx-${idx}`,
        role,
        text: rawText,
        ...(ts ? { timestamp: ts } : {}),
      };
    })
    .filter((entry): entry is InterviewTranscriptEntry => entry !== null);
}

export function buildTranscriptFromAnswers(
  answers?: CandidateQuestionAnswer[],
  completedAt?: string
): InterviewTranscriptEntry[] {
  if (!Array.isArray(answers) || answers.length === 0) return [];
  const entries: InterviewTranscriptEntry[] = [];
  answers.forEach((ans, idx) => {
    const qText = (ans?.question || "").trim();
    const aText = (ans?.studentAnswer || "").trim();
    if (qText) {
      entries.push({
        id: `qa-ai-${idx}`,
        role: "assistant",
        text: `Q${idx + 1}: ${qText}`,
        ...(idx === answers.length - 1 && completedAt ? { timestamp: completedAt } : {}),
      });
    }
    if (aText) {
      entries.push({
        id: `qa-user-${idx}`,
        role: "user",
        text: aText,
        ...(idx === answers.length - 1 && completedAt ? { timestamp: completedAt } : {}),
      });
    }
  });
  return entries;
}

export interface CandidateQuestionAnswer {
  questionId?: string;
  question: string;
  studentAnswer: string;
  aiFeedback: string;
  score: number; // 0-100
  keyPointsCovered?: string[];
  keyPointsMissed?: string[];
  /** The level this was asked at, and whether the student got stuck, when the AI writes the questions. */
  level?: InterviewLevel;
  struggled?: boolean;
}

export interface ThinkingScore {
  label: string;
  /** Null when the interview gave no chance to show it. */
  score: number | null;
  note?: string;
  quote?: string;
}

export interface ScheduledDriveCandidate {
  studentEmail: string;
  studentName: string;
  status: "Pending" | "Completed" | "Missed";
  score?: number;
  scorePending?: boolean;
  isPassed?: boolean;
  selectionVerdict?: "SELECTED" | "NOT_SELECTED" | "PENDING";
  completedAt?: string;
  durationMinutes?: number;
  feedback?: string;
  detailedScores?: {
    technicalAccuracy?: number;
    communication?: number;
    problemSolving?: number;
    confidence?: number;
    /** Business Thinking interviews only. */
    thinking?: ThinkingScore[];
    /** How the student came across, such as how well they explain their work. Never part of the score. */
    delivery?: ThinkingScore[];
    /** The level the college set, and the one the interview ended at. It drops when a student is really stuck. */
    levelChange?: { from: InterviewLevel; to: InterviewLevel };
    strengths?: string[];
    improvements?: string[];
  };
  answers?: CandidateQuestionAnswer[];
  transcript?: InterviewTranscriptEntry[];
  visionReport?: FinalVisionReport;
  antiCheatViolations?: number;
  proctoring?: ProctoringReport;
  videoUrl?: string;
  /** Only on this device: the college does not have it yet. */
  unsent?: boolean;
}

/** One finished AI interview, as the student's own dashboard lists it. */
export interface MyCollegeResult {
  driveId: string;
  /** "submitted" shows no score by design, "checking" has none yet, "review" is with the college. */
  state: "scored" | "submitted" | "checking" | "review";
  title: string;
  collegeName: string;
  completedAt: string;
  durationMinutes: number;
  score: number | null;
  technical: number | null;
  communication: number | null;
  bodyLanguage: number | null;
}

/** A college result shaped like an `interview_sessions` row. */
export const asSessionRow = (r: MyCollegeResult) => ({
  id: r.driveId, type: "College", kind: "College" as const, interview_type: "college_assessment", role: r.title, status: "completed",
  date: r.completedAt, created_at: r.completedAt, completed_at: r.completedAt, total_duration_seconds: r.durationMinutes * 60,
  score: r.score, overall_score: r.score, six_q_score: null,
  confidence_score: r.technical, delivery_score: r.communication, body_language_score: r.bodyLanguage,
  metrics: { technical_accuracy: r.technical, communication: r.communication }, body_score: r.bodyLanguage,
});

function mergeDriveCandidate(
  existing: ScheduledDriveCandidate | undefined,
  incoming: ScheduledDriveCandidate
): ScheduledDriveCandidate {
  if (!existing) return incoming;

  const existingCompleted = existing.status === "Completed" || typeof existing.score === "number";
  const incomingCompleted = incoming.status === "Completed" || typeof incoming.score === "number";

  const existingHasScore = typeof existing.score === "number" && !existing.scorePending;
  const incomingHasScore = typeof incoming.score === "number" && !incoming.scorePending;

  // Prefer scored Completed records over feedback-recovered / Pending records
  const primary =
    incomingHasScore && !existingHasScore ? incoming
      : existingHasScore && !incomingHasScore ? existing
      : incomingCompleted && !existingCompleted ? incoming
      : existingCompleted && !incomingCompleted ? existing
      : incoming;
  const secondary = primary === incoming ? existing : incoming;

  const mergedTranscript =
    primary.transcript && primary.transcript.length > 0
      ? primary.transcript
      : secondary.transcript;

  return {
    ...secondary,
    ...primary,
    studentEmail: (primary.studentEmail || secondary.studentEmail).toLowerCase().trim(),
    studentName: primary.studentName || secondary.studentName,
    status: (existingCompleted || incomingCompleted) ? "Completed" : (primary.status || secondary.status),
    score: incomingHasScore ? incoming.score : (existingHasScore ? existing.score : primary.score ?? secondary.score),
    scorePending: incomingHasScore || existingHasScore ? false : (primary.scorePending ?? secondary.scorePending),
    videoUrl: primary.videoUrl || secondary.videoUrl,
    visionReport: primary.visionReport || secondary.visionReport,
    answers: (primary.answers && primary.answers.length > 0) ? primary.answers : secondary.answers,
    ...(mergedTranscript && mergedTranscript.length > 0 ? { transcript: mergedTranscript } : {}),
    completedAt: primary.completedAt || secondary.completedAt,
    feedback: primary.feedback || secondary.feedback,
  };
}

export type InterviewLevel = "easy" | "medium" | "hard";

export interface CollegeScheduledDrive {
  id: string;
  collegeId: string;
  collegeName: string;
  title: string;
  targetRole: string;
  interviewType: "technical_ai" | "video_interview" | "dsa_coding" | "system_design" | "behavioral_hr" | "campus_ambassador" | "role_hiring" | "business_thinking" | "job_description";
  targetAudience: "all" | "branch" | "selected_emails";
  targetBatch?: string;
  targetBranch?: string;
  targetEmails: string[];
  scheduledDate: string;
  deadlineDate: string;
  durationMinutes: number;
  passingScore: number;
  passingCriteriaDescription?: string;
  customQuestions?: CollegeCustomQuestion[];
  customQuestionsOnly?: boolean;
  questionCountLimit?: number;
  theoreticalQuestionCount?: number; // e.g. 8 random theoretical questions
  codingQuestionCount?: number; // e.g. 1 random coding question
  instructions: string;
  /** What the job needs, for "job_description" interviews. The AI asks from it. */
  jobDescription?: string;
  /** How hard the AI's questions are, for interviews where the AI writes them. */
  difficulty?: InterviewLevel;
  targetCompanies?: string[];
  status: "scheduled" | "active" | "completed";
  candidatesCount: number;
  completedCount: number;
  avgScore: number;
  createdAt: string;
  interviewUrl?: string;
  candidates?: ScheduledDriveCandidate[];
}

export interface CollegeAnalytics {
  totalStudents: number;
  activeStudents: number;
  totalInterviewsTaken: number;
  averageScore: number;
  placementReadyPercentage: number;
  activeDrivesCount: number;
  skillAverages: {
    dsa: number;
    systemDesign: number;
    communication: number;
    problemSolving: number;
  };
  scoreDistribution: {
    range: string;
    count: number;
  }[];
  topPerformers: CollegeStudent[];
}

// ─── College portal API ──────────────────────────────────────────────────────
// Browsers have no direct access to college rows. Every read and write goes
// through the `college-portal` edge function, which checks who is asking.

const STORAGE_KEYS = {
  DIRECTORY: "voke_college_directory",
  COLLEGE_SESSION: "voke_college_session",
  COLLEGE_TOKEN: "voke_college_token",
  MY_ENROLLMENT: "voke_my_college_enrollment"
};

export class CollegeApiError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = "CollegeApiError";
  }
}

export const isCollegeSessionExpired = (err: unknown): boolean =>
  err instanceof CollegeApiError && err.code === "college_session_expired";

const readStored = <T>(key: string): T | null => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : null;
  } catch {
    return null;
  }
};

const writeStored = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage blocked or full: the server stays the source of truth */ }
};

// Older versions kept every college's logins, drives and students in each browser.
try {
  ["voke_partner_colleges", "voke_college_drives", "voke_college_registered_students"].forEach(k => localStorage.removeItem(k));
  Object.keys(localStorage)
    .filter(k => k.startsWith("voke_college_removed_students"))
    .forEach(k => localStorage.removeItem(k));
} catch { /* no browser storage */ }

/** Actions that only read, so asking again is always safe. */
const RETRYABLE_ACTIONS = new Set(["directory", "session", "students", "drives", "results", "get_drive", "my_drives", "my_result", "my_results"]);
const RETRY_DELAYS_MS = [1000, 3000];

export async function callPortal<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const token = readStored<string>(STORAGE_KEYS.COLLEGE_TOKEN) || undefined;
  const send = () => supabase.functions.invoke("college-portal", { body: { ...body, action, token } });
  let { data, error } = await send();
  // A busy database or a dropped connection usually clears in a few seconds. Refusals (4xx) do not.
  for (const delay of RETRYABLE_ACTIONS.has(action) ? RETRY_DELAYS_MS : []) {
    const status = (error as any)?.context?.status;
    if (!error || (status && status < 500)) break;
    await new Promise((done) => setTimeout(done, delay));
    ({ data, error } = await send());
  }
  if (!error && data?.success) return data as T;

  let message = data?.error || "Could not reach the college portal. Please check your connection and try again.";
  let code: string | undefined = data?.code;
  try {
    const details = await (error as any)?.context?.json?.();
    if (details?.error) message = details.error;
    if (details?.code) code = details.code;
  } catch { /* no readable error body */ }
  if (code === "college_session_expired") collegeService.clearCollegeSession();
  throw new CollegeApiError(message, code);
}

const DRIVES_CACHE_MS = 8000;
const DASHBOARD_VIEW_KEY = "voke_college_dashboard_view";

export interface DashboardView {
  collegeId: string;
  students: CollegeStudent[];
  drives: CollegeScheduledDrive[];
  analytics: CollegeAnalytics;
}
let _drivesCache: { collegeId: string; drives: CollegeScheduledDrive[]; ts: number } | null = null;
let _drivesInFlight: { collegeId: string; promise: Promise<CollegeScheduledDrive[]> } | null = null;

function invalidateCollegeDrives(): void {
  if (_drivesCache) _drivesCache.ts = 0;
  _drivesInFlight = null;
}

const emailKey = (email?: string): string => (email || "").toLowerCase().trim();
const nameFromEmail = (email: string): string => email.split("@")[0].replace(/[._]/g, " ");
const isInternalSyntheticEmail = (email?: string): boolean =>
  !emailKey(email).includes("@") || emailKey(email).endsWith("voke.internal") || emailKey(email).includes("#removed#");
const withCurrentOrigin = (url?: string): string | undefined =>
  url && typeof window !== "undefined" ? url.replace(/^https?:\/\/[^/]+/, window.location.origin) : url;

// Realtime messages are public, so they only say that something changed, never what.
const COLLEGE_ROSTER_CHANNEL = "voke_college_realtime_roster";
let sharedRosterChannel: any = null;

export const getCollegeRealtimeChannel = () => {
  if (!sharedRosterChannel) {
    sharedRosterChannel = supabase.channel(COLLEGE_ROSTER_CHANNEL, {
      config: { broadcast: { ack: true, self: true } }
    });
    sharedRosterChannel.subscribe();
  }
  return sharedRosterChannel;
};

function notifyCollegeChange(event: string, payload: { collegeId?: string; driveId?: string }): void {
  try {
    void Promise.resolve(getCollegeRealtimeChannel().send({ type: "broadcast", event, payload })).catch(() => { });
  } catch { /* realtime is optional */ }
}

function interviewUrlFor(drive: Pick<CollegeScheduledDrive, "id" | "interviewType" | "targetRole">): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
  const role = (fallback = "") => encodeURIComponent(drive.targetRole || fallback);
  const base = `${origin}/college/assessment/${drive.id}`;
  if (drive.interviewType === "role_hiring") return `${base}?type=role_hiring&role=${role("Open Role")}`;
  if (drive.interviewType === "job_description") return `${base}?role=${role()}`;
  if (drive.interviewType === "campus_ambassador" || drive.targetRole?.toLowerCase().includes("ambassador")) {
    return `${base}?type=ambassador&role=${role("Campus Ambassador")}`;
  }
  if (drive.interviewType === "video_interview") return `${base}?type=video&role=${role()}`;
  if (drive.interviewType === "dsa_coding") return `${base}?type=dsa&role=${role()}`;
  return `${base}?role=${role()}`;
}

/** Adds scores and transcripts to a drive and works out its totals. */
function finishDrive(
  drive: CollegeScheduledDrive,
  results: ScheduledDriveCandidate[],
  awaitingScore: { studentEmail: string; studentName?: string; completedAt?: string }[]
): CollegeScheduledDrive {
  const targetEmails = (drive.targetEmails || []).filter(e => !isInternalSyntheticEmail(e));
  const byEmail = new Map<string, ScheduledDriveCandidate>();
  const add = (candidate: ScheduledDriveCandidate) => {
    const email = emailKey(candidate.studentEmail);
    if (isInternalSyntheticEmail(email)) return;
    byEmail.set(email, mergeDriveCandidate(byEmail.get(email), { ...candidate, studentEmail: email }));
  };
  (drive.candidates || []).forEach(add);
  results.forEach(add);
  awaitingScore.forEach(a => add({
    studentEmail: a.studentEmail,
    studentName: a.studentName || nameFromEmail(a.studentEmail),
    status: "Completed",
    scorePending: true,
    selectionVerdict: "PENDING",
    completedAt: a.completedAt,
    feedback: "Interview completed and mandatory feedback logged (detailed AI score record was pending sync)."
  }));

  const time = (c: ScheduledDriveCandidate) => (c.completedAt ? new Date(c.completedAt).getTime() : 0);
  const candidates = Array.from(byEmail.values()).sort((a, b) => time(b) - time(a));
  const completed = candidates.filter(c => c.status === "Completed");
  const scored = completed.filter(c => typeof c.score === "number" && !c.scorePending);
  return {
    ...drive,
    targetEmails,
    candidates,
    candidatesCount: Math.max(targetEmails.length, candidates.length),
    completedCount: completed.length,
    avgScore: scored.length > 0 ? Math.round(scored.reduce((sum, c) => sum + (c.score || 0), 0) / scored.length) : (drive.avgScore || 0),
    interviewUrl: withCurrentOrigin(drive.interviewUrl)
  };
}

interface DriveResultInput {
  driveId: string;
  studentEmail: string;
  studentName?: string;
  score: number;
  feedback?: string;
  durationMinutes?: number;
  isPassed?: boolean;
  selectionVerdict?: "SELECTED" | "NOT_SELECTED" | "PENDING";
  detailedScores?: ScheduledDriveCandidate["detailedScores"];
  answers?: CandidateQuestionAnswer[];
  transcript?: InterviewTranscriptEntry[];
  visionReport?: FinalVisionReport;
  antiCheatViolations?: number;
  proctoring?: ProctoringReport;
  videoUrl?: string;
  driveSnapshot?: Partial<CollegeScheduledDrive>;
}

export interface StudentRegistration {
  email: string;
  fullName?: string;
  targetRole?: string;
  branch?: string;
  batch?: string;
}

// Several parts of the app register the student on each page load; ask the server once.
const _registrations = new Map<string, Promise<CollegeStudent | null>>();

export interface SkippedStudent {
  email: string;
  reason: string;
}

export const collegeService = {
  // ── Colleges ──────────────────────────────────────────────────────────────

  /** Public college directory from the last load (names and domains, no contacts). */
  getColleges(): College[] {
    return readStored<College[]>(STORAGE_KEYS.DIRECTORY) || [];
  },

  async getCollegesAsync(): Promise<College[]> {
    const { colleges } = await callPortal<{ colleges: College[] }>("directory");
    writeStored(STORAGE_KEYS.DIRECTORY, colleges);
    return colleges;
  },

  getCollegeById(id: string): College | undefined {
    const session = this.getCollegeSession();
    if (session?.id === id) return session;
    return this.getColleges().find(c => c.id === id);
  },

  /** The college of the signed-in student, known once they have been registered. */
  getCollegeByEmail(email: string): College | undefined {
    const student = readStored<CollegeStudent>(STORAGE_KEYS.MY_ENROLLMENT);
    if (!student || emailKey(student.email) !== emailKey(email)) return undefined;
    return this.getColleges().find(c => c.id === student.collegeId);
  },

  // ── Voke admins ───────────────────────────────────────────────────────────

  async getCollegesForAdminAsync(): Promise<College[]> {
    return (await callPortal<{ colleges: College[] }>("admin_colleges")).colleges;
  },

  async openCollegeAsAdminAsync(collegeId: string): Promise<College> {
    const { college, token } = await callPortal<{ college: College; token: string }>("admin_open", { collegeId });
    this.startCollegeSession(college, token);
    return college;
  },

  async deleteCollegeAsync(collegeId: string): Promise<boolean> {
    await callPortal("admin_delete", { collegeId });
    if (this.getCollegeSession()?.id === collegeId) this.clearCollegeSession();
    return true;
  },

  // ── College account ───────────────────────────────────────────────────────

  async authenticateCollegeAdminAsync(identifier: string, password: string): Promise<{ success: boolean; college?: College; error?: string }> {
    try {
      const { college, token } = await callPortal<{ college: College; token: string }>("login", { identifier, password });
      this.startCollegeSession(college, token);
      return { success: true, college };
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
  },

  async registerCollegeAsync(collegeData: Partial<College> & { password: string }): Promise<College> {
    const { college, token } = await callPortal<{ college: College; token: string }>("register", { college: collegeData });
    this.startCollegeSession(college, token);
    return college;
  },

  async updateCollegeAsync(updates: Partial<College>): Promise<College> {
    const { college } = await callPortal<{ college: College }>("update_profile", { updates });
    writeStored(STORAGE_KEYS.COLLEGE_SESSION, college);
    return college;
  },

  /** Confirms the session with the server and returns the latest college details. */
  async refreshCollegeSessionAsync(): Promise<College> {
    const { college } = await callPortal<{ college: College }>("session");
    writeStored(STORAGE_KEYS.COLLEGE_SESSION, college);
    return college;
  },

  startCollegeSession(college: College, token: string): void {
    _drivesCache = null;
    _drivesInFlight = null;
    writeStored(STORAGE_KEYS.COLLEGE_SESSION, college);
    writeStored(STORAGE_KEYS.COLLEGE_TOKEN, token);
  },

  /** The signed-in college. The server still checks the token on every request. */
  getCollegeSession(): College | null {
    if (!readStored<string>(STORAGE_KEYS.COLLEGE_TOKEN)) return null;
    const session = readStored<College>(STORAGE_KEYS.COLLEGE_SESSION);
    return session?.id ? session : null;
  },

  clearCollegeSession(): void {
    _drivesCache = null;
    _drivesInFlight = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.COLLEGE_SESSION);
      localStorage.removeItem(STORAGE_KEYS.COLLEGE_TOKEN);
      sessionStorage.removeItem(DASHBOARD_VIEW_KEY);
    } catch { /* no browser storage */ }
  },

  // ── Last dashboard view ───────────────────────────────────────────────────
  // Kept for this browser tab only, so a refresh can show the page while it reloads.

  readDashboardView(): DashboardView | null {
    try {
      const view = JSON.parse(sessionStorage.getItem(DASHBOARD_VIEW_KEY) || "null") as DashboardView | null;
      return view && view.collegeId === this.getCollegeSession()?.id ? view : null;
    } catch {
      return null;
    }
  },

  saveDashboardView(view: DashboardView): void {
    try {
      sessionStorage.setItem(DASHBOARD_VIEW_KEY, JSON.stringify(view));
    } catch { /* storage full or unavailable: the next refresh just loads normally */ }
  },

  // ── Students ──────────────────────────────────────────────────────────────

  /** Puts the signed-in student on their college's roster, if they belong to one. */
  async recordStudentRegistrationAsync(studentInfo: StudentRegistration): Promise<CollegeStudent | null> {
    if (!studentInfo.email?.includes("@")) return null;
    const { data } = await supabase.auth.getSession();
    if (emailKey(data.session?.user?.email) !== emailKey(studentInfo.email)) return null;

    const key = JSON.stringify(studentInfo);
    let request = _registrations.get(key);
    if (!request) {
      request = this._registerStudent(studentInfo);
      _registrations.set(key, request);
      request.catch(() => _registrations.delete(key));
    }
    return request;
  },

  async _registerStudent(studentInfo: StudentRegistration): Promise<CollegeStudent | null> {
    const [{ student }] = await Promise.all([
      callPortal<{ student: CollegeStudent | null }>("register_student", { student: studentInfo }),
      this.getColleges().length === 0 ? this.getCollegesAsync() : null
    ]);
    if (!student) {
      try { localStorage.removeItem(STORAGE_KEYS.MY_ENROLLMENT); } catch { /* no browser storage */ }
      return null;
    }
    const isNew = readStored<CollegeStudent>(STORAGE_KEYS.MY_ENROLLMENT)?.id !== student.id;
    writeStored(STORAGE_KEYS.MY_ENROLLMENT, student);
    if (isNew) notifyCollegeChange("student_registered", { collegeId: student.collegeId });
    return student;
  },

  /** Same as above, for callers that do not wait for the result. */
  recordStudentRegistration(studentInfo: StudentRegistration): void {
    this.recordStudentRegistrationAsync(studentInfo).catch(err => console.warn("Student registration sync:", err));
  },

  async addStudentToCollege(studentData: Partial<CollegeStudent>): Promise<CollegeStudent> {
    const { added, skipped } = await this.addStudentsBatchToCollege([studentData]);
    if (added.length === 0) throw new CollegeApiError(skipped[0]?.reason || "The student could not be added.");
    return added[0];
  },

  async addStudentsBatchToCollege(
    studentsData: Partial<CollegeStudent>[]
  ): Promise<{ added: CollegeStudent[]; skipped: SkippedStudent[] }> {
    const added: CollegeStudent[] = [];
    const skipped: SkippedStudent[] = [];
    for (let i = 0; i < studentsData.length; i += 500) {
      const res = await callPortal<{ students: CollegeStudent[]; skipped: SkippedStudent[] }>(
        "save_students", { students: studentsData.slice(i, i + 500) }
      );
      added.push(...res.students);
      skipped.push(...res.skipped);
    }
    return { added, skipped };
  },

  async removeStudentsFromCollege(studentEmails: string[]): Promise<void> {
    for (let i = 0; i < studentEmails.length; i += 500) {
      await callPortal("remove_students", { emails: studentEmails.slice(i, i + 500) });
    }
    invalidateCollegeDrives();
  },

  /** Everyone on the college's roster, plus anyone invited to or finished with its drives. */
  async getCollegeStudents(collegeId: string): Promise<CollegeStudent[]> {
    const [{ students, removed }, drives] = await Promise.all([
      callPortal<{ students: Partial<CollegeStudent>[]; removed: string[] }>("students"),
      this.getCollegeDrivesAsync(collegeId)
    ]);
    const collegeName = this.getCollegeSession()?.name || "";
    const removedSet = new Set(removed.map(emailKey));
    const roster = new Map<string, CollegeStudent>();
    const base = (email: string): CollegeStudent => ({
      id: `std-${email.replace(/[^a-z0-9]/g, "-")}`,
      collegeId,
      collegeName,
      fullName: nameFromEmail(email),
      email,
      branch: "Computer Science & AI",
      batch: "2025",
      targetRole: "Software Development Engineer (SDE-1)",
      interviewsCompleted: 0,
      averageScore: 0,
      readinessStatus: "Needs Practice",
      lastActive: "Enrolled",
      registeredAt: "",
      skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
      enrollmentType: "manual"
    });

    for (const student of students) {
      const email = emailKey(student.email);
      const filled = Object.fromEntries(Object.entries(student).filter(([, v]) => v !== "" && v !== null && v !== undefined));
      roster.set(email, { ...base(email), ...filled, email });
    }

    const stats = new Map<string, { completed: number; scores: number[] }>();
    for (const drive of drives) {
      for (const cand of drive.candidates || []) {
        const email = emailKey(cand.studentEmail);
        if (removedSet.has(email)) continue;
        if (!roster.has(email)) {
          roster.set(email, {
            ...base(email),
            fullName: cand.studentName || nameFromEmail(email),
            branch: drive.targetBranch || "Computer Science & AI",
            batch: drive.targetBatch || "2025",
            targetRole: drive.targetRole || "Software Development Engineer (SDE-1)",
            lastActive: cand.completedAt ? "Completed assessment" : "Active recently",
            registeredAt: (drive.createdAt || "").split("T")[0]
          });
        }
        if (cand.status !== "Completed") continue;
        const entry = stats.get(email) || { completed: 0, scores: [] };
        entry.completed += 1;
        if (typeof cand.score === "number" && !cand.scorePending) entry.scores.push(cand.score);
        stats.set(email, entry);
      }
    }

    for (const [email, { completed, scores }] of stats) {
      const student = roster.get(email)!;
      const averageScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : student.averageScore;
      roster.set(email, {
        ...student,
        interviewsCompleted: Math.max(student.interviewsCompleted, completed),
        averageScore,
        averageScorePending: scores.length === 0 && averageScore === 0,
        readinessStatus: averageScore >= 75 ? "Placement Ready" : averageScore >= 60 ? "Intermediate" : "Needs Practice"
      });
    }
    return Array.from(roster.values());
  },

  // ── Interview drives (college side) ───────────────────────────────────────

  invalidateDrivesCache(): void {
    invalidateCollegeDrives();
  },

  /** A drive from the last load, for showing something while fresh data arrives. */
  getCollegeDriveById(driveId: string): CollegeScheduledDrive | undefined {
    return _drivesCache?.drives.find(d => d.id === driveId);
  },

  async getCollegeDrivesAsync(collegeId: string): Promise<CollegeScheduledDrive[]> {
    if (_drivesCache?.collegeId === collegeId && Date.now() - _drivesCache.ts < DRIVES_CACHE_MS) return _drivesCache.drives;
    if (_drivesInFlight?.collegeId === collegeId) return _drivesInFlight.promise;

    const load = async (): Promise<CollegeScheduledDrive[]> => {
      const loadResults = async () => {
        const all: (ScheduledDriveCandidate & { driveId: string })[] = [];
        let offset: number | null = 0;
        while (offset !== null) {
          const page = await callPortal<{ results: typeof all; nextOffset: number | null }>("results", { offset });
          all.push(...page.results);
          offset = page.nextOffset;
        }
        return all;
      };
      const [{ drives, awaitingScore }, results] = await Promise.all([
        callPortal<{
          drives: CollegeScheduledDrive[];
          awaitingScore: { driveId: string; studentEmail: string; studentName?: string; completedAt?: string }[];
        }>("drives"),
        loadResults()
      ]);
      return drives
        .map(d => finishDrive(d, results.filter(r => r.driveId === d.id), awaitingScore.filter(a => a.driveId === d.id)))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    };

    const promise = load();
    const request = { collegeId, promise };
    _drivesInFlight = request;
    try {
      const drives = await promise;
      // Ignore a load that a later change has made out of date.
      if (_drivesInFlight === request) _drivesCache = { collegeId, drives, ts: Date.now() };
      return drives;
    } finally {
      if (_drivesInFlight === request) _drivesInFlight = null;
    }
  },

  async scheduleCollegeDriveAsync(driveData: Omit<CollegeScheduledDrive, 'id' | 'createdAt'>): Promise<CollegeScheduledDrive> {
    const id = `drive-${crypto.randomUUID()}`;
    const { drive } = await callPortal<{ drive: CollegeScheduledDrive }>("save_drive", {
      drive: { ...driveData, id, status: "active", completedCount: 0, avgScore: 0, interviewUrl: interviewUrlFor({ ...driveData, id }) }
    });
    invalidateCollegeDrives();
    notifyCollegeChange("college_drive_scheduled", { collegeId: drive.collegeId, driveId: drive.id });
    return drive;
  },

  async updateCollegeDriveAsync(driveId: string, updates: Partial<Omit<CollegeScheduledDrive, 'id' | 'createdAt'>>): Promise<CollegeScheduledDrive> {
    const current = await this.getDriveByIdAsync(driveId);
    if (!current) throw new CollegeApiError("This interview drive no longer exists.");
    const { candidates: _ignored, ...changes } = updates;
    const next = { ...current, ...changes, id: driveId };
    const { drive } = await callPortal<{ drive: CollegeScheduledDrive }>("save_drive", {
      drive: { ...next, interviewUrl: interviewUrlFor(next) }
    });
    invalidateCollegeDrives();
    notifyCollegeChange("college_drive_updated", { collegeId: drive.collegeId, driveId });
    return drive;
  },

  async deleteCollegeDriveAsync(driveId: string): Promise<void> {
    await callPortal("delete_drive", { driveId });
    if (_drivesCache) _drivesCache.drives = _drivesCache.drives.filter(d => d.id !== driveId);
    invalidateCollegeDrives();
  },

  // ── Interview drives (student side) ───────────────────────────────────────

  /** One drive. Colleges get their own in full; students get it without the model answers. */
  async getDriveByIdAsync(driveId: string): Promise<CollegeScheduledDrive | undefined> {
    const { drive } = await callPortal<{ drive: CollegeScheduledDrive | null }>("get_drive", { driveId });
    return drive ? { ...drive, interviewUrl: withCurrentOrigin(drive.interviewUrl) } : undefined;
  },

  /** Drives the signed-in student is invited to and has not finished, newest first. */
  async getStudentDrivesAsync(studentEmail: string): Promise<CollegeScheduledDrive[]> {
    if (!studentEmail) return [];
    const email = emailKey(studentEmail);
    const { drives } = await callPortal<{ drives: CollegeScheduledDrive[] }>("my_drives");
    const isHidden = (id: string) => {
      try {
        return [`voke_drive_hidden_${id}_${email}`, `voke_feedback_submitted_${id}`, `voke_feedback_submitted_${id}_${email}`]
          .some(key => localStorage.getItem(key) === "true");
      } catch {
        return false;
      }
    };

    const unique = new Map<string, CollegeScheduledDrive>();
    [...drives]
      .filter(d => !isHidden(d.id))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .forEach(d => {
        const key = [d.collegeId, d.title, d.targetRole].map(v => (v || "").toLowerCase().trim()).join("::");
        if (!unique.has(key)) unique.set(key, d);
      });
    return Array.from(unique.values());
  },

  /** Takes a drive off this student's calendar on this device. It does not touch their result. */
  hideDriveFromCalendar(driveId: string, studentEmail: string): void {
    try {
      localStorage.setItem(`voke_drive_hidden_${driveId}_${emailKey(studentEmail)}`, "true");
    } catch { /* no browser storage */ }
  },

  /** Every AI interview the signed-in student has finished, newest first. */
  async getMyResultsAsync(): Promise<MyCollegeResult[]> {
    return (await callPortal<{ results: MyCollegeResult[] }>("my_results")).results || [];
  },

  /** The same results shaped like `interview_sessions` rows, for pages that count and average interviews. */
  async getMyResultRowsAsync() {
    try {
      return (await this.getMyResultsAsync()).map(asSessionRow);
    } catch (err) {
      console.warn("Could not load your college reports:", err);
      return [];
    }
  },

  /**
   * The signed-in student's finished attempt at a drive, if any. The server's copy always wins;
   * the one on this device is only for when the server cannot be reached.
   */
  async hasCandidateCompletedDriveAsync(driveId: string, studentEmail: string): Promise<ScheduledDriveCandidate | null> {
    if (!driveId || !studentEmail) return null;
    const lockKey = `voke_drive_attempt_lock_${driveId}_${emailKey(studentEmail)}`;
    const isDone = (c?: ScheduledDriveCandidate | null) => !!c && (c.status === "Completed" || typeof c.score === "number");
    const stored = readStored<ScheduledDriveCandidate>(lockKey);
    const local = isDone(stored) ? stored : null;
    try {
      let { result } = await callPortal<{ result: ScheduledDriveCandidate | null }>("my_result", { driveId });
      // It never reached the college, so send it now.
      if (!isDone(result) && local?.unsent) ({ result } = await callPortal<{ result: ScheduledDriveCandidate }>("submit_result", { driveId, result: local }));
      if (!isDone(result)) return local;
      writeStored(lockKey, result);
      return result;
    } catch (err) {
      // The server also refuses a second submission, so a failed check here is safe.
      console.warn("Could not check for an earlier attempt:", err);
      return local;
    }
  },

  /** The college's decision on an interview that ended after three proctoring warnings. */
  async reviewProctoringAsync(driveId: string, studentEmail: string, decision: "cleared" | "disqualified"): Promise<ScheduledDriveCandidate> {
    const { result } = await callPortal<{ result: ScheduledDriveCandidate }>("review_result", { driveId, studentEmail, decision });
    invalidateCollegeDrives();
    return result;
  },

  /** Saves the signed-in student's finished interview. */
  async recordStudentDriveResultAsync(input: DriveResultInput): Promise<{ candidate: ScheduledDriveCandidate; isPassed: boolean; synced: boolean }> {
    const { driveSnapshot, studentEmail, ...result } = input;
    const email = emailKey(studentEmail);
    const underReview = Boolean(result.proctoring?.endedByWarnings);
    const isPassed = !underReview && (result.isPassed ?? result.score >= (driveSnapshot?.passingScore || 75));
    const transcript = normalizeTranscriptEntries(result.transcript);
    let candidate: ScheduledDriveCandidate = {
      studentEmail: email,
      studentName: result.studentName || nameFromEmail(email),
      status: "Completed",
      score: result.score,
      scorePending: false,
      isPassed,
      selectionVerdict: underReview ? "PENDING" : isPassed ? "SELECTED" : "NOT_SELECTED",
      completedAt: new Date().toISOString(),
      durationMinutes: result.durationMinutes || 25,
      feedback: result.feedback || (isPassed
        ? "Exceeded institutional passing criteria with strong technical depth."
        : "Below benchmark score threshold. Needs further practice."),
      detailedScores: result.detailedScores,
      answers: result.answers,
      transcript: transcript.length > 0 ? transcript : buildTranscriptFromAnswers(result.answers, new Date().toISOString()),
      visionReport: result.visionReport,
      antiCheatViolations: result.antiCheatViolations,
      proctoring: result.proctoring,
      videoUrl: result.videoUrl
    };
    const lockKey = `voke_drive_attempt_lock_${input.driveId}_${email}`;
    writeStored(lockKey, { ...candidate, unsent: true });

    const calendarKey = "voke_user_calendar_events_v2";
    const events = readStored<any[]>(calendarKey);
    if (events) {
      writeStored(calendarKey, events.filter(e =>
        e.id !== `college-drive-${input.driveId}` && e.id !== input.driveId && !e.link?.includes(input.driveId)
      ));
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 800 * attempt));
      try {
        candidate = (await callPortal<{ result: ScheduledDriveCandidate }>("submit_result", { driveId: input.driveId, result: candidate })).result;
        writeStored(lockKey, candidate);
        notifyCollegeChange("drive_candidate_evaluated", { collegeId: driveSnapshot?.collegeId, driveId: input.driveId });
        return { candidate, isPassed: Boolean(candidate.isPassed), synced: true };
      } catch (err) {
        console.warn(`Saving interview result, attempt ${attempt + 1}:`, err);
      }
    }
    return { candidate, isPassed, synced: false };
  },

  // Sample randomized questions for candidate (e.g. 8 random theoretical + 1 random coding question)
  sampleQuestionsForCandidate(drive: CollegeScheduledDrive, candidateEmail?: string): CollegeCustomQuestion[] {
    const defaultPresetQuestions: CollegeCustomQuestion[] = [
      {
        id: "pq1",
        question: "Explain the difference between process and thread, and how context switching works in modern operating systems.",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq2",
        question: "Explain the architecture and design of an LRU (Least Recently Used) Cache. How do hash maps and doubly linked lists combine to achieve O(1) get and put operations?",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq3",
        question: "Explain Time and Space complexity of QuickSort vs MergeSort, and in which real-world scenarios you would pick one over the other.",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq4",
        question: "Describe how database indexing (B+ Tree) optimizes SELECT queries and what trade-offs it introduces during INSERT/UPDATE operations.",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq5",
        question: "Explain React's Virtual DOM diffing algorithm, how reconciliation works, and why keys are essential in list rendering.",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq6",
        question: "How do you secure a REST API against common vulnerabilities like CSRF, XSS, and SQL Injection?",
        type: "theoretical",
        difficulty: "Hard"
      },
      {
        id: "pq7",
        question: "Design a distributed rate limiter for an API gateway handling 100,000 requests per minute. Which algorithm and datastore would you use?",
        type: "theoretical",
        difficulty: "Hard"
      },
      {
        id: "pq8",
        question: "Explain the ACID properties in database transactions and how write-ahead logging guarantees durability.",
        type: "theoretical",
        difficulty: "Medium"
      },
      {
        id: "pq9",
        question: "Implement an algorithm to find the maximum sum contiguous subarray (Kadane's Algorithm) and return the maximum sum.",
        type: "coding",
        difficulty: "Medium"
      }
    ];

    const hasCustomQuestions = Boolean(drive?.customQuestions && drive.customQuestions.length > 0);
    const sourceQuestions = hasCustomQuestions
      ? drive.customQuestions!
      : defaultPresetQuestions;

    const rawQuestions = hasCustomQuestions
      ? sourceQuestions.filter(q => q.question?.trim())
      : sourceQuestions.filter(q =>
          !q.question.toLowerCase().includes("introduce yourself") &&
          !q.question.toLowerCase().includes("tell me about yourself")
        );

    // Divide pool into theoretical and coding while keeping original sequence intact
    const theoreticalPool = rawQuestions.filter(q =>
      q.type === "theoretical" || !q.type || q.type === "technical" || q.type === "system_design" || q.type === "behavioral"
    );
    const codingPool = rawQuestions.filter(q => q.type === "coding");

    // Quotas: default 8 theory + 1 coding if pools exist and counts not explicitly defined
    let targetTheoryCount = typeof drive.theoreticalQuestionCount === "number"
      ? drive.theoreticalQuestionCount
      : (hasCustomQuestions
          ? theoreticalPool.length
          : (codingPool.length > 0 && theoreticalPool.length >= 8 ? 8 : (drive.questionCountLimit || theoreticalPool.length)));

    let targetCodingCount = typeof drive.codingQuestionCount === "number"
      ? drive.codingQuestionCount
      : (hasCustomQuestions ? codingPool.length : (codingPool.length > 0 ? 1 : 0));

    // Preserve exact question sequence when drive uses uploaded/custom questions;
    // only pick deterministically in original order without shuffling positions.
    const selectedTheory = theoreticalPool.slice(0, Math.max(0, targetTheoryCount));
    const selectedCoding = codingPool.slice(0, Math.max(0, targetCodingCount));

    if (selectedTheory.length === 0 && selectedCoding.length === 0) {
      return rawQuestions.slice(0, drive.questionCountLimit || rawQuestions.length || 5);
    }

    // When custom questions are selected in full (or interleaved), preserve exact uploaded array sequence
    if (hasCustomQuestions) {
      const allowedIds = new Set([...selectedTheory, ...selectedCoding].map(q => q.id));
      return rawQuestions.filter(q => allowedIds.has(q.id));
    }

    // Return theoretical questions first, followed by coding challenges (deterministic order)
    return [...selectedTheory, ...selectedCoding];
  },

  // Analytics Computation on Real Students (async Supabase-backed drives)
  buildCollegeAnalytics(students: CollegeStudent[], drives: CollegeScheduledDrive[]): CollegeAnalytics {
    const totalStudents = students.length;
    const activeStudents = students.filter(s => s.interviewsCompleted > 0).length;
    const totalInterviewsTaken = students.reduce((sum, s) => sum + s.interviewsCompleted, 0);
    const averageScore = totalStudents > 0
      ? Math.round(students.reduce((sum, s) => sum + s.averageScore, 0) / totalStudents)
      : 0;

    const readyCount = students.filter(s => s.readinessStatus === "Placement Ready").length;
    const placementReadyPercentage = totalStudents > 0 ? Math.round((readyCount / totalStudents) * 100) : 0;

    const skillAverages = {
      dsa: totalStudents > 0 ? Math.round(students.reduce((acc, s) => acc + (s.skills?.DSA || s.averageScore), 0) / totalStudents) : 0,
      systemDesign: totalStudents > 0 ? Math.round(students.reduce((acc, s) => acc + (s.skills?.SystemDesign || s.averageScore), 0) / totalStudents) : 0,
      communication: totalStudents > 0 ? Math.round(students.reduce((acc, s) => acc + (s.skills?.Communication || s.averageScore), 0) / totalStudents) : 0,
      problemSolving: totalStudents > 0 ? Math.round(students.reduce((acc, s) => acc + (s.skills?.ProblemSolving || s.averageScore), 0) / totalStudents) : 0,
    };

    const scoreDistribution = [
      { range: "90% - 100%", count: students.filter(s => s.averageScore >= 90).length },
      { range: "80% - 89%", count: students.filter(s => s.averageScore >= 80 && s.averageScore < 90).length },
      { range: "70% - 79%", count: students.filter(s => s.averageScore >= 70 && s.averageScore < 80).length },
      { range: "< 70%", count: students.filter(s => s.averageScore < 70).length },
    ];

    const topPerformers = [...students].sort((a, b) => b.averageScore - a.averageScore).slice(0, 5);

    return {
      totalStudents,
      activeStudents,
      totalInterviewsTaken,
      averageScore,
      placementReadyPercentage,
      activeDrivesCount: drives.filter(d => d.status === "active" || d.status === "scheduled").length,
      skillAverages,
      scoreDistribution,
      topPerformers
    };
  },

  // Export Roster as CSV
  async exportStudentsToCSV(collegeId: string): Promise<string> {
    const students = await this.getCollegeStudents(collegeId);
    const headers = ["Student Name", "College Email ID", "Branch", "Batch", "Target Role", "Interviews Taken", "Avg AI Score", "Placement Readiness", "Last Active"];

    const rows = students.map(s => [
      `"${s.fullName}"`,
      `"${s.email}"`,
      `"${s.branch}"`,
      `"${s.batch}"`,
      `"${s.targetRole}"`,
      s.interviewsCompleted,
      `${s.averageScore}%`,
      `"${s.readinessStatus}"`,
      `"${s.lastActive}"`
    ]);

    return [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  },

  // Get complete, rich student assessment and feedback report
  async getStudentDetailedReportAsync(studentEmail: string, collegeId: string): Promise<StudentDetailedAssessmentReport | null> {
    if (!studentEmail) return null;
    const cleanEmail = studentEmail.toLowerCase().trim();
    const students = await this.getCollegeStudents(collegeId);
    let student = students.find(s => s.email.toLowerCase() === cleanEmail);

    if (!student) {
      const college = this.getCollegeById(collegeId);
      student = {
        id: `std-${cleanEmail.replace(/[^a-z0-9]/g, "-")}`,
        collegeId,
        collegeName: college?.name || "Partner College",
        fullName: cleanEmail.split("@")[0].replace(/[._]/g, " "),
        email: cleanEmail,
        branch: "Computer Science & AI",
        batch: "2025",
        targetRole: "Software Development Engineer (SDE-1)",
        interviewsCompleted: 0,
        averageScore: 0,
        readinessStatus: "Needs Practice",
        lastActive: "Enrolled",
        registeredAt: new Date().toISOString().split("T")[0],
        skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 }
      };
    }

    // 1. Check all college drives for evaluations of this student
    const drives = await this.getCollegeDrivesAsync(collegeId);
    const driveEvaluations: StudentDetailedAssessmentReport["driveEvaluations"] = [];

    for (const drive of drives) {
      const cand = drive.candidates?.find(c => c.studentEmail.toLowerCase() === cleanEmail);
      if (cand && (cand.status === "Completed" || cand.score !== undefined)) {
        const directTx = normalizeTranscriptEntries(cand.transcript);
        driveEvaluations.push({
          driveId: drive.id,
          driveTitle: drive.title,
          interviewType: drive.interviewType,
          completedAt: cand.completedAt || drive.createdAt,
          score: cand.score || 0,
          passingScore: drive.passingScore || 75,
          isPassed: cand.isPassed ?? ((cand.score || 0) >= (drive.passingScore || 75)),
          selectionVerdict: cand.selectionVerdict || ((cand.score || 0) >= (drive.passingScore || 75) ? "SELECTED" : "NOT_SELECTED"),
          feedback: cand.feedback || "Assessment completed.",
          answers: cand.answers || [],
          transcript: directTx.length > 0 ? directTx : buildTranscriptFromAnswers(cand.answers, cand.completedAt),
          videoUrl: cand.videoUrl,
          visionReport: cand.visionReport,
          detailedScores: cand.detailedScores,
          durationMinutes: cand.durationMinutes,
          antiCheatViolations: cand.antiCheatViolations,
          proctoring: cand.proctoring
        });
      }
    }

    driveEvaluations.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

    // 2. Query Supabase interview_sessions
    const interviewSessions: StudentDetailedAssessmentReport["interviewSessions"] = [];
    let dbSessionEval: any = null;

    try {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (prof?.id) {
        const { data: sessions } = await supabase
          .from('interview_sessions')
          .select('*')
          .eq('user_id', prof.id)
          .order('created_at', { ascending: false });

        if (sessions && sessions.length > 0) {
          sessions.forEach(sess => {
            const analysisVideoUrl =
              typeof sess.analysis_result === 'object' && sess.analysis_result !== null && !Array.isArray(sess.analysis_result)
                ? (sess.analysis_result as Record<string, any>).video_url
                : undefined;
            const resolvedVideoUrl =
              (typeof (sess as any).video_url === 'string' && (sess as any).video_url) ||
              (typeof analysisVideoUrl === 'string' && analysisVideoUrl) ||
              undefined;
            interviewSessions.push({
              id: sess.id,
              role: sess.role,
              interviewType: sess.interview_type,
              score: sess.overall_score || 0,
              createdAt: sess.created_at || new Date().toISOString(),
              feedback: sess.feedback_summary || "",
              transcript: normalizeTranscriptEntries(sess.transcript),
              videoUrl: resolvedVideoUrl
            });
          });
          dbSessionEval = sessions[0];
        }
      }
    } catch (e) { }

    // Backfill driveEvaluations missing full live transcripts from matching interview_sessions (including existing/past interviews)
    for (const ev of driveEvaluations) {
      const hasRichTranscript = Array.isArray(ev.transcript) && ev.transcript.some(t => !String(t.id || '').startsWith('qa-'));
      if (hasRichTranscript) continue;

      // Only this interview's own conversation: the same recording, else the closest one in time.
      const timeApart = (s: { createdAt: string }) => Math.abs(new Date(s.createdAt).getTime() - new Date(ev.completedAt).getTime());
      const withTranscript = interviewSessions.filter(s => s.transcript && s.transcript.length > 0);
      const matchingSess = withTranscript.find(s => ev.videoUrl && s.videoUrl === ev.videoUrl) ||
        withTranscript
          .filter(s => s.interviewType === 'college_assessment' && timeApart(s) < SAME_INTERVIEW_WINDOW_MS)
          .sort((a, b) => timeApart(a) - timeApart(b))[0];

      if (matchingSess?.transcript && matchingSess.transcript.length > 0) {
        ev.transcript = matchingSess.transcript;
      }
    }

    // Derive overall scores
    const primaryScore = driveEvaluations.length > 0
      ? driveEvaluations[0].score
      : (interviewSessions.length > 0 ? interviewSessions[0].score : (student.averageScore || 0));

    const totalInterviews = Math.max(
      student.interviewsCompleted,
      driveEvaluations.length + interviewSessions.length
    );

    const isReady = primaryScore >= 80;
    const isIntermediate = primaryScore >= 60 && primaryScore < 80;
    const readinessStatus = isReady ? "Placement Ready" : (isIntermediate ? "Intermediate" : "Needs Practice");

    // Only what was really measured in the latest interview. Anything missing is left out, never estimated.
    const latest = driveEvaluations[0];
    const measured = latest ? latest.detailedScores : {
      technicalAccuracy: dbSessionEval?.analysis_result?.metrics?.technical_accuracy,
      communication: dbSessionEval?.analysis_result?.metrics?.communication,
      problemSolving: dbSessionEval?.analysis_result?.metrics?.problem_solving,
    };
    const vision = latest?.visionReport;
    const detailedScores = {
      technicalAccuracy: measured?.technicalAccuracy,
      communication: measured?.communication,
      problemSolving: measured?.problemSolving,
      bodyLanguage: vision?.version === 2 ? vision.overallNonVerbalScore : undefined,
    };
    const sixQScore = latest ? undefined : dbSessionEval?.six_q_score || undefined;
    const feedbackSummary = (latest ? latest.feedback : dbSessionEval?.feedback_summary) || "";
    const asList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v) => typeof v === "string") : []);
    const strengths = asList(latest ? latest.detailedScores?.strengths : dbSessionEval?.whats_good);
    const weaknesses = asList(latest ? latest.detailedScores?.improvements : dbSessionEval?.whats_wrong);

    return {
      student,
      overallScore: primaryScore,
      readinessStatus,
      latestAssessmentDate: driveEvaluations[0]?.completedAt || interviewSessions[0]?.createdAt || student.lastActive,
      durationMinutes: latest ? latest.durationMinutes : (dbSessionEval?.total_duration_seconds ? Math.ceil(dbSessionEval.total_duration_seconds / 60) : undefined),
      targetRole: student.targetRole || "Software Development Engineer (SDE-1)",
      interviewsCompleted: totalInterviews,
      detailedScores,
      sixQScore,
      feedbackSummary,
      strengths,
      weaknesses,
      driveEvaluations,
      interviewSessions
    };
  },

  // Recover full AI <-> Candidate conversation transcript across saved drive results,
  // existing interview_sessions / interview_messages, video_interview_sessions, RPC fallback, and Q&A answers
  async getCandidateTranscriptAsync(params: {
    transcript?: any[];
    fallbackSessionTranscript?: any[];
    answers?: CandidateQuestionAnswer[];
    videoUrl?: string;
    studentEmail?: string;
    driveId?: string;
    completedAt?: string;
  }): Promise<{
    entries: InterviewTranscriptEntry[];
    source: "recorded_transcript" | "interview_session" | "qa_breakdown" | "none";
  }> {
    const direct = normalizeTranscriptEntries(params.transcript);
    if (direct.length > 0) {
      return { entries: direct, source: "recorded_transcript" };
    }

    const fallbackSess = normalizeTranscriptEntries(params.fallbackSessionTranscript);
    if (fallbackSess.length > 0) {
      return { entries: fallbackSess, source: "interview_session" };
    }

    const cleanVideo = (params.videoUrl || "").trim();
    const cleanEmail = (params.studentEmail || "").toLowerCase().trim();
    const completedMs = params.completedAt ? new Date(params.completedAt).getTime() : NaN;

    const pickTranscriptFromSessionRow = async (sess: any): Promise<InterviewTranscriptEntry[]> => {
      if (!sess) return [];
      const parsed = normalizeTranscriptEntries(sess.transcript);
      if (parsed.length > 0) return parsed;
      if (sess.id) {
        try {
          const { data: msgRows } = await supabase
            .from('interview_messages')
            .select('id, role, content, created_at')
            .eq('session_id', sess.id)
            .order('created_at', { ascending: true });
          const fromMsgs = normalizeTranscriptEntries(msgRows);
          if (fromMsgs.length > 0) return fromMsgs;
        } catch { }
      }
      return [];
    };

    try {
      // 0. Exact session ID match if videoUrl filename embeds .../interview-<uuid>.webm
      const sessionIdMatch = cleanVideo.match(/\/interview-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./i);
      if (sessionIdMatch?.[1]) {
        const { data: bySessionId } = await supabase
          .from('interview_sessions')
          .select('id, transcript, created_at, interview_type, analysis_result')
          .eq('id', sessionIdMatch[1])
          .limit(1);

        if (bySessionId && bySessionId.length > 0) {
          const entries = await pickTranscriptFromSessionRow(bySessionId[0]);
          if (entries.length > 0) {
            return { entries, source: "interview_session" };
          }
        }
      }

      // 1. Direct exact video_url match in interview_sessions (analysis_result JSON)
      if (cleanVideo) {
        const { data: jsonMatch } = await supabase
          .from('interview_sessions')
          .select('id, transcript, created_at, interview_type, analysis_result')
          .filter('analysis_result->>video_url', 'eq', cleanVideo)
          .order('created_at', { ascending: false })
          .limit(1);
        const byVideo = jsonMatch;

        if (byVideo && byVideo.length > 0) {
          const entries = await pickTranscriptFromSessionRow(byVideo[0]);
          if (entries.length > 0) {
            return { entries, source: "interview_session" };
          }
        }
      }

      // 2. Match via user UUID encoded inside video storage URL or profiles email lookup
      const uuidMatch = cleanVideo.match(/video-interviews\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//i);
      let targetUserId = uuidMatch?.[1] || null;

      if (!targetUserId && cleanEmail && cleanEmail.includes("@")) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('id')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (prof?.id) targetUserId = prof.id;
      }

      if (targetUserId) {
        const { data: userSessions } = await supabase
          .from('interview_sessions')
          .select('id, transcript, created_at, interview_type, analysis_result')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })
          .limit(20);

        if (userSessions && userSessions.length > 0) {
          // A session from another time is a different interview, so it is never shown as this one.
          const scored = userSessions.filter((s: any) =>
            (cleanVideo && s.analysis_result?.video_url === cleanVideo) ||
            Math.abs(new Date(s.created_at || 0).getTime() - completedMs) < SAME_INTERVIEW_WINDOW_MS
          ).sort((a: any, b: any) => {
            const aVid = a.analysis_result?.video_url;
            const bVid = b.analysis_result?.video_url;
            if (cleanVideo) {
              if (aVid === cleanVideo && bVid !== cleanVideo) return -1;
              if (bVid === cleanVideo && aVid !== cleanVideo) return 1;
            }
            const aCol = a.interview_type === 'college_assessment' ? 0 : 1;
            const bCol = b.interview_type === 'college_assessment' ? 0 : 1;
            if (aCol !== bCol) return aCol - bCol;
            if (!isNaN(completedMs)) {
              const aDiff = Math.abs(new Date(a.created_at || 0).getTime() - completedMs);
              const bDiff = Math.abs(new Date(b.created_at || 0).getTime() - completedMs);
              return aDiff - bDiff;
            }
            return 0;
          });

          for (const candidateSess of scored) {
            const entries = await pickTranscriptFromSessionRow(candidateSess);
            if (entries.length > 0) {
              return { entries, source: "interview_session" };
            }
          }
        }
      }

      // 3. The copy saved with this same drive
      if (cleanEmail && params.driveId) {
        const drive = _drivesCache?.drives.find(d => d.id === params.driveId);
        const cand = drive?.candidates?.find(c => emailKey(c.studentEmail) === cleanEmail);
        const tx = normalizeTranscriptEntries(cand?.transcript);
        if (tx.length > 0) return { entries: tx, source: "recorded_transcript" };
      }

      // 4. Optional video_interview_sessions match by video_url
      if (cleanVideo) {
        const { data: vidRows } = await supabase
          .from('video_interview_sessions')
          .select('question, transcript, created_at')
          .eq('video_url', cleanVideo)
          .order('created_at', { ascending: false })
          .limit(1);

        if (vidRows && vidRows.length > 0 && vidRows[0].transcript) {
          const entries: InterviewTranscriptEntry[] = [];
          if (vidRows[0].question) {
            entries.push({ id: "vid-q", role: "assistant", text: vidRows[0].question, timestamp: vidRows[0].created_at });
          }
          entries.push({ id: "vid-a", role: "user", text: String(vidRows[0].transcript), timestamp: vidRows[0].created_at });
          return { entries, source: "interview_session" };
        }
      }
    } catch (e) {
      console.warn("[CollegeService] Transcript recovery note:", e);
    }

    // 5. Structured Q&A fallback (CollegeAssessmentSession / historical Q&A drives)
    const fromAnswers = buildTranscriptFromAnswers(params.answers, params.completedAt);
    if (fromAnswers.length > 0) {
      return { entries: fromAnswers, source: "qa_breakdown" };
    }

    return { entries: [], source: "none" };
  }
};

export interface StudentDetailedAssessmentReport {
  student: CollegeStudent;
  overallScore: number;
  readinessStatus: "Placement Ready" | "Intermediate" | "Needs Practice";
  latestAssessmentDate?: string;
  durationMinutes?: number;
  targetRole: string;
  interviewsCompleted: number;
  /** Scores that were really measured in the latest interview. */
  detailedScores: {
    technicalAccuracy?: number;
    communication?: number;
    problemSolving?: number;
    bodyLanguage?: number;
  };
  sixQScore?: {
    iq: number;
    eq: number;
    cq: number;
    aq: number;
    sq: number;
    mq: number;
  };
  feedbackSummary: string;
  strengths: string[];
  weaknesses: string[];
  driveEvaluations: {
    driveId: string;
    driveTitle: string;
    interviewType: string;
    completedAt: string;
    score: number;
    passingScore: number;
    isPassed: boolean;
    selectionVerdict: string;
    feedback: string;
    answers?: CandidateQuestionAnswer[];
    transcript?: InterviewTranscriptEntry[];
    videoUrl?: string;
    visionReport?: FinalVisionReport;
    detailedScores?: ScheduledDriveCandidate["detailedScores"];
    durationMinutes?: number;
    antiCheatViolations?: number;
    proctoring?: ProctoringReport;
  }[];
  interviewSessions: {
    id: string;
    role: string;
    interviewType: string;
    score: number;
    createdAt: string;
    feedback: string;
    transcript?: InterviewTranscriptEntry[];
    videoUrl?: string;
  }[];
}
