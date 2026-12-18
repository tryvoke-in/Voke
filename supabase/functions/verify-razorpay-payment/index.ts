import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { recordAmbassadorPaidConversion } from "../_shared/ambassadorAttribution.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

async function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): Promise<boolean> {
  try {
    const text = `${orderId}|${paymentId}`;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"]
    );
    const signatureBytes = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(text)
    );
    const hashArray = Array.from(new Uint8Array(signatureBytes));
    const hexHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

    if (hexHash.length !== signature.length) return false;
    let result = 0;
    for (let i = 0; i < hexHash.length; i++) {
      result |= hexHash.charCodeAt(i) ^ signature.charCodeAt(i);
    }
    return result === 0;
  } catch (err) {
    console.error("Error in signature verification:", err);
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const RAZORPAY_KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET");

    if (!supabaseUrl || !supabaseServiceKey || !RAZORPAY_KEY_SECRET) {
      throw new Error("Server credentials or secrets are not configured in Supabase.");
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized user token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // plan_name / billing_cycle / amount_inr from the client are ignored: the
    // payment record fetched from Razorpay below is the source of truth.
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      referral_code,
    } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return new Response(
        JSON.stringify({ error: "Missing required Razorpay payment details" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const isValid = await verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      RAZORPAY_KEY_SECRET
    );

    if (!isValid) {
      console.error(`Invalid Razorpay signature for user ${user.id}, order ${razorpay_order_id}`);
      return new Response(
        JSON.stringify({ error: "Invalid payment signature verification failed" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // The signature only proves Razorpay issued this order/payment pair. Fetch the
    // payment to confirm it belongs to THIS user and was actually paid, so one
    // person's payment can't be replayed to unlock someone else's account.
    const RAZORPAY_KEY_ID = Deno.env.get("RAZORPAY_KEY_ID");
    if (!RAZORPAY_KEY_ID) {
      throw new Error("RAZORPAY_KEY_ID is not configured in Supabase.");
    }
    const paymentRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
      { headers: { Authorization: `Basic ${btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`)}` } }
    );
    if (!paymentRes.ok) {
      console.error("Razorpay payment lookup failed:", paymentRes.status, await paymentRes.text());
      return new Response(
        JSON.stringify({ error: "Could not confirm payment with Razorpay" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const payment = await paymentRes.json();
    const paymentNotes = payment?.notes || {};
    if (
      payment?.order_id !== razorpay_order_id ||
      String(paymentNotes.user_id || "") !== user.id ||
      !["captured", "authorized"].includes(String(payment?.status))
    ) {
      console.error(`Payment ${razorpay_payment_id} does not belong to user ${user.id} or is not paid`);
      return new Response(
        JSON.stringify({ error: "Payment does not match this account" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const plan_name = String(paymentNotes.plan || "voke_pro");
    const billing_cycle = String(paymentNotes.billing_cycle || "monthly");
    const amount_inr = Math.round(Number(payment.amount || 0) / 100);

    // Upsert verified entitlement into protected user_subscriptions table
    const { error: dbError } = await supabaseAdmin
      .from("user_subscriptions")
      .upsert(
        {
          user_id: user.id,
          is_premium: true,
          payment_id: razorpay_payment_id,
          order_id: razorpay_order_id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (dbError) {
      console.error("Failed to update user_subscriptions table:", dbError);
      throw new Error(`Database entitlement update failed: ${dbError.message}`);
    }

    // Update user_metadata via Admin API
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        is_premium: true,
      },
    });

    // Credit Campus Ambassador if user came through a referral link
    const resolvedRef =
      (typeof paymentNotes.referral_code === "string" && paymentNotes.referral_code.trim()) ||
      (typeof referral_code === "string" && referral_code.trim()) ||
      (typeof user.user_metadata?.utm_source === "string" && user.user_metadata.utm_source.trim()) ||
      "";
    if (resolvedRef) {
      const fallbackAmount =
        String(plan_name || "").includes("elite")
          ? (billing_cycle === "annual" ? 5748 : 599)
          : (billing_cycle === "annual" ? 3828 : 399);
      await recordAmbassadorPaidConversion(supabaseAdmin, {
        referralCode: resolvedRef,
        userId: user.id,
        userEmail: user.email,
        userName: user.user_metadata?.full_name || null,
        planName: plan_name || "voke_pro",
        billingCycle: billing_cycle || "monthly",
        amountInr: Number(amount_inr) > 0 ? Number(amount_inr) : fallbackAmount,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
      });
    }

    return new Response(
      JSON.stringify({ success: true, message: "Payment verified successfully and premium granted." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in verify-razorpay-payment function:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
