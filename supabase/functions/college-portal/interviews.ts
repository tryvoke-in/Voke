/**
 * Human interview booking. The caller has already been identified by handler.ts:
 * college actions get the signed-in college, student actions get the signed-in email.
 */
import { ApiError } from "./errors.ts";
import { FORMATS } from "./formats.ts";
import type { Mail } from "./notify.ts";
import type { Videos } from "./videos.ts";
import { removeOldVideos } from "./cleanup.ts";

type Json = Record<string, any>;

const PLANS = "human_interview_plans";
export const SLOTS = "human_interview_slots";
const SITE = "https://www.tryvoke.in";
const roomLink = (slotId: string) => `${SITE}/college/interview-room/${slotId}`;
const when = (iso: string) =>
  `${new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short" })} (India time)`;

/** Everything tied to one student's booking, wiped when the time becomes free again. */
const freed = () => ({
  status: "free", student_email: null, student_name: null, student_id: null, code: null, code_language: null, meeting_link: null, consent_at: null,
  reminder_id: null, booked_at: null, ended_at: null, videos_deleted_at: null, report_version: 0, analysis: null, analysis_error: null, merge_at: null, merge_tries: 0, report: null, private_notes: null, decision: null, released_at: null, room_id: crypto.randomUUID(),
});

async function clearBooking(db: any, mail: Mail, videos: Videos, slot: Json) {
  // A storage hiccup must not leave the booking half released; the next cleanup retries.
  await videos.removeFolder(slot.id).catch((e) => console.warn("[college-portal] delete recording:", e.message));
  if (slot.reminder_id) await mail.cancel(slot.reminder_id);
  for (const table of ["human_interview_lines", "human_interview_notes", "human_interview_parts"]) {
    check((await db.from(table).delete().eq("slot_id", slot.id)).error, "delete notes");
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SLOTS = 300;
/** Students may give up a booking until this long before it starts. */
const CANCEL_NOTICE_MS = 24 * 60 * 60 * 1000;
const UNDO_MS = 60 * 60 * 1000;

export function check(error: any, what: string) {
  if (error) {
    console.error(`[college-portal] ${what}:`, error.message);
    throw new ApiError(500, "Could not reach the college database. Please try again.");
  }
}

export function requireId(value: unknown): string {
  const id = String(value ?? "");
  if (!UUID.test(id)) throw new ApiError(400, "This interview link is not valid.");
  return id;
}

const short = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);

function meetingLink(value: unknown): string | null {
  const url = short(value, 500);
  if (!url) return null;
  if (!/^https:\/\/\S+$/.test(url)) throw new ApiError(400, "The meeting link must start with https://");
  return url;
}

async function slotsOf(db: any, planIds: string[]): Promise<Json[]> {
  if (!planIds.length) return [];
  const all: Json[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(SLOTS).select("*").in("plan_id", planIds)
      .order("starts_at", { ascending: true }).order("id", { ascending: true }).range(from, from + 999);
    check(error, "load slots");
    all.push(...(data || []));
    if (!data || data.length < 1000) return all;
  }
}

export async function findPlan(db: any, planId: unknown): Promise<Json> {
  const { data, error } = await db.from(PLANS).select("*").eq("id", requireId(planId)).maybeSingle();
  check(error, "load plan");
  if (!data) throw new ApiError(404, "This interview is no longer open.");
  return data;
}

// ─── College ─────────────────────────────────────────────────────────────────

export async function listPlans(db: any, collegeId: string, videos: Videos, background: (job: Promise<unknown>) => void) {
  const { data, error } = await db.from(PLANS).select("*").eq("college_id", collegeId)
    .order("created_at", { ascending: false }).limit(100);
  check(error, "load plans");
  const slots = await slotsOf(db, (data || []).map((p: Json) => p.id));
  removeOldVideos(db, videos, slots, background);
  return { plans: (data || []).map((p: Json) => ({ ...p, slots: slots.filter((s) => s.plan_id === p.id) })) };
}

const emailList = (value: unknown): string[] => Array.from(new Set<string>(
  (Array.isArray(value) ? value : []).map((e: unknown) => short(e, 254).toLowerCase()).filter(Boolean),
));
const isEmail = (e: string) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e);

