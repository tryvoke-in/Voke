import { supabase } from "@/integrations/supabase/client";

export interface CampusAmbassador {
  id: string;
  name: string;
  email: string;
  phone?: string;
  college_name: string;
  referral_code: string;
  coupon_code?: string;
  coupon_discount_percent?: number;
  access_password_hash?: string;
  commission_type: "percentage" | "flat";
  commission_value: number;
  upi_id?: string;
  status: "active" | "paused";
  notes?: string;
  onboarding_completed?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AmbassadorPayoutRequest {
  id: string;
  ambassador_id: string;
  amount_inr: number;
  upi_id: string;
  status: "requested" | "settled" | "rejected";
  notes?: string;
  requested_at: string;
  settled_at?: string | null;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  college_name: string;
  paid_count: number;
  signup_count: number;
  is_self: boolean;
}

export interface AmbassadorEventProof {
  id: string;
  ambassador_id: string;
  title: string;
  event_type: string;
  event_date: string;
  attendees_count: number;
  drive_link: string;
  notes?: string;
  status: "pending" | "verified" | "needs_info";
  admin_note?: string;
  reviewed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AmbassadorCollegeDeal {
  id: string;
  ambassador_id: string;
  college_name: string;
  contact_name: string;
  contact_role: string;
  contact_email?: string;
  contact_phone?: string;
  notes?: string;
  status: "submitted" | "in_discussion" | "deal_cracked" | "not_proceeding";
  deal_value_inr: number;
  commission_amount_inr: number;
  admin_note?: string;
  closed_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AmbassadorReferral {
  id: string;
  ambassador_id: string;
  referral_code: string;
  referred_user_id?: string | null;
  referred_email?: string | null;
  referred_email_masked?: string;
  referred_name?: string | null;
  status: "signed_up" | "paid";
  plan_name?: string | null;
  billing_cycle?: string | null;
  payment_amount_inr: number;
  commission_amount_inr: number;
  payout_status: "n_a" | "pending" | "paid";
  payment_id?: string | null;
  order_id?: string | null;
  paid_at?: string | null;
  paid_out_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AmbassadorPayout {
  id: string;
  ambassador_id: string;
  amount_inr: number;
  payment_method: string;
  reference_id?: string;
  notes?: string;
  paid_at: string;
  created_at: string;
}

export interface AmbassadorSession {
  ambassador: Omit<CampusAmbassador, "access_password_hash">;
  passwordHash: string;
  loggedInAt: string;
}

export interface AmbassadorDashboardData {
  ambassador: Omit<CampusAmbassador, "access_password_hash">;
  stats: {
    totalClicks: number;
    totalSignups: number;
    paidUsersCount: number;
    totalRevenueInr: number;
    totalCommissionEarned: number;
    totalPaidOut: number;
    pendingPayoutInr: number;
  };
  referrals: AmbassadorReferral[];
  payouts: AmbassadorPayout[];
  payoutRequests: AmbassadorPayoutRequest[];
  trend: Array<{ date: string; clicks: number; signups: number }>;
}

const STORAGE_KEYS = {
  SESSION: "voke_ambassador_session",
  AMBASSADORS: "voke_campus_ambassadors_cache",
  REFERRALS: "voke_ambassador_referrals_cache",
  PAYOUTS: "voke_ambassador_payouts_cache",
  PAYOUT_REQUESTS: "voke_ambassador_payout_requests_cache",
  CLICKED_CODES: "voke_ambassador_clicked_session",
};

export function sanitizeCouponCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
}

export function suggestCouponCode(name: string, discountPercent = 15): string {
  const first = (name || "VOKE")
    .trim()
    .split(/\s+/)[0]
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 8) || "VOKE";
  return `${first}${Math.round(discountPercent || 15)}`;
}

export function sanitizeReferralCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

export function suggestReferralCode(name: string, collegeName?: string): string {
  const first = (name || "ambassador").trim().split(/\s+/)[0] || "ca";
  const col = (collegeName || "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || "")
    .join("")
    .slice(0, 5);
  return sanitizeReferralCode(col ? `${first}_${col}` : first) || "ambassador";
}

export function buildAmbassadorReferralLink(code: string, targetPath = "/"): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://www.tryvoke.in";
  const cleanCode = sanitizeReferralCode(code);
  const path = targetPath.startsWith("/") ? targetPath : `/${targetPath}`;
  return `${origin}${path}?ref=${encodeURIComponent(cleanCode)}`;
}

export function computeAmbassadorCommission(
  ambassador: Pick<CampusAmbassador, "commission_type" | "commission_value">,
  paymentAmountInr: number
): number {
  const val = Number(ambassador.commission_value) || 0;
  if (ambassador.commission_type === "flat") {
    return Math.max(0, Math.round(val));
  }
  return Math.max(0, Math.round((Number(paymentAmountInr || 0) * val) / 100));
}

export function maskStudentEmail(email?: string | null): string {
  if (!email || !email.includes("@")) return "Verified Student";
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export async function hashAmbassadorPassword(
  password: string,
  salt = "voke_ambassador_salt_2026"
): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

// Cache whether dedicated tables exist in Supabase so we don't repeatedly hit 404s
let _dedicatedTableSupport: boolean | null = null;
async function hasDedicatedTables(): Promise<boolean> {
  if (_dedicatedTableSupport !== null) return _dedicatedTableSupport;
  try {
    const { error } = await (supabase as any)
      .from("campus_ambassadors")
      .select("id")
      .limit(1);
    _dedicatedTableSupport = !error;
  } catch {
    _dedicatedTableSupport = false;
  }
  return _dedicatedTableSupport;
}

function readLocalCache<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ca-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const ambassadorService = {
  // ──────────────────────────────────────────────────────────────────────────
  // Session Management (Dedicated Ambassador Portal)
  // ──────────────────────────────────────────────────────────────────────────
  getSession(): AmbassadorSession | null {
    return readLocalCache<AmbassadorSession | null>(STORAGE_KEYS.SESSION, null);
  },

  setSession(session: AmbassadorSession): void {
    writeLocalCache(STORAGE_KEYS.SESSION, session);
  },

  clearSession(): void {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(STORAGE_KEYS.SESSION);
      }
    } catch {
      // ignore
    }
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Admin CRUD Operations
  // ──────────────────────────────────────────────────────────────────────────
  async listAmbassadorsAsync(): Promise<CampusAmbassador[]> {
    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("campus_ambassadors")
        .select("*")
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        writeLocalCache(STORAGE_KEYS.AMBASSADORS, data);
        return data as CampusAmbassador[];
      }
    }

    // Waitlist cross-device store fallback
    const { data: wlRows, error: wlErr } = await supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_profile")
      .order("created_at", { ascending: false });

    if (!wlErr && Array.isArray(wlRows)) {
      const list: CampusAmbassador[] = [];
      for (const row of wlRows) {
        if (!row.phone_number) continue;
        try {
          const parsed = JSON.parse(row.phone_number);
          if (parsed && parsed.referral_code) {
            list.push(parsed as CampusAmbassador);
          }
        } catch {
          // ignore
        }
      }
      writeLocalCache(STORAGE_KEYS.AMBASSADORS, list);
      return list;
    }

    return readLocalCache<CampusAmbassador[]>(STORAGE_KEYS.AMBASSADORS, []);
  },

