/**
 * College portal API.
 *
 * College data lives in the `waitlist` table as JSON rows told apart by `status`.
 * Browsers no longer touch those rows: every read and write goes through this
 * handler, which decides what the caller may see:
 *   - a college admin (signed session token from `login`) sees only its own college;
 *   - a signed-in student sees only their own invitations and results;
 *   - a Voke admin may list, open and remove colleges;
 *   - everyone else gets the public directory, `login` and `register`.
 *
 * Everything the handler needs is passed in, so it can be tested without Deno.
 */

import { SCORE_STATUS, scoreKey } from "../_shared/drive-score.ts";
import { ApiError } from "./errors.ts";
import * as analysis from "./analysis.ts";
import * as interviews from "./interviews.ts";
import * as room from "./room.ts";
import type { Mail } from "./notify.ts";
import type { Videos } from "./videos.ts";

export interface Deps {
  videos: Videos;
  /** A short-lived link to a file in the private resumes bucket. */
  resumeLink: (path: string) => Promise<string | null>;
  watchPart: analysis.Tools["watchPart"];
  think: analysis.Tools["think"];
  background: (job: Promise<unknown>) => void;
  mail: Mail;
  /** Service-role Supabase client. */
  db: any;
  /** Secret used to sign college session tokens. */
  secret: string;
  /** The signed-in Voke user making this request, if any. */
  getUser: () => Promise<{ id: string; email?: string | null } | null>;
  isVokeAdmin: (email: string) => boolean;
  /** Returns true while the caller is under the limit. */
  allow: (bucket: string, limit: number, windowSeconds: number) => Promise<boolean>;
  ip: string;
}

export { ApiError };

type Json = Record<string, any>;
interface CollegeRow {
  rowId: string | null;
  college: Json;
}

const REGISTRATION = "college_registration";
const STUDENT = "registered_student";
const REMOVED = "college_removed_student";
const DRIVE = "college_drive_record";
const RESULT = "college_candidate_result";
const FEEDBACK = "interview_feedback";

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 100_000;
const PAGE = 200;
const RESULTS_PAGE = 100;
const MAX_STUDENTS_PER_CALL = 500;
const MAX_RESULT_BYTES = 3_000_000;
const DRIVE_ID = /^[A-Za-z0-9-]{1,80}$/;
const EMAIL = /^[^\s@,;()"'%*\\]+@[^\s@,;()"'%*\\]+\.[^\s@,;()"'%*\\]+$/;

const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "aol.com",
  "zoho.com", "protonmail.com", "proton.me", "yandex.com", "mail.com", "gmx.com", "rediffmail.com",
  "googlemail.com", "live.com", "live.in", "msn.com", "ymail.com", "yahoo.in", "yahoo.co.in", "yahoo.co.uk",
  "hotmail.co.uk", "outlook.in", "me.com", "mac.com", "pm.me", "zohomail.in", "zohomail.com", "rediff.com",
]);
/** Endings such as ac.in belong to many colleges, so no single college can hold one. */
const SHARED_SUFFIX = /^(ac|edu|co|com|org|net|gov|gen|firm|ind|res|nic|mil|sch)\.[a-z]{2}$/;
const isSharedDomain = (domain: string) => PUBLIC_EMAIL_DOMAINS.has(domain) || SHARED_SUFFIX.test(domain);

// ─── Small helpers ───────────────────────────────────────────────────────────

const lower = (v: unknown) => String(v ?? "").toLowerCase().trim();
const text = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const normalName = (v: unknown) => lower(v).replace(/\s+/g, " ").replace(/\s*,\s*/g, ",");
const domainOf = (email: string) => lower(email).split("@")[1] || "";
const nameFromEmail = (email: string) => email.split("@")[0].replace(/[._]/g, " ");
const resultKey = (driveId: string, email: string) => `${driveId}__${email}@candidate.voke.internal`;
const driveKey = (driveId: string) => `${driveId}@drives.voke.internal`;
const removedKey = (email: string, collegeId: string) => `${email}#removed#${collegeId}`;
/** Used when the plain email is already taken by another kind of row. */
const studentAltKey = (email: string) => `${email}#student`;

function parse(raw: unknown): Json | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(String(raw));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function check(error: any, what: string) {
  if (error) {
    console.error(`[college-portal] ${what}:`, error.message);
    throw new ApiError(500, "Could not reach the college database. Please try again.");
  }
}

function requireEmail(value: unknown, message = "Please enter a valid email address."): string {
  const email = lower(value);
  if (!EMAIL.test(email) || email.length > 254) throw new ApiError(400, message);
  return email;
}

function requireDriveId(value: unknown): string {
  const id = String(value ?? "");
  if (!DRIVE_ID.test(id)) throw new ApiError(400, "Invalid interview drive ID.");
  return id;
}

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** Older accounts may already hold malformed domains; only newly added ones are checked. */
function cleanDomains(value: unknown, already: string[] = []): string[] {
  const list = Array.isArray(value) ? value : [];
  const domains = list.map((d) => lower(d).replace(/^@/, "")).filter(Boolean);
  const bad = domains.find((d) => !DOMAIN.test(d) && !already.map(lower).includes(d));
  if (bad) throw new ApiError(400, `"${bad}" is not a valid email domain. Use a form like college.edu.in.`);
  return Array.from(new Set(domains.filter((d) => !isSharedDomain(d)))).slice(0, 20);
}

function emailInDomains(email: string, domains: unknown): boolean {
  const domain = domainOf(email);
  if (!domain || PUBLIC_EMAIL_DOMAINS.has(domain) || !Array.isArray(domains)) return false;
  return domains.some((raw) => {
    const d = lower(raw).replace(/^@/, "");
    return !!d && !isSharedDomain(d) && (domain === d || domain.endsWith(`.${d}`));
  });
}

function safeUrl(value: unknown): string | undefined {
  const url = String(value ?? "").trim();
  return /^https:\/\/\S+$/.test(url) && url.length < 2000 ? url : undefined;
}

// ─── Passwords and session tokens ────────────────────────────────────────────

const encoder = new TextEncoder();
const hex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/.{2}/g) || []).map((b) => parseInt(b, 16)));

function sameText(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${hex(salt)}$${await pbkdf2(password, salt, PBKDF2_ITERATIONS)}`;
}

/** Older accounts stored SHA-256 with one shared salt; they are upgraded at the next login. */
async function legacyHash(password: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(`voke_institution_salt_2025:${password}`)));
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  if (!password || !stored) return false;
  if (stored.startsWith("pbkdf2$")) {
    const [, iterations, salt, hash] = stored.split("$");
    return sameText(await pbkdf2(password, unhex(salt || ""), Number(iterations) || PBKDF2_ITERATIONS), hash || "");
  }
  return sameText(await legacyHash(password), stored);
}

async function sign(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(`college-portal-session:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

async function createToken(deps: Deps, collegeId: string, byVokeAdmin = false): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const value = `${collegeId}.${expires}.${byVokeAdmin ? "a" : "c"}`;
  return `${value}.${await sign(deps.secret, value)}`;
}

