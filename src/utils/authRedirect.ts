const AUTH_REDIRECT_KEY = "voke_auth_redirect";
const AUTH_FLOW_PENDING_KEY = "voke_auth_flow_pending";
const DEFAULT_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes

interface PendingFlowRecord {
  target: string;
  ts: number;
}

/**
 * Accepts only same-origin relative paths and blocks redirect loops back to /auth.
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed === "/auth" || trimmed.startsWith("/auth?") || trimmed.startsWith("/auth/")) {
    return null;
  }
  return trimmed;
}

/**
 * Persists an intended post-authentication path across OAuth, magic-link, and route guards.
 * Setting `markActiveFlow` flags an active auth flow (or direct assessment link) so fallback
 * landings on "/" or "/dashboard" automatically return to the assessment/intended route.
 */
export function savePendingAuthRedirect(rawPath: string | null | undefined, markActiveFlow = false): string | null {
  const clean = sanitizeRedirectPath(rawPath);
  if (!clean) return null;

  try {
    localStorage.setItem(AUTH_REDIRECT_KEY, clean);
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  try {
    sessionStorage.setItem(AUTH_REDIRECT_KEY, clean);
  } catch {
    // Ignore sessionStorage errors
  }

  if (markActiveFlow) {
    const payload: PendingFlowRecord = { target: clean, ts: Date.now() };
    try {
      localStorage.setItem(AUTH_FLOW_PENDING_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  return clean;
}

/**
 * Reads any pending redirect path from URL query (`?redirect=`), sessionStorage, or localStorage
 * without clearing it prematurely (preventing double-callback race wipes).
 */
export function peekPendingAuthRedirect(): string | null {
  if (typeof window !== "undefined") {
    const queryTarget = sanitizeRedirectPath(new URLSearchParams(window.location.search).get("redirect"));
    if (queryTarget) return queryTarget;
  }

  try {
    const sessionTarget = sanitizeRedirectPath(sessionStorage.getItem(AUTH_REDIRECT_KEY));
    if (sessionTarget) return sessionTarget;
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    const localTarget = sanitizeRedirectPath(localStorage.getItem(AUTH_REDIRECT_KEY));
    if (localTarget) return localTarget;
  } catch {
    // Ignore localStorage errors
  }

  return null;
}

/**
 * Reads an active pending OAuth/auth flow redirect (within `maxAgeMs`) if one is present,
 * and clears both redirect storage keys cleanly.
 */
export function consumeActiveOAuthRedirect(maxAgeMs = DEFAULT_MAX_AGE_MS): string | null {
  try {
    const raw = localStorage.getItem(AUTH_FLOW_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingFlowRecord>;
    const clean = sanitizeRedirectPath(parsed?.target);
    const isFresh = typeof parsed?.ts === "number" && Date.now() - parsed.ts <= maxAgeMs;
    if (clean && isFresh) {
      clearPendingAuthRedirect();
      return clean;
    }
    localStorage.removeItem(AUTH_FLOW_PENDING_KEY);
  } catch {
    try {
      localStorage.removeItem(AUTH_FLOW_PENDING_KEY);
    } catch {
      // Ignore
    }
  }
  return null;
}

/**
 * Clears all stored post-auth redirect state once the destination route is reached.
 */
export function clearPendingAuthRedirect(): void {
  try {
    localStorage.removeItem(AUTH_REDIRECT_KEY);
    localStorage.removeItem(AUTH_FLOW_PENDING_KEY);
  } catch {
    // Ignore
  }
  try {
    sessionStorage.removeItem(AUTH_REDIRECT_KEY);
  } catch {
    // Ignore
  }
}
