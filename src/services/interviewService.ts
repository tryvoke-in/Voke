import { callPortal } from "@/services/collegeService";

export interface CollegeSlot {
  id: string;
  starts_at: string;
  status: "free" | "requested" | "confirmed";
  student_email: string | null;
  student_name: string | null;
  meeting_link: string | null;
}

export interface InterviewPlan {
  id: string;
  role: string;
  interviewer_name: string;
  duration_min: number;
  slots: CollegeSlot[];
  host_key: string;
}

export interface StudentInterview {
  plan: { id: string; collegeName: string; role: string; interviewerName: string; durationMin: number };
  slots: { id: string; startsAt: string; status: "free" | "on_hold" | "booked"; mine: boolean; meetingLink: string | null }[];
}

export const interviewLink = (planId: string) => `${window.location.origin}/college/interview/${planId}`;

export const formatSlot = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Every start time between the two dates, within the daily hours, in the browser's time zone. */
export function buildStartTimes(input: {
  from: string; to: string; dayStart: string; dayEnd: string; durationMin: number; breakMin: number;
}): string[] {
  const { from, to, dayStart, dayEnd, durationMin, breakMin } = input;
  const times: string[] = [];
  if (!from || !to || !dayStart || !dayEnd || !(durationMin > 0) || !(breakMin >= 0)) return times;
  const last = new Date(`${to}T00:00`);
  for (const day = new Date(`${from}T00:00`); day <= last && times.length <= 300; day.setDate(day.getDate() + 1)) {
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
export const createInterviewPlan = (plan: { role: string; interviewerName: string; interviewerEmail: string; durationMin: number; startTimes: string[] }) =>
  callPortal<{ planId: string }>("create_interview_plan", { plan });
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
  scores: { technical: number | null; problemSolving: number | null; communication: number | null };
  questions: { question: string; answer: string; comment: string }[];
}

export interface RoomInfo {
  isHost: boolean;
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
  privateNotes?: string;
  decision?: string | null;
  released?: boolean;
  lines?: { speaker: string; text: string }[];
  result?: { summary: string; strengths: string[]; improvements: string[]; decision: string };
}

export const roomCalls = (slotId: string, hostKey?: string) => {
  const base = { slotId, hostKey };
  return {
    info: () => callPortal<RoomInfo>("room_info", base),
    consent: (allow: boolean) => callPortal("room_consent", { ...base, allow }),
    audio: (audio: string, mime: string, ageMs: number) => callPortal("room_audio", { ...base, audio, mime, ageMs }),
    report: (privateNotes: string) => callPortal<{ report: Report }>("room_report", { ...base, privateNotes }),
    save: (input: { report: Report | null; privateNotes: string; decision: string; release: boolean }) =>
      callPortal("room_save", { ...base, ...input }),
  };
};
