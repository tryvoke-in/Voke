/**
 * Team hiring: the shared workspace, candidate page, interview rounds, scorecards and offers.
 * Everything goes through the hire_* database functions in supabase/migrations/20261231000000_hire_team_pipeline.sql,
 * which check the caller's role. Hiding a button here is a courtesy, not the protection.
 */
import { supabase } from "@/integrations/supabase/client";
import { ApplicationStatus, HIRE_DATA_CHANGED, JobApplication, invokeFunction } from "@/services/hireJobsService";

export type Role = "admin" | "recruiter" | "hiring_manager" | "interviewer";
export const ROLES: { value: Role; label: string; can: string }[] = [
  { value: "admin", label: "Admin", can: "Everything, including the team" },
  { value: "recruiter", label: "Recruiter", can: "Jobs, candidates, interviews and offers" },
  { value: "hiring_manager", label: "Hiring manager", can: "Reviews and moves candidates, approves offers" },
  { value: "interviewer", label: "Interviewer", can: "Only the candidates they interview" },
];
export const roleLabel = (role: Role) => ROLES.find((r) => r.value === role)?.label ?? role;

export interface Member { id: string; name: string; email: string; role: Role; joined: boolean; invite_token: string | null }
export interface Workspace {
  me: { id: string; name: string; role: Role; ref_code: string };
  company: { id: string; name: string; slug: string };
  team: Member[];
}

export type Verdict = "strong_yes" | "yes" | "no" | "strong_no";
export const VERDICTS: { value: Verdict; label: string; style: string }[] = [
  { value: "strong_yes", label: "Strong yes", style: "bg-emerald-100 text-emerald-900" },
  { value: "yes", label: "Yes", style: "bg-emerald-50 text-emerald-800" },
  { value: "no", label: "No", style: "bg-rose-50 text-rose-800" },
  { value: "strong_no", label: "Strong no", style: "bg-rose-100 text-rose-900" },
];

export interface Panelist {
  member_id: string | null; name: string; submitted: boolean;
  /** True while the viewer still owes their own scorecard. */
  hidden?: boolean;
  verdict?: Verdict | null; ratings?: Record<string, number> | null; feedback?: string | null;
}
export interface Round {
  id: string; name: string; duration_min: number; slots: string[]; starts_at: string | null; meeting_link: string | null;
  criteria: string[]; token: string | null; panel: Panelist[];
}
export interface Offer {
  id: string; version: number; annual_ctc: number; joining_date: string; letter: string; approver_id: string | null; approver: string;
  status: "pending" | "approved" | "returned" | "sent" | "accepted" | "declined" | "replaced";
  comment: string | null; signed_name: string | null; answered_at: string | null; token: string | null; created_at: string;
}
export interface Candidate {
  application: JobApplication & { referrer: string | null };
  job: { id: string; title: string; company_name: string };
  notes: { id: string; author: string; body: string; created_at: string; mine: boolean | null }[];
  events: { id: number; actor: string; kind: string; detail: string; created_at: string }[];
  rounds: Round[];
  offers: Offer[];
}
interface Item { application_id: string; candidate: string; job: string }
export interface Home {
  approvals: (Item & { ctc: number })[];
  interviews: (Item & { round: string; starts_at: string; duration_min: number; meeting_link: string | null })[];
  mentions: (Item & { author: string; body: string; created_at: string })[];
  funnel: ({ job_id: string; title: string; total: number } & Record<Exclude<ApplicationStatus, "rejected">, number>)[];
  sources: { source: string; total: number; hired: number }[];
}
export interface PublicRound {
  candidate: string; company: string; job: string; round: string; duration_min: number; slots: string[]; starts_at: string | null; meeting_link: string | null;
}
export interface PublicOffer {
  candidate: string; company: string; job: string; letter: string; annual_ctc: number; joining_date: string;
  status: "sent" | "accepted" | "declined"; signed_name: string | null; answered_at: string | null;
}
export interface Careers {
  company: string;
  jobs: { public_id: string; title: string; department: string | null; location: string | null; work_mode: string | null; employment_type: string }[];
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (supabase as any).rpc(name, args);
  if (error) {
    throw new Error(error.code === "PGRST202" ? "Team hiring isn't set up yet. Apply the hire_team_pipeline migration, then reload."
      : error.code === "22P02" ? "That link isn't valid." : error.message);
  }
  return data as T;
}
/** For changes that move the sidebar counts too. */
const change = async (name: string, args: Record<string, unknown>) => {
  const result = await rpc<any>(name, args);
  window.dispatchEvent(new Event(HIRE_DATA_CHANGED));
  return result;
};