async function readToken(deps: Deps, token: unknown): Promise<string | null> {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 4) return null;
  const [collegeId, expires, kind, signature] = parts;
  if (!sameText(signature, await sign(deps.secret, `${collegeId}.${expires}.${kind}`))) return null;
  return Number(expires) > Date.now() / 1000 ? collegeId : null;
}

// ─── Loading rows ────────────────────────────────────────────────────────────

async function fetchAll(build: () => any, what: string): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().order("id", { ascending: true }).range(from, from + PAGE - 1);
    check(error, what);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Voke accounts on these email domains, whether or not they have a student row yet. */
async function loadDomainAccounts(db: any, domains: string[]): Promise<Json[]> {
  if (domains.length === 0) return [];
  const accounts: Json[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.rpc("college_domain_accounts", { p_domains: domains }).range(from, from + PAGE - 1);
    check(error, "load domain accounts");
    accounts.push(...(data || []));
    if (!data || data.length < PAGE) return accounts;
  }
}

async function loadColleges(db: any): Promise<CollegeRow[]> {
  const rows = await fetchAll(
    () => db.from("waitlist").select("id, email, phone_number").eq("status", REGISTRATION), "load colleges",
  );
  const list: CollegeRow[] = [];
  for (const row of rows) {
    const college = parse(row.phone_number);
    if (college?.id && college?.name) list.push({ rowId: row.id, college });
  }
  return list;
}

async function loadRow(db: any, email: string, status: string): Promise<any | null> {
  const { data, error } = await db.from("waitlist").select("*").eq("email", email).eq("status", status).limit(1);
  check(error, `load ${status}`);
  return data?.[0] || null;
}

async function upsertRow(db: any, row: { email: string; college_name: string; phone_number: string; status: string }) {
  const { error } = await db.from("waitlist").upsert(row, { onConflict: "email" });
  check(error, `save ${row.status}`);
}

const withoutHash = (college: Json): Json => {
  const { adminPasswordHash: _hash, ...rest } = college;
  return rest;
};

const publicCollege = (college: Json): Json => ({
  id: college.id,
  name: college.name,
  shortName: college.shortName || "",
  slug: college.slug || "",
  domains: (Array.isArray(college.domains) ? college.domains : []).filter((d) => DOMAIN.test(lower(d))),
  logoUrl: college.logoUrl,
  location: college.location || "",
});

/**
 * Whether a stored row belongs to `college`. The college ID decides. The name is
 * only a fallback for old rows whose ID no longer belongs to any registered college,
 * and only for accounts created before this API (`college-<timestamp>` IDs), so
 * nobody can register an old college's name to take over its records.
 */
function ownsRow(college: Json, row: { collegeId?: unknown; collegeName?: unknown }, colleges: CollegeRow[]): boolean {
  const id = String(row.collegeId ?? "");
  if (id && id === college.id) return true;
  if (colleges.some((c) => c.college.id === id)) return false;
  if (!/^college-\d+$/.test(college.id)) return false;
  return !!row.collegeName && normalName(row.collegeName) === normalName(college.originalName || college.name);
}

/** The college a student email belongs to by domain. */
function collegeForDomain(email: string, colleges: CollegeRow[]): Json | null {
  return colleges.find((c) => emailInDomains(email, c.college.domains))?.college || null;
}

function assertDomainsAvailable(domains: string[], collegeId: string, colleges: CollegeRow[], already: string[]) {
  const added = domains.filter((d) => !already.map(lower).includes(d));
  if (added.length === 0) return;
  const overlaps = (a: string, b: string) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
  for (const domain of added) {
    const other = colleges.find((c) => c.college.id !== collegeId && (c.college.domains || []).some((d: string) => overlaps(domain, lower(d))));
    if (other) throw new ApiError(409, `The domain ${domain} is already used by another college on Voke.`);
  }
}

// ─── Callers ─────────────────────────────────────────────────────────────────

async function findCollegeByToken(deps: Deps, token: unknown): Promise<{ row: CollegeRow; colleges: CollegeRow[] } | null> {
  const collegeId = await readToken(deps, token);
  if (!collegeId) return null;
  const colleges = await loadColleges(deps.db);
  const row = colleges.find((c) => c.college.id === collegeId) || null;
  return row ? { row, colleges } : null;
}

async function requireCollege(deps: Deps, token: unknown) {
  const session = await findCollegeByToken(deps, token);
  if (!session) throw new ApiError(401, "Your college session has expired. Please sign in again.", "college_session_expired");
  return session;
}

async function requireStudent(deps: Deps): Promise<string> {
  const user = await deps.getUser();
  const email = lower(user?.email);
  if (!email) throw new ApiError(401, "Please sign in to continue.");
  return email;
}

async function requireVokeAdmin(deps: Deps) {
  const email = await requireStudent(deps);
  if (!deps.isVokeAdmin(email)) throw new ApiError(403, "Only Voke admins can do this.");
}

// ─── Students ────────────────────────────────────────────────────────────────

const cleanStudentFields = (raw: Json): Json => ({
  fullName: text(raw.fullName, 120),
  branch: text(raw.branch, 120),
  batch: text(raw.batch, 40),
  targetRole: text(raw.targetRole, 120),
});

/** Finds a student's stored rows by email, whichever key each one uses. */
async function loadStudentRows(db: any, emails: string[]): Promise<{ byKey: Map<string, any> }> {
  const byKey = new Map<string, any>();
  const keys = emails.flatMap((e) => [e, studentAltKey(e)]);
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await db.from("waitlist").select("id, email, college_name, phone_number, status").in("email", keys.slice(i, i + 100));
    check(error, "load students");
    for (const row of data || []) byKey.set(lower(row.email), row);
  }
  return { byKey };
}

/** The student row for an email, plus the key a new row should use. */
function studentSlot(byKey: Map<string, any>, email: string): { row: any | null; key: string } {
  const alt = byKey.get(studentAltKey(email));
  if (alt?.status === STUDENT) return { row: alt, key: studentAltKey(email) };
  const main = byKey.get(email);
  if (!main) return { row: null, key: email };
  // Never overwrite a waitlist sign-up or a college's own login record.
  return main.status === STUDENT ? { row: main, key: email } : { row: null, key: studentAltKey(email) };
}

