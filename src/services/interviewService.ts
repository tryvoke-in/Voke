import type { AwayGap } from "@/hooks/useFaceWatch";
import { callPortal } from "@/services/collegeService";
import { supabase } from "@/integrations/supabase/client";

export interface CollegeSlot {
  id: string;
  starts_at: string;
  status: "free" | "requested" | "confirmed";
  student_email: string | null;
  student_name: string | null;
  meeting_link: string | null;
  consent_at?: string | null;
  ended_at?: string | null;
  report?: Report | null;
  analysis?: string | null;
  released_at?: string | null;
  decision?: string | null;
}

export interface InterviewPlan {
  id: string;
  role: string;
  interviewer_name: string;
  duration_min: number;
  slots: CollegeSlot[];
  interviewer_emails?: string[];
  allowed_batches?: string[];
  allowed_emails?: string[];
  criteria?: string[];
  format?: string;
}

export interface StudentInterview {
  plan: { id: string; collegeName: string; role: string; interviewerName: string; durationMin: number };
  slots: {
    id: string; startsAt: string; status: "free" | "on_hold" | "booked"; mine: boolean; meetingLink: string | null;
    canCancel?: boolean; ended?: boolean; feedbackReady?: boolean;
  }[];
}

export const INTERVIEW_FORMATS = [
  { id: "technical", label: "Technical (B.Tech, MCA)" },
  { id: "management", label: "MBA / Management" },
  { id: "marketing", label: "Marketing / Sales" },
  { id: "finance", label: "Finance" },
  { id: "hr", label: "HR round" },
  { id: "design", label: "Design" },
  { id: "other", label: "Other (type your own scores)" },
];

export interface PanelSlot {
  id: string;
  startsAt: string;
  status: "free" | "requested" | "confirmed";
  studentName: string | null;
  studentEmail: string | null;
  joined: boolean;
  hasReport: boolean;
  reportFailed?: boolean;
  sent: boolean;
  decision: string | null;
}
export interface PanelView {
  plan: { id: string; role: string; collegeName: string; durationMin: number; interviewers: string[] };
  you: string;
  slots: PanelSlot[];
}
export const viewPanel = (planId: string) => callPortal<PanelView>("panel_view", { planId });
export const actPanel = (planId: string, input: { decision: "confirm" | "release" | "add" | "remove"; slotId?: string; studentEmail?: string; startsAt?: string }) =>
  callPortal<PanelView>("panel_act", { planId, ...input });
export const viewAllPanels = () => callPortal<{ views: PanelView[] }>("panel_all").then((d) => d.views);
export const panelLink = (planId: string) => `${window.location.origin}/college/interviewer/${planId}`;

export const interviewLink = (planId: string) => `${window.location.origin}/college/interview/${planId}`;

export const formatSlot = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Every start time on the chosen days, within the daily hours, in the browser's time zone. */
export function buildStartTimes({ days, dayStart, dayEnd, durationMin, breakMin }: {
  days: Date[]; dayStart: string; dayEnd: string; durationMin: number; breakMin: number;
}): string[] {
  const times: string[] = [];
  if (!dayStart || !dayEnd || !(durationMin > 0) || !(breakMin >= 0)) return times;
  for (const day of [...days].sort((a, b) => a.getTime() - b.getTime())) {
    const at = (clock: string) => {
      const [h, m] = clock.split(":").map(Number);
      return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime();
    };
    for (let t = at(dayStart); t + durationMin * 60000 <= at(dayEnd) && times.length <= 300; t += (durationMin + breakMin) * 60000) {
      if (t > Date.now()) times.push(new Date(t).toISOString());
    }
  }
  return times;
}

export const listInterviewPlans = () => callPortal<{ plans: InterviewPlan[] }>("interview_plans").then((d) => d.plans);
export const createInterviewPlan = (plan: { role: string; interviewerName: string; interviewerEmails: string[]; format: string; criteria: string[]; durationMin: number; startTimes: string[]; allowedBatches: string[]; allowedEmails: string[] }) =>
  callPortal<{ planId: string }>("create_interview_plan", { plan });
/** Changes any part of an interview. Its links stay the same. */
export const updateInterviewPlan = (input: {
  planId: string; role: string; interviewerName: string; interviewerEmails: string[]; format: string; criteria: string[]; durationMin: number; allowedBatches: string[]; allowedEmails: string[];
  addTimes: string[]; removeSlotIds: string[]; moves: { slotId: string; startsAt: string }[];
}) =>
  callPortal("update_interview_plan", input);
export const interviewScores = (planId: string) =>
  callPortal<{ ratings: (Rating & { slotId: string })[] }>("interview_scores", { planId }).then((d) => d.ratings);
