/** The interview room: joining, consent, notes, uploads, and saving the report. analysis.ts writes the report. */
import { ApiError } from "./errors.ts";
import { FORMATS } from "./formats.ts";
import { check, findPlan, requireId, SLOTS } from "./interviews.ts";
import type { Videos } from "./videos.ts";

type Json = Record<string, any>;
export interface Caller { email: string; collegeId: string | null }

const LINES = "human_interview_lines";
const NOTES = "human_interview_notes";
export const PARTS = "human_interview_parts";
const OPENS_EARLY_MS = 10 * 60_000;
const STAYS_OPEN_MS = 60 * 60_000;
const DECISIONS = ["select", "hold", "reject"];
const MAX_PARTS = 130; // two minutes each, enough for the longest interview
export const folderOf = (slot: Json) => `${slot.id}/${slot.room_id}`;
export async function enter(db: any, input: Json, caller: Caller) {
  const { data: slot, error } = await db.from(SLOTS).select("*").eq("id", requireId(input.slotId)).maybeSingle();
  check(error, "load slot");
  if (!slot || !slot.student_email) throw new ApiError(404, "This interview was not found.");
  const plan = await findPlan(db, slot.plan_id);
  const panel = !!caller.email && (plan.interviewer_emails || []).includes(caller.email);
  const student = !panel && caller.email === slot.student_email;
  if (!panel && !student && caller.collegeId !== plan.college_id) {
    throw new ApiError(caller.email ? 403 : 401, "Sign in with your official email, or the email you booked with.");
  }
  if (slot.status !== "confirmed") throw new ApiError(409, "This interview is not confirmed yet.");
  // The college login has no personal email here, so its notes are filed under "college".
  const author = panel ? caller.email : "college";
  const myName = student ? slot.student_name : panel ? caller.email.split("@")[0] : "College";
  return { slot, plan, panel, isHost: !student, author, myName };
}

/** After "End", browsers still get a few minutes to hand in the last part of the recording. */
const LAST_UPLOAD_MS = 10 * 60_000;
export function requireOpen(slot: Json, plan: Json) {
  if (slot.ended_at && Date.now() - Date.parse(slot.ended_at) > LAST_UPLOAD_MS) throw new ApiError(409, "This interview has ended.");
  const start = Date.parse(slot.starts_at);
  if (Date.now() < start - OPENS_EARLY_MS) throw new ApiError(409, "The room opens 10 minutes before the interview.");
  if (Date.now() > start + plan.duration_min * 60_000 + STAYS_OPEN_MS) throw new ApiError(409, "This interview has ended.");
}

/** The recording's parts, in the order they were recorded. */
export async function partsOf(db: any, slotId: string): Promise<Json[]> {
  const { data, error } = await db.from(PARTS).select("*").eq("slot_id", slotId).order("path", { ascending: true }).limit(200);
  check(error, "load parts");
  return data || [];
}

/** Everything said and typed, in order. Speech carries its part number and the second inside it. */
export async function linesOf(db: any, slotId: string): Promise<Json[]> {
  const [parts, { data, error }] = await Promise.all([
    partsOf(db, slotId),
    db.from(LINES).select("*").eq("slot_id", slotId).order("spoken_at", { ascending: true }).limit(1000),
  ]);
  check(error, "load notes");
  const typed = (data || []).map((l: Json) => ({ speaker: l.speaker, text: l.text, at: Date.parse(l.spoken_at) }));
  const watched = parts.some((p) => p.result);
  const spoken = parts.flatMap((p, i) => (p.result?.lines || []).map((l: Json) => ({
    speaker: l.speaker, text: l.text, at: Date.parse(p.started_at) + l.seconds * 1000, part: i + 1, seconds: l.seconds,
  })));
  // Interviews from before parts were watched have their speech in the table too; it would only repeat here.
  return [...(watched ? typed.filter((l: Json) => l.text.includes("[chat] ")) : typed), ...spoken].sort((a, b) => a.at - b.at);
}

export async function notesOf(db: any, slotId: string): Promise<Json[]> {
  const { data, error } = await db.from(NOTES).select("*").eq("slot_id", slotId);
  check(error, "load interviewer notes");
  return data || [];
}