function readEmails(value: unknown): string[] {
  const emails = emailList(value);
  if (!emails.length || emails.length > 5 || !emails.every(isEmail)) {
    throw new ApiError(400, "Enter 1 to 5 valid interviewer emails, separated by commas.");
  }
  return emails;
}

const MAX_STUDENT_EMAILS = 500;
/** Students let in by email, whatever their email address is. */
function readStudentEmails(value: unknown, interviewers: string[]): string[] {
  const emails = emailList(value);
  const bad = emails.find((e) => !isEmail(e));
  if (bad) throw new ApiError(400, `"${bad}" is not a valid student email.`);
  if (emails.length > MAX_STUDENT_EMAILS) throw new ApiError(400, `You can add up to ${MAX_STUDENT_EMAILS} student emails.`);
  const both = emails.find((e) => interviewers.includes(e));
  if (both) throw new ApiError(400, `${both} is an interviewer, so it cannot also be a student here.`);
  return emails;
}

const readBatches = (value: unknown): string[] =>
  Array.from(new Set<string>((Array.isArray(value) ? value : []).map((b: unknown) => short(b, 40)).filter(Boolean))).slice(0, 50);

/** The job, length and scores of an interview, checked the same way when it is made and when it is edited. */
function readDetails(input: Json) {
  const role = short(input?.role);
  const interviewer = short(input?.interviewerName);
  const duration = Number(input?.durationMin);
  if (!role || !interviewer) throw new ApiError(400, "Enter the job role and the interviewer's name.");
  if (!Number.isInteger(duration) || duration < 10 || duration > 180) {
    throw new ApiError(400, "Interview length must be 10 to 180 minutes.");
  }
  const format = String(input?.format || "technical");
  const criteria: string[] = format === "other"
    ? Array.from(new Set<string>((Array.isArray(input?.criteria) ? input.criteria : []).map((c: unknown) => short(c, 40)).filter(Boolean)))
    : Object.hasOwn(FORMATS, format) ? FORMATS[format] : [];
  if (format === "other" && (criteria.length < 3 || criteria.length > 5)) {
    throw new ApiError(400, "Type 3 to 5 different score names, separated by commas.");
  }
  if (!criteria.length) throw new ApiError(400, "Choose an interview type.");
  const interviewers = readEmails(input?.interviewerEmails);
  return {
    role, interviewer_name: interviewer, interviewer_emails: interviewers, duration_min: duration, format, criteria,
    allowed_batches: readBatches(input?.allowedBatches), allowed_emails: readStudentEmails(input?.allowedEmails, interviewers),
  };
}

function readTimes(value: unknown): number[] {
  const parsed = (Array.isArray(value) ? value : []).map((t) => Date.parse(String(t)));
  if (parsed.some((t) => !Number.isFinite(t) || t <= Date.now())) throw new ApiError(400, "Every time slot must be in the future.");
  return Array.from(new Set(parsed)).sort((a, b) => a - b);
}

/**
 * Changes anything about an interview: its details, its free times (addTimes, removeSlotIds) and when a booked
 * one happens (moves). The id stays, so links already sent keep working. Fields left out stay as they are.
 */
