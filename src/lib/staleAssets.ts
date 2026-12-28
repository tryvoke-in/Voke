/**
 * Recovers when a page's files cannot be loaded, which happens around a new release.
 * A browser may also hold a bad copy of a file, and a plain reload would reuse it,
 * so fresh copies are downloaded before reloading.
 */

const ATTEMPT_KEY = "voke_deployment_reload";
const RETRY_GAP_MS = 60_000;
const REFRESH_LIMIT_MS = 8_000;

const MESSAGES = [
  "Failed to fetch dynamically imported module", // Chrome, Edge
  "error loading dynamically imported module", // Firefox
  "Importing a module script failed", // Safari
  "is not a valid JavaScript MIME type",
  "Expected a JavaScript-or-Wasm module script",
  "Unable to preload CSS",
  "Loading chunk",
];

const messageOf = (error: unknown) => String((error as Error)?.message ?? error ?? "");

export const isStaleAssetError = (error: unknown): boolean => {
  const message = messageOf(error);
  return MESSAGES.some((known) => message.includes(known));
};

const isBuildFile = (url: string) => {
  try {
    const { origin, pathname } = new URL(url, window.location.href);
    return origin === window.location.origin && /\.(js|css)$/.test(pathname);
  } catch {
    return false;
  }
};

/** Replaces this browser's saved copies of the page's files, then reloads. */
export async function refreshAssetsAndReload(error?: unknown): Promise<void> {
  const urls = new Set<string>();
  const named = messageOf(error).match(/(https?:\/\/\S+?|\/\S+?)\.(js|css)/);
  if (named) urls.add(named[0]);
  // The browser names only the page's own file, but one it depends on may be the bad copy.
  document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"], link[rel="stylesheet"]').forEach((l) => urls.add(l.href));
  performance.getEntriesByType("resource").forEach((entry) => urls.add(entry.name));

  const refreshed = Promise.allSettled(Array.from(urls).filter(isBuildFile).map((url) => fetch(url, { cache: "reload" })));
  await Promise.race([refreshed, new Promise((done) => setTimeout(done, REFRESH_LIMIT_MS))]);
  window.location.reload();
}

let recovering = false;

/** Allows one automatic reload a minute, so a page that keeps failing never reloads in a loop. */
function claimAttempt(): boolean {
  try {
    const last = Number(sessionStorage.getItem(ATTEMPT_KEY)) || 0;
    if (Date.now() - last < RETRY_GAP_MS) return false;
    sessionStorage.setItem(ATTEMPT_KEY, String(Date.now()));
  } catch {
    return false; // Without storage there is no way to stop a reload loop.
  }
  recovering = true;
  return true;
}

/** Starts one automatic recovery. Returns false when it was just tried, so the error can be shown. */
export function recoverFromStaleAssets(error?: unknown): boolean {
  if (recovering) return true;
  if (!claimAttempt()) return false;
  void refreshAssetsAndReload(error);
  return true;
}

/**
 * Reloads once when a page's file is still downloading after a long wait. Files that did arrive are
 * kept, so a slow connection does not start again from nothing. Returns false when it cannot help.
 */
export function reloadStuckPage(): boolean {
  if (recovering) return true;
  if (!navigator.onLine || !claimAttempt()) return false;
  window.location.reload();
  return true;
}