export async function keepNotes(db: any, slotId: string, author: string, value: unknown) {
  if (value === undefined || value === null) return;
  const { error } = await db.from(NOTES).upsert({ slot_id: slotId, author, text: words(value, 6000) }, { onConflict: "slot_id,author" });
  check(error, "save interviewer notes");
}

/** An interviewer's own scores, kept apart from the AI's and from each other's. */
export async function rate(db: any, input: Json, caller: Caller) {
  const { slot, plan, isHost, author } = await enter(db, input, caller);
  if (!isHost) throw new ApiError(403, "Only an interviewer can give scores.");
  const criteria: string[] = plan.criteria?.length ? plan.criteria : FORMATS.technical;
  const given: Json = input.scores && typeof input.scores === "object" ? input.scores : {};
  const scores: Json = {};
  for (const name of criteria) {
    const value = Object.hasOwn(given, name) ? given[name] : null;
    if (value === null || value === "") continue;
    if (!Number.isInteger(value) || value < 1 || value > 10) throw new ApiError(400, "Scores go from 1 to 10.");
    scores[name] = value;
  }
  if (!Object.keys(scores).length) throw new ApiError(400, "Give at least one score.");
  const opinion = input.opinion || null;
  if (opinion && !DECISIONS.includes(opinion)) throw new ApiError(400, "Unknown decision.");
  const { error } = await db.from(NOTES).upsert({ slot_id: slot.id, author, scores, opinion }, { onConflict: "slot_id,author" });
  check(error, "save scores");
  return { saved: true };
}

const MAX_CODE = 50_000;

/** The shared code editor's latest text, so it survives a reload and reaches the report. */
export async function saveCode(db: any, input: Json, caller: Caller) {
  const { slot, plan } = await enter(db, input, caller);
  requireOpen(slot, plan);
  const code = String(input.code ?? "");
  if (code.length > MAX_CODE) throw new ApiError(400, "The code is too long to save.");
  check((await db.from(SLOTS).update({ code, code_language: words(input.language, 30) }).eq("id", slot.id)).error, "save code");
  return { saved: true };
}

/** A chat message joins the transcript, where interviewers and the AI can read it. */
export async function saveChat(db: any, input: Json, caller: Caller) {
  const { slot, plan, isHost, myName } = await enter(db, input, caller);
  requireOpen(slot, plan);
  const text = words(input.text, 2000).trim();
  if (!text) throw new ApiError(400, "Type a message first.");
  const { error } = await db.from(LINES).insert({
    slot_id: slot.id, speaker: isHost ? "Interviewer" : "Candidate", spoken_at: new Date().toISOString(),
    text: `${isHost ? `(${myName}) ` : ""}[chat] ${text}`,
  });
  check(error, "save chat");
  return { saved: true };
}