export async function updatePlan(db: any, mail: Mail, collegeId: string, input: Json) {
  const plan = await findPlan(db, input?.planId);
  if (plan.college_id !== collegeId) throw new ApiError(404, "Interview not found.");
  const details = readDetails({
    role: plan.role, durationMin: plan.duration_min, format: plan.format, criteria: plan.criteria,
    allowedBatches: plan.allowed_batches, allowedEmails: plan.allowed_emails, ...input,
  });
  const slots = await slotsOf(db, [plan.id]);
  const byId = new Map(slots.map((s) => [s.id, s]));
  const adds = readTimes(input.addTimes);
  const removeIds: string[] = Array.from(new Set<string>((Array.isArray(input.removeSlotIds) ? input.removeSlotIds : []).map(requireId)));
  if (removeIds.some((id) => byId.get(id) && byId.get(id)!.status !== "free")) {
    throw new ApiError(409, "Someone just booked a time you removed. Release that booking first.");
  }
  const moves = (Array.isArray(input.moves) ? input.moves : []).map((m: Json) => {
    const slot = byId.get(requireId(m?.slotId));
    if (!slot || slot.status === "free") throw new ApiError(409, "A booking you moved was released. Please refresh.");
    if (Date.parse(slot.starts_at) <= Date.now() || slot.consent_at) throw new ApiError(409, "An interview that has started cannot be moved.");
    return { slot, at: readTimes([m.startsAt])[0] };
  }).filter((m: { slot: Json; at: number }) => m.at !== Date.parse(m.slot.starts_at));

  const longest = Math.max(plan.duration_min, details.duration_min) * 60_000;
  if (details.duration_min !== plan.duration_min && slots.some((s) => s.status === "confirmed" && !s.ended_at &&
    Date.parse(s.starts_at) <= Date.now() && Date.now() < Date.parse(s.starts_at) + longest)) {
    throw new ApiError(409, "An interview is going on now. Change the length after it ends.");
  }
  const kept = slots.filter((s) => !removeIds.includes(s.id));
  if (moves.some((m: { slot: Json; at: number }) => kept.some((s) => s.id !== m.slot.id && Date.parse(s.starts_at) === m.at))) {
    throw new ApiError(409, "You moved a booking onto a time that is already used. Remove that time first.");
  }
  if (kept.length + adds.length > MAX_SLOTS || kept.length + adds.length < 1) {
    throw new ApiError(400, `An interview needs 1 to ${MAX_SLOTS} time slots.`);
  }
  if (adds.length || moves.length || details.duration_min > plan.duration_min) {
    const movedTo = new Map(moves.map((m: { slot: Json; at: number }) => [m.slot.id, m.at]));
    const ahead = [...kept.map((s) => (movedTo.get(s.id) as number) ?? Date.parse(s.starts_at)), ...adds]
      .filter((t) => t + details.duration_min * 60_000 > Date.now()).sort((a, b) => a - b);
    if (ahead.some((t, i) => i > 0 && t - ahead[i - 1] < details.duration_min * 60_000)) {
      throw new ApiError(409, `Some times are less than ${details.duration_min} minutes apart. Remove or move them first.`);
    }
  }

  if (removeIds.length) {
    const wanted = removeIds.filter((id) => byId.has(id));
    const { data, error } = await db.from(SLOTS).delete().in("id", wanted).eq("plan_id", plan.id).eq("status", "free").select("id");
    check(error, "remove slots");
    if ((data?.length || 0) < wanted.length) throw new ApiError(409, "Someone just booked a time you removed. Please check the times and save again.");
  }
  for (const { slot, at } of moves) {
    const startsAt = new Date(at).toISOString();
    const { data, error } = await db.from(SLOTS).update({ starts_at: startsAt, reminder_id: null })
      .eq("id", slot.id).eq("student_email", slot.student_email).select("id");
    if (error?.code === "23505") throw new ApiError(409, "You moved a booking onto a time that is already used. Remove that time first.");
    check(error, "move booking");
    if (!data?.length) throw new ApiError(409, "A booking you moved has changed. Please refresh.");
    if (slot.reminder_id) await mail.cancel(slot.reminder_id);
    const text = [`The ${details.role} interview moved from ${when(slot.starts_at)} to ${when(startsAt)}.`];
    await mail.send(slot.student_email, `New time: ${details.role} interview`, text, `${SITE}/college/interview/${plan.id}`);
    for (const interviewer of details.interviewer_emails) {
      await mail.send(interviewer, `New time: ${details.role} interview with ${slot.student_name}`, text, `${SITE}/college/interviewer/${plan.id}`);
    }
    if (slot.status === "confirmed") await remind(db, mail, details.role, { ...slot, starts_at: startsAt });
  }
  if (adds.length) {
    const { error } = await db.from(SLOTS).insert(adds.map((t) => ({ plan_id: plan.id, starts_at: new Date(t).toISOString() })));
    if (error?.code === "23505") throw new ApiError(409, "One of the new times already exists. Please refresh.");
    check(error, "add slots");
  }
  check((await db.from(PLANS).update(details).eq("id", plan.id)).error, "update plan");
  return { saved: true };
}