export const hireTeamService = {
  /** The caller's workspace. Creates one when a company name is given and they have none. */
  workspace: (name?: string) => rpc<Workspace | null>("hire_workspace", { p_name: name ?? null }),
  saveSettings: (company: string, name: string) => rpc<void>("hire_update_settings", { p_company: company, p_name: name }),
  home: () => rpc<Home>("hire_home"),

  invite: (email: string, name: string, role: Role) => rpc<string>("hire_invite", { p_email: email, p_name: name, p_role: role }),
  setRole: (member: string, role: Role) => rpc<void>("hire_set_role", { p_member: member, p_role: role }),
  removeMember: (member: string) => rpc<void>("hire_remove_member", { p_member: member }),
  inviteInfo: (token: string) => rpc<{ company: string; email: string; role: Role } | null>("hire_invite_info", { p_token: token }),
  join: (token: string) => rpc<void>("hire_join", { p_token: token }),

  candidate: (id: string) => rpc<Candidate>("hire_candidate", { p_app: id }),
  addNote: (id: string, body: string, mentions: string[]) => rpc<void>("hire_add_note", { p_app: id, p_body: body, p_mentions: mentions }),
  deleteNote: (id: string) => rpc<void>("hire_delete_note", { p_note: id }),
  screen: (id: string) => invokeFunction("hire-assist", { kind: "screen", id }),

  addRound: (id: string, r: { name: string; duration: number; slots: string[]; interviewers: string[]; criteria: string[]; link: string }): Promise<string> =>
    change("hire_add_round", { p_app: id, p_name: r.name, p_duration: r.duration, p_slots: r.slots, p_interviewers: r.interviewers, p_criteria: r.criteria, p_link: r.link || null }),
  reschedule: (round: string, slots: string[]) => rpc<void>("hire_reschedule_round", { p_round: round, p_slots: slots }),
  cancelRound: (round: string) => rpc<void>("hire_cancel_round", { p_round: round }),
  scorecard: (round: string, verdict: Verdict, ratings: Record<string, number>, feedback: string) =>
    rpc<void>("hire_submit_scorecard", { p_round: round, p_verdict: verdict, p_ratings: ratings, p_feedback: feedback }),

  saveOffer: (id: string, o: { ctc: number; joining: string; letter: string; approver: string }) =>
    change("hire_save_offer", { p_app: id, p_ctc: o.ctc, p_joining: o.joining, p_letter: o.letter, p_approver: o.approver }),
  decideOffer: (offer: string, approve: boolean, comment?: string) => rpc<void>("hire_decide_offer", { p_offer: offer, p_approve: approve, p_comment: comment ?? null }),
  sendOffer: (offer: string) => rpc<string>("hire_send_offer", { p_offer: offer }),

  /** False when the email didn't go out. The caller then offers the link to copy. */
  async email(what: "invite" | "round" | "offer", id: string): Promise<boolean> {
    try { return (await invokeFunction<{ sent: boolean }>("hire-assist", { kind: "email", what, id })).sent; }
    catch { return false; }
  },

  publicRound: (token: string) => rpc<PublicRound | null>("hire_public_round", { p_token: token }),
  pickSlot: (token: string, slot: string) => rpc<void>("hire_pick_slot", { p_token: token, p_slot: slot }),
  publicOffer: (token: string) => rpc<PublicOffer | null>("hire_public_offer", { p_token: token }),
  answerOffer: (token: string, accept: boolean, name: string) => rpc<void>("hire_answer_offer", { p_token: token, p_accept: accept, p_name: name }),
  careers: (slug: string) => rpc<Careers | null>("hire_careers", { p_slug: slug }),
};