/** Batches the college itself gave its students, with how many are in each. */
export const rosterBatches = async () => {
  const { students } = await callPortal<{ students: { batch?: string; enrollmentType?: string }[] }>("students");
  const count = new Map<string, number>();
  for (const s of students) if (s.enrollmentType === "manual" && s.batch) count.set(s.batch, (count.get(s.batch) || 0) + 1);
  return Array.from(count, ([name, n]) => ({ name, students: n })).sort((a, b) => a.name.localeCompare(b.name));
};
export const splitEmails = (text: string) => text.split(/[,;\s]+/).filter(Boolean);
export const deleteInterviewPlan = (planId: string) => callPortal("delete_interview_plan", { planId });
export const decideInterviewSlot = (input: { slotId: string; studentEmail: string; decision: "confirm" | "release"; meetingLink?: string }) =>
  callPortal("decide_interview_slot", input);

export const viewInterview = (planId: string) => callPortal<StudentInterview>("interview_view", { planId });
export const bookInterview = (planId: string, slotId: string, name: string) =>
  callPortal<StudentInterview>("interview_book", { planId, slotId, name });
export const cancelInterview = (planId: string) => callPortal<StudentInterview>("interview_cancel", { planId });

export interface Report {
  summary: string;
  studentSummary: string;
  strengths: string[];
  improvements: string[];
  scores: { name: string; score: number | null }[];
  questions: { question: string; answer: string; comment: string }[];
  verbal?: string[];
  speaking?: string[];
  nonverbal?: string[];
  alerts?: string[];
  /** What each improvement is based on. */
  evidence?: { text: string; quote: string; part: number; seconds: number }[];
  timeline?: { part: number; seconds: number; note: string }[];
}

export interface Rating { author: string; scores: Record<string, number>; opinion: "select" | "hold" | "reject" | null }
export interface CandidateProfile {
  name: string; email: string; branch: string; batch: string; targetRole: string;
  github: string | null; linkedin: string | null; resume: string | null;
}

export interface RoomInfo {
  code: string;
  codeLanguage: string;
  criteria?: string[];
  myRating?: Rating | null;
  otherRatings?: Rating[];
  hiddenRatings?: number;
  isHost: boolean;
  ended: boolean;
  version?: number;
  myName: string;
  planId: string;
  otherNotes?: { author: string; text: string }[];
  open: boolean;
  startsAt: string;
  durationMin: number;
  role: string;
  collegeName: string;
  interviewerName: string;
  studentName: string;
  notes: boolean;
  roomId: string | null;
  meetingLink: string | null;
  report?: Report | null;
  analysis?: "running" | "done" | "failed" | null;
  analysisError?: string | null;
  partsWatched?: number;
  videos?: string[];
  privateNotes?: string;
  decision?: string | null;
  released?: boolean;
  lines?: { speaker: string; text: string; part?: number; seconds?: number }[];
  result?: { summary: string; strengths: string[]; improvements: string[]; decision: string };
}

export interface MyInterviews {
  asCandidate: { slotId: string; planId: string; role: string; collegeName: string; startsAt: string; state: "waiting" | "confirmed" | "expired" | "pending" | "feedback" }[];
  asInterviewer: { planId: string; role: string; collegeName: string; upcoming: number; nextAt: string | null }[];
}
export const myInterviews = () => callPortal<MyInterviews>("my_interviews");

export const roomCalls = (slotId: string) => {
  const base = { slotId };
  return {
    info: () => callPortal<RoomInfo>("room_info", base),
    analyse: (privateNotes: string) => callPortal("room_analyse", { ...base, privateNotes }),
    saveVideo: async (part: Blob, mime: string, started: number, away: AwayGap[]) => {
      const target = await callPortal<{ path: string; token: string }>("room_upload", { ...base, mime });
      const { error } = await supabase.storage.from("interview-videos").uploadToSignedUrl(target.path, target.token, part, { contentType: mime });
      if (error) throw error;
      // The video is safe now. If this message is lost the server still finds the part, only without the face check.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return void (await callPortal("room_part", { ...base, path: target.path, ageMs: Date.now() - started, away }));
        } catch (e) {
          console.warn("[recording]", (e as Error).message);
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        }
      }
    },
    consent: (allow: boolean) => callPortal("room_consent", { ...base, allow }),
    report: (privateNotes: string) => callPortal<{ report: Report; version: number }>("room_report", { ...base, privateNotes }),
    end: (reopen = false) => callPortal("room_end", { ...base, reopen }),
    profile: () => callPortal<{ profile: CandidateProfile }>("room_profile", base),
    rate: (scores: Record<string, number>, opinion: string) => callPortal("room_rate", { ...base, scores, opinion }),
    chat: (text: string) => callPortal("room_chat", { ...base, text }),
    code: (code: string, language: string) => callPortal("room_code", { ...base, code, language }),
    note: (privateNotes: string) => callPortal("room_note", { ...base, privateNotes }),
    save: (input: { report: Report | null; privateNotes: string; decision: string; release: boolean; version: number }) =>
      callPortal<{ version: number }>("room_save", { ...base, ...input }),
  };
};