/** One email an hour before a confirmed interview. */
async function remind(db: any, mail: Mail, role: string, slot: Json) {
  const at = Date.parse(slot.starts_at) - 60 * 60_000;
  if (at <= Date.now() || at >= Date.now() + 29 * 24 * 60 * 60_000) return;
  const reminder = await mail.send(slot.student_email, `In 1 hour: ${role} interview`,
    [`Your interview starts at ${when(slot.starts_at)}.`], roomLink(slot.id), new Date(at).toISOString());
  if (reminder) check((await db.from(SLOTS).update({ reminder_id: reminder }).eq("id", slot.id)).error, "save reminder");
}

/** Every interviewer's own scores, for the results file. */
export async function planScores(db: any, collegeId: string, planId: unknown) {
  const plan = await findPlan(db, planId);
  if (plan.college_id !== collegeId) throw new ApiError(404, "Interview not found.");
  const ids = (await slotsOf(db, [plan.id])).filter((s) => s.status !== "free").map((s) => s.id);
  const ratings: Json[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("human_interview_notes").select("slot_id, author, scores, opinion").in("slot_id", ids.slice(i, i + 100));
    check(error, "load scores");
    ratings.push(...(data || []).filter((r: Json) => r.scores)
      .map((r: Json) => ({ slotId: r.slot_id, author: r.author, scores: r.scores, opinion: r.opinion })));
  }
  return { ratings };
}

export async function createPlan(db: any, college: Json, input: Json) {
  const details = readDetails(input);
  const starts = readTimes(input?.startTimes);
  if (!starts.length || starts.length > MAX_SLOTS) {
    throw new ApiError(400, `Choose dates and hours that give 1 to ${MAX_SLOTS} time slots.`);
  }
  const { data: plan, error } = await db.from(PLANS)
    .insert({ college_id: college.id, college_name: short(college.name, 200), ...details }).select("*").single();
  check(error, "create plan");

  const { error: slotError } = await db.from(SLOTS)
    .insert(starts.map((t) => ({ plan_id: plan.id, starts_at: new Date(t).toISOString() })));
  if (slotError) await db.from(PLANS).delete().eq("id", plan.id);
  check(slotError, "create slots");
  return { planId: plan.id };
}

export async function deletePlan(db: any, mail: Mail, videos: Videos, collegeId: string, planId: unknown) {
  const plan = await findPlan(db, planId);
  if (plan.college_id !== collegeId) throw new ApiError(404, "Interview not found.");
  for (const slot of await slotsOf(db, [plan.id])) {
    if (slot.reminder_id) await mail.cancel(slot.reminder_id);
    await videos.removeFolder(slot.id);
  }
  const { data, error } = await db.from(PLANS).delete().eq("id", requireId(planId)).eq("college_id", collegeId).select("id");
  check(error, "delete plan");
  if (!data?.length) throw new ApiError(404, "Interview not found.");
  return { deleted: true };
}

/** Confirm a requested time (or update its meeting link), or release it for someone else. */
export async function decideSlot(db: any, mail: Mail, videos: Videos, collegeId: string, input: Json) {
  const { data: slot, error } = await db.from(SLOTS).select("*").eq("id", requireId(input.slotId)).maybeSingle();
  check(error, "load slot");
  const plan = slot ? await findPlan(db, slot.plan_id) : null;
  if (!plan || plan.college_id !== collegeId) throw new ApiError(404, "Time slot not found.");
  if (!["confirm", "release"].includes(input.decision)) throw new ApiError(400, "Unknown decision.");
  if (input.decision === "confirm" && slot.status !== "confirmed" && Date.parse(slot.starts_at) <= Date.now()) {
    throw new ApiError(409, "That time has passed. Release it so the student can pick another.");
  }
  const changes = input.decision === "confirm"
    ? { status: "confirmed", meeting_link: meetingLink(input.meetingLink) }
    : freed();
  // Matching the student too means a slot that changed hands meanwhile is left alone.
  const { data: saved, error: saveError } = await db.from(SLOTS).update(changes)
    .eq("id", slot.id).eq("student_email", String(input.studentEmail ?? "")).select("id");
  check(saveError, "save decision");
  if (!saved?.length) throw new ApiError(409, "This booking changed. Please refresh.");
  const student = slot.student_email;
  if (input.decision === "release") {
    await clearBooking(db, mail, videos, slot);
    for (const interviewer of plan.interviewer_emails || []) {
      await mail.send(interviewer, `Cancelled: ${plan.role} interview`, [`The interview on ${when(slot.starts_at)} was released.`],
        `${SITE}/college/interviewer/${plan.id}`);
    }
    await mail.send(student, `Please pick another time: ${plan.role} interview`,
      [`Your ${plan.role} interview time on ${when(slot.starts_at)} was released by ${plan.college_name}.`], `${SITE}/college/interview/${plan.id}`);
  } else if (slot.status !== "confirmed") {
    for (const interviewer of plan.interviewer_emails || []) {
      await mail.send(interviewer, `Confirmed: ${plan.role} interview with ${slot.student_name}`,
        [`${slot.student_name} on ${when(slot.starts_at)}, ${plan.duration_min} minutes.`, "The room opens 10 minutes early."],
        `${SITE}/college/interviewer/${plan.id}`);
    }
    await mail.send(student, `Confirmed: ${plan.role} interview`,
      [`Your interview with ${plan.interviewer_name} is confirmed for ${when(slot.starts_at)}.`, "The room opens 10 minutes early."], roomLink(slot.id));
    await remind(db, mail, plan.role, slot);
  }
  return { saved: true };
}