async function loadCollegeStudents(deps: Deps, college: Json, colleges: CollegeRow[]) {
  const [rows, removedRows] = await Promise.all([
    fetchAll(() => deps.db.from("waitlist").select("id, email, college_name, phone_number, created_at").eq("status", STUDENT), "load students"),
    fetchAll(() => deps.db.from("waitlist").select("id, email, phone_number").eq("status", REMOVED).eq("college_name", college.id), "load removed students"),
  ]);
  const removed = new Set(removedRows.map((r) => lower(parse(r.phone_number)?.email || String(r.email).split("#removed#")[0])));
  const students: Json[] = [];
  const listed = new Set<string>();
  for (const row of rows) {
    const student = parse(row.phone_number) || {};
    const email = lower(student.email || String(row.email).split("#student")[0]);
    if (!email.includes("@")) continue;
    listed.add(email);
    const enrolled = ownsRow(college, { collegeId: student.collegeId, collegeName: row.college_name }, colleges);
    // A college's own entry holds a student only while that college exists.
    const heldByOther = student.enrollmentType === "manual" && colleges.some((c) => c.college.id === student.collegeId);
    const byDomain = !enrolled && !heldByOther && collegeForDomain(email, colleges)?.id === college.id;
    if ((!enrolled && !byDomain) || (removed.has(email) && !(enrolled && student.enrollmentType === "manual"))) continue;
    removed.delete(email);
    students.push({
      ...student,
      email,
      collegeId: college.id,
      collegeName: college.name,
      registeredAt: student.registeredAt || String(row.created_at || "").split("T")[0],
    });
  }
  // People on the college's domain who signed up but have no student row yet.
  const domains = (Array.isArray(college.domains) ? college.domains : [])
    .map((d: unknown) => lower(d).replace(/^@/, "")).filter((d: string) => DOMAIN.test(d) && !isSharedDomain(d));
  for (const account of await loadDomainAccounts(deps.db, domains)) {
    const email = lower(account.email);
    if (listed.has(email) || removed.has(email) || collegeForDomain(email, colleges)?.id !== college.id) continue;
    listed.add(email);
    students.push({
      id: `acct-${email}`,
      email,
      fullName: text(account.full_name, 120) || nameFromEmail(email),
      branch: "",
      batch: "",
      targetRole: "",
      interviewsCompleted: 0,
      averageScore: 0,
      readinessStatus: "Needs Practice",
      enrollmentType: "domain_mapped",
      collegeId: college.id,
      collegeName: college.name,
      registeredAt: String(account.created_at || "").split("T")[0],
    });
  }
  return { students, removed: Array.from(removed) };
}

async function saveStudents(deps: Deps, college: Json, colleges: CollegeRow[], input: unknown) {
  const list = Array.isArray(input) ? input : [];
  if (list.length === 0) throw new ApiError(400, "No students to add.");
  if (list.length > MAX_STUDENTS_PER_CALL) throw new ApiError(400, `Please add at most ${MAX_STUDENTS_PER_CALL} students at a time.`);

  const byEmail = new Map<string, Json>();
  for (const raw of list) byEmail.set(requireEmail(raw?.email, `"${text(raw?.email, 80)}" is not a valid email address.`), raw);
  const emails = Array.from(byEmail.keys());
  const { byKey } = await loadStudentRows(deps.db, emails);

  const upserts: Json[] = [];
  const saved: Json[] = [];
  const skipped: { email: string; reason: string }[] = [];
  for (const [email, raw] of byEmail) {
    const { row, key } = studentSlot(byKey, email);
    const existing = parse(row?.phone_number) || {};
    const isOurs = row && ownsRow(college, { collegeId: existing.collegeId, collegeName: row.college_name }, colleges);
    const heldByOther = row && !isOurs && existing.enrollmentType === "manual" && colleges.some((c) => c.college.id === existing.collegeId);
    if (heldByOther) {
      skipped.push({ email, reason: "Already enrolled with another college" });
      continue;
    }
    const fields = cleanStudentFields(raw);
    const student: Json = {
      ...(isOurs ? existing : {}),
      ...fields,
      id: (isOurs && existing.id) || `std-${crypto.randomUUID()}`,
      collegeId: college.id,
      collegeName: college.name,
      fullName: fields.fullName || (isOurs && existing.fullName) || nameFromEmail(email),
      email,
      interviewsCompleted: (isOurs && existing.interviewsCompleted) || 0,
      averageScore: (isOurs && existing.averageScore) || Math.min(100, Math.max(0, Number(raw.averageScore) || 0)),
      readinessStatus: ["Placement Ready", "Intermediate", "Needs Practice", "Not Started"].includes(raw.readinessStatus)
        ? raw.readinessStatus : "Needs Practice",
      lastActive: "Active today",
      registeredAt: (isOurs && existing.registeredAt) || new Date().toISOString().split("T")[0],
      enrollmentType: "manual",
    };
    saved.push(student);
    upserts.push({ email: key, college_name: college.name, phone_number: JSON.stringify(student), status: STUDENT });
  }

  for (let i = 0; i < upserts.length; i += 100) {
    const { error } = await deps.db.from("waitlist").upsert(upserts.slice(i, i + 100), { onConflict: "email" });
    check(error, "save students");
  }
  const tombstones = saved.map((s) => removedKey(s.email, college.id));
  for (let i = 0; i < tombstones.length; i += 100) {
    const { error } = await deps.db.from("waitlist").delete().eq("status", REMOVED).in("email", tombstones.slice(i, i + 100));
    check(error, "restore students");
  }
  return { students: saved, skipped };
}

async function removeStudents(deps: Deps, college: Json, colleges: CollegeRow[], input: unknown) {
  const emails = Array.from(new Set((Array.isArray(input) ? input : []).map((e) => requireEmail(e))));
  if (emails.length === 0) throw new ApiError(400, "No students selected.");
  if (emails.length > MAX_STUDENTS_PER_CALL) throw new ApiError(400, `Please remove at most ${MAX_STUDENTS_PER_CALL} students at a time.`);

  const { error: markError } = await deps.db.from("waitlist").upsert(
    emails.map((email) => ({
      email: removedKey(email, college.id),
      college_name: college.id,
      status: REMOVED,
      phone_number: JSON.stringify({ email, collegeId: college.id, removedAt: new Date().toISOString() }),
    })),
    { onConflict: "email" },
  );
  check(markError, "remove students");

  const { byKey } = await loadStudentRows(deps.db, emails);
  const ownIds: string[] = [];
  for (const email of emails) {
    const { row } = studentSlot(byKey, email);
    const student = parse(row?.phone_number) || {};
    if (row && (ownsRow(college, { collegeId: student.collegeId, collegeName: row.college_name }, colleges))) ownIds.push(row.id);
  }
  if (ownIds.length > 0) {
    const { error } = await deps.db.from("waitlist").delete().eq("status", STUDENT).in("id", ownIds);
    check(error, "remove students");
  }

  // Withdraw their invitations.
  const gone = new Set(emails);
  for (const { row, drive } of await loadCollegeDrives(deps, college, colleges)) {
    const targetEmails = (drive.targetEmails || []).filter((e: string) => !gone.has(lower(e)));
    const candidates = (drive.candidates || []).filter((c: Json) => !gone.has(lower(c?.studentEmail)));
    if (targetEmails.length === (drive.targetEmails || []).length && candidates.length === (drive.candidates || []).length) continue;
    const { error } = await deps.db.from("waitlist")
      .update({ phone_number: JSON.stringify({ ...drive, targetEmails, candidates }) }).eq("id", row.id);
    check(error, "withdraw invitations");
  }
  return { removed: emails };
}

