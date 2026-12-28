import { supabase } from "@/integrations/supabase/client";

const fingerprint = async () => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.font = "16px Arial";
    ctx.fillStyle = "#c33";
    ctx.fillText("Voke device check ☺", 2, 20);
  }
  const gl = document.createElement("canvas").getContext("webgl");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const parts = [
    navigator.userAgent, navigator.language, navigator.hardwareConcurrency,
    (navigator as any).deviceMemory, screen.width, screen.height, screen.colorDepth,
    window.devicePixelRatio, Intl.DateTimeFormat().resolvedOptions().timeZone,
    info ? gl!.getParameter(info.UNMASKED_RENDERER_WEBGL) : "", canvas.toDataURL(),
  ];
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
};

const sent = new Set<string>();

// Runs a few seconds after sign-in, once per account. A failure never blocks the user.
export const checkReferralDevice = (referralCode: string, userId: string) => {
  if (sent.has(userId)) return;
  sent.add(userId);
  setTimeout(async () => {
    try {
      let device = localStorage.getItem("voke_device_id");
      if (!device) {
        device = crypto.randomUUID();
        localStorage.setItem("voke_device_id", device);
      }
      await (supabase.rpc as any)("record_ambassador_device", {
        p_code: referralCode,
        p_fingerprint: await fingerprint(),
        p_device: device,
      });
    } catch {
      // The signup still works without the check
    }
  }, 3000);
};