// ─── "My interviews" ─────────────────────────────────────────────────────────

/** Everything a signed-in person has coming up, as candidate or interviewer. Stands in for email. */
export async function myInterviews(db: any, email: string) {
  const [booked, panel] = await Promise.all([
    db.from(SLOTS).select("*").eq("student_email", email).order("starts_at", { ascending: false }).limit(20),
    db.from(PLANS).select("*").contains("interviewer_emails", [email]).order("created_at", { ascending: false }).limit(20),
  ]);
  check(booked.error, "my bookings");
  check(panel.error, "my panels");
  const plans = new Map<string, Json>();
  if (booked.data?.length) {
    const { data, error } = await db.from(PLANS).select("*").in("id", booked.data.map((s: Json) => s.plan_id));
    check(error, "my plans");
    for (const p of data || []) plans.set(p.id, p);
  }
  const recent = Date.now() - 30 * 24 * 60 * 60_000;
  const panelSlots = await slotsOf(db, (panel.data || []).map((p: Json) => p.id));
  return {
    asCandidate: (booked.data || []).filter((s: Json) => plans.has(s.plan_id) && Date.parse(s.starts_at) > recent).map((s: Json) => {
      const plan = plans.get(s.plan_id)!;
      return {
        slotId: s.id, planId: plan.id, role: plan.role, collegeName: plan.college_name, startsAt: s.starts_at,
        state: s.released_at ? "feedback" : expired(s) ? "expired" : s.status === "requested" ? "waiting"
          : isOver(s, plan) ? "pending" : "confirmed",
      };
    }),
    asInterviewer: (panel.data || []).map((plan: Json) => {
      const open = panelSlots.filter((s) => s.plan_id === plan.id && s.status !== "free" && !isOver(s, plan));
      return {
        planId: plan.id, role: plan.role, collegeName: plan.college_name,
        upcoming: open.length, nextAt: open.find((s) => s.status === "confirmed")?.starts_at || null,
      };
    }),
  };
}

// ─── Interviewer ─────────────────────────────────────────────────────────────

async function panelPlan(db: any, planId: unknown, email: string, collegeId: string | null) {
  const plan = await findPlan(db, planId);
  if (!(plan.interviewer_emails || []).includes(email) && collegeId !== plan.college_id) {
    throw new ApiError(email ? 403 : 401, `Sign in with the official email your college added for you.${email ? ` You are signed in as ${email}.` : ""}`);
  }
  return plan;
}

/** An interviewer's dashboard: every time on the plan and where each interview stands. */
export async function panelView(
  db: any, planId: unknown, email: string, collegeId: string | null, opened?: (plan: Json) => void,
) {
  const plan = await panelPlan(db, planId, email, collegeId);
  opened?.(plan);
  return { ...describePlan(plan, await slotsOf(db, [plan.id])), you: email };
}