/** Called when a student signs in, so they appear on their college's roster. */
async function registerStudent(deps: Deps, input: Json) {
  const email = await requireStudent(deps);
  const colleges = await loadColleges(deps.db);
  const { byKey } = await loadStudentRows(deps.db, [email]);
  const { row, key } = studentSlot(byKey, email);
  const existing = parse(row?.phone_number) || {};
  const college = (row && colleges.map((c) => c.college)
    .find((c) => c.id === existing.collegeId || ownsRow(c, { collegeId: existing.collegeId, collegeName: row.college_name }, colleges)))
    || collegeForDomain(email, colleges);
  if (!college) return { student: null };
  if (!row && await loadRow(deps.db, removedKey(email, college.id), REMOVED)) return { student: null };

  const sent = cleanStudentFields(input || {});
  // Details entered by the college win over the app's defaults.
  const managed = existing.enrollmentType === "manual";
  const pick = (field: string) => (managed ? existing[field] || sent[field] : sent[field] || existing[field]) || "";
  const student: Json = {
    interviewsCompleted: 0,
    averageScore: 0,
    readinessStatus: "Needs Practice",
    registeredAt: new Date().toISOString().split("T")[0],
    enrollmentType: "domain_mapped",
    ...existing,
    id: existing.id || `std-${crypto.randomUUID()}`,
    collegeId: college.id,
    collegeName: college.name,
    email,
    fullName: pick("fullName") || nameFromEmail(email),
    branch: pick("branch"),
    batch: pick("batch"),
    targetRole: pick("targetRole"),
    lastActive: "Active today",
  };
  await upsertRow(deps.db, { email: key, college_name: college.name, phone_number: JSON.stringify(student), status: STUDENT });
  return { student };
}

// ─── Drives and results ──────────────────────────────────────────────────────

async function loadAllDrives(db: any): Promise<{ row: any; drive: Json }[]> {
  const rows = await fetchAll(() => db.from("waitlist").select("id, email, college_name, phone_number").eq("status", DRIVE), "load drives");
  return rows.map((row) => ({ row, drive: parse(row.phone_number) as Json })).filter((d) => d.drive?.id);
}

/** Drives with only this student's own candidate entry: everyone's answers run to megabytes. */
async function loadDrivesForStudent(db: any, email: string): Promise<{ row: any; drive: Json }[]> {
  const rows = await fetchAll(() => db.rpc("college_drives_for_student", { p_email: email }), "load drives");
  return rows.map((row) => ({ row, drive: parse(row.phone_number) as Json })).filter((d) => d.drive?.id);
}

async function loadCollegeDrives(deps: Deps, college: Json, colleges: CollegeRow[]) {
  // Old `college-<timestamp>` colleges also own drives by name, so only newer ones can be narrowed here.
  const drives = /^college-\d+$/.test(college.id)
    ? await loadAllDrives(deps.db)
    : (await fetchAll(() => deps.db.from("waitlist").select("id, email, college_name, phone_number").eq("status", DRIVE)
        .like("phone_number", `%"collegeId":"${college.id}"%`), "load drives"))
      .map((row) => ({ row, drive: parse(row.phone_number) as Json })).filter((d) => d.drive?.id);
  return drives.filter(({ drive }) => ownsRow(college, drive, colleges));
}

async function listDrives(deps: Deps, college: Json, colleges: CollegeRow[]) {
  const drives = (await loadCollegeDrives(deps, college, colleges))
    .map(({ drive }) => ({ ...drive, collegeId: college.id, collegeName: college.name }) as Json);
  const ids = new Set(drives.map((d) => d.id));

  // Interviews whose feedback arrived but whose score did not.
  const awaitingScore: Json[] = [];
  if (ids.size > 0) {
    const rows = await fetchAll(() => deps.db.from("waitlist").select("id, email, phone_number, created_at").eq("status", FEEDBACK), "load feedback");
    for (const row of rows) {
      const feedback = parse(row.phone_number);
      const driveId = feedback?.collegeContext?.driveId;
      const email = lower(feedback?.studentEmail || feedback?.collegeContext?.studentEmail || row.email);
      if (!ids.has(driveId) || !EMAIL.test(email) || email.endsWith("voke.internal")) continue;
      awaitingScore.push({ driveId, studentEmail: email, studentName: feedback?.studentName, completedAt: feedback?.submittedAt || row.created_at });
    }
  }
  return { drives, awaitingScore };
}

async function listResults(deps: Deps, college: Json, colleges: CollegeRow[], offset: unknown) {
  const from = Math.max(0, Math.floor(Number(offset) || 0));
  const ids = (await loadCollegeDrives(deps, college, colleges)).map((d) => String(d.drive.id)).filter((id) => DRIVE_ID.test(id));
  if (ids.length === 0) return { results: [], nextOffset: null };
  const { data, error } = await deps.db.from("waitlist").select("id, email, phone_number").eq("status", RESULT)
    .or(ids.map((id) => `email.like.${id}__%`).join(","))
    .order("id", { ascending: true }).range(from, from + RESULTS_PAGE - 1);
  check(error, "load results");
  const allowed = new Set(ids);
  const results = (data || [])
    .map((row: any) => ({ ...parse(row.phone_number), driveId: String(row.email).split("__")[0] }))
    .filter((r: Json) => allowed.has(r.driveId) && r.studentEmail);
  return { results, nextOffset: (data || []).length === RESULTS_PAGE ? from + RESULTS_PAGE : null };
}

