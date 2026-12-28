import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface AmbassadorRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  college_name: string;
  referral_code: string;
  access_password_hash?: string;
  commission_type: "percentage" | "flat";
  commission_value: number;
  upi_id?: string;
  status: "active" | "paused";
  notes?: string;
  created_at: string;
  updated_at?: string;
}

function sanitizeCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
}

function computeCommission(
  ambassador: AmbassadorRecord,
  paymentAmountInr: number
): number {
  const val = Number(ambassador.commission_value) || 0;
  if (ambassador.commission_type === "flat") {
    return Math.round(val);
  }
  return Math.round((paymentAmountInr * val) / 100);
}

// Constant-time comparison; an empty or missing hash never matches.
function passwordMatches(ambassador: AmbassadorRecord, suppliedHash: string): boolean {
  const stored = String(ambassador?.access_password_hash || "");
  const supplied = String(suppliedHash || "");
  if (!stored || !supplied || stored.length !== supplied.length) return false;
  let diff = 0;
  for (let i = 0; i < stored.length; i++) {
    diff |= stored.charCodeAt(i) ^ supplied.charCodeAt(i);
  }
  return diff === 0;
}

function maskEmail(email?: string | null): string {
  if (!email || !email.includes("@")) return "Student";
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

async function loadAllAmbassadors(supabaseAdmin: any): Promise<{
  list: AmbassadorRecord[];
  usesDedicatedTable: boolean;
}> {
  const { data: tableRows, error: tableErr } = await supabaseAdmin
    .from("campus_ambassadors")
    .select("*")
    .order("created_at", { ascending: false });

  if (!tableErr && Array.isArray(tableRows)) {
    return { list: tableRows as AmbassadorRecord[], usesDedicatedTable: true };
  }

  // Fallback to waitlist storage
  const { data: wlRows } = await supabaseAdmin
    .from("waitlist")
    .select("*")
    .eq("status", "ambassador_profile");

  const list: AmbassadorRecord[] = [];
  for (const row of wlRows || []) {
    try {
      const parsed = JSON.parse(row.phone_number || "{}");
      if (parsed && parsed.referral_code) {
        list.push(parsed as AmbassadorRecord);
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return { list, usesDedicatedTable: false };
}

Deno.// Signups from a repeated device that no admin has approved
async function repeatDeviceUsers(admin: any): Promise<Set<string>> {
  const { data } = await admin
    .from("ambassador_device_checks")
    .select("user_id")
    .eq("flagged", true)
    .eq("approved", false)
    .limit(5000);
  return new Set((data || []).map((r: any) => r.user_id));
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Supabase service role credentials are not configured.");
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const body = await req.json();
    const action = body?.action;

    if (action === "login") {
      const identifier = String(body?.identifier || "").trim().toLowerCase();
      const passwordHash = String(body?.passwordHash || "").trim();

      if (!identifier || !passwordHash) {
        return new Response(
          JSON.stringify({ success: false, error: "Email/referral code and password are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find(
        (a) =>
          a.email?.toLowerCase() === identifier ||
          a.referral_code?.toLowerCase() === sanitizeCode(identifier)
      );

      if (!match) {
        return new Response(
          JSON.stringify({ success: false, error: "No Campus Ambassador account found for this email or referral code." }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Incorrect password. Please contact Voke admin if you need a reset." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const safeAmbassador = { ...match };
      delete safeAmbassador.access_password_hash;

      return new Response(
        JSON.stringify({ success: true, ambassador: safeAmbassador }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "get_dashboard") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");

      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized ambassador session." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const code = sanitizeCode(match.referral_code);

      // 1. Load stored referrals, payouts & payout requests
      let referrals: any[] = [];
      let payouts: any[] = [];
      let payoutRequests: any[] = [];

      if (usesDedicatedTable) {
        const [{ data: refRows }, { data: payRows }, { data: reqRows }] = await Promise.all([
          supabaseAdmin
            .from("ambassador_referrals")
            .select("*")
            .ilike("referral_code", code)
            .order("created_at", { ascending: false }),
          supabaseAdmin
            .from("ambassador_payouts")
            .select("*")
            .eq("ambassador_id", match.id)
            .order("paid_at", { ascending: false }),
          supabaseAdmin
            .from("ambassador_payout_requests")
            .select("*")
            .eq("ambassador_id", match.id)
            .order("requested_at", { ascending: false }),
        ]);
        referrals = refRows || [];
        payouts = payRows || [];
        payoutRequests = reqRows || [];
      } else {
        const [{ data: wlRefRows }, { data: wlPayRows }, { data: wlReqRows }] = await Promise.all([
          supabaseAdmin
            .from("waitlist")
            .select("*")
            .eq("status", "ambassador_referral")
            .eq("college_name", code),
          supabaseAdmin
            .from("waitlist")
            .select("*")
            .eq("status", "ambassador_payout")
            .eq("college_name", match.id),
          supabaseAdmin
            .from("waitlist")
            .select("*")
            .eq("status", "ambassador_payout_request")
            .eq("college_name", match.id),
        ]);
        referrals = (wlRefRows || [])
          .map((r: any) => {
            try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
          })
          .filter(Boolean);
        payouts = (wlPayRows || [])
          .map((r: any) => {
            try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
          })
          .filter(Boolean);
        payoutRequests = (wlReqRows || [])
          .map((r: any) => {
            try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
          })
          .filter(Boolean);
      }

      // 2. Also inspect user_activities & waitlist click counters for clicks/signups/payments
      const [{ data: actRows }, { data: clickRows }] = await Promise.all([
        supabaseAdmin
          .from("user_activities")
          .select("id, user_id, user_email, session_id, event_type, page_path, action_details, created_at")
          .or(`action_details->>utm_source.eq.${code},action_details->>ref.eq.${code}`)
          .order("created_at", { ascending: false })
          .limit(2000),
        supabaseAdmin
          .from("waitlist")
          .select("*")
          .eq("status", "ambassador_click")
          .eq("college_name", code),
      ]);

      const clickSessionIds = new Set<string>();
      const dailyClicks: Record<string, Set<string>> = {};
      const dailySignups: Record<string, Set<string>> = {};
      const refMap = new Map<string, any>();

      for (const r of referrals) {
        const key = String(r.referred_user_id || r.referred_email || r.id).toLowerCase();
        refMap.set(key, {
          ...r,
          referred_email_masked: maskEmail(r.referred_email),
        });
      }

      for (const cr of clickRows || []) {
        try {
          const parsed = JSON.parse(cr.phone_number || "{}");
          const dKey = parsed.dateKey;
          const sessions: string[] = Array.isArray(parsed.sessions) ? parsed.sessions : [];
          for (const sid of sessions) {
            clickSessionIds.add(sid);
            if (dKey) {
              if (!dailyClicks[dKey]) dailyClicks[dKey] = new Set();
              dailyClicks[dKey].add(sid);
            }
          }
        } catch {
          // ignore
        }
      }

      // user_activities rows can be written by anyone through track-analytics,
      // so a "pricing_upgrade_success" event only counts when the server-side
      // user_subscriptions table confirms that user actually paid.
      const claimedPaidUserIds = Array.from(new Set(
        (actRows || [])
          .filter((a: any) => a.event_type === "pricing_upgrade_success" && a.user_id)
          .map((a: any) => String(a.user_id))
      ));
      const verifiedPremiumUsers = new Map<string, any>();
      if (claimedPaidUserIds.length > 0) {
        const { data: subRows } = await supabaseAdmin
          .from("user_subscriptions")
          .select("user_id, is_premium, payment_id, order_id")
          .in("user_id", claimedPaidUserIds)
          .eq("is_premium", true);
        for (const row of subRows || []) {
          if (row.payment_id) verifiedPremiumUsers.set(String(row.user_id), row);
        }
      }

      for (const act of actRows || []) {
        const sid = act.session_id || act.id;
        clickSessionIds.add(sid);
        const dayKey = String(act.created_at || "").slice(0, 10);
        if (dayKey) {
          if (!dailyClicks[dayKey]) dailyClicks[dayKey] = new Set();
          dailyClicks[dayKey].add(sid);
        }

        const userKey = String(act.user_id || act.user_email || "").toLowerCase();
        if (!userKey) continue;

        if (act.event_type === "user_signup" || act.event_type === "auth_login") {
          if (dayKey) {
            if (!dailySignups[dayKey]) dailySignups[dayKey] = new Set();
            dailySignups[dayKey].add(userKey);
          }
          if (!refMap.has(userKey)) {
            refMap.set(userKey, {
              id: `act-${act.id}`,
              ambassador_id: match.id,
              referral_code: code,
              referred_user_id: act.user_id || null,
              referred_email: act.user_email || null,
              referred_email_masked: maskEmail(act.user_email),
              referred_name: act.action_details?.full_name || (act.user_email ? act.user_email.split("@")[0] : "Student"),
              status: "signed_up",
              payment_amount_inr: 0,
              commission_amount_inr: 0,
              payout_status: "n_a",
              created_at: act.created_at,
            });
          }
        }

        const verifiedSub = act.user_id ? verifiedPremiumUsers.get(String(act.user_id)) : null;
        if (act.event_type === "pricing_upgrade_success" && verifiedSub) {
          const details = act.action_details || {};
          const plan = String(details.plan || "pro");
          const billing = String(details.billing || "monthly");
          // Never trust a client-supplied amount: use the list price for the plan.
          const amountInr = plan.includes("elite")
            ? (billing === "annual" ? 5748 : 599)
            : (billing === "annual" ? 3828 : 399);
          const existing = refMap.get(userKey);
          if (!existing || existing.status !== "paid") {
            const commissionInr = computeCommission(match, amountInr);
            refMap.set(userKey, {
              ...(existing || {}),
              id: existing?.id || `paid-${act.id}`,
              ambassador_id: match.id,
              referral_code: code,
              referred_user_id: act.user_id || existing?.referred_user_id || null,
              referred_email: act.user_email || existing?.referred_email || null,
              referred_email_masked: maskEmail(act.user_email || existing?.referred_email),
              referred_name: existing?.referred_name || (act.user_email ? act.user_email.split("@")[0] : "Student"),
              status: "paid",
              plan_name: plan,
              billing_cycle: billing,
              payment_amount_inr: amountInr,
              commission_amount_inr: commissionInr,
              payout_status: existing?.payout_status === "paid" ? "paid" : "pending",
              payment_id: verifiedSub.payment_id || existing?.payment_id,
              order_id: verifiedSub.order_id || existing?.order_id,
              paid_at: act.created_at,
              created_at: existing?.created_at || act.created_at,
            });
          }
        }
      }

      const notCounted = await repeatDeviceUsers(supabaseAdmin);
      const finalReferrals = Array.from(refMap.values())
        .filter((r) => r.status === "paid" || !notCounted.has(r.referred_user_id))
        .map((r) => {
        const copy = { ...r };
        delete copy.referred_email; // keep privacy in ambassador portal; expose masked email
        return copy;
      }).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      const totalPaidOut = payouts.reduce((sum, p) => sum + (Number(p.amount_inr) || 0), 0);
      let collegeDealsCommission = 0;
      let collegeDealsRevenue = 0;
      if (usesDedicatedTable) {
        const { data: dealRows } = await supabaseAdmin
          .from("ambassador_college_deals")
          .select("status, deal_value_inr, commission_amount_inr")
          .eq("ambassador_id", match.id)
          .eq("status", "deal_cracked");
        for (const d of dealRows || []) {
          collegeDealsCommission += Number(d.commission_amount_inr) || 0;
          collegeDealsRevenue += Number(d.deal_value_inr) || 0;
        }
      } else {
        const { data: wlDeals } = await supabaseAdmin
          .from("waitlist")
          .select("phone_number")
          .eq("status", "ambassador_college_deal")
          .eq("college_name", match.id);
        for (const row of wlDeals || []) {
          try {
            const d = JSON.parse(row.phone_number || "{}");
            if (d?.status === "deal_cracked") {
              collegeDealsCommission += Number(d.commission_amount_inr) || 0;
              collegeDealsRevenue += Number(d.deal_value_inr) || 0;
            }
          } catch {
            // ignore
          }
        }
      }

      const referralCommissionEarned = finalReferrals
        .filter((r) => r.status === "paid")
        .reduce((sum, r) => sum + (Number(r.commission_amount_inr) || 0), 0);
      const totalCommissionEarned = referralCommissionEarned + collegeDealsCommission;

      const safeAmbassador = { ...match };
      delete safeAmbassador.access_password_hash;

      // Build 14-day trend
      const trend: Array<{ date: string; clicks: number; signups: number }> = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
        trend.push({
          date: label,
          clicks: dailyClicks[iso]?.size || 0,
          signups: dailySignups[iso]?.size || 0,
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          ambassador: safeAmbassador,
          stats: {
            totalClicks: Math.max(clickSessionIds.size, finalReferrals.length),
            totalSignups: finalReferrals.length,
            paidUsersCount: finalReferrals.filter((r) => r.status === "paid").length,
            totalRevenueInr: finalReferrals.reduce((s, r) => s + (Number(r.payment_amount_inr) || 0), 0) + collegeDealsRevenue,
            totalCommissionEarned,
            totalPaidOut,
            pendingPayoutInr: Math.max(0, totalCommissionEarned - totalPaidOut),
          },
          referrals: finalReferrals,
          payouts,
          payoutRequests,
          trend,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "update_upi") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const upiId = String(body?.upiId || "").trim();

      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      if (usesDedicatedTable) {
        await supabaseAdmin
          .from("campus_ambassadors")
          .update({ upi_id: upiId, updated_at: nowIso })
          .eq("id", match.id);
      } else {
        const updated = { ...match, upi_id: upiId, updated_at: nowIso };
        await supabaseAdmin
          .from("waitlist")
          .upsert(
            {
              email: `ca:${sanitizeCode(match.referral_code)}@ambassador.voke.internal`,
              college_name: match.college_name,
              phone_number: JSON.stringify(updated),
              status: "ambassador_profile",
            },
            { onConflict: "email" }
          );
      }

      return new Response(
        JSON.stringify({ success: true, upi_id: upiId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "update_profile") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const nextPhone = typeof body?.phone === "string" ? body.phone.trim() : match.phone;
      const nextUpi = typeof body?.upiId === "string" ? body.upiId.trim() : match.upi_id;
      const nextOnboarded =
        typeof body?.onboardingCompleted === "boolean"
          ? body.onboardingCompleted
          : (match as any).onboarding_completed;

      if (usesDedicatedTable) {
        await supabaseAdmin
          .from("campus_ambassadors")
          .update({
            phone: nextPhone,
            upi_id: nextUpi,
            onboarding_completed: Boolean(nextOnboarded),
            updated_at: nowIso,
          })
          .eq("id", match.id);
      } else {
        const updated = {
          ...match,
          phone: nextPhone,
          upi_id: nextUpi,
          onboarding_completed: Boolean(nextOnboarded),
          updated_at: nowIso,
        };
        await supabaseAdmin
          .from("waitlist")
          .upsert(
            {
              email: `ca:${sanitizeCode(match.referral_code)}@ambassador.voke.internal`,
              college_name: match.college_name,
              phone_number: JSON.stringify(updated),
              status: "ambassador_profile",
            },
            { onConflict: "email" }
          );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "list_college_deals") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: tableRows, error: tableErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .select("*")
        .eq("ambassador_id", match.id)
        .order("created_at", { ascending: false });

      if (!tableErr && Array.isArray(tableRows)) {
        return new Response(
          JSON.stringify({ success: true, deals: tableRows }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: wlRows } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_college_deal")
        .eq("college_name", match.id);

      const deals = (wlRows || [])
        .map((r: any) => {
          try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      return new Response(
        JSON.stringify({ success: true, deals }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "submit_college_deal") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const collegeName = String(body?.collegeName || "").trim();
      const contactName = String(body?.contactName || "").trim();
      if (!collegeName || !contactName) {
        return new Response(
          JSON.stringify({ success: false, error: "College name and contact person name are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const deal = {
        id: crypto.randomUUID(),
        ambassador_id: match.id,
        college_name: collegeName,
        contact_name: contactName,
        contact_role: String(body?.contactRole || "Training & Placement Officer").trim(),
        contact_email: String(body?.contactEmail || "").trim(),
        contact_phone: String(body?.contactPhone || "").trim(),
        notes: String(body?.notes || "").trim(),
        status: "submitted",
        deal_value_inr: 0,
        commission_amount_inr: 0,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .insert(deal)
        .select("*")
        .single();

      if (!insertErr && inserted) {
        return new Response(
          JSON.stringify({ success: true, deal: inserted }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabaseAdmin.from("waitlist").upsert(
        {
          email: `cadeal:${deal.id}@ambassador.voke.internal`,
          college_name: match.id,
          phone_number: JSON.stringify(deal),
          status: "ambassador_college_deal",
        },
        { onConflict: "email" }
      );

      return new Response(
        JSON.stringify({ success: true, deal }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "change_password") {
      const ambassadorId = String(body?.ambassadorId || "");
      const currentPasswordHash = String(body?.currentPasswordHash || "");
      const newPasswordHash = String(body?.newPasswordHash || "");

      if (!newPasswordHash) {
        return new Response(
          JSON.stringify({ success: false, error: "New password is required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, currentPasswordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Current password is incorrect." }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      if (usesDedicatedTable) {
        await supabaseAdmin
          .from("campus_ambassadors")
          .update({ access_password_hash: newPasswordHash, updated_at: nowIso })
          .eq("id", match.id);
      } else {
        const updated = { ...match, access_password_hash: newPasswordHash, updated_at: nowIso };
        await supabaseAdmin
          .from("waitlist")
          .upsert(
            {
              email: `ca:${sanitizeCode(match.referral_code)}@ambassador.voke.internal`,
              college_name: match.college_name,
              phone_number: JSON.stringify(updated),
              status: "ambassador_profile",
            },
            { onConflict: "email" }
          );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "list_college_deals") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: tableRows, error: tableErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .select("*")
        .eq("ambassador_id", match.id)
        .order("created_at", { ascending: false });

      if (!tableErr && Array.isArray(tableRows)) {
        return new Response(
          JSON.stringify({ success: true, deals: tableRows }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: wlRows } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_college_deal")
        .eq("college_name", match.id);

      const deals = (wlRows || [])
        .map((r: any) => {
          try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      return new Response(
        JSON.stringify({ success: true, deals }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "submit_college_deal") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const collegeName = String(body?.collegeName || "").trim();
      const contactName = String(body?.contactName || "").trim();
      if (!collegeName || !contactName) {
        return new Response(
          JSON.stringify({ success: false, error: "College name and contact person name are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const deal = {
        id: crypto.randomUUID(),
        ambassador_id: match.id,
        college_name: collegeName,
        contact_name: contactName,
        contact_role: String(body?.contactRole || "Training & Placement Officer").trim(),
        contact_email: String(body?.contactEmail || "").trim(),
        contact_phone: String(body?.contactPhone || "").trim(),
        notes: String(body?.notes || "").trim(),
        status: "submitted",
        deal_value_inr: 0,
        commission_amount_inr: 0,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .insert(deal)
        .select("*")
        .single();

      if (!insertErr && inserted) {
        return new Response(
          JSON.stringify({ success: true, deal: inserted }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabaseAdmin.from("waitlist").upsert(
        {
          email: `cadeal:${deal.id}@ambassador.voke.internal`,
          college_name: match.id,
          phone_number: JSON.stringify(deal),
          status: "ambassador_college_deal",
        },
        { onConflict: "email" }
      );

      return new Response(
        JSON.stringify({ success: true, deal }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "request_payout") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const amountInr = Math.round(Number(body?.amountInr) || 0);
      const upiId = String(body?.upiId || "").trim();

      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (amountInr < 500) {
        return new Response(
          JSON.stringify({ success: false, error: "Minimum payout request threshold is ₹500." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (!upiId) {
        return new Response(
          JSON.stringify({ success: false, error: "Please save your UPI ID first." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const reqId = crypto.randomUUID();
      const record = {
        id: reqId,
        ambassador_id: match.id,
        amount_inr: amountInr,
        upi_id: upiId,
        status: "requested",
        requested_at: nowIso,
        created_at: nowIso,
      };

      if (usesDedicatedTable) {
        const [{ data: pendingRefs }, { data: paidOut }, { data: crackedDeals }] = await Promise.all([
          supabaseAdmin
            .from("ambassador_referrals")
            .select("commission_amount_inr")
            .eq("ambassador_id", match.id)
            .eq("status", "paid"),
          supabaseAdmin
            .from("ambassador_payouts")
            .select("amount_inr")
            .eq("ambassador_id", match.id),
          supabaseAdmin
            .from("ambassador_college_deals")
            .select("commission_amount_inr")
            .eq("ambassador_id", match.id)
            .eq("status", "deal_cracked"),
        ]);
        const earned =
          (pendingRefs || []).reduce((sum: number, r: any) => sum + (Number(r.commission_amount_inr) || 0), 0) +
          (crackedDeals || []).reduce((sum: number, d: any) => sum + (Number(d.commission_amount_inr) || 0), 0);
        const alreadyPaid = (paidOut || []).reduce((sum: number, p: any) => sum + (Number(p.amount_inr) || 0), 0);
        if (amountInr > earned - alreadyPaid) {
          return new Response(
            JSON.stringify({ success: false, error: "Requested amount is more than your available balance." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        const { data: existing } = await supabaseAdmin
          .from("ambassador_payout_requests")
          .select("id")
          .eq("ambassador_id", match.id)
          .eq("status", "requested")
          .limit(1);
        if (existing && existing.length > 0) {
          return new Response(
            JSON.stringify({ success: false, error: "You already have an open payout request." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        await supabaseAdmin.from("ambassador_payout_requests").insert(record);
      } else {
        await supabaseAdmin.from("waitlist").upsert(
          {
            email: `capayreq:${reqId}@ambassador.voke.internal`,
            college_name: match.id,
            phone_number: JSON.stringify(record),
            status: "ambassador_payout_request",
          },
          { onConflict: "email" }
        );
      }

      return new Response(
        JSON.stringify({ success: true, request: record }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "get_leaderboard") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list, usesDedicatedTable } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let allRefs: any[] = [];
      if (usesDedicatedTable) {
        const { data } = await supabaseAdmin
          .from("ambassador_referrals")
          .select("referral_code, status, referred_user_id");
        allRefs = data || [];
      } else {
        const { data } = await supabaseAdmin
          .from("waitlist")
          .select("phone_number")
          .eq("status", "ambassador_referral");
        allRefs = (data || [])
          .map((r: any) => {
            try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
          })
          .filter(Boolean);
      }

      const skipped = await repeatDeviceUsers(supabaseAdmin);
      allRefs = allRefs.filter((r) => r.status === "paid" || !skipped.has(r.referred_user_id));

      const activeList = list.filter((a) => a.status === "active");
      const rows = activeList.map((a) => {
        const code = sanitizeCode(a.referral_code);
        const refs = allRefs.filter((r) => sanitizeCode(r.referral_code) === code);
        return {
          id: a.id,
          college_name: a.college_name,
          paid_count: refs.filter((r) => r.status === "paid").length,
          signup_count: refs.length,
          is_self: a.id === match.id,
          created_at: a.created_at,
        };
      });

      rows.sort(
        (a, b) =>
          b.paid_count - a.paid_count ||
          b.signup_count - a.signup_count ||
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
      );

      const leaderboard = rows.slice(0, 25).map((r, idx) => ({
        rank: idx + 1,
        college_name: r.college_name,
        paid_count: r.paid_count,
        signup_count: r.signup_count,
        is_self: r.is_self,
      }));

      return new Response(
        JSON.stringify({ success: true, leaderboard }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "validate_coupon") {
      const couponCode = String(body?.couponCode || "").trim().toLowerCase();
      if (!couponCode) {
        return new Response(
          JSON.stringify({ valid: false }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find(
        (a: any) =>
          a.status === "active" &&
          String(a.coupon_code || "").trim().toLowerCase() === couponCode
      ) as any;

      if (!match) {
        return new Response(
          JSON.stringify({ valid: false }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          valid: true,
          coupon_code: match.coupon_code,
          discount_percent: Number(match.coupon_discount_percent) || 15,
          referral_code: match.referral_code,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "list_event_proofs") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: tableRows, error: tableErr } = await supabaseAdmin
        .from("ambassador_event_proofs")
        .select("*")
        .eq("ambassador_id", match.id)
        .order("event_date", { ascending: false });

      if (!tableErr && Array.isArray(tableRows)) {
        return new Response(
          JSON.stringify({ success: true, proofs: tableRows }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: wlRows } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_event_proof")
        .eq("college_name", match.id);

      const proofs = (wlRows || [])
        .map((r: any) => {
          try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => new Date(b.event_date || b.created_at || 0).getTime() - new Date(a.event_date || a.created_at || 0).getTime());

      return new Response(
        JSON.stringify({ success: true, proofs }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "submit_event_proof") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const title = String(body?.title || "").trim();
      const driveLink = String(body?.driveLink || "").trim();
      if (!title || !driveLink) {
        return new Response(
          JSON.stringify({ success: false, error: "Event title and Drive link are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const proof = {
        id: crypto.randomUUID(),
        ambassador_id: match.id,
        title,
        event_type: String(body?.eventType || "workshop").trim(),
        event_date: String(body?.eventDate || nowIso.slice(0, 10)).slice(0, 10),
        attendees_count: Math.max(0, Number(body?.attendeesCount) || 0),
        drive_link: driveLink,
        notes: String(body?.notes || "").trim(),
        status: "pending",
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("ambassador_event_proofs")
        .insert(proof)
        .select("*")
        .single();

      if (!insertErr && inserted) {
        return new Response(
          JSON.stringify({ success: true, proof: inserted }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabaseAdmin.from("waitlist").upsert(
        {
          email: `caevent:${proof.id}@ambassador.voke.internal`,
          college_name: match.id,
          phone_number: JSON.stringify(proof),
          status: "ambassador_event_proof",
        },
        { onConflict: "email" }
      );

      return new Response(
        JSON.stringify({ success: true, proof }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "delete_event_proof") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const proofId = String(body?.proofId || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: delErr } = await supabaseAdmin
        .from("ambassador_event_proofs")
        .delete()
        .eq("id", proofId)
        .eq("ambassador_id", match.id)
        .eq("status", "pending");

      if (delErr) {
        await supabaseAdmin
          .from("waitlist")
          .delete()
          .eq("email", `caevent:${proofId}@ambassador.voke.internal`)
          .eq("college_name", match.id);
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "list_college_deals") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: tableRows, error: tableErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .select("*")
        .eq("ambassador_id", match.id)
        .order("created_at", { ascending: false });

      if (!tableErr && Array.isArray(tableRows)) {
        return new Response(
          JSON.stringify({ success: true, deals: tableRows }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: wlRows } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_college_deal")
        .eq("college_name", match.id);

      const deals = (wlRows || [])
        .map((r: any) => {
          try { return JSON.parse(r.phone_number || "{}"); } catch { return null; }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      return new Response(
        JSON.stringify({ success: true, deals }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "submit_college_deal") {
      const ambassadorId = String(body?.ambassadorId || "");
      const passwordHash = String(body?.passwordHash || "");
      const { list } = await loadAllAmbassadors(supabaseAdmin);
      const match = list.find((a) => a.id === ambassadorId);

      if (!match || !passwordMatches(match, passwordHash)) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const collegeName = String(body?.collegeName || "").trim();
      const contactName = String(body?.contactName || "").trim();
      if (!collegeName || !contactName) {
        return new Response(
          JSON.stringify({ success: false, error: "College name and contact person name are required." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const nowIso = new Date().toISOString();
      const deal = {
        id: crypto.randomUUID(),
        ambassador_id: match.id,
        college_name: collegeName,
        contact_name: contactName,
        contact_role: String(body?.contactRole || "Training & Placement Officer").trim(),
        contact_email: String(body?.contactEmail || "").trim(),
        contact_phone: String(body?.contactPhone || "").trim(),
        notes: String(body?.notes || "").trim(),
        status: "submitted",
        deal_value_inr: 0,
        commission_amount_inr: 0,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("ambassador_college_deals")
        .insert(deal)
        .select("*")
        .single();

      if (!insertErr && inserted) {
        return new Response(
          JSON.stringify({ success: true, deal: inserted }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await supabaseAdmin.from("waitlist").upsert(
        {
          email: `cadeal:${deal.id}@ambassador.voke.internal`,
          college_name: match.id,
          phone_number: JSON.stringify(deal),
          status: "ambassador_college_deal",
        },
        { onConflict: "email" }
      );

      return new Response(
        JSON.stringify({ success: true, deal }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: false, error: "Unsupported action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("ambassador-portal error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error?.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