/** Every interview this person is on the panel of, whichever college made it. */
export async function panelAll(db: any, email: string, opened: (plans: Json[]) => void) {
  const { data, error } = await db.from(PLANS).select("*").contains("interviewer_emails", [email])
    .order("created_at", { ascending: false }).limit(50);
  check(error, "load panels");
  const plans: Json[] = data || [];
  if (plans.length) opened(plans);
  const slots = await slotsOf(db, plans.map((p) => p.id));
  return { views: plans.map((p) => ({ ...describePlan(p, slots.filter((s) => s.plan_id === p.id)), you: email })) };
}

function describePlan(plan: Json, slots: Json[]) {
  return {
    plan: {
      id: plan.id, role: plan.role, collegeName: plan.college_name, durationMin: plan.duration_min,
      interviewers: plan.interviewer_emails || [],
    },
    slots: slots.map((s) => ({
      id: s.id, startsAt: s.starts_at, status: s.status, studentName: s.student_name, studentEmail: s.student_email,
      joined: !!s.consent_at, hasReport: !!s.report, reportFailed: !s.report && s.analysis === "failed", sent: !!s.released_at, decision: s.decision || null,
    })),
  };
}

/** What an interviewer may change: confirm or release a booking, add a time, remove a free one. */
export async function panelAct(
  db: any, mail: Mail, videos: Videos, input: Json, email: string, collegeId: string | null,
) {
  const plan = await panelPlan(db, input.planId, email, collegeId);
  if (input.decision === "add") {
    const at = Date.parse(String(input.startsAt));
    if (!Number.isFinite(at) || at <= Date.now()) throw new ApiError(400, "Choose a time in the future.");
    const existing = await slotsOf(db, [plan.id]);
    if (existing.length >= MAX_SLOTS) throw new ApiError(409, "This interview has the most time slots it can hold.");
    if (existing.some((s) => Math.abs(Date.parse(s.starts_at) - at) < plan.duration_min * 60_000)) {
      throw new ApiError(409, "That overlaps another time slot.");
    }
    check((await db.from(SLOTS).insert({ plan_id: plan.id, starts_at: new Date(at).toISOString() })).error, "add slot");
  } else if (input.decision === "remove") {
    const { data, error } = await db.from(SLOTS).delete()
      .eq("id", requireId(input.slotId)).eq("plan_id", plan.id).eq("status", "free").select("id");
    check(error, "remove slot");
    if (!data?.length) throw new ApiError(409, "Only a free time can be removed. Please refresh.");
  } else {
    const { data: slot, error } = await db.from(SLOTS).select("plan_id").eq("id", requireId(input.slotId)).maybeSingle();
    check(error, "load slot");
    if (slot?.plan_id !== plan.id) throw new ApiError(404, "Time slot not found.");
    await decideSlot(db, mail, videos, plan.college_id, input);
  }
  return panelView(db, plan.id, email, collegeId);
}

// ─── Student ─────────────────────────────────────────────────────────────────

/** A request the college never confirmed in time no longer holds the student back. */
const expired = (slot: Json) => slot.status === "requested" && Date.parse(slot.starts_at) <= Date.now();
const isOver = (slot: Json, plan: Json) =>
  !!slot.ended_at || Date.now() > Date.parse(slot.starts_at) + plan.duration_min * 60_000;

/** More than a day ahead, still unconfirmed, expired, or booked within the last hour (to fix a mistake). */
function cancellable(slot: Json) {
  if (expired(slot)) return true;
  const ahead = Date.parse(slot.starts_at) - Date.now();
  if (ahead <= 0) return false;
  return slot.status === "requested" || ahead >= CANCEL_NOTICE_MS ||
    (!!slot.booked_at && Date.now() - Date.parse(slot.booked_at) < UNDO_MS);
}

/** The student's batch if they belong to the college, or null if they do not. */
export type MayBook = (collegeId: string) => Promise<{ batch: string } | null>;

/** What a student may see: other people's bookings show only as taken. */
function viewFor(plan: Json, slots: Json[], email: string) {
  return {
    plan: {
      id: plan.id, collegeName: plan.college_name, role: plan.role,
      interviewerName: plan.interviewer_name, durationMin: plan.duration_min,
    },
    slots: slots.map((s) => {
      const mine = s.student_email === email;
      return {
        id: s.id, startsAt: s.starts_at, mine,
        ...(mine ? { canCancel: cancellable(s), ended: isOver(s, plan), feedbackReady: !!s.released_at } : {}),
        status: s.status === "free" ? "free" : s.status === "requested" ? "on_hold" : "booked",
        meetingLink: mine && s.status === "confirmed" ? s.meeting_link : null,
      };
    }),
  };
}