async function saveDrive(deps: Deps, college: Json, colleges: CollegeRow[], input: Json) {
  if (!input || typeof input !== "object") throw new ApiError(400, "Missing interview details.");
  const id = requireDriveId(input.id);
  if (!text(input.title)) throw new ApiError(400, "Please enter a drive title.");
  const existing = parse((await loadRow(deps.db, driveKey(id), DRIVE))?.phone_number);
  if (existing && !ownsRow(college, existing, colleges)) throw new ApiError(404, "Interview drive not found.");

  const targetEmails: string[] = Array.from(new Set<string>((Array.isArray(input.targetEmails) ? input.targetEmails : []).map(lower)))
    .filter((e) => EMAIL.test(e));
  const invited = new Set(targetEmails);
  // Results only ever come from the interviews themselves, never from this form.
  const known: Json[] = (existing?.candidates || []).filter((c: Json) => c?.status === "Completed" || invited.has(lower(c?.studentEmail)));
  const knownEmails = new Set(known.map((c) => lower(c.studentEmail)));
  const drive: Json = {
    ...input,
    id,
    collegeId: college.id,
    collegeName: college.name,
    targetEmails,
    createdAt: existing?.createdAt || input.createdAt || new Date().toISOString(),
    candidates: [
      ...known,
      ...targetEmails.filter((e) => !knownEmails.has(e)).map((e) => ({ studentEmail: e, studentName: nameFromEmail(e), status: "Pending" })),
    ],
  };
  await upsertRow(deps.db, { email: driveKey(id), college_name: college.name, phone_number: JSON.stringify(drive), status: DRIVE });
  return { drive };
}

async function deleteDrive(deps: Deps, college: Json, colleges: CollegeRow[], driveId: unknown) {
  const id = requireDriveId(driveId);
  const row = await loadRow(deps.db, driveKey(id), DRIVE);
  if (!row) return { deleted: true };
  if (!ownsRow(college, parse(row.phone_number) || {}, colleges)) throw new ApiError(404, "Interview drive not found.");
  const { error } = await deps.db.from("waitlist").delete().eq("id", row.id);
  check(error, "delete drive");
  return { deleted: true };
}

/** What a student may see: no model answers, no other students. */
function driveForStudent(drive: Json, email: string): Json {
  return {
    ...drive,
    targetEmails: (drive.targetEmails || []).filter((e: string) => lower(e) === email),
    candidates: (drive.candidates || []).filter((c: Json) => lower(c?.studentEmail) === email),
    customQuestions: (drive.customQuestions || []).map(({ expectedAnswerOrKeyPoints: _points, ...question }: Json) => question),
  };
}

async function getDrive(deps: Deps, token: unknown, driveId: unknown) {
  const id = requireDriveId(driveId);
  const drive = parse((await loadRow(deps.db, driveKey(id), DRIVE))?.phone_number);
  const session = token ? await findCollegeByToken(deps, token) : null;
  if (drive && session && ownsRow(session.row.college, drive, session.colleges)) return { drive };
  const email = await requireStudent(deps);
  return { drive: drive ? driveForStudent(drive, email) : null };
}

async function myDrives(deps: Deps) {
  const email = await requireStudent(deps);
  const [all, colleges, { byKey }] = await Promise.all([
    loadDrivesForStudent(deps.db, email), loadColleges(deps.db), loadStudentRows(deps.db, [email]),
  ]);
  const { row } = studentSlot(byKey, email);
  const student = parse(row?.phone_number);
  const eligible = all.map((d) => d.drive).filter((drive) => {
    if (!DRIVE_ID.test(String(drive.id))) return false;
    if (drive.targetEmails?.length > 0) return drive.targetEmails.some((e: string) => lower(e) === email);
    if (["campus_ambassador", "role_hiring"].includes(drive.interviewType)) return false;
    if (!["all", "branch"].includes(drive.targetAudience)) return false;
    return student ? student.collegeId === drive.collegeId : collegeForDomain(email, colleges)?.id === drive.collegeId;
  });
  if (eligible.length === 0) return { drives: [] };

  const done = new Set<string>();
  const keys = eligible.map((d) => resultKey(d.id, email));
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await deps.db.from("waitlist").select("email").eq("status", RESULT).in("email", keys.slice(i, i + 100));
    check(error, "load own results");
    for (const r of data || []) done.add(String(r.email).split("__")[0]);
  }
  return { drives: eligible.filter((d) => !done.has(d.id)).map((d) => driveForStudent(d, email)) };
}

async function myResult(deps: Deps, driveId: unknown) {
  const id = requireDriveId(driveId);
  const email = await requireStudent(deps);
  return { result: parse((await loadRow(deps.db, resultKey(id, email), RESULT))?.phone_number) };
}

/** These interviews show the student no score, only that they were submitted. */
const hidesScore = (drive: Json): boolean =>
  ["campus_ambassador", "role_hiring"].includes(drive.interviewType)
  || (!["business_thinking", "job_description"].includes(drive.interviewType) && /ambassador/i.test(`${drive.title || ""} ${drive.targetRole || ""}`));

/** Every AI interview this student has finished, so they can find their reports again. The full report comes from my_result. */
async function myResults(deps: Deps) {
  const email = await requireStudent(deps);
  // In a LIKE, "_" also matches other letters, so the exact ending is checked again below.
  const ending = resultKey("", email);
  const rows = (await fetchAll(() => deps.db.from("waitlist").select("id, email, phone_number").eq("status", RESULT).like("email", `%${ending}`), "load own results"))
    .filter((row) => String(row.email).endsWith(ending));
  const mine = rows.map((row) => ({ driveId: String(row.email).slice(0, -ending.length), result: parse(row.phone_number) })).filter((m) => m.result && DRIVE_ID.test(m.driveId));
  const drives = new Map<string, Json>();
  for (let i = 0; i < mine.length; i += 100) {
    const { data, error } = await deps.db.from("waitlist").select("email, phone_number").eq("status", DRIVE).in("email", mine.slice(i, i + 100).map((m) => driveKey(m.driveId)));
    check(error, "load own drives");
    for (const row of data || []) { const drive = parse(row.phone_number); if (drive?.id) drives.set(String(drive.id), drive); }
  }
  const results = mine.flatMap(({ driveId, result }) => {
    const drive = drives.get(driveId);
    if (!drive || !result) return [];
    const review = result.proctoring?.review;
    const state = review === "pending" || review === "disqualified" ? "review" : result.scorePending ? "checking" : hidesScore(drive) ? "submitted" : "scored";
    const marks = state === "scored" ? result.detailedScores || {} : {};
    return [{
      driveId, state, title: drive.title || drive.targetRole || "College interview", collegeName: drive.collegeName || "",
      completedAt: result.completedAt || "", durationMinutes: Number(result.durationMinutes) || 0,
      score: state === "scored" ? Number(result.score) || 0 : null,
      technical: marks.technicalAccuracy ?? null, communication: marks.communication ?? null, bodyLanguage: state === "scored" ? result.visionReport?.overallNonVerbalScore ?? null : null,
    }];
  }).sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  return { results };
}

/** What the browser may report. The score, feedback and marks come from the server's own copy instead. */
const RESULT_FIELDS = ["studentName", "durationMinutes", "transcript", "visionReport", "antiCheatViolations"];

