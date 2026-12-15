import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // 1. Authenticate the caller
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), { 
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    
    // Create a client with the user's JWT to verify their identity securely
    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // 2. Parse request and determine price server-side
    const { plan, couponCode, isAnnual, billingCycle, referralCode } = await req.json();
    const isAnnualBilling = isAnnual === true || billingCycle === "annual";
    let resolvedReferralCode =
      (typeof referralCode === "string" && referralCode.trim()) ||
      (typeof user.user_metadata?.utm_source === "string" && user.user_metadata.utm_source.trim()) ||
      "";

    let amount = 0;
    const currency = "INR";
    const normalizedCoupon = typeof couponCode === "string" ? couponCode.trim().toLowerCase() : "";
    let appliedDiscount = "0%";
    let discountPercent = 0;

    if (normalizedCoupon) {
      if (normalizedCoupon === "vickybyte30") {
        discountPercent = 30;
        appliedDiscount = "30%";
      } else {
        // Check Campus Ambassador personal coupon codes
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
        const supabaseAdmin = serviceKey ? createClient(supabaseUrl, serviceKey) : null;
        let matchedAmbassador: any = null;

        if (supabaseAdmin) {
          const { data: tableAmb, error: tableErr } = await supabaseAdmin
            .from("campus_ambassadors")
            .select("referral_code, coupon_code, coupon_discount_percent, status")
            .ilike("coupon_code", normalizedCoupon)
            .eq("status", "active")
            .maybeSingle();

          if (!tableErr && tableAmb) {
            matchedAmbassador = tableAmb;
          } else if (tableErr) {
            const { data: wlRows } = await supabaseAdmin
              .from("waitlist")
              .select("phone_number")
              .eq("status", "ambassador_profile");
            for (const row of wlRows || []) {
              try {
                const parsed = JSON.parse(row.phone_number || "{}");
                if (
                  parsed?.status === "active" &&
                  String(parsed?.coupon_code || "").trim().toLowerCase() === normalizedCoupon
                ) {
                  matchedAmbassador = parsed;
                  break;
                }
              } catch {
                // ignore
              }
            }
          }
        }

        if (matchedAmbassador) {
          discountPercent = Math.min(50, Math.max(1, Number(matchedAmbassador.coupon_discount_percent) || 15));
          appliedDiscount = `${discountPercent}%`;
          if (!resolvedReferralCode && matchedAmbassador.referral_code) {
            resolvedReferralCode = matchedAmbassador.referral_code;
          }
        } else {
          return new Response(JSON.stringify({ error: "Invalid coupon code" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
      }
    }

    // Map the plan identifier to fixed server-side amounts for monthly vs annual packs
    if (plan === "voke_elite" || plan === "elite" || plan === "elite_pro") {
      // Monthly: ₹599 | Annual Pack: ₹479/mo × 12 = ₹5,748
      const BASE_PRICE_RUPEES = isAnnualBilling ? 5748 : 599;
      const finalRupees = discountPercent > 0
        ? Math.round(BASE_PRICE_RUPEES * (1 - discountPercent / 100))
        : BASE_PRICE_RUPEES;
      amount = finalRupees * 100;
    } else if (plan === "voke_pro" || plan === "pro") {
      // Monthly: ₹399 | Annual Pack: ₹319/mo × 12 = ₹3,828
      const BASE_PRICE_RUPEES = isAnnualBilling ? 3828 : 399;
      const finalRupees = discountPercent > 0
        ? Math.round(BASE_PRICE_RUPEES * (1 - discountPercent / 100))
        : BASE_PRICE_RUPEES;
      amount = finalRupees * 100;
    } else {
      return new Response(JSON.stringify({ error: "Invalid plan specified" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Generate a secure receipt ID tied to the user
    const receipt = `rcpt_${user.id.slice(0, 8)}_${Date.now()}`;

    // 3. Create the Razorpay Order
    const RAZORPAY_KEY_ID = Deno.env.get("RAZORPAY_KEY_ID");
    const RAZORPAY_KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET");

    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      throw new Error("Razorpay credentials are not configured in Supabase secrets.");
    }

    const credentials = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount,
        currency,
        receipt,
        notes: {
          user_id: user.id,
          plan: plan,
          billing_cycle: isAnnualBilling ? "annual" : "monthly",
          coupon_code: normalizedCoupon || "none",
          discount: appliedDiscount,
          amount_inr: String(Math.round(amount / 100)),
          referral_code: resolvedReferralCode ? resolvedReferralCode.toLowerCase().replace(/[^a-z0-9_-]/g, "_") : "",
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Razorpay API error:", response.status, errorText);
      throw new Error(`Razorpay API error: ${response.status} - ${errorText}`);
    }

    const order = await response.json();

    return new Response(JSON.stringify({
      ...order,
      razorpay_key_id: RAZORPAY_KEY_ID,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in create-razorpay-order function:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
