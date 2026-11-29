import { supabase } from "@/integrations/supabase/client";
import { getStoredUTM } from "@/utils/utm";

// In-memory session ID.
// This is cleared whenever the tab/page is closed or fully reloaded,
// starting a fresh "Visit" session. It persists across client-side router navigation.
let memorySessionId: string | null = null;

const getSessionId = (): string => {
  if (!memorySessionId) {
    const randPart = () => Math.random().toString(36).substring(2, 15);
    memorySessionId = `${randPart()}-${randPart()}-${Date.now()}`;
  }
  return memorySessionId;
};

const getCachedLocation = (): { city: string; country: string } | null => {
  try {
    const cached = localStorage.getItem('voke_user_location');
    if (cached) return JSON.parse(cached);
  } catch { }
  return null;
};

let geoLookupStarted = false;
const warmUserLocationCache = () => {
  if (geoLookupStarted || getCachedLocation()) return;
  geoLookupStarted = true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  fetch('https://ipapi.co/json/', { signal: controller.signal })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.city && data.country_name) {
        try {
          localStorage.setItem('voke_user_location', JSON.stringify({ city: data.city, country: data.country_name }));
        } catch { }
      }
    })
    .catch(() => { })
    .finally(() => clearTimeout(timer));
};

/**
 * Tracks a user activity event in the database.
 * 
 * @param eventType Type of event (e.g. 'page_view', 'click_cta', 'auth_login')
 * @param pagePath The path where the event happened (e.g. '/pricing')
 * @param actionDetails Additional JSON payload with event-specific info
 */
export const trackEvent = async (
  eventType: string,
  pagePath: string = window.location.pathname,
  actionDetails: Record<string, any> = {}
) => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id || null;
    const userEmail = session?.user?.email || null;
    const sessionId = getSessionId();
    const userAgent = navigator.userAgent;

    const location = getCachedLocation();
    if (!location) warmUserLocationCache();
    const storedUtm = getStoredUTM();
    const utmDetails = storedUtm ? {
      utm_source: storedUtm.utm_source,
      utm_medium: storedUtm.utm_medium,
      utm_campaign: storedUtm.utm_campaign,
      ...(storedUtm.utm_content ? { utm_content: storedUtm.utm_content } : {}),
      ...(storedUtm.utm_term ? { utm_term: storedUtm.utm_term } : {}),
    } : {};

    const finalActionDetails = {
      ...utmDetails,
      ...actionDetails,
      ...(location ? { ip_city: location.city, ip_country: location.country } : {})
    };

    const { error } = await supabase.functions.invoke("track-analytics", {
      body: {
        user_id: userId,
        user_email: userEmail,
        session_id: sessionId,
        event_type: eventType,
        page_path: pagePath,
        action_details: finalActionDetails,
        user_agent: userAgent,
      }
    });

    if (error) {
      console.warn("Failed to insert user activity log:", error.message);
    }
  } catch (err) {
    console.error("Error tracking event:", err);
  }
};