const passMark = (drive: Json): number => Number(drive.passingScore) || 75;

async function submitResult(deps: Deps, driveId: unknown, input: Json) {
  const id = requireDriveId(driveId);
  const email = await requireStudent(deps);
  if (!input || typeof input !== "object") throw new ApiError(400, "Missing interview result.");
  if (JSON.stringify(input).length > MAX_RESULT_BYTES) throw new ApiError(413, "Interview result is too large.");
  const drive = parse((await loadRow(deps.db, driveKey(id), DRIVE))?.phone_number);
  if (!drive) throw new ApiError(404, "Interview drive not found.");

  const key = resultKey(id, email);
  const existing = parse((await loadRow(deps.db, key, RESULT))?.phone_number);
  const videoUrl = safeUrl(input.videoUrl);
  let result: Json;
  if (existing && !existing.scorePending) {
    // One attempt only. A recording that finished uploading late may still be attached.
    if (!videoUrl || existing.videoUrl) return { result: existing };
    result = { ...existing, videoUrl };
  } else {
    const kept = parse((await loadRow(deps.db, scoreKey(id, email), SCORE_STATUS))?.phone_number);
    const score = Math.min(100, Math.max(0, Number(kept?.score) || 0));
    // Nothing said is a real 0. Anything else without a score of ours waits, and never passes.
    const saidNothing = !(Array.isArray(input.transcript) ? input.transcript : []).some((t: Json) => t?.role === "user" && text(t?.text));
    const scorePending = !kept && !saidNothing;
    // Three proctoring warnings end an interview, but only a person can disqualify the student.
    const underReview = input.proctoring?.endedByWarnings === true;
    const isPassed = !!kept && !underReview && input.isPassed !== false && score >= passMark(drive);
    result = { driveId: id };
    for (const field of RESULT_FIELDS) if (input[field] !== undefined) result[field] = input[field];
    result = {
      ...result,
      studentEmail: email,
      studentName: text(input.studentName, 120) || nameFromEmail(email),
      status: "Completed",
      score: Math.round(score),
      scorePending,
      isPassed,
      feedback: kept?.feedback || (scorePending ? "This interview was saved, but its score could not be confirmed." : "No answers were recorded in this interview."),
      detailedScores: kept?.detailedScores,
      answers: kept?.answers || [],
      selectionVerdict: underReview || scorePending ? "PENDING" : isPassed ? "SELECTED" : "NOT_SELECTED",
      completedAt: new Date().toISOString(),
      ...(input.proctoring && typeof input.proctoring === "object"
        ? { proctoring: { ...input.proctoring, review: underReview ? "pending" : "none" } }
        : {}),
      ...(videoUrl ? { videoUrl } : {}),
    };
  }
  await upsertRow(deps.db, { email: key, college_name: drive.collegeName || "", phone_number: JSON.stringify(result), status: RESULT });
  // The copy has done its job. If this fails, it is only an unused row.
  if (!existing || existing.scorePending) await deps.db.from("waitlist").delete().eq("email", scoreKey(id, email)).eq("status", SCORE_STATUS);
  return { result };
}

/** The college decides on an interview that ended after three proctoring warnings. */
async function reviewResult(deps: Deps, college: Json, colleges: CollegeRow[], body: Json) {
  const id = requireDriveId(body.driveId);
  const { decision } = body;
  if (decision !== "cleared" && decision !== "disqualified") throw new ApiError(400, "Please choose a decision.");
  const drive = parse((await loadRow(deps.db, driveKey(id), DRIVE))?.phone_number);
  if (!drive || !ownsRow(college, drive, colleges)) throw new ApiError(404, "Interview drive not found.");
  const key = resultKey(id, lower(body.studentEmail));
  const existing = parse((await loadRow(deps.db, key, RESULT))?.phone_number);
  if (!existing) throw new ApiError(404, "Interview result not found.");
  if (!existing.proctoring?.endedByWarnings) throw new ApiError(400, "This interview does not need a review.");

  const isPassed = decision === "cleared" && Number(existing.score) >= passMark(drive);
  const result = {
    ...existing,
    isPassed,
    selectionVerdict: isPassed ? "SELECTED" : "NOT_SELECTED",
    proctoring: { ...existing.proctoring, review: decision, reviewedAt: new Date().toISOString() },
  };
  await upsertRow(deps.db, { email: key, college_name: drive.collegeName || "", phone_number: JSON.stringify(result), status: RESULT });
  return { result };
}

// ─── College accounts ────────────────────────────────────────────────────────

async function login(deps: Deps, body: Json) {
  const identifier = lower(body.identifier);
  const password = String(body.password ?? "").trim();
  if (!identifier || !password) throw new ApiError(400, "Please enter your administrator email and password.");
  const allowed = await deps.allow(`college-login-ip:${deps.ip}`, 20, 300) && await deps.allow(`college-login:${identifier.slice(0, 200)}`, 10, 300);
  if (!allowed) throw new ApiError(429, "Too many sign-in attempts. Please wait a few minutes and try again.");

  const colleges = await loadColleges(deps.db);
  const row = colleges.find((c) => lower(c.college.adminEmail) === identifier)
    || colleges.find((c) => [c.college.id, c.college.slug, c.college.shortName, c.college.name].some((v) => v && lower(v) === identifier));
  const stored = String(row?.college.adminPasswordHash || "");
  if (!row || !(await passwordMatches(password, stored))) {
    throw new ApiError(401, "Incorrect email or password. Please check your credentials.");
  }
  if (!stored.startsWith("pbkdf2$")) {
    const upgraded = { ...row.college, adminPasswordHash: await hashPassword(password) };
    const { error } = await deps.db.from("waitlist").update({ phone_number: JSON.stringify(upgraded) }).eq("id", row.rowId);
    if (error) console.warn("[college-portal] Password upgrade failed:", error.message);
  }
  return { college: withoutHash(row.college), token: await createToken(deps, row.college.id) };
}

