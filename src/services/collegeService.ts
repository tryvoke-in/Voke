import { supabase } from "@/integrations/supabase/client";
import type { FinalVisionReport } from "@/types/vision";

export interface College {
  id: string;
  name: string;
  shortName: string;
  slug: string;
  domains: string[]; // e.g. ["nst.rishihood.edu.in", "rishihood.edu.in", "nst.edu.in"]
  adminEmail: string;
  adminName: string;
  adminPasswordHash?: string;
  logoUrl?: string;
  tier: string;
  contractPeriod: string;
  totalStudentSlots: number;
  location: string;
  establishedYear?: number;
  contactPhone?: string;
}

export async function hashCollegePassword(password: string, salt: string = "voke_institution_salt_2025"): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`${salt}:${password}`);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // Safe fallback for environments without crypto.subtle
  let hash = 0;
  const str = `${salt}:${password}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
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
  };
  answers?: CandidateQuestionAnswer[];
  transcript?: InterviewTranscriptEntry[];
  visionReport?: FinalVisionReport;
  antiCheatViolations?: number;
  videoUrl?: string;
}

const WAITLIST_PAGE_SIZE = 200;

let _cachedAllMergedDrives: { drives: CollegeScheduledDrive[]; ts: number } | null = null;
let _inFlightMergedDrivesPromise: Promise<CollegeScheduledDrive[]> | null = null;

function invalidateMergedDrivesCache(): void {
  _cachedAllMergedDrives = null;
  _inFlightMergedDrivesPromise = null;
}

function isInternalSyntheticEmail(email?: string): boolean {
  if (!email) return true;
  const lower = email.toLowerCase().trim();
  return (
    !lower.includes("@") ||
    lower.includes("@candidate.voke.internal") ||
    lower.includes("@drives.voke.internal") ||
    lower.includes("@voke.internal") ||
    lower.includes("#removed#")
  );
}

async function fetchAllWaitlistRows(
  status?: string,
  excludeStatuses?: string[]
): Promise<any[]> {
  const rows: any[] = [];
  let from = 0;
  while (true) {
    let data: any[] | null = null;
    let lastError: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      let query = supabase
        .from('waitlist')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + WAITLIST_PAGE_SIZE - 1);
      if (status) {
        query = query.eq('status', status);
      } else if (excludeStatuses && excludeStatuses.length > 0) {
        query = query.not('status', 'in', `(${excludeStatuses.map(s => `"${s}"`).join(',')})`);
      }
      const res = await query;
      if (!res.error) {
        data = res.data;
        lastError = null;
        break;
      }
      lastError = res.error;
      await new Promise(r => setTimeout(r, 300));
    }
    if (lastError || !data || data.length === 0) break;
    rows.push(...data);
    if (data.length < WAITLIST_PAGE_SIZE) break;
    from += WAITLIST_PAGE_SIZE;
  }
  return rows;
}

async function fetchAllProfileRows(): Promise<any[]> {
  const rows: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .range(from, from + WAITLIST_PAGE_SIZE - 1);
    if (error || !data || data.length === 0) break;
    rows.push(...data);
    if (data.length < WAITLIST_PAGE_SIZE) break;
    from += WAITLIST_PAGE_SIZE;
  }
  return rows;
}

async function upsertWaitlistRowWithRetry(
  payload: {
    email: string;
    college_name: string;
    phone_number: string;
    status: string;
  },
  attempts = 3
): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const { error: upsertErr } = await supabase
        .from('waitlist')
        .upsert(payload, { onConflict: 'email' });
      if (!upsertErr) return true;

      const { error: updateErr } = await supabase
        .from('waitlist')
        .update({
          college_name: payload.college_name,
          phone_number: payload.phone_number,
          status: payload.status
        })
        .eq('email', payload.email);
      if (!updateErr) return true;

      console.warn(`[CollegeService] Waitlist sync attempt ${attempt + 1} failed:`, upsertErr.message, updateErr.message);
    } catch (err) {
      console.warn(`[CollegeService] Waitlist sync exception (attempt ${attempt + 1}):`, err);
    }

    if (attempt < attempts - 1) {
      await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  return false;
}

function compactCandidateForDriveRecord(cand: ScheduledDriveCandidate): ScheduledDriveCandidate {
  const { transcript: _tx, visionReport: _vr, ...summary } = cand;
  return summary;
}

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

function safeCacheDrivesToLocalStorage(storageKey: string, drives: CollegeScheduledDrive[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(drives));
  } catch {
    // Fallback if QuotaExceededError: strip heavy transcripts in localStorage cache only
    try {
      const compactDrives = drives.map(d => ({
        ...d,
        candidates: (d.candidates || []).map(compactCandidateForDriveRecord)
      }));
      localStorage.setItem(storageKey, JSON.stringify(compactDrives));
    } catch {
      // Ignore if storage completely blocked/full (Supabase remains source of truth)
    }
  }
}

export interface CollegeScheduledDrive {
  id: string;
  collegeId: string;
  collegeName: string;
  title: string;
  targetRole: string;
  interviewType: "technical_ai" | "video_interview" | "dsa_coding" | "system_design" | "behavioral_hr" | "campus_ambassador" | "role_hiring";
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

// Default fallback verified university details
export const DEFAULT_CLEAN_COLLEGE: College = {
  id: "college-nst",
  name: "Newton School of Technology",
  shortName: "NST",
  slug: "newton-school-of-technology",
  domains: ["nst.rishihood.edu.in", "rishihood.edu.in"],
  adminEmail: "placement@nst.rishihood.edu.in",
  adminName: "Training & Placement Cell",
  tier: "Enterprise Campus Partner",
  contractPeriod: "2025 - 2026 Academic Year",
  totalStudentSlots: 1000,
  location: "Delhi NCR, India",
  establishedYear: 2022,
  contactPhone: "+91 98000 00000"
};

export const isBannedOrInappropriate = (input: any): boolean => {
  if (!input) return false;
  const str = typeof input === "string" ? input : JSON.stringify(input);
  const lower = str.toLowerCase();
  const bannedKeywords = [
    "srijal",
    "srivastav",
    "srivastava",
    "anurang",
    "papa",
    "akps"
  ];
  return bannedKeywords.some(kw => lower.includes(kw));
};

export function sanitizeAndRenameCollege(college: College): College;
export function sanitizeAndRenameCollege(college: null | undefined): null;
export function sanitizeAndRenameCollege(college: College | null | undefined): College | null;
export function sanitizeAndRenameCollege(college: College | null | undefined): College | null {
  if (!college) return null;
  const str = JSON.stringify(college).toLowerCase();
  if (
    str.includes("papa") ||
    str.includes("srijal") ||
    str.includes("srivastav") ||
    str.includes("anurang") ||
    str.includes("akps") ||
    college.name?.toLowerCase().includes("papa") ||
    college.name?.toLowerCase().includes("anurang") ||
    college.shortName === "AKPS" ||
    college.adminEmail?.toLowerCase().includes("srijal") ||
    college.adminName?.toLowerCase().includes("srijal")
  ) {
    return { ...DEFAULT_CLEAN_COLLEGE };
  }

  // Strip public email providers from the domains array so students with generic emails aren't automatically domain-mapped
  if (college.domains && Array.isArray(college.domains)) {
    const publicEmailProviders = [
      "gmail.com", "yahoo.com", "hotmail.com", "outlook.com",
      "icloud.com", "aol.com", "zoho.com", "protonmail.com", "proton.me"
    ];
    college.domains = college.domains.filter(d => !publicEmailProviders.includes(d.toLowerCase().trim().replace(/^@/, "")));
  }

  return college;
}

// Known legacy dummy IDs to prune so only real registered colleges remain
const HARDCODED_COLLEGE_IDS = new Set([
  "college-dtu", "college-iitd", "college-vit"
]);

const DUMMY_DEFAULT_EMAILS = new Set([
  "tnp@dtu.ac.in", "tnp@iitd.ac.in", "placement@vit.ac.in"
]);

// Default Partner Colleges configuration (empty by default so only real registered colleges appear)
export const DEFAULT_COLLEGES: College[] = [DEFAULT_CLEAN_COLLEGE];

const STORAGE_KEYS = {
  COLLEGES: "voke_partner_colleges",
  COLLEGE_SESSION: "voke_college_session",
  COLLEGE_DRIVES: "voke_college_drives",
  REGISTERED_STUDENTS: "voke_college_registered_students",
  REMOVED_STUDENTS: "voke_college_removed_students"
};

// Self-healing: Purge and immediately rename any inappropriate or banned entries in browser storage
export const purgeBannedStorage = () => {
  try {
    if (typeof localStorage === "undefined" || !localStorage.getItem) return;

    // 1. Clean session if present - DO NOT create a session if none exists
    const sessionStr = localStorage.getItem(STORAGE_KEYS.COLLEGE_SESSION);
    if (sessionStr) {
      const lower = sessionStr.toLowerCase();
      if (lower.includes("papa") || lower.includes("srijal") || lower.includes("srivastav") || lower.includes("anurang") || lower.includes("akps")) {
        localStorage.removeItem(STORAGE_KEYS.COLLEGE_SESSION);
      }
    }

    // 2. Clean partner colleges
    const collegesStr = localStorage.getItem(STORAGE_KEYS.COLLEGES);
    if (collegesStr) {
      try {
        const list: College[] = JSON.parse(collegesStr);
        const cleaned = list
          .map(c => sanitizeAndRenameCollege(c))
          .filter((c): c is College => Boolean(c) && !HARDCODED_COLLEGE_IDS.has(c.id) && !DUMMY_DEFAULT_EMAILS.has(c.adminEmail));
        if (cleaned.length === 0) {
          cleaned.push(DEFAULT_CLEAN_COLLEGE);
        }
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(cleaned));
      } catch {}
    } else {
      localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify([DEFAULT_CLEAN_COLLEGE]));
    }

    // 3. Clean drives
    const drivesStr = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
    if (drivesStr) {
      try {
        const drives: any[] = JSON.parse(drivesStr);
        const cleaned = drives.filter(d => !isBannedOrInappropriate(d));
        localStorage.setItem(STORAGE_KEYS.COLLEGE_DRIVES, JSON.stringify(cleaned));
      } catch {}
    }

    // 4. Clean registered students
    const studentsStr = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
    if (studentsStr) {
      try {
        const students: any[] = JSON.parse(studentsStr);
        const cleaned = students.filter(s => !isBannedOrInappropriate(s));
        localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(cleaned));
      } catch {}
    }
  } catch (e) {
    console.warn("Storage auto-clean warning:", e);
  }
};

// Auto-run cleanup immediately
if (typeof window !== "undefined") {
  purgeBannedStorage();
}

// Realtime Channel name
const COLLEGE_ROSTER_CHANNEL = "voke_college_realtime_roster";

let sharedRosterChannel: any = null;

export const getCollegeRealtimeChannel = () => {
  if (!sharedRosterChannel) {
    sharedRosterChannel = supabase.channel(COLLEGE_ROSTER_CHANNEL, {
      config: { broadcast: { ack: true, self: true } }
    });
    sharedRosterChannel.subscribe((status: string) => {
      console.log("[CollegeRealtime] Channel status:", status);
    });
  }
  return sharedRosterChannel;
};

let _inMemoryColleges: College[] = [DEFAULT_CLEAN_COLLEGE];

// Fetch college registrations from Supabase and merge into localStorage
let _collegesLoadedFromDb = false;
async function ensureCollegesFromDb(forceRefresh = false): Promise<void> {
  purgeBannedStorage();
  if (_collegesLoadedFromDb && !forceRefresh) return;
  _collegesLoadedFromDb = true;
  try {
    const { data: dbColleges } = await supabase
      .from('waitlist')
      .select('*')
      .eq('status', 'college_registration');

    if (dbColleges && dbColleges.length > 0) {
      const stored = typeof localStorage !== "undefined" && localStorage.getItem
        ? localStorage.getItem(STORAGE_KEYS.COLLEGES)
        : null;
      let existing: College[] = stored ? JSON.parse(stored) : [DEFAULT_CLEAN_COLLEGE];
      // Clean legacy dummy colleges & banned entries
      existing = existing.map(c => sanitizeAndRenameCollege(c)).filter(c => 
        !HARDCODED_COLLEGE_IDS.has(c.id) && 
        !DUMMY_DEFAULT_EMAILS.has(c.adminEmail)
      );

      for (const row of dbColleges) {
        if (row.phone_number) {
          try {
            const college: College = JSON.parse(row.phone_number);
            if (
              college &&
              (college.id || college.adminEmail) &&
              !isBannedOrInappropriate(college) &&
              !HARDCODED_COLLEGE_IDS.has(college.id) &&
              !DUMMY_DEFAULT_EMAILS.has(college.adminEmail)
            ) {
              const sanitized = sanitizeAndRenameCollege(college);
              const existingIdx = existing.findIndex(c =>
                c.id === sanitized.id ||
                (c.adminEmail && sanitized.adminEmail && c.adminEmail.toLowerCase() === sanitized.adminEmail.toLowerCase())
              );
              if (existingIdx >= 0) {
                existing[existingIdx] = { ...existing[existingIdx], ...sanitized };
              } else {
                existing.push(sanitized);
              }
            }
          } catch (pe) { }
        }
      }
      existing = existing.map(c => sanitizeAndRenameCollege(c));
      _inMemoryColleges = existing;
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(existing));
      }
    }
  } catch (e) {
    console.warn("Failed to load colleges from Supabase:", e);
  }
}

export const collegeService = {
  // Retrieve all colleges (only real registered colleges)
  getColleges(): College[] {
    try {
      let storedList: College[] = [];
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.COLLEGES);
        if (stored) {
          const raw: College[] = JSON.parse(stored);
          storedList = raw.filter(c => !HARDCODED_COLLEGE_IDS.has(c.id) && !DUMMY_DEFAULT_EMAILS.has(c.adminEmail));
          if (raw.length !== storedList.length && localStorage.setItem) {
            localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(storedList));
          }
        }
      }

      const combined = [...storedList];
      for (const mem of _inMemoryColleges) {
        if (HARDCODED_COLLEGE_IDS.has(mem.id) || DUMMY_DEFAULT_EMAILS.has(mem.adminEmail)) continue;
        const idx = combined.findIndex(c => c.id === mem.id || c.adminEmail.toLowerCase() === mem.adminEmail.toLowerCase());
        if (idx >= 0) {
          combined[idx] = { ...combined[idx], ...mem };
        } else {
          combined.push(mem);
        }
      }

      return combined.filter(c => !HARDCODED_COLLEGE_IDS.has(c.id) && !DUMMY_DEFAULT_EMAILS.has(c.adminEmail));
    } catch (e) {
      console.warn("Failed to load colleges from localStorage", e);
    }
    return [];
  },

  // Async version that also loads from Supabase first
  async getCollegesAsync(): Promise<College[]> {
    await ensureCollegesFromDb();
    return this.getColleges();
  },

  getCollegeById(id: string): College | undefined {
    const colleges = this.getColleges();
    let found = colleges.find(c => c.id === id || c.slug === id);
    if (!found && id.startsWith("college-")) {
      const cleanId = id.replace("college-", "").toLowerCase();
      found = colleges.find(c => c.slug.includes(cleanId) || cleanId.includes(c.slug));
    }
    return found;
  },

  getCollegeByDomain(domain: string): College | undefined {
    if (!domain) return undefined;
    const cleanDomain = domain.toLowerCase().trim().replace(/^@/, "");

    // Generic public email domains must never match a partner college
    const publicEmailProviders = [
      "gmail.com", "yahoo.com", "hotmail.com", "outlook.com",
      "icloud.com", "aol.com", "zoho.com", "protonmail.com", "proton.me",
      "yandex.com", "mail.com", "gmx.com", "rediffmail.com"
    ];
    if (publicEmailProviders.includes(cleanDomain)) {
      return undefined;
    }

    const colleges = this.getColleges();
    return colleges.find(c =>
      c.domains.some(d => {
        const cd = d.toLowerCase().trim().replace(/^@/, "");
        return cleanDomain === cd || cleanDomain.endsWith("." + cd);
      })
    );
  },

  getCollegeByEmail(email: string): College | undefined {
    if (!email || !email.includes("@")) return undefined;
    const cleanEmail = email.toLowerCase().trim();

    // 1. Check if student was explicitly registered or manually enrolled in a partner college roster
    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
        if (stored) {
          const allRegistered: CollegeStudent[] = JSON.parse(stored);
          const matchedStudent = allRegistered.find(s => s.email && s.email.toLowerCase().trim() === cleanEmail);
          if (matchedStudent && matchedStudent.collegeId) {
            const college = this.getCollegeById(matchedStudent.collegeId);
            if (college) return college;
          }
        }
      }
    } catch { }

    const domain = cleanEmail.split("@")[1]?.toLowerCase().trim();
    if (!domain) return undefined;

    const publicEmailProviders = [
      "gmail.com", "yahoo.com", "hotmail.com", "outlook.com",
      "icloud.com", "aol.com", "zoho.com", "protonmail.com", "proton.me",
      "yandex.com", "mail.com", "gmx.com", "rediffmail.com"
    ];
    if (publicEmailProviders.includes(domain)) {
      return undefined;
    }

    return this.getCollegeByDomain(domain);
  },

  isEmailMatchingCollege(email: string, college: College): boolean {
    if (!email || !email.includes("@") || !college) return false;
    const cleanEmail = email.toLowerCase().trim();

    // 1. Check if directly enrolled to this specific college
    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
        if (stored) {
          const allRegistered: CollegeStudent[] = JSON.parse(stored);
          const isManual = allRegistered.some(s =>
            s.email && s.email.toLowerCase().trim() === cleanEmail &&
            (s.collegeId === college.id || (s.collegeName && s.collegeName.toLowerCase() === college.name.toLowerCase()))
          );
          if (isManual) return true;
        }
      }
    } catch { }

    // 2. Check if student domain matches college domains (if college has domains configured)
    if (!college.domains || college.domains.length === 0) return false;
    const domain = cleanEmail.split("@")[1]?.toLowerCase().trim();
    if (!domain) return false;

    const publicEmailProviders = [
      "gmail.com", "yahoo.com", "hotmail.com", "outlook.com",
      "icloud.com", "aol.com", "zoho.com", "protonmail.com", "proton.me",
      "yandex.com", "mail.com", "gmx.com", "rediffmail.com"
    ];
    if (publicEmailProviders.includes(domain)) {
      return false;
    }

    return college.domains.some(d => {
      const cd = d.toLowerCase().trim().replace(/^@/, "");
      return domain === cd || domain.endsWith("." + cd);
    });
  },

  // Authenticate College Admin (Async with secure password validation)
  async authenticateCollegeAdminAsync(email: string, password?: string): Promise<{ success: boolean; college?: College; error?: string }> {
    if (!email || !email.trim()) {
      return { success: false, error: "Please enter your administrator email address." };
    }

    // Always fetch fresh colleges on login attempt
    await ensureCollegesFromDb(true);
    const cleanInput = email.toLowerCase().trim();
    let colleges = this.getColleges();

    const findCollege = (list: College[]) => {
      // 1. Match by administrator email
      let matched = list.find(c => c.adminEmail && c.adminEmail.toLowerCase().trim() === cleanInput);

      // 2. Match by administrator name
      if (!matched) {
        matched = list.find(c => c.adminName && c.adminName.toLowerCase().trim() === cleanInput);
      }

      // 3. Match by college slug, ID, shortName, or name
      if (!matched) {
        matched = list.find(c =>
          c.id.toLowerCase() === cleanInput ||
          c.slug.toLowerCase() === cleanInput ||
          c.shortName?.toLowerCase() === cleanInput ||
          c.name.toLowerCase() === cleanInput
        );
      }

      // 4. Match by email domain if college has domains configured
      if (!matched && cleanInput.includes("@")) {
        const emailDomain = cleanInput.split("@")[1];
        if (emailDomain) {
          matched = list.find(c =>
            c.domains && c.domains.length > 0 && c.domains.some(d => emailDomain.toLowerCase() === d.toLowerCase() || emailDomain.toLowerCase().endsWith("." + d.toLowerCase()))
          );
        }
      }

      return matched;
    };

    let matchedCollege = findCollege(colleges);

    if (!matchedCollege) {
      return {
        success: false,
        error: "College admin credentials not recognized. Check your email or register your college partnership."
      };
    }

    // Verify Password if the college was registered with a password hash
    if (matchedCollege.adminPasswordHash) {
      if (!password || !password.trim()) {
        return {
          success: false,
          error: "Please enter your administrator password to sign in."
        };
      }

      const trimmedPass = password.trim();
      const inputHashSalted = await hashCollegePassword(trimmedPass);
      const inputHashRaw = await hashCollegePassword(trimmedPass, "");

      const isPasswordCorrect =
        inputHashSalted === matchedCollege.adminPasswordHash ||
        inputHashRaw === matchedCollege.adminPasswordHash ||
        trimmedPass === matchedCollege.adminPasswordHash ||
        trimmedPass.toLowerCase() === matchedCollege.adminPasswordHash.toLowerCase();

      if (!isPasswordCorrect) {
        return {
          success: false,
          error: "Incorrect administrator password. Please check your credentials."
        };
      }
    }

    // Create sanitized session object (never expose password hash in session storage)
    const sanitizedCollege: College = { ...matchedCollege };
    delete sanitizedCollege.adminPasswordHash;

    this.setCollegeSession(sanitizedCollege);
    return { success: true, college: sanitizedCollege };
  },

  // Synchronous version for backwards compatibility
  authenticateCollegeAdmin(email: string, password?: string): { success: boolean; college?: College; error?: string } {
    const cleanInput = (email || "").toLowerCase().trim();
    const colleges = this.getColleges();

    let matchedCollege = colleges.find(c => c.adminEmail.toLowerCase() === cleanInput);

    if (!matchedCollege && cleanInput.includes("@")) {
      const emailDomain = cleanInput.split("@")[1];
      if (emailDomain) {
        matchedCollege = colleges.find(c =>
          c.domains && c.domains.length > 0 && c.domains.some(d => emailDomain.toLowerCase() === d.toLowerCase() || emailDomain.toLowerCase().endsWith("." + d.toLowerCase()))
        );
      }
    }

    if (!matchedCollege) {
      matchedCollege = colleges.find(c =>
        c.id.toLowerCase() === cleanInput ||
        c.slug.toLowerCase() === cleanInput ||
        c.shortName?.toLowerCase() === cleanInput ||
        c.name.toLowerCase() === cleanInput ||
        c.adminName?.toLowerCase() === cleanInput
      );
    }

    if (matchedCollege) {
      const sanitizedCollege: College = { ...matchedCollege };
      delete sanitizedCollege.adminPasswordHash;
      this.setCollegeSession(sanitizedCollege);
      return { success: true, college: sanitizedCollege };
    }

    return {
      success: false,
      error: "College admin credentials not recognized. Try signing in with your registered admin email or click Quick Demo Sign In."
    };
  },

  // Session management
  getCollegeSession(): College | null {
    try {
      if (typeof window !== "undefined" && typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_SESSION);
        if (stored) {
          const session: College = JSON.parse(stored);
          if (!session || !session.id) return null;
          const sanitized = sanitizeAndRenameCollege(session);
          if (sanitized && JSON.stringify(sanitized) !== stored) {
            localStorage.setItem(STORAGE_KEYS.COLLEGE_SESSION, JSON.stringify(sanitized));
          }
          return sanitized;
        }
      }
    } catch (e) {
      console.warn("Failed to parse college session", e);
    }
    return null;
  },

  setCollegeSession(college: College | null): void {
    try {
      if (!college) {
        this.clearCollegeSession();
        return;
      }
      const sanitized = sanitizeAndRenameCollege(college);
      if (!sanitized) {
        this.clearCollegeSession();
        return;
      }
      delete sanitized.adminPasswordHash;
      if (typeof window !== "undefined" && typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGE_SESSION, JSON.stringify(sanitized));
      }
    } catch (e) {
      console.warn("Failed to save college session", e);
    }
  },

  clearCollegeSession(): void {
    try {
      if (typeof window !== "undefined") {
        if (typeof localStorage !== "undefined" && localStorage.removeItem) {
          localStorage.removeItem(STORAGE_KEYS.COLLEGE_SESSION);
          localStorage.removeItem("voke_college_session");
        }
        if (typeof sessionStorage !== "undefined" && sessionStorage.removeItem) {
          sessionStorage.removeItem(STORAGE_KEYS.COLLEGE_SESSION);
          sessionStorage.removeItem("voke_college_session");
        }
      }
    } catch (e) {
      console.warn("Failed to clear college session", e);
    }
  },

  // Register a new partner college (Async with secure password hashing)
  async registerCollegeAsync(collegeData: Partial<College> & { password?: string }): Promise<College> {
    await ensureCollegesFromDb();
    const existingColleges = this.getColleges();
    const cleanName = (collegeData.name || "Partner University").trim();
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 20);

    const domains = (collegeData.domains && collegeData.domains.length > 0)
      ? collegeData.domains.map(d => d.trim().replace(/^@/, "").toLowerCase()).filter(Boolean)
      : [];

    const adminEmail = (collegeData.adminEmail || (domains.length > 0 ? `admin@${domains[0]}` : `admin@${slug || 'college'}.edu`)).toLowerCase().trim();

    let adminPasswordHash: string | undefined = undefined;
    if (collegeData.password && collegeData.password.trim()) {
      adminPasswordHash = await hashCollegePassword(collegeData.password.trim());
    }

    const newCollege: College = {
      id: `college-${Date.now()}`,
      name: cleanName,
      shortName: collegeData.shortName?.trim() || cleanName.slice(0, 4).toUpperCase(),
      slug,
      domains,
      adminEmail,
      adminName: collegeData.adminName?.trim() || "Placement Coordinator",
      adminPasswordHash,
      tier: "Enterprise Campus Partner",
      contractPeriod: "2025 - 2026 Academic Year",
      totalStudentSlots: collegeData.totalStudentSlots || 500,
      location: collegeData.location?.trim() || "India",
      establishedYear: collegeData.establishedYear || new Date().getFullYear(),
      contactPhone: collegeData.contactPhone || "+91 98000 00000"
    };

    const updated = [
      ...existingColleges.filter(c => c.id !== newCollege.id && c.adminEmail.toLowerCase() !== adminEmail),
      newCollege
    ];
    _inMemoryColleges = updated;

    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(updated));
      }
    } catch (e) {
      console.warn("Failed to persist new college", e);
    }

    // Persist to Supabase for cross-device college discovery
    try {
      await supabase.from('waitlist').upsert({
        email: newCollege.adminEmail,
        college_name: newCollege.name,
        phone_number: JSON.stringify(newCollege),
        status: 'college_registration'
      }, { onConflict: 'email' });
    } catch (dbe) {
      console.warn("College registration DB sync:", dbe);
    }

    const sanitizedCollege = { ...newCollege };
    delete sanitizedCollege.adminPasswordHash;
    this.setCollegeSession(sanitizedCollege);

    return sanitizedCollege;
  },

  // Register a new partner college (Sync wrapper)
  registerCollege(collegeData: Partial<College> & { password?: string }): College {
    const existingColleges = this.getColleges();
    const cleanName = (collegeData.name || "Partner University").trim();
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 20);

    const domains = (collegeData.domains && collegeData.domains.length > 0)
      ? collegeData.domains.map(d => d.trim().replace(/^@/, "").toLowerCase()).filter(Boolean)
      : [];

    const adminEmail = (collegeData.adminEmail || (domains.length > 0 ? `admin@${domains[0]}` : `admin@${slug || 'college'}.edu`)).toLowerCase().trim();

    const newCollege: College = {
      id: `college-${Date.now()}`,
      name: cleanName,
      shortName: collegeData.shortName?.trim() || cleanName.slice(0, 4).toUpperCase(),
      slug,
      domains,
      adminEmail,
      adminName: collegeData.adminName?.trim() || "Placement Coordinator",
      adminPasswordHash: collegeData.adminPasswordHash,
      tier: "Enterprise Campus Partner",
      contractPeriod: "2025 - 2026 Academic Year",
      totalStudentSlots: collegeData.totalStudentSlots || 500,
      location: collegeData.location?.trim() || "India",
      establishedYear: collegeData.establishedYear || new Date().getFullYear(),
      contactPhone: collegeData.contactPhone || "+91 98000 00000"
    };

    const updated = [
      ...existingColleges.filter(c => c.id !== newCollege.id && c.adminEmail.toLowerCase() !== adminEmail),
      newCollege
    ];
    _inMemoryColleges = updated;

    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(updated));
      }
    } catch (e) {
      console.warn("Failed to persist new college", e);
    }

    // Persist to Supabase for cross-device college discovery
    try {
      supabase.from('waitlist').upsert({
        email: newCollege.adminEmail,
        college_name: newCollege.name,
        phone_number: JSON.stringify(newCollege),
        status: 'college_registration'
      }, { onConflict: 'email' }).then(({ error }) => { if (error) console.warn('College reg upsert error:', error); }, e => console.warn('College reg upsert failed:', e));
    } catch (dbe) { }

    const sanitizedCollege = { ...newCollege };
    delete sanitizedCollege.adminPasswordHash;
    this.setCollegeSession(sanitizedCollege);

    return sanitizedCollege;
  },

  async updateCollegeAsync(collegeId: string, updates: Partial<College>): Promise<College | null> {
    if (isBannedOrInappropriate(updates)) {
      throw new Error("Invalid institutional update details.");
    }
    await ensureCollegesFromDb();
    const existingColleges = this.getColleges();
    const index = existingColleges.findIndex(c => c.id === collegeId);

    if (index === -1) return null;

    const updatedCollege = { ...existingColleges[index], ...updates };
    const updatedList = [
      ...existingColleges.slice(0, index),
      updatedCollege,
      ...existingColleges.slice(index + 1)
    ];

    _inMemoryColleges = updatedList;
    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(updatedList));

        // Also update the session if this is the active college
        const sessionStr = localStorage.getItem(STORAGE_KEYS.COLLEGE_SESSION);
        if (sessionStr) {
          const session = JSON.parse(sessionStr);
          if (session.id === collegeId) {
            localStorage.setItem(STORAGE_KEYS.COLLEGE_SESSION, JSON.stringify(updatedCollege));
          }
        }
      }
    } catch (e) {
      console.warn("Failed to update college in local storage", e);
    }

    return updatedCollege;
  },

  // Delete / Deregister a partner college
  async deleteCollegeAsync(collegeId: string): Promise<boolean> {
    try {
      await ensureCollegesFromDb();
      const colleges = this.getColleges();
      const targetCollege = colleges.find(c => c.id === collegeId || c.slug === collegeId);

      const updated = colleges.filter(c => c.id !== collegeId && c.slug !== collegeId);
      _inMemoryColleges = updated;

      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(updated));
      }

      // If active session belongs to this college, clear it
      const currentSession = this.getCollegeSession();
      if (currentSession && (currentSession.id === collegeId || currentSession.slug === collegeId)) {
        this.clearCollegeSession();
      }

      // Remove from Supabase waitlist table if it exists
      if (targetCollege && targetCollege.adminEmail) {
        try {
          await supabase
            .from('waitlist')
            .delete()
            .eq('status', 'college_registration')
            .eq('email', targetCollege.adminEmail);
        } catch (dbe) {
          console.warn("Supabase college deletion warning:", dbe);
        }
      }

      return true;
    } catch (e) {
      console.warn("Failed to delete college:", e);
      return false;
    }
  },

  deleteCollege(collegeId: string): boolean {
    try {
      const colleges = this.getColleges();
      const targetCollege = colleges.find(c => c.id === collegeId || c.slug === collegeId);
      const updated = colleges.filter(c => c.id !== collegeId && c.slug !== collegeId);
      _inMemoryColleges = updated;

      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.COLLEGES, JSON.stringify(updated));
      }

      const currentSession = this.getCollegeSession();
      if (currentSession && (currentSession.id === collegeId || currentSession.slug === collegeId)) {
        this.clearCollegeSession();
      }

      if (targetCollege && targetCollege.adminEmail) {
        supabase
          .from('waitlist')
          .delete()
          .eq('status', 'college_registration')
          .eq('email', targetCollege.adminEmail)
          .then(() => { }, () => { });
      }
      return true;
    } catch (e) {
      console.warn("Failed to delete college:", e);
      return false;
    }
  },

  // Record a real student registration or login event dynamically
  recordStudentRegistration(studentInfo: {
    email: string;
    fullName?: string;
    targetRole?: string;
    branch?: string;
    batch?: string;
    interviewsCompleted?: number;
    averageScore?: number;
    enrollmentType?: "manual" | "domain_mapped";
  }): CollegeStudent | null {
    if (!studentInfo.email || !studentInfo.email.includes("@")) return null;

    const cleanEmail = studentInfo.email.toLowerCase().trim();
    const college = this.getCollegeByEmail(cleanEmail);
    if (!college) {
      return null;
    }

    const collegeName = college.name;
    const collegeId = college.id;

    // Check if student already exists in storage to preserve existing attributes
    let existingStudent: CollegeStudent | undefined;
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
      if (stored) {
        const parsed: CollegeStudent[] = JSON.parse(stored);
        existingStudent = parsed.find(s => s.email && s.email.toLowerCase().trim() === cleanEmail);
      }
    } catch { }

    const newStudent: CollegeStudent = {
      id: existingStudent?.id || `std-${cleanEmail.replace(/[^a-z0-9]/g, "-")}`,
      collegeId: existingStudent?.collegeId || collegeId,
      collegeName: existingStudent?.collegeName || collegeName,
      fullName: studentInfo.fullName || existingStudent?.fullName || cleanEmail.split("@")[0].replace(/[._]/g, " "),
      email: cleanEmail,
      branch: studentInfo.branch || existingStudent?.branch || "Computer Science & AI",
      batch: studentInfo.batch || existingStudent?.batch || "2025",
      targetRole: studentInfo.targetRole || existingStudent?.targetRole || "Software Development Engineer (SDE-1)",
      interviewsCompleted: studentInfo.interviewsCompleted !== undefined
        ? Math.max(studentInfo.interviewsCompleted, existingStudent?.interviewsCompleted || 0)
        : (existingStudent?.interviewsCompleted || 0),
      averageScore: studentInfo.averageScore !== undefined
        ? studentInfo.averageScore
        : (existingStudent?.averageScore || 0),
      readinessStatus: (studentInfo.averageScore || existingStudent?.averageScore || 0) >= 80
        ? "Placement Ready"
        : (studentInfo.averageScore || existingStudent?.averageScore || 0) >= 60
          ? "Intermediate"
          : "Needs Practice",
      lastActive: "Active today",
      registeredAt: existingStudent?.registeredAt || new Date().toISOString().split("T")[0],
      codingRating: existingStudent?.codingRating || 1600,
      skills: existingStudent?.skills || { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
      enrollmentType: existingStudent?.enrollmentType || studentInfo.enrollmentType || (existingStudent?.collegeId ? "manual" : "domain_mapped")
    };

    try {
      const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
      const existing: CollegeStudent[] = stored ? JSON.parse(stored) : [];
      const filtered = existing.filter(s => s.email.toLowerCase() !== cleanEmail && (s.collegeId || this.getCollegeByEmail(s.email)));
      const updated = [newStudent, ...filtered];
      localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(updated));

      // Persist across devices/browsers via waitlist table
      ensureCollegesFromDb().then(() => {
        const resolvedCollege = this.getCollegeByEmail(cleanEmail);
        const finalCollegeName = resolvedCollege?.name || collegeName;
        supabase.from('waitlist').upsert({
          email: cleanEmail,
          college_name: finalCollegeName,
          phone_number: JSON.stringify(newStudent),
          status: 'registered_student'
        }, { onConflict: 'email' }).then(({ error }) => {
          if (error) console.warn('Student reg upsert error:', error);
        }, e => console.warn('Student reg upsert failed:', e));
      });

      // Broadcast update dynamically via Supabase Realtime channel
      const channel = getCollegeRealtimeChannel();
      channel.send({
        type: "broadcast",
        event: "student_registered",
        payload: newStudent
      }).then(() => { }, () => { });
    } catch (e) {
      console.warn("Failed to save registered student:", e);
    }

    return newStudent;
  },

  async recordStudentRegistrationAsync(studentInfo: {
    email: string;
    fullName?: string;
    targetRole?: string;
    branch?: string;
    batch?: string;
    interviewsCompleted?: number;
    averageScore?: number;
    enrollmentType?: "manual" | "domain_mapped";
  }): Promise<CollegeStudent | null> {
    await ensureCollegesFromDb();
    const student = this.recordStudentRegistration(studentInfo);
    if (!student) return null;

    const cleanEmail = student.email.toLowerCase().trim();
    const resolvedCollege = this.getCollegeByEmail(cleanEmail);
    if (!resolvedCollege) return null;
    const finalCollegeName = resolvedCollege.name;

    try {
      await supabase.from('waitlist').upsert({
        email: cleanEmail,
        college_name: finalCollegeName,
        phone_number: JSON.stringify(student),
        status: 'registered_student'
      }, { onConflict: 'email' });
    } catch (e) {
      console.warn("recordStudentRegistrationAsync upsert failed:", e);
    }

    return student;
  },

  // Add student directly to college roster (from College Admin Dashboard)
  async addStudentToCollege(collegeId: string, studentData: Partial<CollegeStudent>): Promise<CollegeStudent> {
    await ensureCollegesFromDb();
    const college = this.getCollegeById(collegeId);
    const cleanEmail = (studentData.email || "").toLowerCase().trim();
    const resolvedCollegeId = college?.id || collegeId;
    const resolvedCollegeName = college?.name || studentData.collegeName || "Partner College";

    if (cleanEmail) {
      await this.unmarkStudentAsRemoved(resolvedCollegeId, cleanEmail);
    }

    const newStudent: CollegeStudent = {
      id: `std-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      collegeId: resolvedCollegeId,
      collegeName: resolvedCollegeName,
      fullName: studentData.fullName?.trim() || cleanEmail.split("@")[0].replace(/[._]/g, " ") || "Student",
      email: cleanEmail,
      branch: studentData.branch || "Computer Science & AI",
      batch: studentData.batch || "2025",
      targetRole: studentData.targetRole || "Software Development Engineer (SDE-1)",
      interviewsCompleted: studentData.interviewsCompleted || 0,
      averageScore: studentData.averageScore || 0,
      readinessStatus: studentData.readinessStatus || (studentData.averageScore && studentData.averageScore >= 80 ? "Placement Ready" : "Needs Practice"),
      lastActive: "Active today",
      registeredAt: new Date().toISOString().split("T")[0],
      codingRating: 1600,
      skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
      enrollmentType: "manual"
    };

    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
        const existing: CollegeStudent[] = stored ? JSON.parse(stored) : [];
        const filtered = existing.filter(s => s.email.toLowerCase().trim() !== cleanEmail);
        const updated = [newStudent, ...filtered];
        localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(updated));
      }

      await supabase.from('waitlist').upsert({
        email: cleanEmail,
        college_name: resolvedCollegeName,
        phone_number: JSON.stringify(newStudent),
        status: 'registered_student'
      }, { onConflict: 'email' });

      const channel = getCollegeRealtimeChannel();
      channel.send({
        type: "broadcast",
        event: "student_registered",
        payload: newStudent
      }).catch(() => { });
    } catch (e) {
      console.warn("Failed to persist student:", e);
    }

    return newStudent;
  },

  // Add multiple students in bulk to a specific college
  async addStudentsBatchToCollege(collegeId: string, studentsData: Partial<CollegeStudent>[]): Promise<CollegeStudent[]> {
    await ensureCollegesFromDb();
    const college = this.getCollegeById(collegeId);
    if (!studentsData || studentsData.length === 0) return [];

    const resolvedCollegeId = college?.id || collegeId;
    const resolvedCollegeName = college?.name || "Partner College";
    const addedStudents: CollegeStudent[] = [];
    const stored = typeof localStorage !== "undefined" && localStorage.getItem ? localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS) : null;
    let existing: CollegeStudent[] = stored ? JSON.parse(stored) : [];

    for (const data of studentsData) {
      const cleanEmail = (data.email || "").toLowerCase().trim();
      if (!cleanEmail || !cleanEmail.includes("@")) continue;

      await this.unmarkStudentAsRemoved(resolvedCollegeId, cleanEmail);

      const newStudent: CollegeStudent = {
        id: `std-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        collegeId: resolvedCollegeId,
        collegeName: resolvedCollegeName,
        fullName: data.fullName?.trim() || cleanEmail.split("@")[0].replace(/[._]/g, " ") || "Student",
        email: cleanEmail,
        branch: data.branch || "Computer Science & AI",
        batch: data.batch || "2025",
        targetRole: data.targetRole || "Software Development Engineer (SDE-1)",
        interviewsCompleted: data.interviewsCompleted || 0,
        averageScore: data.averageScore || 0,
        readinessStatus: data.readinessStatus || (data.averageScore && data.averageScore >= 80 ? "Placement Ready" : "Needs Practice"),
        lastActive: "Active today",
        registeredAt: new Date().toISOString().split("T")[0],
        codingRating: 1600,
        skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
        enrollmentType: "manual"
      };

      existing = existing.filter(s => s.email.toLowerCase().trim() !== cleanEmail);
      existing.unshift(newStudent);
      addedStudents.push(newStudent);

      // Async sync to Supabase waitlist
      supabase.from('waitlist').upsert({
        email: cleanEmail,
        college_name: resolvedCollegeName,
        phone_number: JSON.stringify(newStudent),
        status: 'registered_student'
      }, { onConflict: 'email' }).catch(() => { });
    }

    try {
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(existing));
      }
      const channel = getCollegeRealtimeChannel();
      channel.send({
        type: "broadcast",
        event: "students_batch_registered",
        payload: { count: addedStudents.length }
      }).catch(() => { });
    } catch (e) {
      console.warn("Failed to persist students batch:", e);
    }

    return addedStudents;
  },

  // Get all removed/deleted student emails for a college (synchronous from localStorage)
  getRemovedStudents(collegeId: string): Set<string> {
    const set = new Set<string>();
    try {
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(`${STORAGE_KEYS.REMOVED_STUDENTS}_${collegeId}`);
        if (stored) {
          const arr: string[] = JSON.parse(stored);
          arr.forEach(e => {
            if (e) set.add(e.toLowerCase().trim());
          });
        }
      }
    } catch (e) {
      console.warn("Failed to get removed students:", e);
    }
    return set;
  },

  // Get all removed/deleted student emails for a college (async checking localStorage and Supabase)
  async getRemovedStudentsAsync(collegeId: string): Promise<Set<string>> {
    const set = this.getRemovedStudents(collegeId);

    try {
      const { data } = await supabase
        .from('waitlist')
        .select('email, phone_number')
        .eq('status', 'college_removed_student')
        .eq('college_name', collegeId);

      if (data && data.length > 0) {
        for (const row of data) {
          let email = "";
          if (row.phone_number) {
            try {
              const parsed = JSON.parse(row.phone_number);
              email = parsed.email || "";
            } catch {}
          }
          if (!email && row.email) {
            email = row.email.split("#removed#")[0];
          }
          if (email) {
            set.add(email.toLowerCase().trim());
          }
        }

        // Cache into localStorage
        try {
          if (typeof localStorage !== "undefined" && localStorage.setItem) {
            localStorage.setItem(`${STORAGE_KEYS.REMOVED_STUDENTS}_${collegeId}`, JSON.stringify(Array.from(set)));
          }
        } catch {}
      }
    } catch (e) {
      console.warn("Failed to fetch removed students from Supabase:", e);
    }

    return set;
  },

  // Mark a student as removed persistently
  async markStudentAsRemoved(collegeId: string, studentEmail: string): Promise<void> {
    const cleanEmail = studentEmail.toLowerCase().trim();
    if (!cleanEmail) return;

    // 1. Update localStorage
    try {
      const set = this.getRemovedStudents(collegeId);
      set.add(cleanEmail);
      if (typeof localStorage !== "undefined" && localStorage.setItem) {
        localStorage.setItem(`${STORAGE_KEYS.REMOVED_STUDENTS}_${collegeId}`, JSON.stringify(Array.from(set)));
      }
    } catch (e) {}

    // 2. Sync to Supabase waitlist
    try {
      await supabase.from('waitlist').upsert({
        email: `${cleanEmail}#removed#${collegeId}`,
        college_name: collegeId,
        status: 'college_removed_student',
        phone_number: JSON.stringify({
          email: cleanEmail,
          collegeId,
          removedAt: new Date().toISOString()
        })
      }, { onConflict: 'email' });
    } catch (e) {
      console.warn("Failed to sync removed student record to Supabase:", e);
    }
  },

  // Unmark a student if they are manually re-enrolled
  async unmarkStudentAsRemoved(collegeId: string, studentEmail: string): Promise<void> {
    const cleanEmail = studentEmail.toLowerCase().trim();
    if (!cleanEmail) return;

    const college = this.getCollegeById(collegeId);
    const targetIds = new Set<string>([
      collegeId,
      college?.id || "",
      college?.slug || ""
    ].filter(Boolean));

    // 1. Update localStorage across all keys starting with REMOVED_STUDENTS
    try {
      if (typeof localStorage !== "undefined") {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(STORAGE_KEYS.REMOVED_STUDENTS)) {
            try {
              const arr: string[] = JSON.parse(localStorage.getItem(key) || "[]");
              const newArr = arr.filter(e => e.toLowerCase().trim() !== cleanEmail);
              if (newArr.length !== arr.length) {
                localStorage.setItem(key, JSON.stringify(newArr));
              }
            } catch {}
          }
        }
      }
    } catch (e) {}

    // 2. Delete removal tombstones and removed student rows from Supabase
    try {
      for (const id of targetIds) {
        await supabase.from('waitlist').delete().eq('email', `${cleanEmail}#removed#${id}`);
      }
      await supabase.from('waitlist').delete().ilike('email', `${cleanEmail}#removed#%`);
      await supabase.from('waitlist').delete().eq('status', 'college_removed_student').ilike('email', `${cleanEmail}%`);
    } catch (e) {}
  },

  // Remove a student permanently from a college roster, active drives, and storage
  async removeStudentFromCollege(collegeId: string, studentEmail: string): Promise<boolean> {
    const cleanEmail = studentEmail.toLowerCase().trim();
    const college = this.getCollegeById(collegeId);
    const targetCollegeId = college?.id || collegeId;

    try {
      // 1. Mark as permanently removed in exclusion list
      await this.markStudentAsRemoved(targetCollegeId, cleanEmail);

      // 2. Remove from STORAGE_KEYS.REGISTERED_STUDENTS
      if (typeof localStorage !== "undefined" && localStorage.getItem) {
        const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
        if (stored) {
          const list: CollegeStudent[] = JSON.parse(stored);
          const filtered = list.filter(s => s.email.toLowerCase().trim() !== cleanEmail);
          localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(filtered));
        }
      }

      // 3. Delete student from Supabase waitlist
      try {
        await supabase.from('waitlist').delete().eq('email', cleanEmail);
      } catch (e) {}

      // 4. Prune candidate from ALL college drives (targetEmails & candidates) in localStorage
      try {
        const storedDrives = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
        if (storedDrives) {
          const drives: CollegeScheduledDrive[] = JSON.parse(storedDrives);
          let changed = false;
          for (const d of drives) {
            if (d.collegeId === targetCollegeId || d.collegeId === collegeId || (college && d.collegeName.toLowerCase() === college.name.toLowerCase())) {
              if (d.targetEmails && d.targetEmails.some(e => e.toLowerCase().trim() === cleanEmail)) {
                d.targetEmails = d.targetEmails.filter(e => e.toLowerCase().trim() !== cleanEmail);
                changed = true;
              }
              if (d.candidates && d.candidates.some(c => c.studentEmail.toLowerCase().trim() === cleanEmail)) {
                d.candidates = d.candidates.filter(c => c.studentEmail.toLowerCase().trim() !== cleanEmail);
                changed = true;
              }
            }
          }
          if (changed) {
            localStorage.setItem(STORAGE_KEYS.COLLEGE_DRIVES, JSON.stringify(drives));
          }
        }
      } catch (e) {}

      // 5. Prune candidate from remote Supabase college drive records
      try {
        const { data: dbDrives } = await supabase
          .from('waitlist')
          .select('*')
          .eq('status', 'college_drive_record');

        if (dbDrives && dbDrives.length > 0) {
          for (const row of dbDrives) {
            if (row.phone_number) {
              try {
                const drive: CollegeScheduledDrive = JSON.parse(row.phone_number);
                if (drive && (drive.collegeId === targetCollegeId || drive.collegeId === collegeId || (college && drive.collegeName.toLowerCase() === college.name.toLowerCase()))) {
                  let updated = false;
                  if (drive.targetEmails && drive.targetEmails.some(e => e.toLowerCase().trim() === cleanEmail)) {
                    drive.targetEmails = drive.targetEmails.filter(e => e.toLowerCase().trim() !== cleanEmail);
                    updated = true;
                  }
                  if (drive.candidates && drive.candidates.some(c => c.studentEmail.toLowerCase().trim() === cleanEmail)) {
                    drive.candidates = drive.candidates.filter(c => c.studentEmail.toLowerCase().trim() !== cleanEmail);
                    updated = true;
                  }
                  if (updated) {
                    await supabase.from('waitlist').update({
                      phone_number: JSON.stringify(drive)
                    }).eq('id', row.id);
                  }
                }
              } catch (pe) {}
            }
          }
        }
      } catch (e) {
        console.warn("Failed to prune student from remote drives:", e);
      }

      // 6. Broadcast realtime deletion
      try {
        const channel = getCollegeRealtimeChannel();
        await channel.send({
          type: "broadcast",
          event: "student_registered",
          payload: { removed: cleanEmail, collegeId: targetCollegeId }
        });
      } catch (e) {}

      return true;
    } catch (e) {
      console.warn("Failed to remove student from college:", e);
      return false;
    }
  },

  // Remove multiple students at once
  async removeStudentsBatchFromCollege(collegeId: string, studentEmails: string[]): Promise<boolean> {
    for (const email of studentEmails) {
      await this.removeStudentFromCollege(collegeId, email);
    }
    return true;
  },

  // Get ALL REAL registered students dynamically belonging to a college
  async getCollegeStudents(collegeId: string): Promise<CollegeStudent[]> {
    // Ensure we have all colleges from Supabase (cross-device)
    await ensureCollegesFromDb();
    const college = this.getCollegeById(collegeId);
    if (!college) return [];

    // Load persistent removed students exclusion set
    const removedSet = await this.getRemovedStudentsAsync(college.id);

    // Direct match predicate matching college id, slug, or name variants
    const isDirectCollegeMatch = (sCollegeId?: string, sCollegeName?: string) => {
      const matchId =
        sCollegeId === college.id ||
        sCollegeId === collegeId ||
        sCollegeId === college.slug;
      const matchName =
        !!sCollegeName &&
        (sCollegeName.toLowerCase() === college.name.toLowerCase() ||
         sCollegeName.toLowerCase() === college.id.toLowerCase() ||
         sCollegeName.toLowerCase() === collegeId.toLowerCase() ||
         sCollegeName.toLowerCase() === college.slug.toLowerCase());
      return matchId || matchName;
    };

    let registeredList: CollegeStudent[] = [];

    // 1. Fetch dynamically registered students from local registry
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.REGISTERED_STUDENTS);
      if (stored) {
        const allRegistered: CollegeStudent[] = JSON.parse(stored);
        // Clean out any legacy internal synthetic candidate records from local cache
        const sanitized = allRegistered.filter(s => s?.email && !isInternalSyntheticEmail(s.email));
        if (sanitized.length !== allRegistered.length) {
          try { localStorage.setItem(STORAGE_KEYS.REGISTERED_STUDENTS, JSON.stringify(sanitized)); } catch { }
        }
        const filtered = sanitized.filter(s => {
          if (!s.email || isInternalSyntheticEmail(s.email)) return false;
          const clean = s.email.toLowerCase().trim();
          
          const directMatch = isDirectCollegeMatch(s.collegeId, s.collegeName);
          const domainMatch = this.isEmailMatchingCollege(s.email, college);
          if (!directMatch && !domainMatch) return false;

          // Manual enrollments explicitly added by admin must NEVER be filtered by removedSet
          if (s.enrollmentType === "manual") {
            removedSet.delete(clean);
          } else if (removedSet.has(clean)) {
            return false;
          }

          return true;
        });
        registeredList.push(...filtered);
      }
    } catch (e) {
      console.warn("Failed to load registered students from storage:", e);
    }

    // 2. Query Supabase database waitlist (ONLY student registry rows — skip heavy drive/transcript blobs)
    try {
      const waitlistRows = await fetchAllWaitlistRows(undefined, [
        'college_drive_record',
        'college_candidate_result',
        'interview_feedback'
      ]);

      if (waitlistRows && waitlistRows.length > 0) {
        for (const row of waitlistRows) {
          if (!row.email) continue;
          const rowStatus = (row.status || "").toLowerCase().trim();
          // Skip ALL internal/synthetic waitlist records (drives, per-candidate results, feedback, removed markers)
          if (
            rowStatus === 'interview_feedback' ||
            rowStatus.startsWith('college_')
          ) continue;
          const cleanEmail = row.email.toLowerCase().trim();
          if (isInternalSyntheticEmail(cleanEmail)) continue;

          let parsedStudent: Partial<CollegeStudent> | null = null;
          if (row.phone_number) {
            try {
              parsedStudent = JSON.parse(row.phone_number);
            } catch { }
          }

          const matchesDirectly = isDirectCollegeMatch(parsedStudent?.collegeId, row.college_name);
          const matchesDomain = this.isEmailMatchingCollege(cleanEmail, college);

          if (!matchesDirectly && !matchesDomain) {
            continue;
          }

          // Directly registered students override any stale exclusion
          if (row.status === 'registered_student' || parsedStudent?.enrollmentType === 'manual') {
            removedSet.delete(cleanEmail);
          } else if (removedSet.has(cleanEmail)) {
            continue;
          }

          const studentName = parsedStudent?.fullName || cleanEmail.split("@")[0].replace(/[._]/g, " ");
          registeredList.push({
            id: parsedStudent?.id || `std-${cleanEmail.replace(/[^a-z0-9]/g, "-")}`,
            collegeId: college.id,
            collegeName: college.name,
            fullName: studentName,
            email: cleanEmail,
            branch: parsedStudent?.branch || "Computer Science & AI",
            batch: parsedStudent?.batch || "2025",
            targetRole: parsedStudent?.targetRole || "Software Development Engineer (SDE-1)",
            interviewsCompleted: parsedStudent?.interviewsCompleted ?? 0,
            averageScore: parsedStudent?.averageScore ?? 0,
            readinessStatus: parsedStudent?.readinessStatus || ((parsedStudent?.averageScore ?? 0) >= 80 ? "Placement Ready" : "Needs Practice"),
            lastActive: parsedStudent?.lastActive || "Enrolled",
            registeredAt: parsedStudent?.registeredAt || (row.created_at ? row.created_at.split("T")[0] : new Date().toISOString().split("T")[0]),
            skills: parsedStudent?.skills || { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
            enrollmentType: parsedStudent?.enrollmentType || (matchesDirectly ? "manual" : "domain_mapped")
          });
        }
      }
    } catch (e) {
      console.warn("Error querying waitlist for students:", e);
    }

    // 3. Query Supabase database profiles & public profiles dynamically (paginated)
    try {
      const dbProfiles = await fetchAllProfileRows();

      if (dbProfiles && dbProfiles.length > 0) {
        for (const _prof of dbProfiles) {
          const prof = _prof as any;
          const profEmail = (prof.email || "").toLowerCase().trim();
          if (!profEmail || isInternalSyntheticEmail(profEmail) || removedSet.has(profEmail)) continue;

          const matchesDirectly = isDirectCollegeMatch(prof.college_id, prof.college);
          const matchesDomain = this.isEmailMatchingCollege(profEmail, college);

          if (!matchesDirectly && !matchesDomain) {
            continue;
          }

          const profName = prof.full_name || prof.name || profEmail.split("@")[0].replace(/[._]/g, " ");
          registeredList.push({
            id: prof.id,
            collegeId: college.id,
            collegeName: college.name,
            fullName: profName,
            email: profEmail,
            branch: prof.branch || "Computer Science & AI",
            batch: prof.batch || "2025",
            targetRole: prof.target_role || prof.role || "Software Development Engineer (SDE-1)",
            interviewsCompleted: prof.interviews_completed || 0,
            averageScore: prof.average_score || 0,
            readinessStatus: (prof.average_score || 0) >= 80 ? "Placement Ready" : (prof.average_score || 0) >= 60 ? "Intermediate" : "Needs Practice",
            lastActive: "Active recently",
            registeredAt: prof.created_at ? prof.created_at.split("T")[0] : new Date().toISOString().split("T")[0],
            skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
            enrollmentType: matchesDirectly ? "manual" : "domain_mapped"
          });
        }
      }
    } catch (e) {
      console.warn("Error querying database profiles:", e);
    }

    // 4. Include candidates from college drives (summing distinct completed drives cleanly)
    const driveStatsByEmail = new Map<string, { completedCount: number; scores: number[] }>();
    try {
      const allDrives = await this.getCollegeDrivesAsync(college.id);
      for (const drive of allDrives) {
        if (drive.candidates && drive.candidates.length > 0) {
          for (const cand of drive.candidates) {
            if (cand.studentEmail) {
              const cleanEmail = cand.studentEmail.toLowerCase().trim();
              if (isInternalSyntheticEmail(cleanEmail) || removedSet.has(cleanEmail)) continue;

              const isDone = cand.status === "Completed" || (typeof cand.score === "number" && !cand.scorePending);
              if (isDone) {
                const entry = driveStatsByEmail.get(cleanEmail) || { completedCount: 0, scores: [] };
                entry.completedCount += 1;
                if (typeof cand.score === "number" && !cand.scorePending) {
                  entry.scores.push(cand.score);
                }
                driveStatsByEmail.set(cleanEmail, entry);
              }

              const aggStats = driveStatsByEmail.get(cleanEmail);
              const avgDriveScore = aggStats && aggStats.scores.length > 0
                ? Math.round(aggStats.scores.reduce((s, v) => s + v, 0) / aggStats.scores.length)
                : (typeof cand.score === "number" && !cand.scorePending ? cand.score : 0);
              const totalDriveMocks = aggStats ? aggStats.completedCount : (isDone ? 1 : 0);
              const isDriveScorePending = aggStats
                ? (aggStats.completedCount > 0 && aggStats.scores.length === 0)
                : Boolean(isDone && cand.scorePending);

              registeredList.push({
                id: `cand-${cleanEmail.replace(/[^a-z0-9]/g, "-")}`,
                collegeId: college.id,
                collegeName: college.name,
                fullName: cand.studentName || cleanEmail.split("@")[0].replace(/[._]/g, " "),
                email: cleanEmail,
                branch: drive.targetBranch || "Computer Science & AI",
                batch: drive.targetBatch || "2025",
                targetRole: drive.targetRole || "Software Development Engineer (SDE-1)",
                interviewsCompleted: totalDriveMocks,
                averageScore: avgDriveScore,
                averageScorePending: isDriveScorePending,
                readinessStatus: avgDriveScore >= 75 ? "Placement Ready" : "Needs Practice",
                lastActive: cand.completedAt ? "Completed assessment" : "Active recently",
                registeredAt: drive.createdAt ? drive.createdAt.split("T")[0] : new Date().toISOString().split("T")[0],
                skills: { DSA: 0, SystemDesign: 0, Communication: 0, ProblemSolving: 0 },
                enrollmentType: "manual"
              });
            }
          }
        }
      }
    } catch (e) {
      console.warn("Error checking drive candidates:", e);
    }

    // Strict deduplication by unique student email
    const isGenericRole = (role?: string) => !role || role === "Software Development Engineer (SDE-1)";
    const uniqueMap = new Map<string, CollegeStudent>();
    for (const student of registeredList) {
      if (student.email && !isInternalSyntheticEmail(student.email)) {
        const clean = student.email.toLowerCase().trim();
        if (removedSet.has(clean) && student.enrollmentType !== "manual") continue;

        const isMatch =
          isDirectCollegeMatch(student.collegeId, student.collegeName) ||
          this.isEmailMatchingCollege(student.email, college);

        if (isMatch) {
          if (!uniqueMap.has(clean)) {
            uniqueMap.set(clean, student);
          } else {
            // Merge details while preserving completed drive roles & explicit roles over uncompleted/generic ones
            const prev = uniqueMap.get(clean)!;
            const studentCompleted = (student.interviewsCompleted || 0) > 0;
            const prevCompleted = (prev.interviewsCompleted || 0) > 0;
            const preferPrevOverUncompleted = prevCompleted && !studentCompleted;
            const resolvedRole = (preferPrevOverUncompleted && !isGenericRole(prev.targetRole))
              ? prev.targetRole
              : !isGenericRole(student.targetRole)
                ? student.targetRole
                : !isGenericRole(prev.targetRole)
                  ? prev.targetRole
                  : (student.targetRole || prev.targetRole);
            const resolvedBranch = (preferPrevOverUncompleted && prev.branch)
              ? prev.branch
              : (student.branch && student.branch !== "Computer Science & AI")
                ? student.branch
                : (prev.branch || student.branch);
            const mergedAvgScore = Math.max(prev.averageScore, student.averageScore);
            const resolvedScorePending =
              mergedAvgScore > 0
                ? false
                : Boolean(prev.averageScorePending || student.averageScorePending);

            uniqueMap.set(clean, {
              ...prev,
              ...student,
              fullName: prev.fullName || student.fullName,
              targetRole: resolvedRole,
              branch: resolvedBranch,
              lastActive: preferPrevOverUncompleted ? prev.lastActive : (student.lastActive || prev.lastActive),
              interviewsCompleted: Math.max(prev.interviewsCompleted, student.interviewsCompleted),
              averageScore: mergedAvgScore,
              averageScorePending: resolvedScorePending,
              readinessStatus: mergedAvgScore >= 75 ? "Placement Ready" : "Needs Practice",
              enrollmentType: prev.enrollmentType === "manual" || student.enrollmentType === "manual" ? "manual" : (prev.enrollmentType || student.enrollmentType || "domain_mapped")
            });
          }
        }
      }
    }

    return Array.from(uniqueMap.values());
  },

  broadcastCollegeEvent(event: string, payload: any): void {
    const channel = getCollegeRealtimeChannel();
    const sendMsg = () => {
      channel.send({
        type: "broadcast",
        event,
        payload
      }).catch((e: any) => console.warn("Failed to broadcast:", e));
    };

    if (channel.state === "joined") {
      sendMsg();
    } else {
      channel.subscribe((status: string) => {
        if (status === "SUBSCRIBED") {
          sendMsg();
        }
      });
    }
  },

  // Scheduled Drives
  getCollegeDrives(collegeId: string): CollegeScheduledDrive[] {
    const college = this.getCollegeById(collegeId);
    const targetId = college?.id || collegeId;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
    const normalizeUrl = (url?: string) => url ? url.replace(/^https?:\/\/[^/]+/, origin) : url;

    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      if (stored) {
        const parsed: CollegeScheduledDrive[] = JSON.parse(stored);
        if (parsed.length > 0) {
          const collegeDrives = parsed.filter(d =>
            d.collegeId === targetId ||
            d.collegeId.includes(targetId) ||
            targetId.includes(d.collegeId) ||
            (college && (
              d.collegeName.toLowerCase().includes(college.name.toLowerCase()) ||
              college.name.toLowerCase().includes(d.collegeName.toLowerCase()) ||
              d.collegeId === college.slug ||
              d.collegeId === college.id
            ))
          );
          if (collegeDrives.length > 0) {
            return collegeDrives.map(d => ({ ...d, interviewUrl: normalizeUrl(d.interviewUrl) }));
          }
          // Do NOT fallback to returning other colleges' drives
          return [];
        }
      }
    } catch (e) {
      console.warn("Failed to load drives from localStorage", e);
    }

    // Do NOT fabricate a fake "Campus SDE-1" default drive when a college has no scheduled drives
    return [];
  },

  getCollegeDriveById(driveId: string): CollegeScheduledDrive | undefined {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      if (stored) {
        const parsed: CollegeScheduledDrive[] = JSON.parse(stored);
        const drive = parsed.find(d => d.id === driveId);
        if (drive) return drive;
      }
    } catch (e) {
      console.warn("Failed to load drives from localStorage", e);
    }

    // Fallback to searching through active session drives
    const session = this.getCollegeSession();
    if (session) {
      const drives = this.getCollegeDrives(session.id);
      return drives.find(d => d.id === driveId);
    }
    return undefined;
  },

  async persistDriveToSupabase(drive: CollegeScheduledDrive): Promise<void> {
    invalidateMergedDrivesCache();
    const recordEmail = `${drive.id}@drives.voke.internal`;
    const payload = {
      email: recordEmail,
      college_name: drive.collegeName,
      phone_number: JSON.stringify(drive),
      status: 'college_drive_record'
    };

    const { error: upsertErr } = await supabase
      .from('waitlist')
      .upsert(payload, { onConflict: 'email' });

    if (upsertErr) {
      const { data: updatedRows, error: updateErr } = await supabase
        .from('waitlist')
        .update({
          college_name: drive.collegeName,
          phone_number: JSON.stringify(drive),
          status: 'college_drive_record'
        })
        .eq('email', recordEmail)
        .select('id');

      if (updateErr) {
        throw new Error(updateErr.message || upsertErr.message || 'Failed to persist drive to Supabase');
      }

      if (!updatedRows || updatedRows.length === 0) {
        const { error: insertErr } = await supabase
          .from('waitlist')
          .insert(payload);

        if (insertErr) {
          throw new Error(insertErr.message || upsertErr.message || 'Failed to insert new drive to Supabase');
        }
      }
    }
  },

  scheduleCollegeDrive(driveData: Omit<CollegeScheduledDrive, 'id' | 'createdAt'>): CollegeScheduledDrive {
    const driveId = `drive-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    // Generate direct assessment link (all college tracks route to College Assessment module)
    let interviewPath = `/college/assessment/${driveId}?role=${encodeURIComponent(driveData.targetRole)}`;
    if (driveData.interviewType === "campus_ambassador" || driveData.targetRole?.toLowerCase().includes("ambassador")) {
      interviewPath = `/college/assessment/${driveId}?type=ambassador&role=${encodeURIComponent(driveData.targetRole || "Campus Ambassador")}`;
    } else if (driveData.interviewType === "role_hiring") {
      interviewPath = `/college/assessment/${driveId}?type=role_hiring&role=${encodeURIComponent(driveData.targetRole || "Open Role")}`;
    } else if (driveData.interviewType === "video_interview") {
      interviewPath = `/college/assessment/${driveId}?type=video&role=${encodeURIComponent(driveData.targetRole)}`;
    } else if (driveData.interviewType === "dsa_coding") {
      interviewPath = `/college/assessment/${driveId}?type=dsa&role=${encodeURIComponent(driveData.targetRole)}`;
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
    const fullInterviewUrl = `${origin}${interviewPath}`;

    const newDrive: CollegeScheduledDrive = {
      ...driveData,
      id: driveId,
      createdAt: new Date().toISOString(),
      status: "active",
      completedCount: 0,
      avgScore: 0,
      interviewUrl: fullInterviewUrl,
      candidates: (driveData.targetEmails || []).map(email => ({
        studentEmail: email,
        studentName: email.split('@')[0].replace(/[._]/g, ' '),
        status: "Pending"
      }))
    };

    let updated: CollegeScheduledDrive[] = [newDrive];
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];
      updated = [newDrive, ...existing.filter(d => d.id !== driveId)];
      safeCacheDrivesToLocalStorage(STORAGE_KEYS.COLLEGE_DRIVES, updated);
    } catch (e) {
      console.warn("Failed to cache scheduled drive locally", e);
    }

    try {
      fetch("/api/college-drives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated)
      }).then(() => { }, () => { });
    } catch (e) { }

    this.persistDriveToSupabase(newDrive).catch(err => console.warn('Drive upsert failed:', err));
    this.broadcastCollegeEvent("college_drive_scheduled", { drive: newDrive });

    return newDrive;
  },

  async scheduleCollegeDriveAsync(driveData: Omit<CollegeScheduledDrive, 'id' | 'createdAt'>): Promise<CollegeScheduledDrive> {
    const newDrive = this.scheduleCollegeDrive(driveData);
    await this.persistDriveToSupabase(newDrive);
    return newDrive;
  },

  async updateCollegeDriveAsync(driveId: string, updates: Partial<Omit<CollegeScheduledDrive, 'id' | 'createdAt'>>): Promise<CollegeScheduledDrive> {
    let existing: CollegeScheduledDrive[] = [];
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      existing = stored ? JSON.parse(stored) : [];
    } catch { }

    const index = existing.findIndex(d => d.id === driveId);
    let baseDrive: CollegeScheduledDrive | undefined = index !== -1 ? existing[index] : undefined;

    if (!baseDrive) {
      baseDrive = await this.getDriveByIdAsync(driveId, true);
    }

    if (!baseDrive) {
      baseDrive = {
        id: driveId,
        collegeId: updates.collegeId || "college",
        collegeName: updates.collegeName || "Partner College",
        title: updates.title || "Placement Drive",
        targetRole: updates.targetRole || "Campus Ambassador",
        interviewType: updates.interviewType || "campus_ambassador",
        targetAudience: updates.targetAudience || "all",
        targetBatch: updates.targetBatch || "Batch 2025",
        targetBranch: updates.targetBranch || "All Branches",
        targetEmails: updates.targetEmails || [],
        scheduledDate: updates.scheduledDate || new Date().toISOString().split("T")[0],
        deadlineDate: updates.deadlineDate || new Date().toISOString().split("T")[0],
        durationMinutes: updates.durationMinutes || 15,
        passingScore: updates.passingScore || 70,
        instructions: updates.instructions || "",
        targetCompanies: updates.targetCompanies || [],
        status: updates.status || "active",
        candidatesCount: updates.candidatesCount || 0,
        completedCount: updates.completedCount || 0,
        avgScore: updates.avgScore || 0,
        createdAt: new Date().toISOString(),
        candidates: updates.candidates || []
      };
    }

    const updatedDrive: CollegeScheduledDrive = {
      ...baseDrive,
      ...updates,
      id: driveId
    };

    const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
    if (updatedDrive.interviewType === "role_hiring") {
      updatedDrive.interviewUrl = `${origin}/college/assessment/${driveId}?type=role_hiring&role=${encodeURIComponent(updatedDrive.targetRole || "Open Role")}`;
    } else if (updatedDrive.interviewType === "campus_ambassador" || updatedDrive.targetRole?.toLowerCase().includes("ambassador")) {
      updatedDrive.interviewUrl = `${origin}/college/assessment/${driveId}?type=ambassador&role=${encodeURIComponent(updatedDrive.targetRole || "Campus Ambassador")}`;
    }

    if (index !== -1) {
      existing[index] = updatedDrive;
    } else {
      existing = [updatedDrive, ...existing.filter(d => d.id !== driveId)];
    }

    try {
      localStorage.setItem(STORAGE_KEYS.COLLEGE_DRIVES, JSON.stringify(existing));
    } catch { }

    await this.persistDriveToSupabase(updatedDrive);

    try {
      await fetch("/api/college-drives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(existing)
      }).catch(() => {});
    } catch { }

    this.broadcastCollegeEvent("college_drive_updated", { drive: updatedDrive });
    return updatedDrive;
  },

  updateCollegeDrive(driveId: string, updates: Partial<Omit<CollegeScheduledDrive, 'id' | 'createdAt'>>): CollegeScheduledDrive | null {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];

      const index = existing.findIndex(d => d.id === driveId);
      if (index === -1) {
        this.updateCollegeDriveAsync(driveId, updates).catch(err => console.warn('Async drive update failed:', err));
        return null;
      }

      const updatedDrive = {
        ...existing[index],
        ...updates
      };

      const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
      if (updatedDrive.interviewType === "role_hiring") {
        updatedDrive.interviewUrl = `${origin}/college/assessment/${driveId}?type=role_hiring&role=${encodeURIComponent(updatedDrive.targetRole || "Open Role")}`;
      } else if (updatedDrive.interviewType === "campus_ambassador" || updatedDrive.targetRole?.toLowerCase().includes("ambassador")) {
        updatedDrive.interviewUrl = `${origin}/college/assessment/${driveId}?type=ambassador&role=${encodeURIComponent(updatedDrive.targetRole || "Campus Ambassador")}`;
      }

      existing[index] = updatedDrive;
      localStorage.setItem(STORAGE_KEYS.COLLEGE_DRIVES, JSON.stringify(existing));

      this.persistDriveToSupabase(updatedDrive).catch(err => console.warn('Drive update upsert error:', err));
      this.broadcastCollegeEvent("college_drive_updated", { drive: updatedDrive });

      return updatedDrive;
    } catch (e) {
      console.warn("Failed to update scheduled drive", e);
      return null;
    }
  },


  deleteCollegeDrive(driveId: string): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];
      const updated = existing.filter(d => d.id !== driveId);
      localStorage.setItem(STORAGE_KEYS.COLLEGE_DRIVES, JSON.stringify(updated));

      try {
        fetch("/api/college-drives", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updated)
        }).then(() => { }, () => { });
      } catch (e) { }

      try {
        supabase.from('waitlist')
          .delete()
          .eq('email', `${driveId}@drives.voke.internal`)
          .then(() => { }, () => { });
      } catch (e) { }
    } catch (e) {
      console.warn("Failed to delete drive", e);
    }
  },

  // Get specific drive by ID
  getDriveById(driveId: string): CollegeScheduledDrive | undefined {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      if (stored) {
        const drives: CollegeScheduledDrive[] = JSON.parse(stored);
        const match = drives.find(d => d.id === driveId);
        if (match) return match;
      }
    } catch (e) {
      console.warn("Failed to get drive by ID", e);
    }

    // Check all partner colleges default drives
    const colleges = this.getColleges();
    for (const c of colleges) {
      const drives = this.getCollegeDrives(c.id);
      const match = drives.find(d => d.id === driveId);
      if (match) return match;
    }
    return undefined;
  },

  // Async drive retrieval checking localStorage, Supabase DB, and API
  async getDriveByIdAsync(driveId: string, preferRemote = false): Promise<CollegeScheduledDrive | undefined> {
    if (!preferRemote) {
      const local = this.getDriveById(driveId);
      if (local) return local;
    }

    // 1. Check Supabase DB waitlist records (direct match first, then scan)
    try {
      const { data: exactRows } = await supabase
        .from('waitlist')
        .select('*')
        .eq('email', `${driveId}@drives.voke.internal`)
        .eq('status', 'college_drive_record')
        .limit(1);

      const { data: dbDrives } = exactRows && exactRows.length > 0
        ? { data: exactRows }
        : await supabase
            .from('waitlist')
            .select('*')
            .eq('status', 'college_drive_record');

      if (dbDrives && dbDrives.length > 0) {
        for (const row of dbDrives) {
          if (row.phone_number) {
            try {
              const drive: CollegeScheduledDrive = JSON.parse(row.phone_number);
              if (drive && drive.id === driveId) {
                // Refresh localStorage cache so latest edited questions & metadata always win
                try {
                  const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
                  const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];
                  const idx = existing.findIndex(d => d.id === drive.id);
                  if (idx >= 0) {
                    existing[idx] = drive;
                  } else {
                    existing.push(drive);
                  }
                  safeCacheDrivesToLocalStorage(STORAGE_KEYS.COLLEGE_DRIVES, existing);
                } catch {}
                return drive;
              }
            } catch (pe) {}
          }
        }
      }
    } catch (e) {
      console.warn("getDriveByIdAsync Supabase lookup error:", e);
    }

    if (preferRemote) {
      const local = this.getDriveById(driveId);
      if (local) return local;
    }

    // 2. Check /api/college-drives
    try {
      const res = await fetch("/api/college-drives").catch(() => null);
      if (res && res.ok) {
        const parsedDrives: CollegeScheduledDrive[] = await res.json().catch(() => []);
        if (Array.isArray(parsedDrives)) {
          const match = parsedDrives.find(d => d && d.id === driveId);
          if (match) return match;
        }
      }
    } catch (e) {}

    // 3. Check all partner colleges async
    try {
      const colleges = this.getColleges();
      for (const c of colleges) {
        const drives = await this.getCollegeDrivesAsync(c.id);
        const match = drives.find(d => d.id === driveId);
        if (match) return match;
      }
    } catch (e) {}

    return undefined;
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

  // Check whether a candidate has already completed/submitted this drive (cross-device via Supabase + local cache)
  async hasCandidateCompletedDriveAsync(driveId: string, studentEmail: string): Promise<ScheduledDriveCandidate | null> {
    if (!driveId || !studentEmail) return null;
    const cleanEmail = studentEmail.toLowerCase().trim();
    const lockKey = `voke_drive_attempt_lock_${driveId}_${cleanEmail}`;

    // 1. Instant local lock check
    try {
      const localLock = localStorage.getItem(lockKey);
      if (localLock) {
        const parsed = JSON.parse(localLock) as ScheduledDriveCandidate;
        if (parsed && (parsed.status === "Completed" || typeof parsed.score === "number")) {
          return parsed;
        }
      }
    } catch { }

    // 2. Authoritative Supabase check (prevents retakes in incognito / other browsers / devices)
    try {
      const { data: candidateRows } = await supabase
        .from('waitlist')
        .select('*')
        .eq('email', `${driveId}__${cleanEmail}@candidate.voke.internal`)
        .eq('status', 'college_candidate_result')
        .limit(1);

      if (candidateRows && candidateRows.length > 0 && candidateRows[0].phone_number) {
        const parsed = JSON.parse(candidateRows[0].phone_number) as ScheduledDriveCandidate;
        if (parsed && (parsed.status === "Completed" || typeof parsed.score === "number")) {
          try { localStorage.setItem(lockKey, JSON.stringify(parsed)); } catch { }
          return parsed;
        }
      }
    } catch (e) {
      console.warn("hasCandidateCompletedDriveAsync Supabase candidate lookup error:", e);
    }

    // 3. Fallback check against drive record (Supabase + localStorage)
    try {
      const drive = await this.getDriveByIdAsync(driveId);
      const match = drive?.candidates?.find(
        c => c.studentEmail?.toLowerCase().trim() === cleanEmail && (c.status === "Completed" || typeof c.score === "number")
      );
      if (match) {
        try { localStorage.setItem(lockKey, JSON.stringify(match)); } catch { }
        return match;
      }
    } catch { }

    return null;
  },

  // Record a student's completed interview assessment result for a college placement drive
  // Shared payload builder + non-blocking wrapper + authoritative async version
  _buildAndCacheDriveResult(result: {
    driveId: string;
    driveSnapshot?: Partial<CollegeScheduledDrive>;
    studentEmail: string;
    studentName?: string;
    score: number;
    feedback?: string;
    durationMinutes?: number;
    isPassed?: boolean;
    selectionVerdict?: "SELECTED" | "NOT_SELECTED";
    detailedScores?: {
      technicalAccuracy?: number;
      communication?: number;
      problemSolving?: number;
      confidence?: number;
    };
    answers?: CandidateQuestionAnswer[];
    transcript?: InterviewTranscriptEntry[];
    visionReport?: FinalVisionReport;
    antiCheatViolations?: number;
    videoUrl?: string;
  }, resolvedDrive?: CollegeScheduledDrive): { candidateData: ScheduledDriveCandidate; targetDrive: CollegeScheduledDrive; isPassed: boolean; cleanEmail: string } {
    const cleanEmail = result.studentEmail.toLowerCase().trim();
    const baseSnapshot = resolvedDrive || this.getDriveById(result.driveId) || (result.driveSnapshot as CollegeScheduledDrive | undefined);

    let targetDrive: CollegeScheduledDrive = baseSnapshot && baseSnapshot.id
      ? baseSnapshot
      : {
          id: result.driveId,
          collegeId: result.driveSnapshot?.collegeId || "college-1795871688626",
          collegeName: result.driveSnapshot?.collegeName || "Tryvoke",
          title: result.driveSnapshot?.title || "Placement Drive",
          targetRole: result.driveSnapshot?.targetRole || "Candidate",
          interviewType: result.driveSnapshot?.interviewType || "role_hiring",
          targetAudience: result.driveSnapshot?.targetAudience || "all",
          targetEmails: result.driveSnapshot?.targetEmails || [],
          scheduledDate: result.driveSnapshot?.scheduledDate || new Date().toISOString().split("T")[0],
          deadlineDate: result.driveSnapshot?.deadlineDate || new Date().toISOString().split("T")[0],
          durationMinutes: result.driveSnapshot?.durationMinutes || result.durationMinutes || 15,
          passingScore: result.driveSnapshot?.passingScore || 75,
          instructions: result.driveSnapshot?.instructions || "",
          status: "active",
          candidatesCount: 1,
          completedCount: 1,
          avgScore: result.score,
          createdAt: result.driveSnapshot?.createdAt || new Date().toISOString(),
          candidates: []
        };

    const isPassed = result.isPassed !== undefined
      ? result.isPassed
      : result.score >= (targetDrive.passingScore || 75);
    const selectionVerdict: "SELECTED" | "NOT_SELECTED" = result.selectionVerdict || (isPassed ? "SELECTED" : "NOT_SELECTED");

    const normalizedTranscript = normalizeTranscriptEntries(result.transcript);
    const effectiveTranscript =
      normalizedTranscript.length > 0
        ? normalizedTranscript
        : buildTranscriptFromAnswers(result.answers, new Date().toISOString());

    const candidateData: ScheduledDriveCandidate = {
      studentEmail: cleanEmail,
      studentName: result.studentName || cleanEmail.split("@")[0].replace(/[._]/g, " "),
      status: "Completed",
      score: result.score,
      scorePending: false,
      isPassed,
      selectionVerdict,
      completedAt: new Date().toISOString(),
      durationMinutes: result.durationMinutes || 25,
      feedback: result.feedback || (isPassed ? "Exceeded institutional passing criteria with strong technical depth." : "Below benchmark score threshold. Needs further practice."),
      detailedScores: result.detailedScores,
      answers: result.answers,
      ...(effectiveTranscript.length > 0 ? { transcript: effectiveTranscript } : {}),
      visionReport: result.visionReport,
      antiCheatViolations: result.antiCheatViolations,
      videoUrl: result.videoUrl
    };

    try {
      localStorage.setItem(`voke_drive_attempt_lock_${result.driveId}_${cleanEmail}`, JSON.stringify(candidateData));
    } catch { }

    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      let allDrives: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];

      const driveIndex = allDrives.findIndex(d => d.id === result.driveId);
      const existingCandidates = driveIndex >= 0 ? (allDrives[driveIndex].candidates || []) : (targetDrive.candidates || []);
      const filtered = existingCandidates.filter(c => c.studentEmail?.toLowerCase().trim() !== cleanEmail);
      const updatedCandidates = [candidateData, ...filtered];

      const scoredOnly = updatedCandidates.filter(c => c.status === "Completed" && typeof c.score === "number" && !c.scorePending);
      const completedAll = updatedCandidates.filter(c => c.status === "Completed");
      const avgScore = scoredOnly.length > 0
        ? Math.round(scoredOnly.reduce((sum, c) => sum + (c.score || 0), 0) / scoredOnly.length)
        : result.score;

      targetDrive = {
        ...(driveIndex >= 0 ? allDrives[driveIndex] : targetDrive),
        candidatesCount: Math.max((targetDrive.targetEmails || []).length, updatedCandidates.length),
        completedCount: completedAll.length,
        avgScore,
        candidates: updatedCandidates
      };

      if (driveIndex >= 0) {
        allDrives[driveIndex] = targetDrive;
      } else {
        allDrives.push(targetDrive);
      }

      safeCacheDrivesToLocalStorage(STORAGE_KEYS.COLLEGE_DRIVES, allDrives);

      fetch("/api/college-drives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(allDrives)
      }).then(() => { }, () => { });
    } catch {
      // Never block Supabase persistence if localStorage is unavailable or full
    }

    try {
      const calKey = "voke_user_calendar_events_v2";
      const calSaved = localStorage.getItem(calKey);
      if (calSaved) {
        const calEvents: any[] = JSON.parse(calSaved);
        const filteredCal = calEvents.filter(e =>
          e.id !== `college-drive-${result.driveId}` &&
          e.id !== result.driveId &&
          (!e.link || !e.link.includes(result.driveId))
        );
        localStorage.setItem(calKey, JSON.stringify(filteredCal));
      }
    } catch { }

    return { candidateData, targetDrive, isPassed, cleanEmail };
  },

  async _syncDriveResultToSupabase(
    result: { driveId: string },
    built: { candidateData: ScheduledDriveCandidate; targetDrive: CollegeScheduledDrive; isPassed: boolean; cleanEmail: string }
  ): Promise<boolean> {
    invalidateMergedDrivesCache();
    const { candidateData, targetDrive, isPassed, cleanEmail } = built;

    // 1. Write the dedicated per-candidate result row with retries & conflict fallback (with full transcript & visionReport)
    const candidateSynced = await upsertWaitlistRowWithRetry({
      email: `${result.driveId}__${cleanEmail}@candidate.voke.internal`,
      college_name: targetDrive.collegeName,
      phone_number: JSON.stringify({ ...candidateData, driveId: result.driveId }),
      status: 'college_candidate_result'
    });

    if (candidateSynced) {
      console.log(`[CollegeService] ✅ Candidate result synced to Supabase: ${cleanEmail}, score: ${candidateData.score}`);
    } else {
      console.error(`[CollegeService] ❌ Failed to sync candidate result after retries: ${cleanEmail}`);
    }

    // 2. Fetch fresh remote drive first so candidate submission NEVER overwrites admin's edits
    // (or overwrites a real drive with a synthetic fallback if remote fetch failed).
    try {
      const freshRemoteDrive = await this.getDriveByIdAsync(result.driveId, true);
      if (freshRemoteDrive) {
        const baseCandidates = freshRemoteDrive.candidates || [];
        const compactSummary = compactCandidateForDriveRecord(candidateData);
        const mergedCandidates = [
          compactSummary,
          ...baseCandidates.filter(c => c.studentEmail?.toLowerCase().trim() !== cleanEmail)
        ];
        const completedAll = mergedCandidates.filter(c => c.status === "Completed");
        const scoredOnly = completedAll.filter(c => typeof c.score === "number" && !c.scorePending);
        const mergedAvg = scoredOnly.length > 0
          ? Math.round(scoredOnly.reduce((sum, c) => sum + (c.score || 0), 0) / scoredOnly.length)
          : (candidateData.score || 0);

        await this.persistDriveToSupabase({
          ...freshRemoteDrive,
          candidatesCount: Math.max((freshRemoteDrive.targetEmails || []).length, mergedCandidates.length),
          completedCount: completedAll.length,
          avgScore: mergedAvg,
          candidates: mergedCandidates
        });
      }
    } catch (err) {
      console.warn("Supabase drive candidate merge error:", err);
    }

    // 3. Also update student's record in registered students with the drive's actual role/branch/batch
    try {
      this.recordStudentRegistration({
        email: cleanEmail,
        fullName: candidateData.studentName,
        targetRole: targetDrive.targetRole,
        branch: targetDrive.targetBranch,
        batch: targetDrive.targetBatch,
        interviewsCompleted: 1,
        averageScore: candidateData.score
      });
    } catch { }

    // 4. Broadcast candidate evaluation update in real-time
    try {
      this.broadcastCollegeEvent("drive_candidate_evaluated", {
        driveId: result.driveId,
        candidate: candidateData,
        drive: targetDrive,
        isPassed
      });
    } catch { }

    return candidateSynced;
  },

  async recordStudentDriveResultAsync(result: {
    driveId: string;
    driveSnapshot?: Partial<CollegeScheduledDrive>;
    studentEmail: string;
    studentName?: string;
    score: number;
    feedback?: string;
    durationMinutes?: number;
    isPassed?: boolean;
    selectionVerdict?: "SELECTED" | "NOT_SELECTED";
    detailedScores?: {
      technicalAccuracy?: number;
      communication?: number;
      problemSolving?: number;
      confidence?: number;
    };
    answers?: CandidateQuestionAnswer[];
    transcript?: InterviewTranscriptEntry[];
    visionReport?: FinalVisionReport;
    antiCheatViolations?: number;
    videoUrl?: string;
  }): Promise<{ candidate: ScheduledDriveCandidate; drive: CollegeScheduledDrive; isPassed: boolean; synced: boolean }> {
    let resolvedDrive = result.driveSnapshot as CollegeScheduledDrive | undefined;
    if (!resolvedDrive || !resolvedDrive.collegeName) {
      resolvedDrive = this.getDriveById(result.driveId) || (await this.getDriveByIdAsync(result.driveId, true));
    }

    const built = this._buildAndCacheDriveResult(result, resolvedDrive);
    const synced = await this._syncDriveResultToSupabase(result, built);
    return { candidate: built.candidateData, drive: built.targetDrive, isPassed: built.isPassed, synced };
  },

  recordStudentDriveResult(result: {
    driveId: string;
    driveSnapshot?: Partial<CollegeScheduledDrive>;
    studentEmail: string;
    studentName?: string;
    score: number;
    feedback?: string;
    durationMinutes?: number;
    isPassed?: boolean;
    selectionVerdict?: "SELECTED" | "NOT_SELECTED";
    detailedScores?: {
      technicalAccuracy?: number;
      communication?: number;
      problemSolving?: number;
      confidence?: number;
    };
    answers?: CandidateQuestionAnswer[];
    transcript?: InterviewTranscriptEntry[];
    visionReport?: FinalVisionReport;
    antiCheatViolations?: number;
    videoUrl?: string;
  }): { candidate: ScheduledDriveCandidate; drive: CollegeScheduledDrive; isPassed: boolean } | null {
    const resolvedDrive = this.getDriveById(result.driveId) || (result.driveSnapshot as CollegeScheduledDrive | undefined);
    const built = this._buildAndCacheDriveResult(result, resolvedDrive);
    void this._syncDriveResultToSupabase(result, built);
    return { candidate: built.candidateData, drive: built.targetDrive, isPassed: built.isPassed };
  },

  invalidateDrivesCache(): void {
    invalidateMergedDrivesCache();
  },

  // Async Drive Fetching with deduplicated/cached paginated Supabase reads & feedback-log reconciliation
  async getCollegeDrivesAsync(collegeId: string): Promise<CollegeScheduledDrive[]> {
    const college = this.getCollegeById(collegeId);
    const targetId = college?.id || collegeId;

    const filterForCollege = (allDrives: CollegeScheduledDrive[]) =>
      allDrives.filter(d =>
        d.collegeId === targetId ||
        d.collegeId.includes(targetId) ||
        targetId.includes(d.collegeId) ||
        (college && (
          d.collegeName.toLowerCase().includes(college.name.toLowerCase()) ||
          college.name.toLowerCase().includes(d.collegeName.toLowerCase()) ||
          d.collegeId === college.slug ||
          d.collegeId === college.id
        ))
      );

    if (_cachedAllMergedDrives && Date.now() - _cachedAllMergedDrives.ts < 8000) {
      return filterForCollege(_cachedAllMergedDrives.drives);
    }

    if (!_inFlightMergedDrivesPromise) {
      _inFlightMergedDrivesPromise = (async (): Promise<CollegeScheduledDrive[]> => {
        const combinedMap = new Map<string, CollegeScheduledDrive>();

        // 1. Fetch ALL college_drive_record rows from Supabase (paginated)
        try {
          const dbDrives = await fetchAllWaitlistRows('college_drive_record');

          if (dbDrives.length > 0) {
            for (const row of dbDrives) {
              if (row.phone_number) {
                try {
                  const drive: CollegeScheduledDrive = JSON.parse(row.phone_number);
                  if (drive && drive.id) {
                    combinedMap.set(drive.id, drive);
                  }
                } catch (pe) { }
              }
            }
          }
        } catch (e) {
          console.warn("Supabase drive sync read:", e);
        }

        // 1b. Merge ALL per-candidate results from Supabase (paginated, rich transcripts + scores)
        try {
          const candidateRows = await fetchAllWaitlistRows('college_candidate_result');

          for (const row of candidateRows) {
            if (!row.phone_number) continue;
            try {
              const candidate = JSON.parse(row.phone_number) as ScheduledDriveCandidate & { driveId?: string };
              const driveId =
                candidate?.driveId ||
                (row as any).name ||
                (typeof row.email === 'string' && row.email.includes('__') ? row.email.split('__')[0] : '');
              const cleanCandEmail = (candidate?.studentEmail || "").toLowerCase().trim();
              if (!driveId || !cleanCandEmail || !combinedMap.has(driveId)) continue;

              const drive = combinedMap.get(driveId)!;
              const existingList = drive.candidates || [];
              const existingMatch = existingList.find(c => c.studentEmail?.toLowerCase().trim() === cleanCandEmail);
              const mergedCandidate = mergeDriveCandidate(existingMatch, { ...candidate, studentEmail: cleanCandEmail });
              drive.candidates = [
                mergedCandidate,
                ...existingList.filter(c => c.studentEmail?.toLowerCase().trim() !== cleanCandEmail)
              ];
              combinedMap.set(driveId, drive);
            } catch (_) { }
          }
        } catch (e) {
          console.warn("Supabase candidate result read:", e);
        }

        // 1c. Reconcile orphaned interviews recorded in interview_feedback
        try {
          const feedbackRows = await fetchAllWaitlistRows('interview_feedback');

          for (const row of feedbackRows) {
            if (!row.phone_number) continue;
            try {
              const fb = JSON.parse(row.phone_number);
              const ctxDriveId: string | undefined = fb?.collegeContext?.driveId;
              const rawEmail: string = (fb?.studentEmail || fb?.collegeContext?.studentEmail || row.email || "").toLowerCase().trim();
              if (!ctxDriveId || !rawEmail || !rawEmail.includes("@") || isInternalSyntheticEmail(rawEmail)) continue;
              if (!combinedMap.has(ctxDriveId)) continue;

              const drive = combinedMap.get(ctxDriveId)!;
              const existingList = drive.candidates || [];
              const existingMatch = existingList.find(c => c.studentEmail?.toLowerCase().trim() === rawEmail);
              const recoveredCandidate: ScheduledDriveCandidate = {
                studentEmail: rawEmail,
                studentName: fb?.studentName || rawEmail.split("@")[0].replace(/[._]/g, " "),
                status: "Completed",
                scorePending: true,
                selectionVerdict: "PENDING",
                completedAt: fb?.submittedAt || row.created_at || new Date().toISOString(),
                feedback: "Interview completed and mandatory feedback logged (detailed AI score record was pending sync).",
              };
              const mergedCandidate = mergeDriveCandidate(existingMatch, recoveredCandidate);
              drive.candidates = [
                mergedCandidate,
                ...existingList.filter(c => c.studentEmail?.toLowerCase().trim() !== rawEmail)
              ];
              combinedMap.set(ctxDriveId, drive);
            } catch (_) { }
          }
        } catch (e) {
          console.warn("Supabase feedback reconciliation read:", e);
        }

        // 2. Fetch from /api/college-drives (serverless function fallback)
        try {
          const res = await fetch("/api/college-drives").catch(() => null);
          if (res && res.ok) {
            const parsedDrives: CollegeScheduledDrive[] = await res.json().catch(() => []);
            if (Array.isArray(parsedDrives) && parsedDrives.length > 0) {
              parsedDrives.forEach(d => {
                if (d && d.id && !combinedMap.has(d.id)) combinedMap.set(d.id, d);
              });
            }
          }
        } catch (e) {
          console.warn("Local sync read:", e);
        }

        // 3. Merge with localStorage
        try {
          const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
          const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];
          existing.forEach(d => {
            if (d && d.id && !combinedMap.has(d.id)) {
              combinedMap.set(d.id, d);
            }
          });
        } catch (e) { }

        if (combinedMap.size > 0) {
          const origin = typeof window !== "undefined" ? window.location.origin : "https://tryvoke.in";
          const merged = Array.from(combinedMap.values()).map(d => {
            const cleanTargets = (d.targetEmails || []).filter(e => e && !isInternalSyntheticEmail(e));
            const candMap = new Map<string, ScheduledDriveCandidate>();
            for (const c of (d.candidates || [])) {
              const em = (c?.studentEmail || "").toLowerCase().trim();
              if (!em || isInternalSyntheticEmail(em)) continue;
              candMap.set(em, mergeDriveCandidate(candMap.get(em), { ...c, studentEmail: em }));
            }
            const normalizedCandidates = Array.from(candMap.values()).sort((a, b) => {
              const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0;
              const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0;
              return tb - ta;
            });
            const completedAll = normalizedCandidates.filter(c => c.status === "Completed");
            const scoredOnly = completedAll.filter(c => typeof c.score === "number" && !c.scorePending);
            const avgScore = scoredOnly.length > 0
              ? Math.round(scoredOnly.reduce((sum, c) => sum + (c.score || 0), 0) / scoredOnly.length)
              : (d.avgScore || 0);

            return {
              ...d,
              targetEmails: cleanTargets,
              candidates: normalizedCandidates,
              candidatesCount: Math.max(cleanTargets.length, normalizedCandidates.length),
              completedCount: completedAll.length,
              avgScore,
              interviewUrl: d.interviewUrl ? d.interviewUrl.replace(/^https?:\/\/[^/]+/, origin) : d.interviewUrl
            };
          });

          safeCacheDrivesToLocalStorage(STORAGE_KEYS.COLLEGE_DRIVES, merged);
          _cachedAllMergedDrives = { drives: merged, ts: Date.now() };
          return merged;
        }
        return [];
      })().finally(() => {
        _inFlightMergedDrivesPromise = null;
      });
    }

    const mergedAll = await _inFlightMergedDrivesPromise;
    if (mergedAll.length > 0) {
      return filterForCollege(mergedAll);
    }

    return this.getCollegeDrives(collegeId);
  },

  // Check if a student is genuinely eligible to receive/view a college placement drive on their dashboard
  isStudentEligibleForDrive(studentEmail: string, drive: CollegeScheduledDrive): boolean {
    if (!studentEmail || !drive) return false;
    const cleanEmail = studentEmail.toLowerCase().trim();
    if (!cleanEmail.includes("@")) return false;

    // 1. Explicit invite list: if targetEmails is populated, ONLY those exact invited candidates are eligible
    if (drive.targetEmails && Array.isArray(drive.targetEmails) && drive.targetEmails.length > 0) {
      return drive.targetEmails.some(e => e && e.toLowerCase().trim() === cleanEmail);
    }

    // 2. Open-link sequential hiring/ambassador drives without explicit targetEmails are accessed via shared link,
    // NEVER pushed uninvited onto unrelated students' dashboards
    if (drive.interviewType === "campus_ambassador" || drive.interviewType === "role_hiring") {
      return false;
    }

    // 3. Institutional Drive Broadcast: only domain-matched college students (excluding external Gmail open-link guests)
    const driveCollege = this.getCollegeById(drive.collegeId) ||
      this.getColleges().find(c =>
        c.name.toLowerCase() === (drive.collegeName || "").toLowerCase() ||
        c.id === drive.collegeId ||
        c.slug === drive.collegeId
      );

    if (!driveCollege || !this.isEmailMatchingCollege(cleanEmail, driveCollege)) {
      return false;
    }

    if (drive.targetAudience === "all" || drive.targetAudience === "branch") {
      return true;
    }

    return false;
  },

  // Student specific view
  getStudentDrives(studentEmail: string): CollegeScheduledDrive[] {
    if (!studentEmail) return [];
    const cleanEmail = studentEmail.toLowerCase().trim();
    const studentCollege = this.getCollegeByEmail(cleanEmail);

    const allDrives: CollegeScheduledDrive[] = studentCollege
      ? this.getCollegeDrives(studentCollege.id)
      : (() => {
        try {
          const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
          return stored ? JSON.parse(stored) : [];
        } catch {
          return [];
        }
      })();

    const filtered = allDrives.filter(drive => {
      const cand = drive.candidates?.find(c => c.studentEmail.toLowerCase() === cleanEmail);
      if (cand && (cand.status === "Completed" || cand.selectionVerdict !== undefined || cand.score !== undefined)) {
        return false;
      }
      try {
        if (localStorage.getItem(`voke_feedback_submitted_${drive.id}`) === "true" ||
            localStorage.getItem(`voke_feedback_submitted_${drive.id}_${cleanEmail}`) === "true") {
          return false;
        }
      } catch (e) { }

      return this.isStudentEligibleForDrive(cleanEmail, drive);
    });

    // Deduplicate drives by college + title + targetRole (keep latest)
    const sorted = [...filtered].sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });

    const deduplicatedMap = new Map<string, CollegeScheduledDrive>();
    for (const drive of sorted) {
      const key = `${(drive.collegeId || drive.collegeName || '').toLowerCase().trim()}::${(drive.title || '').toLowerCase().trim()}::${(drive.targetRole || '').toLowerCase().trim()}`;
      if (!deduplicatedMap.has(key)) {
        deduplicatedMap.set(key, drive);
      }
    }

    return Array.from(deduplicatedMap.values());
  },

  async getStudentDrivesAsync(studentEmail: string): Promise<CollegeScheduledDrive[]> {
    if (!studentEmail) return [];
    const cleanEmail = studentEmail.toLowerCase().trim();

    // Ensure colleges from Supabase are loaded first (cross-device discovery)
    await ensureCollegesFromDb();

    // Collect ALL drives from Supabase DB + localStorage
    const allDrivesMap = new Map<string, CollegeScheduledDrive>();

    // 1. Fetch from Supabase (cross-device source of truth)
    try {
      const { data: dbDrives } = await supabase
        .from('waitlist')
        .select('*')
        .eq('status', 'college_drive_record');

      if (dbDrives && dbDrives.length > 0) {
        for (const row of dbDrives) {
          if (!row.phone_number) continue;
          try {
            const drive: CollegeScheduledDrive = JSON.parse(row.phone_number);
            if (drive && drive.id) {
              allDrivesMap.set(drive.id, drive);
            }
          } catch (pe) { }
        }
      }
    } catch (e) { }

    // 1b. Fetch candidate's own completed result locks from Supabase so finished drives don't reappear cross-device
    const completedDriveIds = new Set<string>();
    try {
      const { data: candResults } = await supabase
        .from('waitlist')
        .select('email, phone_number')
        .eq('status', 'college_candidate_result')
        .ilike('email', `%__${cleanEmail}@candidate.voke.internal`);

      if (candResults && candResults.length > 0) {
        for (const r of candResults) {
          const fromEmail = typeof r.email === 'string' && r.email.includes('__') ? r.email.split('__')[0] : '';
          if (fromEmail) completedDriveIds.add(fromEmail);
          if (r.phone_number) {
            try {
              const parsed = JSON.parse(r.phone_number);
              if (parsed?.driveId) completedDriveIds.add(parsed.driveId);
            } catch { }
          }
        }
      }
    } catch (e) { }

    // 2. Merge from localStorage
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.COLLEGE_DRIVES);
      const existing: CollegeScheduledDrive[] = stored ? JSON.parse(stored) : [];
      existing.forEach(d => {
        if (d && d.id && !allDrivesMap.has(d.id)) {
          allDrivesMap.set(d.id, d);
        }
      });
    } catch (e) { }

    // 3. Filter: strictly only drives where this student is genuinely eligible and has not completed
    const matchingDrives: CollegeScheduledDrive[] = [];
    for (const drive of allDrivesMap.values()) {
      if (completedDriveIds.has(drive.id)) {
        continue;
      }
      // Check if student already completed this drive
      const cand = drive.candidates?.find(c => c.studentEmail.toLowerCase() === cleanEmail);
      if (cand && (cand.status === "Completed" || cand.selectionVerdict !== undefined || cand.score !== undefined)) {
        continue;
      }
      try {
        if (localStorage.getItem(`voke_feedback_submitted_${drive.id}`) === "true" ||
            localStorage.getItem(`voke_feedback_submitted_${drive.id}_${cleanEmail}`) === "true") {
          continue;
        }
      } catch (e) { }

      if (this.isStudentEligibleForDrive(cleanEmail, drive)) {
        matchingDrives.push(drive);
      }
    }

    // Sort newest drives first
    matchingDrives.sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });

    // Deduplicate by college + title + targetRole (keep latest)
    const uniqueDrivesMap = new Map<string, CollegeScheduledDrive>();
    for (const drive of matchingDrives) {
      const key = `${(drive.collegeId || drive.collegeName || '').toLowerCase().trim()}::${(drive.title || '').toLowerCase().trim()}::${(drive.targetRole || '').toLowerCase().trim()}`;
      if (!uniqueDrivesMap.has(key)) {
        uniqueDrivesMap.set(key, drive);
      }
    }

    return Array.from(uniqueDrivesMap.values());
  },

  // Analytics Computation on Real Students (async Supabase-backed drives)
  async getCollegeAnalytics(collegeId: string): Promise<CollegeAnalytics> {
    const students = await this.getCollegeStudents(collegeId);
    const drives = await this.getCollegeDrivesAsync(collegeId);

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
          antiCheatViolations: cand.antiCheatViolations
        });
      }
    }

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

      const matchingSess = interviewSessions.find(s =>
        s.transcript && s.transcript.length > 0 && (
          (ev.videoUrl && s.videoUrl && ev.videoUrl === s.videoUrl) ||
          (s.interviewType === 'college_assessment' && ev.completedAt && Math.abs(new Date(s.createdAt).getTime() - new Date(ev.completedAt).getTime()) < 60 * 60 * 1000)
        )
      ) || interviewSessions.find(s => s.interviewType === 'college_assessment' && s.transcript && s.transcript.length > 0);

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

    // Dynamic competency metrics
    const detailedScores = {
      technicalAccuracy: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 1.02)) : (student.skills?.DSA || 75),
      dsa: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 0.98)) : (student.skills?.DSA || 78),
      problemSolving: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 0.95)) : (student.skills?.ProblemSolving || 72),
      systemDesign: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 0.92)) : (student.skills?.SystemDesign || 70),
      communication: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 1.05)) : (student.skills?.Communication || 80),
      confidence: primaryScore > 0 ? Math.min(100, Math.round(primaryScore * 1.01)) : 82
    };

    // 6Q Matrix
    const sixQScore = dbSessionEval?.six_q_score || {
      iq: Math.min(100, Math.round(primaryScore * 0.96)),
      eq: Math.min(100, Math.round(primaryScore * 1.02)),
      cq: Math.min(100, Math.round(primaryScore * 0.94)),
      aq: Math.min(100, Math.round(primaryScore * 0.98)),
      sq: Math.min(100, Math.round(primaryScore * 1.04)),
      mq: Math.min(100, Math.round(primaryScore * 1.01))
    };

    // Feedback, strengths & weaknesses
    let candidateFeedback = driveEvaluations.length > 0 && driveEvaluations[0].feedback
      ? driveEvaluations[0].feedback
      : (dbSessionEval?.feedback_summary || "");

    const isInvalidFeedbackText = candidateFeedback.toLowerCase().includes("invalid") || candidateFeedback.toLowerCase().includes("did not speak");
    if (!candidateFeedback || (isInvalidFeedbackText && (primaryScore >= 50 || driveEvaluations[0]?.isPassed))) {
      candidateFeedback = isReady
        ? "Demonstrated strong algorithmic reasoning, problem-solving clarity, and structured technical articulation throughout the evaluation."
        : isIntermediate
          ? "Demonstrated solid technical understanding with sound problem-solving instincts. Shows strong readiness with minor refinements in optimization and edge cases."
          : "Demonstrated fundamental technical awareness. Recommended to focus on core data structures and structured technical explanations.";
    }
    const feedbackSummary = candidateFeedback;

    const strengths = (dbSessionEval?.whats_good && Array.isArray(dbSessionEval.whats_good) && dbSessionEval.whats_good.length > 0)
      ? dbSessionEval.whats_good
      : [
        "Strong grasp of core data structures and algorithmic complexity",
        "Clear, structured technical communication",
        "Effective trade-off analysis during solution design"
      ];

    const weaknesses = (dbSessionEval?.whats_wrong && Array.isArray(dbSessionEval.whats_wrong) && dbSessionEval.whats_wrong.length > 0)
      ? dbSessionEval.whats_wrong
      : [
        "Deepen edge-case coverage in concurrent and high-scale scenarios",
        "Validate assumptions with explicit test cases earlier",
        "Practice distributed system caching and consistency trade-offs"
      ];

    return {
      student,
      overallScore: primaryScore,
      readinessStatus,
      latestAssessmentDate: driveEvaluations[0]?.completedAt || interviewSessions[0]?.createdAt || student.lastActive,
      durationMinutes: driveEvaluations[0] ? 35 : (dbSessionEval?.total_duration_seconds ? Math.ceil(dbSessionEval.total_duration_seconds / 60) : 25),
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

  // Recover full AI <-> Candidate conversation transcript across direct waitlist data,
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
          const scored = [...userSessions].sort((a: any, b: any) => {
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

      // 3. Check Supabase waitlist college_candidate_result directly (cross-device primary store, no new SQL needed)
      if (cleanEmail && cleanEmail.includes("@")) {
        const cleanDriveId = (params.driveId || "").trim();
        let candRows: any[] | null = null;
        if (cleanDriveId) {
          const { data: exactRows } = await supabase
            .from('waitlist')
            .select('phone_number, created_at')
            .eq('status', 'college_candidate_result')
            .eq('email', `${cleanDriveId}__${cleanEmail}@candidate.voke.internal`)
            .limit(1);
          candRows = exactRows;
        }
        if (!candRows || candRows.length === 0) {
          const { data: wildRows } = await supabase
            .from('waitlist')
            .select('phone_number, created_at')
            .eq('status', 'college_candidate_result')
            .ilike('email', `%__${cleanEmail}@candidate.voke.internal`)
            .order('created_at', { ascending: false })
            .limit(10);
          candRows = wildRows;
        }

        if (candRows && candRows.length > 0) {
          for (const row of candRows) {
            if (!row.phone_number) continue;
            try {
              const parsed = JSON.parse(row.phone_number);
              const tx = normalizeTranscriptEntries(parsed?.transcript);
              if (tx.length > 0) {
                return { entries: tx, source: "recorded_transcript" };
              }
            } catch { }
          }
        }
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
  durationMinutes: number;
  targetRole: string;
  interviewsCompleted: number;
  detailedScores: {
    technicalAccuracy: number;
    communication: number;
    problemSolving: number;
    confidence: number;
    systemDesign: number;
    dsa: number;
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
    antiCheatViolations?: number;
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
