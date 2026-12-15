/**
 * UTM & Influencer Attribution Utility
 *
 * Responsibilities:
 *  - Captures UTM parameters (?utm_source, utm_medium, utm_campaign, utm_content, utm_term)
 *    and influencer aliases (?ref, ?influencer, ?creator) from landing URLs.
 *  - Persists attribution in localStorage with a configurable attribution window (default 30 days).
 *  - Preserves attribution across multi-page navigation and OAuth redirects.
 *  - Provides helpers to build clean campaign URLs for influencers.
 */

export interface StoredUTM {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term?: string;
  utm_content?: string;
  landing_page: string;
  referrer: string;
  captured_at: number;
  expires_at: number;
}

const UTM_STORAGE_KEY = "voke_utm_attribution";
const DEFAULT_ATTRIBUTION_DAYS = 30;

/**
 * Parses query parameters and returns normalized UTM data if valid campaign parameters exist.
 */
export const parseUTMFromSearch = (searchStr: string, pathname = window.location.pathname): StoredUTM | null => {
  if (!searchStr) return null;

  try {
    const params = new URLSearchParams(searchStr);

    // Support standard UTMs and friendly creator / campus ambassador aliases
    const rawSource =
      params.get("utm_source") ||
      params.get("ambassador") ||
      params.get("ca") ||
      params.get("influencer") ||
      params.get("creator") ||
      params.get("ref");
    if (!rawSource) return null;

    const source = rawSource.trim().toLowerCase();
    const medium = (params.get("utm_medium") || "influencer").trim().toLowerCase();
    const campaign = (params.get("utm_campaign") || `${source}_campaign`).trim().toLowerCase();
    const term = params.get("utm_term")?.trim();
    const content = params.get("utm_content")?.trim();

    const now = Date.now();
    return {
      utm_source: source,
      utm_medium: medium,
      utm_campaign: campaign,
      ...(term ? { utm_term: term } : {}),
      ...(content ? { utm_content: content } : {}),
      landing_page: pathname || "/",
      referrer: typeof document !== "undefined" ? document.referrer || "" : "",
      captured_at: now,
      expires_at: now + DEFAULT_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000,
    };
  } catch (e) {
    console.warn("[UTM] Error parsing URL search params:", e);
    return null;
  }
};

/**
 * Inspects current URL search params and saves newly detected campaign UTMs to localStorage.
 * Returns the active UTM data (either newly captured or previously stored).
 */
export const captureUTM = (search = window.location.search, pathname = window.location.pathname): StoredUTM | null => {
  if (typeof window === "undefined") return null;

  const detected = parseUTMFromSearch(search, pathname);
  if (detected) {
    try {
      localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(detected));
      return detected;
    } catch (e) {
      console.warn("[UTM] Failed to store UTM attribution:", e);
    }
  }

  return getStoredUTM();
};

/**
 * Returns active stored UTM attribution if still within the valid attribution window.
 */
export const getStoredUTM = (): StoredUTM | null => {
  if (typeof window === "undefined") return null;

  try {
    const raw = localStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;

    const parsed: StoredUTM = JSON.parse(raw);
    if (!parsed || !parsed.utm_source) {
      localStorage.removeItem(UTM_STORAGE_KEY);
      return null;
    }

    // Check expiration
    if (parsed.expires_at && Date.now() > parsed.expires_at) {
      localStorage.removeItem(UTM_STORAGE_KEY);
      return null;
    }

    return parsed;
  } catch (e) {
    console.warn("[UTM] Error reading stored UTM attribution:", e);
    return null;
  }
};

/**
 * Clears stored UTM attribution.
 */
export const clearStoredUTM = (): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(UTM_STORAGE_KEY);
  } catch (e) {
    console.warn("[UTM] Error clearing stored UTM attribution:", e);
  }
};

/**
 * Helper to build standard UTM link for influencers.
 */
export const buildUTMLink = (
  baseUrl: string,
  params: {
    source: string;
    medium?: string;
    campaign?: string;
    content?: string;
    term?: string;
  }
): string => {
  try {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.tryvoke.in";
    const cleanBase = baseUrl.startsWith("http") ? baseUrl : `${origin}${baseUrl.startsWith("/") ? "" : "/"}${baseUrl}`;
    const url = new URL(cleanBase);

    if (params.source) url.searchParams.set("utm_source", params.source.trim().toLowerCase());
    if (params.medium) url.searchParams.set("utm_medium", params.medium.trim().toLowerCase());
    if (params.campaign) url.searchParams.set("utm_campaign", params.campaign.trim().toLowerCase());
    if (params.content) url.searchParams.set("utm_content", params.content.trim());
    if (params.term) url.searchParams.set("utm_term", params.term.trim());

    return url.toString();
  } catch {
    return baseUrl;
  }
};