async function register(deps: Deps, input: Json) {
  if (!await deps.allow(`college-register:${deps.ip}`, 5, 3600)) {
    throw new ApiError(429, "Too many registrations from this network. Please try again later.");
  }
  const name = text(input?.name, 160);
  const password = String(input?.password ?? "").trim();
  if (name.length < 2) throw new ApiError(400, "Please enter your college name.");
  if (password.length < 6) throw new ApiError(400, "Password must be at least 6 characters long for security.");
  const adminEmail = requireEmail(input.adminEmail, "Please enter a valid admin email.");
  const domains = cleanDomains(input.domains);
  const colleges = await loadColleges(deps.db);
  if (colleges.some((c) => lower(c.college.adminEmail) === adminEmail)) {
    throw new ApiError(409, "This admin email already has a college account. Please sign in instead.");
  }
  if (colleges.some((c) => normalName(c.college.name) === normalName(name))) {
    throw new ApiError(409, "A college with this name is already registered. Please sign in, or contact the Voke team.");
  }
  const id = `college-${crypto.randomUUID()}`;
  assertDomainsAvailable(domains, id, colleges, []);

  const college: Json = {
    id,
    name,
    shortName: text(input.shortName, 20) || name.slice(0, 4).toUpperCase(),
    slug: lower(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40),
    domains,
    adminEmail,
    adminName: text(input.adminName, 120) || "Placement Coordinator",
    adminPasswordHash: await hashPassword(password),
    tier: "Enterprise Campus Partner",
    contractPeriod: "2025 - 2026 Academic Year",
    totalStudentSlots: Math.min(100_000, Math.max(1, Number(input.totalStudentSlots) || 500)),
    location: text(input.location, 160) || "India",
    establishedYear: new Date().getFullYear(),
    contactPhone: text(input.contactPhone, 40),
  };
  // Keyed by college ID, so the admin's own student account can never overwrite it.
  await upsertRow(deps.db, {
    email: `${id}@colleges.voke.internal`, college_name: name, phone_number: JSON.stringify(college), status: REGISTRATION,
  });
  return { college: withoutHash(college), token: await createToken(deps, id) };
}

async function updateProfile(deps: Deps, row: CollegeRow, colleges: CollegeRow[], updates: Json) {
  if (!row.rowId) throw new ApiError(400, "This built-in college has no editable profile.");
  // The first name is kept so old records still match after a rename.
  const college: Json = { originalName: row.college.name, ...row.college };
  if (updates?.name !== undefined) {
    college.name = text(updates.name, 160);
    if (college.name.length < 2) throw new ApiError(400, "Please enter your organization name.");
    const taken = colleges.filter((c) => c.college.id !== college.id).map((c) => c.college);
    if (taken.some((c) => normalName(c.name) === normalName(college.name))) {
      throw new ApiError(409, "Another college is already registered with this name.");
    }
  }
  if (updates?.adminEmail !== undefined) {
    college.adminEmail = requireEmail(updates.adminEmail, "Please enter a valid admin email.");
    if (colleges.some((c) => c.college.id !== college.id && lower(c.college.adminEmail) === college.adminEmail)) {
      throw new ApiError(409, "This admin email already belongs to another college.");
    }
  }
  if (updates?.domains !== undefined) {
    college.domains = cleanDomains(updates.domains, row.college.domains || []);
    assertDomainsAvailable(college.domains, college.id, colleges, row.college.domains || []);
  }
  if (updates?.adminName !== undefined) college.adminName = text(updates.adminName, 120);
  if (updates?.location !== undefined) college.location = text(updates.location, 160);
  if (updates?.contactPhone !== undefined) college.contactPhone = text(updates.contactPhone, 40);
  if (updates?.logoUrl !== undefined) {
    const logoUrl = safeUrl(updates.logoUrl);
    if (updates.logoUrl && !logoUrl) throw new ApiError(400, "The logo must be a link starting with https://");
    college.logoUrl = logoUrl;
  }
  const { error } = await deps.db.from("waitlist")
    .update({ college_name: college.name, phone_number: JSON.stringify(college) }).eq("id", row.rowId);
  check(error, "save profile");
  return { college: withoutHash(college) };
}

// ─── Entry point ─────────────────────────────────────────────────────────────

/** A college's students: its email domains, or anyone it added to its roster. */
async function mayBookInterview(deps: Deps, email: string, collegeId: string): Promise<{ batch: string } | null> {
  const colleges = await loadColleges(deps.db);
  const college = colleges.find((c) => c.college.id === collegeId)?.college;
  if (!college) return null;
  const { byKey } = await loadStudentRows(deps.db, [email]);
  for (const key of [studentAltKey(email), email]) {
    const row = byKey.get(key);
    const student = parse(row?.phone_number) || {};
    if (row?.status === STUDENT && ownsRow(college, student, colleges)) {
      // Only a batch the college entered counts: students fill in their own details when they sign up.
      return { batch: student.enrollmentType === "manual" ? String(student.batch || "") : "" };
    }
  }
  return emailInDomains(email, college.domains) ? { batch: "" } : null;
}

async function studentInterview(deps: Deps, body: Json): Promise<Json> {
  const user = await deps.getUser();
  const email = lower(user?.email);
  if (!user || !email) throw new ApiError(401, "Please sign in to continue.");
  if (!(await deps.allow(`interview:${email}`, 60, 300))) {
    throw new ApiError(429, "Too many requests. Please wait a few minutes and try again.");
  }
  const mayBook = (collegeId: string) => mayBookInterview(deps, email, collegeId);
  if (body.action === "interview_book") return interviews.bookSlot(deps.db, deps.mail, body, { id: user.id, email }, body.name, mayBook);
  if (body.action === "interview_cancel") return interviews.cancelBooking(deps.db, deps.mail, deps.videos, body.planId, email, mayBook);
  return interviews.viewPlan(deps.db, body.planId, email, mayBook);
}

const tools = (deps: Deps): analysis.Tools => ({ db: deps.db, videos: deps.videos, watchPart: deps.watchPart, think: deps.think });
const inBackground = (deps: Deps, job: Promise<unknown>) =>
  deps.background(job.catch((e) => console.warn("[college-portal] reports:", e.message)));

/** Finished interviews on these lists get their reports going, even if the timer is not running. */
async function dueReports(deps: Deps, plans: Json[]) {
  if (!plans.length) return;
  const { data } = await deps.db.from("human_interview_slots").select("*").in("plan_id", plans.map((p) => p.id))
    .eq("status", "confirmed").gt("starts_at", new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString())
    .order("starts_at", { ascending: true }).limit(200);
  await analysis.work(tools(deps), data || [], plans);
}