  async createAmbassadorAsync(input: {
    name: string;
    email: string;
    phone?: string;
    college_name: string;
    referral_code: string;
    coupon_code?: string;
    coupon_discount_percent?: number;
    password: string;
    commission_type: "percentage" | "flat";
    commission_value: number;
    upi_id?: string;
    status?: "active" | "paused";
    notes?: string;
  }): Promise<CampusAmbassador> {
    const code = sanitizeReferralCode(input.referral_code || input.name);
    if (!code) throw new Error("A valid referral code is required.");
    const emailLower = input.email.trim().toLowerCase();
    if (!emailLower) throw new Error("Ambassador email is required.");
    if (!input.password || input.password.length < 4) {
      throw new Error("Portal password must be at least 4 characters.");
    }

    const couponDiscount = Math.min(50, Math.max(0, Number(input.coupon_discount_percent ?? 15) || 0));
    const cleanCoupon = sanitizeCouponCode(input.coupon_code || suggestCouponCode(input.name, couponDiscount || 15));

    const existing = await this.listAmbassadorsAsync();
    if (existing.some((a) => sanitizeReferralCode(a.referral_code) === code)) {
      throw new Error(`Referral code "${code}" is already assigned to another ambassador.`);
    }
    if (existing.some((a) => a.email.toLowerCase() === emailLower)) {
      throw new Error(`An ambassador with email "${emailLower}" already exists.`);
    }
    if (cleanCoupon && existing.some((a) => sanitizeCouponCode(a.coupon_code || "") === cleanCoupon)) {
      throw new Error(`Coupon code "${cleanCoupon}" is already assigned to another ambassador.`);
    }

    const passwordHash = await hashAmbassadorPassword(input.password);
    const nowIso = new Date().toISOString();
    const record: CampusAmbassador = {
      id: generateUuid(),
      name: input.name.trim(),
      email: emailLower,
      phone: input.phone?.trim() || "",
      college_name: input.college_name.trim(),
      referral_code: code,
      coupon_code: cleanCoupon,
      coupon_discount_percent: couponDiscount,
      access_password_hash: passwordHash,
      commission_type: input.commission_type,
      commission_value: Number(input.commission_value) || 0,
      upi_id: input.upi_id?.trim() || "",
      status: input.status || "active",
      notes: input.notes?.trim() || "",
      onboarding_completed: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("campus_ambassadors")
        .insert(record)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      const updated = [data as CampusAmbassador, ...existing];
      writeLocalCache(STORAGE_KEYS.AMBASSADORS, updated);
      return data as CampusAmbassador;
    }

    const { error: wlError } = await supabase.from("waitlist").upsert(
      {
        email: `ca:${code}@ambassador.voke.internal`,
        college_name: record.college_name,
        phone_number: JSON.stringify(record),
        status: "ambassador_profile",
      },
      { onConflict: "email" }
    );
    if (wlError) throw new Error(wlError.message);

    writeLocalCache(STORAGE_KEYS.AMBASSADORS, [record, ...existing]);
    return record;
  },

  async updateAmbassadorAsync(
    id: string,
    updates: Partial<CampusAmbassador> & { newPassword?: string }
  ): Promise<CampusAmbassador | null> {
    const all = await this.listAmbassadorsAsync();
    const current = all.find((a) => a.id === id);
    if (!current) return null;

    const newHash = updates.newPassword
      ? await hashAmbassadorPassword(updates.newPassword)
      : current.access_password_hash;

    const nextCode = updates.referral_code
      ? sanitizeReferralCode(updates.referral_code)
      : current.referral_code;

    const updatedRecord: CampusAmbassador = {
      ...current,
      ...updates,
      referral_code: nextCode,
      access_password_hash: newHash,
      updated_at: new Date().toISOString(),
    };
    delete (updatedRecord as any).newPassword;

    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("campus_ambassadors")
        .update({
          name: updatedRecord.name,
          email: updatedRecord.email,
          phone: updatedRecord.phone,
          college_name: updatedRecord.college_name,
          referral_code: updatedRecord.referral_code,
          coupon_code: updatedRecord.coupon_code || null,
          coupon_discount_percent: updatedRecord.coupon_discount_percent ?? 15,
          access_password_hash: updatedRecord.access_password_hash,
          commission_type: updatedRecord.commission_type,
          commission_value: updatedRecord.commission_value,
          upi_id: updatedRecord.upi_id,
          status: updatedRecord.status,
          notes: updatedRecord.notes,
          onboarding_completed: Boolean(updatedRecord.onboarding_completed),
          updated_at: updatedRecord.updated_at,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      const nextList = all.map((a) => (a.id === id ? (data as CampusAmbassador) : a));
      writeLocalCache(STORAGE_KEYS.AMBASSADORS, nextList);
      return data as CampusAmbassador;
    }

    // If referral code changed in waitlist mode, delete old key
    if (current.referral_code !== nextCode) {
      await supabase
        .from("waitlist")
        .delete()
        .eq("email", `ca:${current.referral_code}@ambassador.voke.internal`);
    }

    const { error: wlError } = await supabase.from("waitlist").upsert(
      {
        email: `ca:${nextCode}@ambassador.voke.internal`,
        college_name: updatedRecord.college_name,
        phone_number: JSON.stringify(updatedRecord),
        status: "ambassador_profile",
      },
      { onConflict: "email" }
    );
    if (wlError) throw new Error(wlError.message);

    const nextList = all.map((a) => (a.id === id ? updatedRecord : a));
    writeLocalCache(STORAGE_KEYS.AMBASSADORS, nextList);
    return updatedRecord;
  },

  async deleteAmbassadorAsync(ambassador: CampusAmbassador): Promise<void> {
    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { error } = await (supabase as any)
        .from("campus_ambassadors")
        .delete()
        .eq("id", ambassador.id);
      if (error) throw new Error(error.message);
    } else {
      await supabase
        .from("waitlist")
        .delete()
        .eq("email", `ca:${sanitizeReferralCode(ambassador.referral_code)}@ambassador.voke.internal`);
    }

    const cached = readLocalCache<CampusAmbassador[]>(STORAGE_KEYS.AMBASSADORS, []);
    writeLocalCache(
      STORAGE_KEYS.AMBASSADORS,
      cached.filter((a) => a.id !== ambassador.id)
    );
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Referrals & Payouts Data (Admin + Event Tracking)
  // ──────────────────────────────────────────────────────────────────────────
  async listAllReferralsAsync(): Promise<AmbassadorReferral[]> {
    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("ambassador_referrals")
        .select("*")
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        writeLocalCache(STORAGE_KEYS.REFERRALS, data);
        return data as AmbassadorReferral[];
      }
    }

    const { data: wlRows, error: wlErr } = await supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_referral")
      .order("created_at", { ascending: false });

    if (!wlErr && Array.isArray(wlRows)) {
      const list: AmbassadorReferral[] = [];
      for (const row of wlRows) {
        if (!row.phone_number) continue;
        try {
          const parsed = JSON.parse(row.phone_number);
          if (parsed && parsed.referral_code) list.push(parsed as AmbassadorReferral);
        } catch {
          // ignore
        }
      }
      writeLocalCache(STORAGE_KEYS.REFERRALS, list);
      return list;
    }