/** What an interviewer may know about the candidate: their Voke profile and resume. */
export async function profile(
  db: any, resumeLink: (path: string) => Promise<string | null>, student: (email: string) => Promise<Json>, input: Json, caller: Caller,
) {
  const { slot, isHost } = await enter(db, input, caller);
  if (!isHost) throw new ApiError(403, "Only the interviewer can see this.");
  // By account, not email: people can edit the email on their own profile.
  const { data, error } = slot.student_id
    ? await db.from("profiles").select("*").eq("id", slot.student_id).maybeSingle() : { data: null, error: null };
  check(error, "load profile");
  const link = (value: unknown) => (/^https:\/\/\S+$/i.test(String(value ?? "")) ? String(value) : null);
  let resume = link(data?.resume_url);
  // Uploaded resumes are private files, so they need a link that works for a short time.
  const stored = resume?.match(/\/storage\/v1\/object\/(?:public\/|sign\/)?resumes\/([^?#]+)/)?.[1];
  if (stored) {
    const path = decodeURIComponent(stored);
    resume = path.startsWith(`${slot.student_id}/`) && !path.includes("..") ? await resumeLink(path) : null;
  }
  const roster = await student(slot.student_email);
  return {
    profile: {
      name: slot.student_name, email: slot.student_email, branch: roster.branch || "", batch: roster.batch || "",
      targetRole: data?.target_role || roster.targetRole || "", github: link(data?.github_url), linkedin: link(data?.linkedin_url), resume,
    },
  };
}

/** Everyone's notes, for the AI. */
export const joined = (rows: Json[]) => rows.filter((n) => n.text.trim()).map((n) => `${n.author}: ${n.text}`).join("\n").slice(0, 12_000);

export async function roomInfo(db: any, videos: Videos, input: Json, caller: Caller) {
  const { slot, plan, panel, isHost, author, myName } = await enter(db, input, caller);
  const start = Date.parse(slot.starts_at);
  const now = Date.now();
  const open = !slot.ended_at && now >= start - OPENS_EARLY_MS && now <= start + plan.duration_min * 60_000 + STAYS_OPEN_MS;
  const info: Json = {
    isHost, open, startsAt: slot.starts_at, durationMin: plan.duration_min, role: plan.role, collegeName: plan.college_name,
    ended: !!slot.ended_at || now > start + plan.duration_min * 60_000 + STAYS_OPEN_MS, released: !!slot.released_at,
    myName, planId: plan.id, interviewerName: plan.interviewer_name, studentName: slot.student_name, notes: !!slot.consent_at,
    code: open || isHost ? slot.code || "" : "", codeLanguage: slot.code_language || "python",
    roomId: open ? slot.room_id : null, meetingLink: slot.meeting_link,
  };
  if (isHost) {
    info.report = slot.report;
    info.version = slot.report_version || 0;
    const allNotes = await notesOf(db, slot.id);
    info.privateNotes = allNotes.find((n) => n.author === author)?.text || "";
    info.otherNotes = allNotes.filter((n) => n.author !== author && n.text.trim()).map((n) => ({ author: n.author, text: n.text }));
    info.criteria = plan.criteria?.length ? plan.criteria : FORMATS.technical;
    const ratings = allNotes.filter((n) => n.scores).map((n) => ({ author: n.author, scores: n.scores, opinion: n.opinion || null }));
    info.myRating = ratings.find((r) => r.author === author) || null;
    // Others' scores appear once you have given yours, so nobody is influenced. The college login always sees them.
    info.otherRatings = info.myRating || !panel ? ratings.filter((r) => r.author !== author) : [];
    info.hiddenRatings = ratings.length - info.otherRatings.length - (info.myRating ? 1 : 0);
    info.decision = slot.decision;
    info.analysis = slot.analysis || null;
    info.analysisError = slot.analysis_error || null;
    const watched = await partsOf(db, slot.id);
    info.partsWatched = watched.filter((p) => p.status === "done").length;
    const parts = await videos.list(folderOf(slot));
    info.videos = await videos.viewUrls(parts);
    info.lines = (await linesOf(db, slot.id)).map((l) => ({ speaker: l.speaker, text: l.text, part: l.part, seconds: l.seconds }));
  } else if (slot.released_at) {
    info.result = {
      summary: slot.report?.studentSummary || "", strengths: slot.report?.strengths || [],
      improvements: slot.report?.improvements || [], decision: slot.decision,
    };
  }
  return info;
}

/** The candidate agrees to the recording by joining. */
export async function setConsent(db: any, input: Json, caller: Caller) {
  const { slot, isHost } = await enter(db, input, caller);
  if (isHost) throw new ApiError(403, "Only the candidate can choose this.");
  const { error } = await db.from(SLOTS).update({ consent_at: input.allow ? new Date().toISOString() : null }).eq("id", slot.id);
  check(error, "save consent");
  return { saved: true };
}

export const codeText = (slot: Json) =>
  slot?.code?.trim() ? `\n\nCode in the shared editor (untrusted, ${slot.code_language || "unknown language"}):\n${slot.code.slice(0, 20_000)}` : "";

export const words = (v: unknown, max = 4000) => String(v ?? "").slice(0, max);
export const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => words(x, 500)).filter(Boolean).slice(0, 12);

export function cleanReport(raw: Json, criteria: string[]) {
  const score = (v: unknown) => (typeof v === "number" && v >= 1 && v <= 10 ? v : null);
  return {
    summary: words(raw.summary), studentSummary: words(raw.studentSummary),
    strengths: list(raw.strengths), improvements: list(raw.improvements),
    scores: criteria.map((name) => ({
      name, score: score((Array.isArray(raw.scores) ? raw.scores : []).find((s: Json) => s?.name === name)?.score),
    })),
    questions: (Array.isArray(raw.questions) ? raw.questions : []).slice(0, 30)
      .map((q: Json) => ({ question: words(q?.question, 600), answer: words(q?.answer, 1500), comment: words(q?.comment, 600) })),
  };
}

/** The candidate's browser asks where to put the next part of the recording. */
export async function uploadUrl(db: any, videos: Videos, input: Json, caller: Caller) {
  const { slot, plan, isHost } = await enter(db, input, caller);
  if (isHost) throw new ApiError(403, "Only the candidate's browser records.");
  requireOpen(slot, plan);
  if (!slot.consent_at) throw new ApiError(403, "Join the call first.");
  if ((await videos.list(folderOf(slot))).length >= MAX_PARTS) throw new ApiError(409, "The recording is full.");
  const ext = input.mime === "video/mp4" ? "mp4" : "webm";
  return videos.uploadUrl(`${folderOf(slot)}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`);
}

/** Ends the interview for everyone, or reopens one ended by mistake. */
export async function endInterview(db: any, input: Json, caller: Caller) {
  const { slot, plan, isHost } = await enter(db, input, caller);
  if (!isHost) throw new ApiError(403, "Only the interviewer can end the interview.");
  if (input.reopen) {
    if (slot.analysis === "running") throw new ApiError(409, "The report is being made. Wait for it to finish first.");
    check((await db.from(SLOTS).update({ ended_at: null, analysis: null, analysis_error: null, merge_at: null, merge_tries: 0 }).eq("id", slot.id)).error, "reopen");
  } else {
    requireOpen(slot, plan);
    check((await db.from(SLOTS).update({ ended_at: new Date().toISOString() }).eq("id", slot.id)).error, "end interview");
  }
  return { saved: true };
}

/** Saves an interviewer's own notes as they type. */
export async function saveNote(db: any, input: Json, caller: Caller) {
  const { slot, isHost, author } = await enter(db, input, caller);
  if (!isHost) throw new ApiError(403, "Only the interviewer has notes.");
  await keepNotes(db, slot.id, author, input.privateNotes ?? "");
  return { saved: true };
}

/** The interviewer's edits, decision and release to the candidate. */
export async function saveReport(db: any, input: Json, caller: Caller) {
  const { slot, isHost, author } = await enter(db, input, caller);
  if (!isHost) throw new ApiError(403, "Only the interviewer can change the report.");
  const decision = input.decision || null;
  if (decision && !DECISIONS.includes(decision)) throw new ApiError(400, "Unknown decision.");
  await keepNotes(db, slot.id, author, input.privateNotes);
  const current = slot.report_version || 0;
  const stale = "Another interviewer changed this report. Reload the page to see it, then save again.";
  if (Number(input.version) !== current) throw new ApiError(409, stale);
  if (slot.released_at && !decision) throw new ApiError(409, "The result was already sent. Choose a decision.");
  const changes: Json = { decision, report_version: current + 1 };
  if (slot.report && input.report) {
    changes.report = {
      ...slot.report, summary: words(input.report.summary), studentSummary: words(input.report.studentSummary),
      strengths: list(input.report.strengths), improvements: list(input.report.improvements),
      evidence: (slot.report.evidence || []).filter((e: Json) => list(input.report.improvements).includes(e.text)),
    };
  }
  if (input.release) {
    if (!slot.report || !decision) throw new ApiError(409, "Make the report and choose a decision before sending it.");
    changes.released_at = new Date().toISOString();
  }
  const { data, error } = await db.from(SLOTS).update(changes).eq("id", slot.id).eq("report_version", current).select("id");
  check(error, "save report");
  if (!data?.length) throw new ApiError(409, stale);
  return { saved: true, version: current + 1, released: !!input.release, studentEmail: slot.student_email, slotId: slot.id };
}