export async function viewPlan(db: any, planId: unknown, email: string, mayBook: MayBook) {
  const plan = await findPlan(db, planId);
  const slots = await slotsOf(db, [plan.id]);
  // Someone who already booked keeps seeing their booking if the batches or emails change later.
  if ((plan.allowed_emails || []).includes(email) || slots.some((s) => s.student_email === email)) return viewFor(plan, slots, email);
  const student = await mayBook(plan.college_id);
  if (!student) throw new ApiError(403, `${email} is not on the student list of ${plan.college_name}.`);
  const allowed: string[] = plan.allowed_batches || [];
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (allowed.length && !allowed.some((b) => same(b, student.batch))) {
    throw new ApiError(403, `This interview is only for batch ${allowed.join(", ")}. ${
      student.batch ? `Your batch is ${student.batch}.` : "Your college has not set your batch yet."} Please contact your college.`);
  }
  return viewFor(plan, slots, email);
}

export async function bookSlot(db: any, mail: Mail, input: Json, user: { id: string; email: string }, name: string, mayBook: MayBook) {
  const email = user.email;
  const view = await viewPlan(db, input.planId, email, mayBook);
  const slot = view.slots.find((s) => s.id === input.slotId);
  if (!slot) throw new ApiError(404, "Time slot not found.");
  if (Date.parse(slot.startsAt) <= Date.now()) throw new ApiError(409, "That time has already passed.");
  const mine = (await slotsOf(db, [String(input.planId)])).find((s) => s.student_email === email);
  if (mine && !expired(mine)) throw new ApiError(409, "You have already booked a time for this interview.");
  if (mine) {
    check((await db.from(SLOTS).update(freed()).eq("id", mine.id).eq("student_email", email)).error, "free expired slot");
  }

  // Only a still-free slot is taken, so when two students click together one of them gets nothing.
  const { data, error } = await db.from(SLOTS)
    .update({ status: "requested", booked_at: new Date().toISOString(), student_id: user.id, student_email: email, student_name: short(name) || email.split("@")[0] })
    .eq("id", slot.id).eq("status", "free").select("id");
  if (error?.code === "23505") throw new ApiError(409, "You have already booked a time for this interview.");
  check(error, "book slot");
  if (!data?.length) throw new ApiError(409, "Someone just booked that time. Please pick another.");
  const plan = await findPlan(db, input.planId);
  await mail.send(email, `Time requested: ${plan.role} interview`,
    [`You asked for ${when(slot.startsAt)}. ${plan.college_name} will confirm it.`], `${SITE}/college/interview/${plan.id}`);
  for (const interviewer of plan.interviewer_emails || []) {
    await mail.send(interviewer, `New booking: ${plan.role} interview`,
      [`${email} asked for ${when(slot.startsAt)}. Sign in with this email to see your interviews and join.`],
      `${SITE}/college/interviewer/${plan.id}`);
  }
  return viewPlan(db, input.planId, email, mayBook);
}

export async function cancelBooking(db: any, mail: Mail, videos: Videos, planId: unknown, email: string, mayBook: MayBook) {
  const view = await viewPlan(db, planId, email, mayBook);
  const slot = view.slots.find((s) => s.mine);
  if (!slot) throw new ApiError(404, "You have no booking to cancel.");
  const { data: row, error: loadError } = await db.from(SLOTS).select("*").eq("id", slot.id).maybeSingle();
  check(loadError, "load slot");
  if (!row || !cancellable(row)) {
    throw new ApiError(409, "This booking can no longer be cancelled here. Please contact your college.");
  }
  const { error } = await db.from(SLOTS).update(freed()).eq("id", slot.id).eq("student_email", email);
  check(error, "cancel booking");
  if (row) await clearBooking(db, mail, videos, row);
  // Not checked again: the cancel worked, even if this student may no longer book.
  const plan = await findPlan(db, planId);
  return viewFor(plan, await slotsOf(db, [plan.id]), email);
}