/** Room actions accept the interviewer's private key, the candidate's sign-in, or the college session. */
async function roomRequest(deps: Deps, body: Json): Promise<Json> {
  const user = await deps.getUser();
  const caller = { email: lower(user?.email), collegeId: await readToken(deps, body.token) };
  const bucket = `room:${String(body.slotId).slice(0, 40)}:${caller.email || deps.ip}`;
  if (!(await deps.allow(bucket, 240, 300))) throw new ApiError(429, "Too many requests. Please wait a moment.");
  switch (body.action) {
    case "room_consent": return room.setConsent(deps.db, body, caller);
    case "room_part": {
      const added = await analysis.addPart(tools(deps), body, caller);
      inBackground(deps, analysis.work(tools(deps), [added.slot]));
      return { saved: true };
    }
    case "room_report": return analysis.writeReport(tools(deps), body, caller);
    case "room_save": {
      const saved = await room.saveReport(deps.db, body, caller);
      if (saved.released) {
        await deps.mail.send(saved.studentEmail, "Your interview feedback is ready", ["Sign in to see your feedback and result."],
          `https://www.tryvoke.in/college/interview-room/${saved.slotId}`);
      }
      return { saved: true, version: saved.version };
    }
    case "room_end": return room.endInterview(deps.db, body, caller);
    case "room_rate": return room.rate(deps.db, body, caller);
    case "room_code": return room.saveCode(deps.db, body, caller);
    case "room_chat": return room.saveChat(deps.db, body, caller);
    case "room_profile": return room.profile(deps.db, deps.resumeLink, async (email) => {
      const { byKey } = await loadStudentRows(deps.db, [email]);
      return parse(studentSlot(byKey, email).row?.phone_number) || {};
    }, body, caller);
    case "room_note": return room.saveNote(deps.db, body, caller);
    case "room_upload": return room.uploadUrl(deps.db, deps.videos, body, caller);
    case "room_analyse": {
      const { slot } = await analysis.restart(tools(deps), body, caller);
      inBackground(deps, analysis.work(tools(deps), [slot]));
      return { started: true };
    }
    default: return room.roomInfo(deps.db, deps.videos, body, caller);
  }
}

export async function handleCollegeRequest(body: Json, deps: Deps): Promise<Json> {
  const { db } = deps;
  switch (body?.action) {
    // Public
    case "directory":
      return { colleges: (await loadColleges(db)).map((c) => publicCollege(c.college)) };
    case "login":
      return login(deps, body);
    case "register":
      return register(deps, body.college);

    // Signed-in students
    case "register_student":
      return registerStudent(deps, body.student);
    case "my_drives":
      return myDrives(deps);
    case "my_result":
      return myResult(deps, body.driveId);
    case "my_results":
      return myResults(deps);
    case "submit_result":
      return submitResult(deps, body.driveId, body.result);
    case "get_drive":
      return getDrive(deps, body.token, body.driveId);

    case "room_info":
    case "room_consent":
    case "room_part":
    case "room_report":
    case "room_save":
    case "room_upload":
    case "room_analyse":
    case "room_end":
    case "room_note":
    case "room_rate":
    case "room_code":
    case "room_chat":
    case "room_profile":
      return roomRequest(deps, body);

    // The timer in the database. It takes no input and only does work that is already waiting, so it needs no sign-in.
    case "interview_tick": {
      if (!(await deps.allow("interview-tick", 4, 60))) return { started: false };
      inBackground(deps, analysis.workAll(tools(deps)));
      return { started: true };
    }

    case "my_interviews": {
      const email = await requireStudent(deps);
      if (!(await deps.allow(`mine:${email}`, 60, 300))) throw new ApiError(429, "Too many requests. Please wait a moment.");
      return interviews.myInterviews(db, email);
    }

    case "panel_all": {
      const email = await requireStudent(deps);
      if (!(await deps.allow(`panel:${email}`, 60, 300))) throw new ApiError(429, "Too many requests. Please wait a moment.");
      return interviews.panelAll(db, email, (plans) => inBackground(deps, dueReports(deps, plans)));
    }

    case "panel_view":
    case "panel_act": {
      const user = await deps.getUser();
      const email = lower(user?.email);
      const collegeId = await readToken(deps, body.token);
      return body.action === "panel_act"
        ? interviews.panelAct(deps.db, deps.mail, deps.videos, body, email, collegeId)
        : interviews.panelView(deps.db, body.planId, email, collegeId, (plan) => {
          inBackground(deps, dueReports(deps, [plan]));
        });
    }

    case "interview_view":
    case "interview_book":
    case "interview_cancel":
      return studentInterview(deps, body);

    // Voke admins
    case "admin_colleges":
      await requireVokeAdmin(deps);
      return { colleges: (await loadColleges(db)).map((c) => withoutHash(c.college)) };
    case "admin_open": {
      await requireVokeAdmin(deps);
      const college = (await loadColleges(db)).map((c) => c.college).find((c) => c.id === body.collegeId);
      if (!college) throw new ApiError(404, "College not found.");
      return { college: withoutHash(college), token: await createToken(deps, college.id, true) };
    }
    case "admin_delete": {
      await requireVokeAdmin(deps);
      const row = (await loadColleges(db)).find((c) => c.college.id === body.collegeId);
      if (!row) throw new ApiError(404, "College not found.");
      const { error } = await db.from("waitlist").delete().eq("id", row.rowId).eq("status", REGISTRATION);
      check(error, "delete college");
      // Their real-person interviews and recordings go with them.
      const { data: plans } = await db.from("human_interview_plans").select("id").eq("college_id", body.collegeId);
      for (const plan of plans || []) {
        await interviews.deletePlan(db, deps.mail, deps.videos, body.collegeId, plan.id).catch((e) => console.warn(e.message));
      }
      return { deleted: true };
    }
  }

  // College admins
  const collegeActions = ["session", "students", "save_students", "remove_students", "drives", "results", "review_result", "save_drive", "delete_drive", "update_profile", "interview_plans", "create_interview_plan", "delete_interview_plan", "update_interview_plan", "interview_scores", "decide_interview_slot"];
  if (!collegeActions.includes(body?.action)) throw new ApiError(400, "Unknown action.");
  const { row, colleges } = await requireCollege(deps, body.token);
  const { college } = row;
  switch (body.action) {
    case "session":
      return { college: withoutHash(college) };
    case "students":
      return loadCollegeStudents(deps, college, colleges);
    case "save_students":
      return saveStudents(deps, college, colleges, body.students);
    case "remove_students":
      return removeStudents(deps, college, colleges, body.emails);
    case "drives":
      return listDrives(deps, college, colleges);
    case "results":
      return listResults(deps, college, colleges, body.offset);
    case "review_result":
      return reviewResult(deps, college, colleges, body);
    case "save_drive":
      return saveDrive(deps, college, colleges, body.drive);
    case "delete_drive":
      return deleteDrive(deps, college, colleges, body.driveId);
    case "interview_plans":
    {
      const result = await interviews.listPlans(db, college.id, deps.videos, deps.background);
      inBackground(deps, dueReports(deps, result.plans));
      return result;
    }
    case "create_interview_plan":
      return interviews.createPlan(db, college, body.plan);
    case "update_interview_plan":
      return interviews.updatePlan(db, deps.mail, college.id, body);
    case "interview_scores":
      return interviews.planScores(db, college.id, body.planId);
    case "delete_interview_plan":
      return interviews.deletePlan(db, deps.mail, deps.videos, college.id, body.planId);
    case "decide_interview_slot":
      return interviews.decideSlot(db, deps.mail, deps.videos, college.id, body);
    default:
      return updateProfile(deps, row, colleges, body.updates);
  }
}
