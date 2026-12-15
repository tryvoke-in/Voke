export interface AmbassadorPaidEvent {
  referralCode: string;
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  planName?: string | null;
  billingCycle?: string | null;
  amountInr: number;
  paymentId: string;
  orderId: string;
}

function sanitizeCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
}

export async function recordAmbassadorPaidConversion(
  supabaseAdmin: any,
  event: AmbassadorPaidEvent
): Promise<void> {
  try {
    const code = sanitizeCode(event.referralCode);
    if (!code) return;

    // 1. Find matching ambassador (dedicated table first, waitlist fallback second)
    let ambassador: any = null;
    let usesDedicatedTable = false;

    const { data: tableAmb, error: tableErr } = await supabaseAdmin
      .from("campus_ambassadors")
      .select("*")
      .ilike("referral_code", code)
      .maybeSingle();

    if (!tableErr) {
      usesDedicatedTable = true;
      ambassador = tableAmb;
    }

    if (!ambassador && !usesDedicatedTable) {
      const { data: wlRow } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("status", "ambassador_profile")
        .eq("email", `ca:${code}@ambassador.voke.internal`)
        .maybeSingle();
      if (wlRow?.phone_number) {
        try {
          ambassador = JSON.parse(wlRow.phone_number);
        } catch {
          ambassador = null;
        }
      }
    }

    if (!ambassador || ambassador.status === "paused") return;

    const val = Number(ambassador.commission_value) || 0;
    const commissionInr =
      ambassador.commission_type === "flat"
        ? Math.round(val)
        : Math.round((event.amountInr * val) / 100);

    const nowIso = new Date().toISOString();

    if (usesDedicatedTable) {
      await supabaseAdmin.from("ambassador_referrals").upsert(
        {
          ambassador_id: ambassador.id,
          referral_code: code,
          referred_user_id: event.userId,
          referred_email: event.userEmail || null,
          referred_name: event.userName || null,
          status: "paid",
          plan_name: event.planName || "voke_pro",
          billing_cycle: event.billingCycle || "monthly",
          payment_amount_inr: event.amountInr,
          commission_amount_inr: commissionInr,
          payout_status: "pending",
          payment_id: event.paymentId,
          order_id: event.orderId,
          paid_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "referral_code,referred_user_id" }
      );
      return;
    }

    // Waitlist fallback
    const userKey = sanitizeCode(event.userId || event.userEmail || event.paymentId);
    const emailKey = `caref:${code}:${userKey}@ambassador.voke.internal`;
    const { data: existingWl } = await supabaseAdmin
      .from("waitlist")
      .select("*")
      .eq("email", emailKey)
      .maybeSingle();

    let existingPayload: any = {};
    if (existingWl?.phone_number) {
      try {
        existingPayload = JSON.parse(existingWl.phone_number);
      } catch {
        existingPayload = {};
      }
    }

    // Preserve already-paid payout_status if duplicate webhook/verify fires
    const payload = {
      ...existingPayload,
      id: existingPayload.id || `ref-${code}-${userKey}`,
      ambassador_id: ambassador.id,
      referral_code: code,
      referred_user_id: event.userId,
      referred_email: event.userEmail || existingPayload.referred_email || null,
      referred_name: event.userName || existingPayload.referred_name || null,
      status: "paid",
      plan_name: event.planName || existingPayload.plan_name || "voke_pro",
      billing_cycle: event.billingCycle || existingPayload.billing_cycle || "monthly",
      payment_amount_inr: event.amountInr,
      commission_amount_inr: commissionInr,
      payout_status: existingPayload.payout_status === "paid" ? "paid" : "pending",
      payment_id: event.paymentId,
      order_id: event.orderId,
      paid_at: existingPayload.paid_at || nowIso,
      created_at: existingPayload.created_at || nowIso,
      updated_at: nowIso,
    };

    await supabaseAdmin.from("waitlist").upsert(
      {
        email: emailKey,
        college_name: code,
        phone_number: JSON.stringify(payload),
        status: "ambassador_referral",
      },
      { onConflict: "email" }
    );
  } catch (err) {
    console.error("[ambassadorAttribution] Non-fatal error recording paid conversion:", err);
  }
}