    return readLocalCache<AmbassadorReferral[]>(STORAGE_KEYS.REFERRALS, []);
  },

  async listAllPayoutsAsync(): Promise<AmbassadorPayout[]> {
    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("ambassador_payouts")
        .select("*")
        .order("paid_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        writeLocalCache(STORAGE_KEYS.PAYOUTS, data);
        return data as AmbassadorPayout[];
      }
    }

    const { data: wlRows, error: wlErr } = await supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_payout")
      .order("created_at", { ascending: false });

    if (!wlErr && Array.isArray(wlRows)) {
      const list: AmbassadorPayout[] = [];
      for (const row of wlRows) {
        if (!row.phone_number) continue;
        try {
          const parsed = JSON.parse(row.phone_number);
          if (parsed && parsed.ambassador_id) list.push(parsed as AmbassadorPayout);
        } catch {
          // ignore
        }
      }
      writeLocalCache(STORAGE_KEYS.PAYOUTS, list);
      return list;
    }

    return readLocalCache<AmbassadorPayout[]>(STORAGE_KEYS.PAYOUTS, []);
  },

  async listAllPayoutRequestsAsync(): Promise<AmbassadorPayoutRequest[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("ambassador_payout_requests")
        .select("*")
        .order("requested_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        writeLocalCache(STORAGE_KEYS.PAYOUT_REQUESTS, data);
        return data as AmbassadorPayoutRequest[];
      }
    } catch {
      // ignore if table not migrated yet
    }

    const { data: wlRows, error: wlErr } = await supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_payout_request")
      .order("created_at", { ascending: false });

    if (!wlErr && Array.isArray(wlRows)) {
      const list: AmbassadorPayoutRequest[] = [];
      for (const row of wlRows) {
        if (!row.phone_number) continue;
        try {
          const parsed = JSON.parse(row.phone_number);
          if (parsed && parsed.ambassador_id) list.push(parsed as AmbassadorPayoutRequest);
        } catch {
          // ignore
        }
      }
      writeLocalCache(STORAGE_KEYS.PAYOUT_REQUESTS, list);
      return list;
    }

    return readLocalCache<AmbassadorPayoutRequest[]>(STORAGE_KEYS.PAYOUT_REQUESTS, []);
  },

  async listClickRowsAsync(referralCode?: string): Promise<Record<string, { total: number; daily: Record<string, number> }>> {
    let query = supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_click");
    if (referralCode) {
      query = query.eq("college_name", sanitizeReferralCode(referralCode));
    }
    const { data } = await query;
    const result: Record<string, { total: number; daily: Record<string, number> }> = {};

    for (const row of data || []) {
      try {
        const parsed = JSON.parse(row.phone_number || "{}");
        const code = sanitizeReferralCode(parsed.referralCode || row.college_name || "");
        const dateKey = String(parsed.dateKey || row.created_at?.slice(0, 10) || "");
        const count = Number(parsed.count) || (Array.isArray(parsed.sessions) ? parsed.sessions.length : 0);
        if (!code) continue;
        if (!result[code]) result[code] = { total: 0, daily: {} };
        result[code].total += count;
        if (dateKey) {
          result[code].daily[dateKey] = (result[code].daily[dateKey] || 0) + count;
        }
      } catch {
        // ignore
      }
    }
    return result;
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Attribution Tracking Hooks (Called on Landing, Signup, and Payment)
  // ──────────────────────────────────────────────────────────────────────────
  async recordReferralClick(referralCode: string, sessionId?: string): Promise<void> {
    try {
      const code = sanitizeReferralCode(referralCode);
      if (!code) return;

      // Deduplicate per browser session so refreshing doesn't spam clicks
      const clickedKey = `${code}:${new Date().toISOString().slice(0, 10)}`;
      try {
        const seen = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.CLICKED_CODES) || "[]");
        if (Array.isArray(seen) && seen.includes(clickedKey)) return;
        sessionStorage.setItem(STORAGE_KEYS.CLICKED_CODES, JSON.stringify([...seen, clickedKey]));
      } catch {
        // ignore sessionStorage failure
      }

      const dateKey = new Date().toISOString().slice(0, 10);
      const emailKey = `caclick:${code}:${dateKey}@ambassador.voke.internal`;
      const sid = sessionId || `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const { data: existing } = await supabase
        .from("waitlist")
        .select("*")
        .eq("email", emailKey)
        .maybeSingle();

      let sessions: string[] = [];
      if (existing?.phone_number) {
        try {
          const parsed = JSON.parse(existing.phone_number);
          if (Array.isArray(parsed.sessions)) sessions = parsed.sessions;
        } catch {
          sessions = [];
        }
      }
      if (!sessions.includes(sid)) sessions.push(sid);

      await supabase.from("waitlist").upsert(
        {
          email: emailKey,
          college_name: code,
          phone_number: JSON.stringify({
            referralCode: code,
            dateKey,
            count: sessions.length,
            sessions: sessions.slice(-500),
          }),
          status: "ambassador_click",
        },
        { onConflict: "email" }
      );
    } catch {
      // Non-fatal
    }
  },

  async recordReferralSignup(params: {
    referralCode: string;
    userId: string;
    email?: string | null;
    fullName?: string | null;
  }): Promise<void> {
    try {
      const code = sanitizeReferralCode(params.referralCode);
      if (!code || !params.userId) return;

      // Try dedicated SECURITY DEFINER RPC first (works for any signed-up student under strict RLS)
      try {
        const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
          "record_ambassador_referral_event",
          {
            p_referral_code: code,
            p_user_id: params.userId,
            p_email: params.email || null,
            p_name: params.fullName || null,
            p_event_status: "signed_up",
          }
        );
        if (!rpcErr && rpcOk !== undefined) return;
      } catch {
        // RPC/table not yet migrated; continue to waitlist fallback
      }

      const ambassadors = await this.listAmbassadorsAsync();
      const ambassador = ambassadors.find((a) => sanitizeReferralCode(a.referral_code) === code);
      if (!ambassador) return;

      const nowIso = new Date().toISOString();

      const userKey = sanitizeReferralCode(params.userId || params.email || "");
      const emailKey = `caref:${code}:${userKey}@ambassador.voke.internal`;
      const { data: existing } = await supabase
        .from("waitlist")
        .select("id")
        .eq("email", emailKey)
        .maybeSingle();
      if (existing) return; // Already recorded (and possibly already paid)

      const record: AmbassadorReferral = {
        id: generateUuid(),
        ambassador_id: ambassador.id,
        referral_code: code,
        referred_user_id: params.userId,
        referred_email: params.email || null,
        referred_name: params.fullName || (params.email ? params.email.split("@")[0] : "Student"),
        status: "signed_up",
        payment_amount_inr: 0,
        commission_amount_inr: 0,
        payout_status: "n_a",
        created_at: nowIso,
        updated_at: nowIso,
      };

      await supabase.from("waitlist").upsert(
        {
          email: emailKey,
          college_name: code,
          phone_number: JSON.stringify(record),
          status: "ambassador_referral",
        },
        { onConflict: "email" }
      );
    } catch {
      // Non-fatal
    }
  },

  async recordPaidConversion(params: {
    referralCode: string;
    userId?: string | null;
    email?: string | null;
    fullName?: string | null;
    planName: string;
    billingCycle: string;
    amountInr: number;
    paymentId?: string | null;
    orderId?: string | null;
  }): Promise<AmbassadorReferral | null> {
    const code = sanitizeReferralCode(params.referralCode);
    if (!code) return null;

    // Try dedicated SECURITY DEFINER RPC first (works for paying students under strict RLS)
    if (params.userId) {
      try {
        const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
          "record_ambassador_referral_event",
          {
            p_referral_code: code,
            p_user_id: params.userId,
            p_email: params.email || null,
            p_name: params.fullName || null,
            p_event_status: "paid",
            p_plan_name: params.planName,
            p_billing_cycle: params.billingCycle,
            p_amount_inr: params.amountInr,
            p_payment_id: params.paymentId || null,
            p_order_id: params.orderId || null,
          }
        );
        if (!rpcErr && rpcOk === true) {
          return {
            id: `rpc-${code}-${params.userId}`,
            ambassador_id: "",
            referral_code: code,
            referred_user_id: params.userId,
            referred_email: params.email || null,
            referred_name: params.fullName || null,
            status: "paid",
            plan_name: params.planName,
            billing_cycle: params.billingCycle,
            payment_amount_inr: params.amountInr,
            commission_amount_inr: 0,
            payout_status: "pending",
            payment_id: params.paymentId || null,
            order_id: params.orderId || null,
            paid_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
          };
        }
      } catch {
        // RPC/table not yet migrated; fall through to admin/waitlist path
      }
    }

    const ambassadors = await this.listAmbassadorsAsync();
    const ambassador = ambassadors.find((a) => sanitizeReferralCode(a.referral_code) === code);
    if (!ambassador) return null;

    const commissionInr = computeAmbassadorCommission(ambassador, params.amountInr);
    const nowIso = new Date().toISOString();

    const useTable = await hasDedicatedTables();
    if (useTable && params.userId) {
      const { data, error } = await (supabase as any)
        .from("ambassador_referrals")
        .upsert(
          {
            ambassador_id: ambassador.id,
            referral_code: code,
            referred_user_id: params.userId,
            referred_email: params.email || null,
            referred_name: params.fullName || null,
            status: "paid",
            plan_name: params.planName,
            billing_cycle: params.billingCycle,
            payment_amount_inr: params.amountInr,
            commission_amount_inr: commissionInr,
            payout_status: "pending",
            payment_id: params.paymentId || null,
            order_id: params.orderId || null,
            paid_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: "referral_code,referred_user_id" }
        )
        .select("*")
        .single();
      if (!error && data) return data as AmbassadorReferral;
    }

    const userKey = sanitizeReferralCode(
      params.userId || params.email || params.paymentId || String(Date.now())
    );
    const emailKey = `caref:${code}:${userKey}@ambassador.voke.internal`;

    const { data: existingWl } = await supabase
      .from("waitlist")
      .select("*")
      .eq("email", emailKey)
      .maybeSingle();

    let prev: Partial<AmbassadorReferral> = {};
    if (existingWl?.phone_number) {
      try {
        prev = JSON.parse(existingWl.phone_number);
      } catch {
        prev = {};
      }
    }

    const record: AmbassadorReferral = {
      id: prev.id || generateUuid(),
      ambassador_id: ambassador.id,
      referral_code: code,
      referred_user_id: params.userId || prev.referred_user_id || null,
      referred_email: params.email || prev.referred_email || null,
      referred_name:
        params.fullName ||
        prev.referred_name ||
        (params.email ? params.email.split("@")[0] : "Paid Student"),
      status: "paid",
      plan_name: params.planName,
      billing_cycle: params.billingCycle,
      payment_amount_inr: Number(params.amountInr) || 0,
      commission_amount_inr: commissionInr,
      payout_status: prev.payout_status === "paid" ? "paid" : "pending",
      payment_id: params.paymentId || prev.payment_id || null,
      order_id: params.orderId || prev.order_id || null,
      paid_at: prev.paid_at || nowIso,
      created_at: prev.created_at || nowIso,
      updated_at: nowIso,
    };

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: emailKey,
        college_name: code,
        phone_number: JSON.stringify(record),
        status: "ambassador_referral",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);

    return record;
  },

  async recordPayoutAsync(params: {
    ambassador: CampusAmbassador;
    amountInr: number;
    paymentMethod?: string;
    referenceId?: string;
    notes?: string;
    markPendingReferralsPaid?: boolean;
  }): Promise<AmbassadorPayout> {
    const nowIso = new Date().toISOString();
    const payout: AmbassadorPayout = {
      id: generateUuid(),
      ambassador_id: params.ambassador.id,
      amount_inr: Math.max(0, Number(params.amountInr) || 0),
      payment_method: params.paymentMethod || "UPI",
      reference_id: params.referenceId?.trim() || "",
      notes: params.notes?.trim() || "",
      paid_at: nowIso,
      created_at: nowIso,
    };

    const useTable = await hasDedicatedTables();
    if (useTable) {
      const { data, error } = await (supabase as any)
        .from("ambassador_payouts")
        .insert(payout)
        .select("*")
        .single();
      if (error) throw new Error(error.message);

      if (params.markPendingReferralsPaid !== false) {
        await (supabase as any)
          .from("ambassador_referrals")
          .update({ payout_status: "paid", paid_out_at: nowIso, updated_at: nowIso })
          .eq("ambassador_id", params.ambassador.id)
          .eq("status", "paid")
          .eq("payout_status", "pending");
      }

      // Mark open payout requests as settled
      try {
        await (supabase as any)
          .from("ambassador_payout_requests")
          .update({ status: "settled", settled_at: nowIso })
          .eq("ambassador_id", params.ambassador.id)
          .eq("status", "requested");
      } catch {
        // table optional if only 20261208 migration was run
      }
      return data as AmbassadorPayout;
    }

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `capay:${payout.id}@ambassador.voke.internal`,
        college_name: params.ambassador.id,
        phone_number: JSON.stringify(payout),
        status: "ambassador_payout",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);

    // Mark any waitlist payout requests as settled
    try {
      const { data: wlReqs } = await supabase
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_payout_request")
        .eq("college_name", params.ambassador.id);
      for (const reqRow of wlReqs || []) {
        const parsed = JSON.parse(reqRow.phone_number || "{}") as AmbassadorPayoutRequest;
        if (parsed.status === "requested") {
          await supabase
            .from("waitlist")
            .update({ phone_number: JSON.stringify({ ...parsed, status: "settled", settled_at: nowIso }) })
            .eq("id", reqRow.id);
        }
      }
    } catch {
      // ignore
    }

    if (params.markPendingReferralsPaid !== false) {
      const code = sanitizeReferralCode(params.ambassador.referral_code);
      const { data: wlRefs } = await supabase
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_referral")
        .eq("college_name", code);

      for (const row of wlRefs || []) {
        try {
          const parsed = JSON.parse(row.phone_number || "{}") as AmbassadorReferral;
          if (parsed.status === "paid" && parsed.payout_status === "pending") {
            const updatedRef = { ...parsed, payout_status: "paid", paid_out_at: nowIso, updated_at: nowIso };
            await supabase
              .from("waitlist")
              .update({ phone_number: JSON.stringify(updatedRef) })
              .eq("id", row.id);
          }
        } catch {
          // ignore
        }
      }
    }

    return payout;
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Standalone Ambassador Portal Auth & Dashboard
  // ──────────────────────────────────────────────────────────────────────────
  async authenticateAmbassadorAsync(
    identifier: string,
    password: string
  ): Promise<{ success: boolean; session?: AmbassadorSession; error?: string }> {
    const cleanId = identifier.trim().toLowerCase();
    if (!cleanId || !password) {
      return { success: false, error: "Please enter your email (or referral code) and password." };
    }

    const passwordHash = await hashAmbassadorPassword(password);

    // 1. Try secure Edge Function first
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: { action: "login", identifier: cleanId, passwordHash },
      });
      if (!error && data?.success && data?.ambassador) {
        const session: AmbassadorSession = {
          ambassador: data.ambassador,
          passwordHash,
          loggedInAt: new Date().toISOString(),
        };
        this.setSession(session);
        return { success: true, session };
      }
      if (!error && data && data.success === false && data.error) {
        return { success: false, error: data.error };
      }
    } catch {
      // Edge function might not be deployed yet; fall back cleanly below
    }

    // 2. Try PostgreSQL SECURITY DEFINER RPC (works as soon as SQL migration is run, even without Edge Functions)
    try {
      const { data: rpcData, error: rpcError } = await (supabase as any).rpc(
        "ambassador_login",
        {
          p_identifier: cleanId,
          p_password_hash: passwordHash,
        }
      );
      if (!rpcError && rpcData) {
        if (rpcData.success && rpcData.ambassador) {
          const session: AmbassadorSession = {
            ambassador: rpcData.ambassador,
            passwordHash,
            loggedInAt: new Date().toISOString(),
          };
          this.setSession(session);
          return { success: true, session };
        }
        if (rpcData.success === false && rpcData.error) {
          return { success: false, error: rpcData.error };
        }
      }
    } catch {
      // RPC not yet migrated; fall back cleanly below
    }

    // 3. Fallback: verify against waitlist cross-device store
    const all = await this.listAmbassadorsAsync();
    const match = all.find(
      (a) =>
        a.email.toLowerCase() === cleanId ||
        sanitizeReferralCode(a.referral_code) === sanitizeReferralCode(cleanId)
    );

    if (!match) {
      return {
        success: false,
        error: "No Campus Ambassador account found. Please check your email/code or ask Voke Admin to onboard you.",
      };
    }

    if (match.access_password_hash !== passwordHash) {
      return {
        success: false,
        error: "Incorrect password. Please check with Voke Admin.",
      };
    }

    const safe = { ...match };
    delete safe.access_password_hash;

    const session: AmbassadorSession = {
      ambassador: safe,
      passwordHash,
      loggedInAt: new Date().toISOString(),
    };
    this.setSession(session);
    return { success: true, session };
  },

  async getAmbassadorDashboardAsync(session: AmbassadorSession): Promise<AmbassadorDashboardData> {
    // 1. Try Edge Function first (aggregates user_activities + DB tables with service role)
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "get_dashboard",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
        },
      });
      if (!error && data?.success && data?.ambassador) {
        return {
          ambassador: data.ambassador,
          stats: data.stats,
          referrals: data.referrals || [],
          payouts: data.payouts || [],
          payoutRequests: data.payoutRequests || [],
          trend: data.trend || [],
        };
      }
    } catch {
      // Fallback below
    }

    // 2. Try PostgreSQL SECURITY DEFINER RPC (works as soon as SQL migration is run)
    try {
      const { data: rpcData, error: rpcError } = await (supabase as any).rpc(
        "ambassador_get_dashboard",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
        }
      );
      if (!rpcError && rpcData?.success && rpcData?.ambassador) {
        const rpcRefs: AmbassadorReferral[] = Array.isArray(rpcData.referrals) ? rpcData.referrals : [];
        const rpcPayouts: AmbassadorPayout[] = Array.isArray(rpcData.payouts) ? rpcData.payouts : [];
        const rpcRequests: AmbassadorPayoutRequest[] = Array.isArray(rpcData.payoutRequests)
          ? rpcData.payoutRequests
          : [];
        const code = sanitizeReferralCode(rpcData.ambassador.referral_code);
        const clickMap = await this.listClickRowsAsync(code);
        const clickStats = clickMap[code] || { total: Number(rpcData.clicks) || 0, daily: {} };
        const paidRefs = rpcRefs.filter((r) => r.status === "paid");
        const myDeals = await this.listCollegeDealsForAmbassadorAsync(session).catch(() => []);
        const crackedDeals = myDeals.filter((d) => d.status === "deal_cracked");
        const collegeDealsCommission = crackedDeals.reduce(
          (sum, d) => sum + (Number(d.commission_amount_inr) || 0),
          0
        );
        const collegeDealsRevenue = crackedDeals.reduce(
          (sum, d) => sum + (Number(d.deal_value_inr) || 0),
          0
        );
        const totalCommissionEarned =
          paidRefs.reduce((sum, r) => sum + (Number(r.commission_amount_inr) || 0), 0) +
          collegeDealsCommission;
        const totalPaidOut = rpcPayouts.reduce((sum, p) => sum + (Number(p.amount_inr) || 0), 0);
        const totalRevenueInr =
          paidRefs.reduce((sum, r) => sum + (Number(r.payment_amount_inr) || 0), 0) +
          collegeDealsRevenue;

        const dailySignups: Record<string, number> = {};
        for (const r of rpcRefs) {
          const dKey = String(r.created_at || "").slice(0, 10);
          if (dKey) dailySignups[dKey] = (dailySignups[dKey] || 0) + 1;
        }
        const trend: Array<{ date: string; clicks: number; signups: number }> = [];
        for (let i = 13; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const iso = d.toISOString().slice(0, 10);
          const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
          trend.push({
            date: label,
            clicks: clickStats.daily[iso] || 0,
            signups: dailySignups[iso] || 0,
          });
        }

        return {
          ambassador: rpcData.ambassador,
          stats: {
            totalClicks: Math.max(clickStats.total, Number(rpcData.clicks) || 0, rpcRefs.length),
            totalSignups: rpcRefs.length,
            paidUsersCount: paidRefs.length,
            totalRevenueInr,
            totalCommissionEarned,
            totalPaidOut,
            pendingPayoutInr: Math.max(0, totalCommissionEarned - totalPaidOut),
          },
          referrals: rpcRefs,
          payouts: rpcPayouts,
          payoutRequests: rpcRequests,
          trend,
        };
      }
    } catch {
      // RPC not yet migrated; fallback below
    }

    // 3. Fallback: aggregate from cross-device waitlist store
    const allAmbassadors = await this.listAmbassadorsAsync();
    const freshProfile =
      allAmbassadors.find((a) => a.id === session.ambassador.id) || session.ambassador;
    const safeProfile = { ...freshProfile };
    delete (safeProfile as any).access_password_hash;

    const code = sanitizeReferralCode(safeProfile.referral_code);
    const [allRefs, allPayouts, allRequests, clickMap, myDeals] = await Promise.all([
      this.listAllReferralsAsync(),
      this.listAllPayoutsAsync(),
      this.listAllPayoutRequestsAsync(),
      this.listClickRowsAsync(code),
      this.listCollegeDealsForAmbassadorAsync(session).catch(() => []),
    ]);

    const myRefs = allRefs
      .filter((r) => sanitizeReferralCode(r.referral_code) === code)
      .map((r) => ({
        ...r,
        referred_email_masked: r.referred_email_masked || maskStudentEmail(r.referred_email),
      }));

    const myPayouts = allPayouts.filter((p) => p.ambassador_id === safeProfile.id);
    const myRequests = allRequests.filter((r) => r.ambassador_id === safeProfile.id);

    const paidRefs = myRefs.filter((r) => r.status === "paid");
    const crackedDeals = myDeals.filter((d) => d.status === "deal_cracked");
    const collegeDealsCommission = crackedDeals.reduce(
      (sum, d) => sum + (Number(d.commission_amount_inr) || 0),
      0
    );
    const collegeDealsRevenue = crackedDeals.reduce(
      (sum, d) => sum + (Number(d.deal_value_inr) || 0),
      0
    );
    const totalCommissionEarned =
      paidRefs.reduce((sum, r) => sum + (Number(r.commission_amount_inr) || 0), 0) +
      collegeDealsCommission;
    const totalPaidOut = myPayouts.reduce((sum, p) => sum + (Number(p.amount_inr) || 0), 0);
    const totalRevenueInr =
      paidRefs.reduce((sum, r) => sum + (Number(r.payment_amount_inr) || 0), 0) +
      collegeDealsRevenue;

    const clickStats = clickMap[code] || { total: 0, daily: {} };
    const dailySignups: Record<string, number> = {};
    for (const r of myRefs) {
      const dKey = String(r.created_at || "").slice(0, 10);
      if (dKey) dailySignups[dKey] = (dailySignups[dKey] || 0) + 1;
    }

    const trend: Array<{ date: string; clicks: number; signups: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
      trend.push({
        date: label,
        clicks: clickStats.daily[iso] || 0,
        signups: dailySignups[iso] || 0,
      });
    }

    return {
      ambassador: safeProfile,
      stats: {
        totalClicks: Math.max(clickStats.total, myRefs.length),
        totalSignups: myRefs.length,
        paidUsersCount: paidRefs.length,
        totalRevenueInr,
        totalCommissionEarned,
        totalPaidOut,
        pendingPayoutInr: Math.max(0, totalCommissionEarned - totalPaidOut),
      },
      referrals: myRefs,
      payouts: myPayouts,
      payoutRequests: myRequests,
      trend,
    };
  },

  async updateAmbassadorUpiAsync(
    session: AmbassadorSession,
    upiId: string
  ): Promise<void> {
    const cleanUpi = upiId.trim();
    // Try Edge Function first
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "update_upi",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          upiId: cleanUpi,
        },
      });
      if (!error && data?.success) {
        this.setSession({
          ...session,
          ambassador: { ...session.ambassador, upi_id: cleanUpi },
        });
        return;
      }
    } catch {
      // Fallback below
    }

    // 2. Try PostgreSQL SECURITY DEFINER RPC
    try {
      const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_update_upi",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_upi_id: cleanUpi,
        }
      );
      if (!rpcErr && rpcOk === true) {
        this.setSession({
          ...session,
          ambassador: { ...session.ambassador, upi_id: cleanUpi },
        });
        return;
      }
    } catch {
      // Fallback below
    }

    const updated = await this.updateAmbassadorAsync(session.ambassador.id, { upi_id: cleanUpi });
    if (updated) {
      this.setSession({
        ...session,
        ambassador: { ...session.ambassador, upi_id: cleanUpi },
      });
    }
  },

  async updateProfileAsync(
    session: AmbassadorSession,
    updates: { phone?: string; upiId?: string; onboardingCompleted?: boolean }
  ): Promise<void> {
    const nextPhone = updates.phone !== undefined ? updates.phone.trim() : session.ambassador.phone;
    const nextUpi = updates.upiId !== undefined ? updates.upiId.trim() : session.ambassador.upi_id;
    const nextOnboarded =
      updates.onboardingCompleted !== undefined
        ? updates.onboardingCompleted
        : session.ambassador.onboarding_completed;

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "update_profile",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          phone: nextPhone,
          upiId: nextUpi,
          onboardingCompleted: nextOnboarded,
        },
      });
      if (!error && data?.success) {
        this.setSession({
          ...session,
          ambassador: {
            ...session.ambassador,
            phone: nextPhone,
            upi_id: nextUpi,
            onboarding_completed: nextOnboarded,
          },
        });
        return;
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_update_profile",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_phone: updates.phone !== undefined ? nextPhone : null,
          p_upi_id: updates.upiId !== undefined ? nextUpi : null,
          p_onboarding_completed:
            updates.onboardingCompleted !== undefined ? nextOnboarded : null,
        }
      );
      if (!rpcErr && rpcOk === true) {
        this.setSession({
          ...session,
          ambassador: {
            ...session.ambassador,
            phone: nextPhone,
            upi_id: nextUpi,
            onboarding_completed: nextOnboarded,
          },
        });
        return;
      }
    } catch {
      // fallback
    }

    const updated = await this.updateAmbassadorAsync(session.ambassador.id, {
      phone: nextPhone,
      upi_id: nextUpi,
      onboarding_completed: nextOnboarded,
    });
    if (updated) {
      this.setSession({
        ...session,
        ambassador: {
          ...session.ambassador,
          phone: nextPhone,
          upi_id: nextUpi,
          onboarding_completed: nextOnboarded,
        },
      });
    }
  },

  async changePasswordAsync(
    session: AmbassadorSession,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!newPassword || newPassword.length < 4) {
      throw new Error("New password must be at least 4 characters.");
    }
    const currentHash = await hashAmbassadorPassword(currentPassword);
    if (currentHash !== session.passwordHash) {
      throw new Error("Current password is incorrect.");
    }
    const newHash = await hashAmbassadorPassword(newPassword);

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "change_password",
          ambassadorId: session.ambassador.id,
          currentPasswordHash: currentHash,
          newPasswordHash: newHash,
        },
      });
      if (!error && data?.success) {
        this.setSession({ ...session, passwordHash: newHash });
        return;
      }
      if (!error && data && data.success === false && data.error) {
        throw new Error(data.error);
      }
    } catch (e: any) {
      if (e?.message === "Current password is incorrect.") throw e;
    }

    try {
      const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_change_password",
        {
          p_ambassador_id: session.ambassador.id,
          p_current_password_hash: currentHash,
          p_new_password_hash: newHash,
        }
      );
      if (!rpcErr && rpcOk === true) {
        this.setSession({ ...session, passwordHash: newHash });
        return;
      }
    } catch {
      // fallback
    }

    const updated = await this.updateAmbassadorAsync(session.ambassador.id, {
      newPassword,
    });
    if (!updated) throw new Error("Failed to update password.");
    this.setSession({ ...session, passwordHash: newHash });
  },

  async requestPayoutAsync(
    session: AmbassadorSession,
    amountInr: number,
    upiId: string
  ): Promise<AmbassadorPayoutRequest> {
    const cleanUpi = upiId.trim();
    const amt = Math.round(Number(amountInr) || 0);
    if (amt < 500) {
      throw new Error("Minimum payout request threshold is ₹500.");
    }
    if (!cleanUpi || !cleanUpi.includes("@")) {
      throw new Error("Please save a valid UPI ID before requesting a payout.");
    }

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "request_payout",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          amountInr: amt,
          upiId: cleanUpi,
        },
      });
      if (!error && data?.success && data?.request) {
        return data.request as AmbassadorPayoutRequest;
      }
      if (!error && data && data.success === false && data.error) {
        throw new Error(data.error);
      }
    } catch (e: any) {
      if (e?.message?.includes("open payout request") || e?.message?.includes("Minimum")) {
        throw e;
      }
    }

    try {
      const { data: rpcData, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_request_payout",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_amount_inr: amt,
          p_upi_id: cleanUpi,
        }
      );
      if (!rpcErr && rpcData) {
        if (rpcData.success && rpcData.request) {
          return rpcData.request as AmbassadorPayoutRequest;
        }
        if (rpcData.success === false && rpcData.error) {
          throw new Error(rpcData.error);
        }
      }
    } catch (e: any) {
      if (e?.message?.includes("open payout request") || e?.message?.includes("Minimum")) {
        throw e;
      }
    }

    const nowIso = new Date().toISOString();
    const record: AmbassadorPayoutRequest = {
      id: generateUuid(),
      ambassador_id: session.ambassador.id,
      amount_inr: amt,
      upi_id: cleanUpi,
      status: "requested",
      requested_at: nowIso,
      created_at: nowIso,
    };

    const existing = await this.listAllPayoutRequestsAsync();
    if (
      existing.some(
        (r) => r.ambassador_id === session.ambassador.id && r.status === "requested"
      )
    ) {
      throw new Error("You already have an open payout request.");
    }

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `capayreq:${record.id}@ambassador.voke.internal`,
        college_name: session.ambassador.id,
        phone_number: JSON.stringify(record),
        status: "ambassador_payout_request",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);

    return record;
  },

  async getLeaderboardAsync(session: AmbassadorSession): Promise<LeaderboardEntry[]> {
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "get_leaderboard",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
        },
      });
      if (!error && data?.success && Array.isArray(data?.leaderboard)) {
        return data.leaderboard as LeaderboardEntry[];
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcRows, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_get_leaderboard",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
        }
      );
      if (!rpcErr && Array.isArray(rpcRows)) {
        return rpcRows as LeaderboardEntry[];
      }
    } catch {
      // fallback
    }

    const [allAmbs, allRefs] = await Promise.all([
      this.listAmbassadorsAsync(),
      this.listAllReferralsAsync(),
    ]);
    const active = allAmbs.filter((a) => a.status === "active");
    const rows = active.map((a) => {
      const code = sanitizeReferralCode(a.referral_code);
      const refs = allRefs.filter((r) => sanitizeReferralCode(r.referral_code) === code);
      return {
        college_name: a.college_name,
        paid_count: refs.filter((r) => r.status === "paid").length,
        signup_count: refs.length,
        is_self: a.id === session.ambassador.id,
        created_at: a.created_at,
      };
    });
    rows.sort(
      (a, b) =>
        b.paid_count - a.paid_count ||
        b.signup_count - a.signup_count ||
        new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    );
    return rows.slice(0, 25).map((r, idx) => ({
      rank: idx + 1,
      college_name: r.college_name,
      paid_count: r.paid_count,
      signup_count: r.signup_count,
      is_self: r.is_self,
    }));
  },

  async validateCouponAsync(
    couponCode: string
  ): Promise<{
    valid: boolean;
    coupon_code?: string;
    discount_percent?: number;
    referral_code?: string;
  }> {
    const clean = couponCode.trim().toLowerCase();
    if (!clean) return { valid: false };

    try {
      const { data: rpcData, error: rpcErr } = await (supabase as any).rpc(
        "validate_ambassador_coupon",
        { p_coupon_code: clean }
      );
      if (!rpcErr && rpcData && typeof rpcData.valid === "boolean") {
        if (rpcData.valid) return rpcData;
      }
    } catch {
      // fallback
    }

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: { action: "validate_coupon", couponCode: clean },
      });
      if (!error && data && data.valid) {
        return data;
      }
    } catch {
      // fallback
    }

    const all = await this.listAmbassadorsAsync();
    const match = all.find(
      (a) =>
        a.status === "active" &&
        String(a.coupon_code || "").trim().toLowerCase() === clean
    );
    if (!match) return { valid: false };

    return {
      valid: true,
      coupon_code: match.coupon_code,
      discount_percent: Number(match.coupon_discount_percent) || 15,
      referral_code: match.referral_code,
    };
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Campus Event & Drive Proof Submissions (Drive Links for Images/Videos)
  // ──────────────────────────────────────────────────────────────────────────
  async listEventProofsForAmbassadorAsync(
    session: AmbassadorSession
  ): Promise<AmbassadorEventProof[]> {
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "list_event_proofs",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
        },
      });
      if (!error && data?.success && Array.isArray(data?.proofs)) {
        return data.proofs as AmbassadorEventProof[];
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcRows, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_list_event_proofs",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
        }
      );
      if (!rpcErr && Array.isArray(rpcRows)) {
        return rpcRows as AmbassadorEventProof[];
      }
    } catch {
      // fallback
    }

    const all = await this.listAllEventProofsAsync();
    return all.filter((p) => p.ambassador_id === session.ambassador.id);
  },

  async submitEventProofAsync(
    session: AmbassadorSession,
    input: {
      title: string;
      eventType: string;
      eventDate: string;
      attendeesCount: number;
      driveLink: string;
      notes?: string;
    }
  ): Promise<AmbassadorEventProof> {
    const cleanTitle = input.title.trim();
    const cleanLink = input.driveLink.trim();
    if (!cleanTitle) throw new Error("Event title is required.");
    if (!cleanLink || !/^https?:\/\/.+/i.test(cleanLink)) {
      throw new Error("Please enter a valid Google Drive or cloud link starting with https://");
    }

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "submit_event_proof",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          title: cleanTitle,
          eventType: input.eventType,
          eventDate: input.eventDate,
          attendeesCount: Math.max(0, Number(input.attendeesCount) || 0),
          driveLink: cleanLink,
          notes: input.notes?.trim() || "",
        },
      });
      if (!error && data?.success && data?.proof) {
        return data.proof as AmbassadorEventProof;
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcData, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_submit_event_proof",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_title: cleanTitle,
          p_event_type: input.eventType,
          p_event_date: input.eventDate,
          p_attendees_count: Math.max(0, Number(input.attendeesCount) || 0),
          p_drive_link: cleanLink,
          p_notes: input.notes?.trim() || null,
        }
      );
      if (!rpcErr && rpcData?.success && rpcData?.proof) {
        return rpcData.proof as AmbassadorEventProof;
      }
    } catch {
      // fallback
    }

    const nowIso = new Date().toISOString();
    const record: AmbassadorEventProof = {
      id: generateUuid(),
      ambassador_id: session.ambassador.id,
      title: cleanTitle,
      event_type: input.eventType || "workshop",
      event_date: input.eventDate || nowIso.slice(0, 10),
      attendees_count: Math.max(0, Number(input.attendeesCount) || 0),
      drive_link: cleanLink,
      notes: input.notes?.trim() || "",
      status: "pending",
      created_at: nowIso,
      updated_at: nowIso,
    };

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `caevent:${record.id}@ambassador.voke.internal`,
        college_name: session.ambassador.id,
        phone_number: JSON.stringify(record),
        status: "ambassador_event_proof",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);

    return record;
  },

  async deleteEventProofAsync(session: AmbassadorSession, proofId: string): Promise<void> {
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "delete_event_proof",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          proofId,
        },
      });
      if (!error && data?.success) return;
    } catch {
      // fallback
    }

    try {
      const { data: rpcOk, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_delete_event_proof",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_proof_id: proofId,
        }
      );
      if (!rpcErr && rpcOk === true) return;
    } catch {
      // fallback
    }

    await supabase
      .from("waitlist")
      .delete()
      .eq("email", `caevent:${proofId}@ambassador.voke.internal`)
      .eq("college_name", session.ambassador.id);
  },

  async listAllEventProofsAsync(): Promise<AmbassadorEventProof[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("ambassador_event_proofs")
        .select("*")
        .order("event_date", { ascending: false });
      if (!error && Array.isArray(data)) {
        return data as AmbassadorEventProof[];
      }
    } catch {
      // fallback
    }

    const { data: wlRows } = await supabase
      .from("waitlist")
      .select("*")
      .eq("status", "ambassador_event_proof")
      .order("created_at", { ascending: false });

    const proofs: AmbassadorEventProof[] = [];
    for (const row of wlRows || []) {
      if (!row.phone_number) continue;
      try {
        const parsed = JSON.parse(row.phone_number);
        if (parsed && parsed.drive_link) proofs.push(parsed as AmbassadorEventProof);
      } catch {
        // ignore
      }
    }
    return proofs.sort(
      (a, b) =>
        new Date(b.event_date || b.created_at || 0).getTime() -
        new Date(a.event_date || a.created_at || 0).getTime()
    );
  },

  async reviewEventProofAsync(
    proof: AmbassadorEventProof,
    status: "verified" | "needs_info",
    adminNote?: string
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    try {
      const { error } = await (supabase as any)
        .from("ambassador_event_proofs")
        .update({
          status,
          admin_note: adminNote?.trim() || null,
          reviewed_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", proof.id);
      if (!error) return;
    } catch {
      // fallback
    }

    const updated: AmbassadorEventProof = {
      ...proof,
      status,
      admin_note: adminNote?.trim() || "",
      reviewed_at: nowIso,
      updated_at: nowIso,
    };
    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `caevent:${proof.id}@ambassador.voke.internal`,
        college_name: proof.ambassador_id,
        phone_number: JSON.stringify(updated),
        status: "ambassador_event_proof",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);
  },

  async listCollegeDealsForAmbassadorAsync(
    session: AmbassadorSession
  ): Promise<AmbassadorCollegeDeal[]> {
    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "list_college_deals",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
        },
      });
      if (!error && data?.success && Array.isArray(data.deals)) {
        return data.deals as AmbassadorCollegeDeal[];
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcData, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_list_college_deals",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
        }
      );
      if (!rpcErr && Array.isArray(rpcData)) {
        return rpcData as AmbassadorCollegeDeal[];
      }
    } catch {
      // fallback
    }

    const all = await this.listAllCollegeDealsAsync();
    return all.filter((d) => d.ambassador_id === session.ambassador.id);
  },

  async submitCollegeDealAsync(
    session: AmbassadorSession,
    input: {
      collegeName: string;
      contactName: string;
      contactRole: string;
      contactEmail?: string;
      contactPhone?: string;
      notes?: string;
    }
  ): Promise<AmbassadorCollegeDeal> {
    const cleanCollege = input.collegeName.trim();
    const cleanContact = input.contactName.trim();
    const cleanRole = input.contactRole.trim() || "Placement Officer / TPO";
    if (!cleanCollege) throw new Error("Please enter the college name.");
    if (!cleanContact) throw new Error("Please enter the college head or contact person's name.");
    if (!input.contactEmail?.trim() && !input.contactPhone?.trim()) {
      throw new Error("Please share at least an email or phone number to reach the contact.");
    }

    try {
      const { data, error } = await supabase.functions.invoke("ambassador-portal", {
        body: {
          action: "submit_college_deal",
          ambassadorId: session.ambassador.id,
          passwordHash: session.passwordHash,
          collegeName: cleanCollege,
          contactName: cleanContact,
          contactRole: cleanRole,
          contactEmail: input.contactEmail?.trim() || "",
          contactPhone: input.contactPhone?.trim() || "",
          notes: input.notes?.trim() || "",
        },
      });
      if (!error && data?.success && data?.deal) {
        return data.deal as AmbassadorCollegeDeal;
      }
    } catch {
      // fallback
    }

    try {
      const { data: rpcData, error: rpcErr } = await (supabase as any).rpc(
        "ambassador_submit_college_deal",
        {
          p_ambassador_id: session.ambassador.id,
          p_password_hash: session.passwordHash,
          p_college_name: cleanCollege,
          p_contact_name: cleanContact,
          p_contact_role: cleanRole,
          p_contact_email: input.contactEmail?.trim() || null,
          p_contact_phone: input.contactPhone?.trim() || null,
          p_notes: input.notes?.trim() || null,
        }
      );
      if (!rpcErr && rpcData?.success && rpcData?.deal) {
        return rpcData.deal as AmbassadorCollegeDeal;
      }
    } catch {
      // fallback
    }

    const nowIso = new Date().toISOString();
    const record: AmbassadorCollegeDeal = {
      id: generateUuid(),
      ambassador_id: session.ambassador.id,
      college_name: cleanCollege,
      contact_name: cleanContact,
      contact_role: cleanRole,
      contact_email: input.contactEmail?.trim() || "",
      contact_phone: input.contactPhone?.trim() || "",
      notes: input.notes?.trim() || "",
      status: "submitted",
      deal_value_inr: 0,
      commission_amount_inr: 0,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `cadeal:${record.id}@ambassador.voke.internal`,
        college_name: session.ambassador.id,
        phone_number: JSON.stringify(record),
        status: "ambassador_college_deal",
      },
      { onConflict: "email" }
    );
    if (error) throw new Error(error.message);

    return record;
  },

  async listAllCollegeDealsAsync(): Promise<AmbassadorCollegeDeal[]> {
    const merged = new Map<string, AmbassadorCollegeDeal>();

    try {
      const { data, error } = await (supabase as any)
        .from("ambassador_college_deals")
        .select("*")
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          merged.set(row.id, row as AmbassadorCollegeDeal);
        }
      }
    } catch {
      // ignore if table not migrated yet
    }

    try {
      const { data, error } = await supabase
        .from("waitlist")
        .select("email, phone_number, created_at")
        .eq("status", "ambassador_college_deal")
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const parsed = safeJsonParse<AmbassadorCollegeDeal>(row.phone_number);
          if (parsed?.id && !merged.has(parsed.id)) {
            merged.set(parsed.id, parsed);
          }
        }
      }
    } catch {
      // ignore
    }

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async updateCollegeDealAsync(
    deal: AmbassadorCollegeDeal,
    updates: {
      status: AmbassadorCollegeDeal["status"];
      dealValueInr: number;
      commissionAmountInr: number;
      adminNote?: string;
    }
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const closedAt =
      updates.status === "deal_cracked"
        ? deal.closed_at || nowIso
        : updates.status === "not_proceeding"
        ? deal.closed_at || nowIso
        : null;

    const dealValue = Math.max(0, Number(updates.dealValueInr) || 0);
    const commissionAmt = Math.max(0, Number(updates.commissionAmountInr) || 0);
    const cleanNote = updates.adminNote?.trim() || "";

    let updatedPrimary = false;
    try {
      const { error } = await (supabase as any)
        .from("ambassador_college_deals")
        .update({
          status: updates.status,
          deal_value_inr: dealValue,
          commission_amount_inr: commissionAmt,
          admin_note: cleanNote || null,
          closed_at: closedAt,
          updated_at: nowIso,
        })
        .eq("id", deal.id);
      if (!error) updatedPrimary = true;
    } catch {
      // fallback to waitlist
    }

    const updated: AmbassadorCollegeDeal = {
      ...deal,
      status: updates.status,
      deal_value_inr: dealValue,
      commission_amount_inr: commissionAmt,
      admin_note: cleanNote,
      closed_at: closedAt,
      updated_at: nowIso,
    };

    const { error } = await supabase.from("waitlist").upsert(
      {
        email: `cadeal:${deal.id}@ambassador.voke.internal`,
        college_name: deal.ambassador_id,
        phone_number: JSON.stringify(updated),
        status: "ambassador_college_deal",
      },
      { onConflict: "email" }
    );
    if (error && !updatedPrimary) throw new Error(error.message);
  },
};
