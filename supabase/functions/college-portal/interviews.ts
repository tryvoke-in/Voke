/**
 * Human interview booking. The caller has already been identified by handler.ts:
 * college actions get the signed-in college, student actions get the signed-in email.
 */
import { ApiError } from "./errors.ts";
import { FORMATS } from "./formats.ts";
import type { Mail } from "./notify.ts";
import type { Videos } from "./videos.ts";

type Json = Record<string, any>;

const PLANS = "human_interview_plans";
export const SLOTS = "human_interview_slots";
const SITE = "https://www.tryvoke.in";
const roomLink = (slotId: string) => `${SITE}/college/interview-room/${slotId}`;
const when = (iso: string) =>
  `${new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "short" })} (India time)`;

/** Everything tied to one student's booking, wiped when the time becomes free again. */
const freed = () => ({
  status: "free", student_email: null, student_name: null, meeting_link: null, consent_at: null,
  reminder_id: null, analysis: null, analysis_error: null, report: null, private_notes: null, decision: null, released_at: null, room_id: crypto.randomUUID(),
});

async function clearBooking(db: any, mail: Mail, videos: Videos, slot: Json) {
  await videos.removeFolder(slot.id);
  if (slot.reminder_id) await mail.cancel(slot.reminder_id);
  for (const table of ["human_interview_lines", "human_interview_notes"]) {
    check((await db.from(table).delete().eq("slot_id", slot.id)).error, "delete notes");
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SLOTS = 300;
/** Students may give up a booking until this long before it starts. */
const CANCEL_NOTICE_MS = 24 * 60 * 60 * 1000;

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

const KEEP_VIDEO_MS = 30 * 24 * 60 * 60_000;

export async function listPlans(db: any, collegeId: string, videos: Videos, background: (job: Promise<unknown>) => void) {
  const { data, error } = await db.from(PLANS).select("*").eq("college_id", collegeId)
    .order("created_at", { ascending: false }).limit(100);
  check(error, "load plans");
  const slots = await slotsOf(db, (data || []).map((p: Json) => p.id));
  // Recordings are removed 30 days after the interview.
  const old = slots.filter((s) => s.analysis && Date.now() - Date.parse(s.starts_at) > KEEP_VIDEO_MS);
  if (old.length) background(Promise.all(old.map((s) => videos.removeFolder(s.id))).catch((e) => console.warn(e.message)));
  return { plans: (data || []).map((p: Json) => ({ ...p, slots: slots.filter((s) => s.plan_id === p.id) })) };
}

export async function createPlan(db: any, college: Json, input: Json) {
  const role = short(input?.role);
  const interviewer = short(input?.interviewerName);
  const duration = Number(input?.durationMin);
  if (!role || !interviewer) throw new ApiError(400, "Enter the job role and the interviewer's name.");
  if (!Number.isInteger(duration) || duration < 10 || duration > 180) {
    throw new ApiError(400, "Interview length must be 10 to 180 minutes.");
  }
  const times: unknown[] = Array.isArray(input?.startTimes) ? input.startTimes : [];
  const parsed = times.map((t) => Date.parse(String(t)));
  if (parsed.some((t) => !Number.isFinite(t) || t <= Date.now())) {
    throw new ApiError(400, "Every time slot must be in the future.");
  }
  const starts = Array.from(new Set(parsed)).sort((a, b) => a - b);
  if (!starts.length || starts.length > MAX_SLOTS) {
    throw new ApiError(400, `Choose dates and hours that give 1 to ${MAX_SLOTS} time slots.`);
  }

  const format = String(input?.format || "technical");
  const criteria: string[] = format === "other"
    ? Array.from(new Set<string>((Array.isArray(input?.criteria) ? input.criteria : []).map((c: unknown) => short(c, 40)).filter(Boolean)))
    : Object.hasOwn(FORMATS, format) ? FORMATS[format] : [];
  if (format === "other" && (criteria.length < 3 || criteria.length > 5)) {
    throw new ApiError(400, "Type 3 to 5 different score names, separated by commas.");
  }
  if (!criteria.length) throw new ApiError(400, "Choose an interview type.");
  const emails: string[] = Array.from(new Set<string>(
    (Array.isArray(input?.interviewerEmails) ? input.interviewerEmails : []).map((e: unknown) => short(e, 254).toLowerCase()).filter(Boolean),
  ));
  if (!emails.length || emails.length > 5 || emails.some((e) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e))) {
    throw new ApiError(400, "Enter 1 to 5 valid interviewer emails, separated by commas.");
  }
  const { data: plan, error } = await db.from(PLANS).insert({
    college_id: college.id, college_name: short(college.name, 200), role,
    interviewer_name: interviewer, interviewer_emails: emails, duration_min: duration, format, criteria,
  }).select("*").single();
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
    const remind = Date.parse(slot.starts_at) - 60 * 60_000;
    if (remind > Date.now() && remind < Date.now() + 29 * 24 * 60 * 60_000) {
      const reminder = await mail.send(student, `In 1 hour: ${plan.role} interview`,
        [`Your interview starts at ${when(slot.starts_at)}.`], roomLink(slot.id), new Date(remind).toISOString());
      if (reminder) check((await db.from(SLOTS).update({ reminder_id: reminder }).eq("id", slot.id)).error, "save reminder");
    }
  }
  return { saved: true };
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
export async function panelView(db: any, planId: unknown, email: string, collegeId: string | null) {
  const plan = await panelPlan(db, planId, email, collegeId);
  const slots = await slotsOf(db, [plan.id]);
  return {
    plan: {
      id: plan.id, role: plan.role, collegeName: plan.college_name, durationMin: plan.duration_min,
      interviewers: plan.interviewer_emails || [],
    },
    you: email,
    slots: slots.map((s) => ({
      id: s.id, startsAt: s.starts_at, status: s.status, studentName: s.student_name, studentEmail: s.student_email,
      joined: !!s.consent_at, hasReport: !!s.report, sent: !!s.released_at, decision: s.decision || null,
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
        status: s.status === "free" ? "free" : s.status === "requested" ? "on_hold" : "booked",
        meetingLink: mine && s.status === "confirmed" ? s.meeting_link : null,
      };
    }),
  };
}

export async function viewPlan(db: any, planId: unknown, email: string, mayBook: (collegeId: string) => Promise<boolean>) {
  const plan = await findPlan(db, planId);
  if (!(await mayBook(plan.college_id))) {
    throw new ApiError(403, `Please sign in with your ${plan.college_name} email. You are signed in as ${email}.`);
  }
  return viewFor(plan, await slotsOf(db, [plan.id]), email);
}

export async function bookSlot(db: any, mail: Mail, input: Json, email: string, name: string, mayBook: (collegeId: string) => Promise<boolean>) {
  const view = await viewPlan(db, input.planId, email, mayBook);
  const slot = view.slots.find((s) => s.id === input.slotId);
  if (!slot) throw new ApiError(404, "Time slot not found.");
  if (Date.parse(slot.startsAt) <= Date.now()) throw new ApiError(409, "That time has already passed.");
  if (view.slots.some((s) => s.mine)) throw new ApiError(409, "You have already booked a time for this interview.");

  // Only a still-free slot is taken, so when two students click together one of them gets nothing.
  const { data, error } = await db.from(SLOTS)
    .update({ status: "requested", student_email: email, student_name: short(name) || email.split("@")[0] })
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

export async function cancelBooking(db: any, mail: Mail, videos: Videos, planId: unknown, email: string, mayBook: (collegeId: string) => Promise<boolean>) {
  const view = await viewPlan(db, planId, email, mayBook);
  const slot = view.slots.find((s) => s.mine);
  if (!slot) throw new ApiError(404, "You have no booking to cancel.");
  if (Date.parse(slot.startsAt) - Date.now() < CANCEL_NOTICE_MS) {
    throw new ApiError(409, "It is less than a day away. Please contact your college to change it.");
  }
  const { data: row, error: loadError } = await db.from(SLOTS).select("*").eq("id", slot.id).maybeSingle();
  check(loadError, "load slot");
  const { error } = await db.from(SLOTS).update(freed()).eq("id", slot.id).eq("student_email", email);
  check(error, "cancel booking");
  if (row) await clearBooking(db, mail, videos, row);
  return viewPlan(db, planId, email, mayBook);
}
