import { useCallback, useEffect, useRef, useState } from "react";
import { GazeMonitor, type GazeFrame, type GazeObservation } from "@/services/proctoring/GazeMonitor";
import { MAX_WARNINGS, type ObservationType, type ProctoringEvent, type ProctoringReport, type WarningType } from "@/types/proctoring";
import { AUTHORIZED_EMAILS, isLocalhost } from "@/utils/devTools";

interface Options {
  driveId: string;
  studentEmail: string;
  /** True only while the interview is running. */
  isActive: boolean;
  isCameraWorking: boolean;
  isCoding: boolean;
  /** Called once, when the third warning ends the interview. */
  onEnded: () => void;
}

interface SavedRecord {
  warnings: number;
  ended: boolean;
  events: ProctoringEvent[];
}

// One action can fire several browser events (a tab switch also leaves full screen).
const SAME_ACTION_MS = 2500;
// System pop-ups, and permission prompts at the start, can take focus without the student leaving.
const FOCUS_GRACE_MS = 1500;
const START_GRACE_MS = 5000;
const CAMERA_GRACE_MS = 3000;
// The gaze warning stays this long after the student looks back, so they can read it.
const GAZE_WARNING_LINGERS_MS = 5000;
const MAX_EVENTS = 300;

const emptyRecord = (): SavedRecord => ({ warnings: 0, ended: false, events: [] });
const canUseFullscreen = () => typeof document !== "undefined" && Boolean(document.fullscreenEnabled);

export const enterFullscreen = async (): Promise<void> => {
  if (!canUseFullscreen() || document.fullscreenElement) return;
  await document.documentElement.requestFullscreen().catch(() => { });
};

export function useCollegeProctoring({ driveId, studentEmail, isActive, isCameraWorking, isCoding, onEnded }: Options) {
  // Kept in the browser so that reloading the page does not wipe the warnings.
  const storageKey = driveId && studentEmail ? `voke_proctoring_${driveId}_${studentEmail}` : "";
  const record = useRef<SavedRecord>(emptyRecord());
  const [warnings, setWarnings] = useState(0);
  const [hasEnded, setHasEnded] = useState(false);
  const [openWarning, setOpenWarning] = useState<WarningType | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== "undefined" && Boolean(document.fullscreenElement));

  // The team can switch proctoring off while testing. For anyone else the setting is ignored.
  const isTester = isLocalhost || AUTHORIZED_EMAILS.includes(studentEmail);
  const readDisabled = useCallback(
    () => isTester && localStorage.getItem("voke_dev_proctoring_disabled") === "true",
    [isTester]
  );
  const [isDisabled, setIsDisabled] = useState(readDisabled);
  useEffect(() => {
    const sync = () => setIsDisabled(readDisabled());
    sync();
    window.addEventListener("voke-dev-proctoring-change", sync);
    return () => window.removeEventListener("voke-dev-proctoring-change", sync);
  }, [readDisabled]);

  const isWatching = isActive && !isDisabled && !hasEnded;
  const watchingRef = useRef(false);
  watchingRef.current = isWatching;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const startedAt = useRef<number | null>(null);
  const lastWarningAt = useRef(0);

  useEffect(() => {
    if (!storageKey) return;
    let saved = emptyRecord();
    try {
      saved = { ...saved, ...JSON.parse(localStorage.getItem(storageKey) || "{}") };
    } catch { /* unreadable or blocked storage: start clean */ }
    // Those times belong to a recording that was lost with the reload.
    saved.events = saved.events.map(({ offsetSeconds: _lost, ...event }) => event);
    record.current = saved;
    setWarnings(saved.warnings);
    setHasEnded(saved.ended);
  }, [storageKey]);

  const save = useCallback(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(record.current));
    } catch { /* storage blocked: still tracked for this visit */ }
  }, [storageKey]);

  const addEvent = useCallback((type: ProctoringEvent["type"], at: number, extra: Partial<ProctoringEvent> = {}) => {
    const event: ProctoringEvent = { type, at: new Date(at).toISOString(), ...extra };
    if (startedAt.current !== null) event.offsetSeconds = Math.max(0, Math.round((at - startedAt.current) / 1000));
    // Warnings are always kept; they are what the reviewer needs most.
    if (event.warning || record.current.events.length < MAX_EVENTS) record.current.events.push(event);
    save();
    return event;
  }, [save]);

  const warn = useCallback((type: WarningType): ProctoringEvent | null => {
    const now = Date.now();
    if (!watchingRef.current || record.current.ended || now - lastWarningAt.current < SAME_ACTION_MS) return null;
    lastWarningAt.current = now;
    record.current.warnings += 1;
    record.current.ended = record.current.warnings >= MAX_WARNINGS;
    const event = addEvent(type, now, { warning: record.current.warnings });
    setWarnings(record.current.warnings);
    setOpenWarning(type);
    if (record.current.ended) {
      setHasEnded(true);
      onEndedRef.current();
    }
    return event;
  }, [addEvent]);

  // ── Leaving the interview: tabs, windows, full screen, screenshots ─────────
  useEffect(() => {
    if (!isWatching) return;
    if (startedAt.current === null) startedAt.current = Date.now();

    let away: { since: number; event: ProctoringEvent | null } | null = null;
    let returnedAt = 0;
    const armedAt = Date.now() + START_GRACE_MS;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    // Browsers cannot see a screenshot being taken, only some of the keys. On a Mac (Cmd+Shift+3/4/5)
    // and on Windows (Win+Shift+S) the system keeps the last key to itself, so those two keys being
    // pressed and released with nothing else in between is the sign.
    let screenshotKeysHeld = false;

    const leave = (type: "TAB_SWITCH" | "WINDOW_SWITCH", since = Date.now()) => {
      if (away) return;
      away = { since, event: warn(type) };
    };
    const comeBack = () => {
      clearTimeout(focusTimer);
      if (!away || document.hidden || !document.hasFocus()) return;
      returnedAt = Date.now();
      if (away.event) {
        away.event.durationSeconds = Math.round((returnedAt - away.since) / 1000);
        save();
      }
      away = null;
    };
    const onVisibility = () => (document.hidden ? leave("TAB_SWITCH") : comeBack());
    const onBlur = () => {
      // The Windows snipping tool covers the page before the keys are released.
      // On a Mac the same keys followed by Tab only switch apps, which is handled below.
      if (screenshotKeysHeld && !/Mac/i.test(navigator.userAgent)) warn("SCREENSHOT");
      screenshotKeysHeld = false;
      clearTimeout(focusTimer);
      const since = Date.now();
      if (since < armedAt) return;
      focusTimer = setTimeout(() => {
        if (!document.hasFocus()) leave("WINDOW_SWITCH", since);
      }, FOCUS_GRACE_MS);
    };
    const onFullscreen = () => {
      const now = Boolean(document.fullscreenElement);
      setIsFullscreen(now);
      // Leaving the tab also ends full screen, sometimes only once the student is back. That is one action.
      if (!now && !away && !document.hidden && Date.now() - returnedAt > 2000) warn("FULLSCREEN_EXIT");
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const command = e.ctrlKey || e.metaKey;
      if (key === "printscreen") {
        warn("SCREENSHOT");
      } else if (e.metaKey && e.shiftKey && (key === "meta" || key === "shift")) {
        screenshotKeysHeld = true;
      } else {
        screenshotKeysHeld = false;
        const isDigit = ["Digit3", "Digit4", "Digit5", "Digit6"].includes(e.code);
        if (e.metaKey && e.shiftKey && (isDigit || key === "s")) {
          e.preventDefault();
          warn("SCREENSHOT");
        } else if (
          key === "f12" ||
          (e.ctrlKey && e.shiftKey && ["i", "j", "c"].includes(key)) ||
          (e.metaKey && e.altKey && ["KeyI", "KeyJ", "KeyC", "KeyU"].includes(e.code)) ||
          (e.ctrlKey && key === "u")
        ) {
          e.preventDefault();
          warn("DEVTOOLS");
        } else if (command && (key === "p" || key === "s")) {
          e.preventDefault();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "printscreen") warn("SCREENSHOT");
      if (screenshotKeysHeld && (key === "meta" || key === "shift")) {
        screenshotKeysHeld = false;
        warn("SCREENSHOT");
      }
    };

    // Copying the questions out is blocked, but typing and pasting in the answer box and editor still work.
    const onClipboard = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, .monaco-editor")) return;
      e.preventDefault();
    };
    const onContextMenu = (e: Event) => e.preventDefault();

    setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", comeBack);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("copy", onClipboard, true);
    document.addEventListener("cut", onClipboard, true);
    document.addEventListener("paste", onClipboard, true);
    document.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", comeBack);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("copy", onClipboard, true);
      document.removeEventListener("cut", onClipboard, true);
      document.removeEventListener("paste", onClipboard, true);
      document.removeEventListener("contextmenu", onContextMenu, true);
    };
  }, [isWatching, warn, save]);

  // ── Eyes, head and camera: recorded for review, never a warning ────────────
  const [gazeWarning, setGazeWarning] = useState<GazeObservation | null>(null);
  const gazeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(gazeTimer.current), []);
  const observe = useRef<(type: ObservationType, startedAt: number, durationMs: number) => void>(() => { });
  observe.current = (type, start, durationMs) => {
    addEvent(type, start, { durationSeconds: Math.max(1, Math.round(durationMs / 1000)) });
  };
  const gaze = useRef<GazeMonitor>();
  if (!gaze.current) {
    gaze.current = new GazeMonitor(
      (type) => {
        clearTimeout(gazeTimer.current);
        setGazeWarning(type);
      },
      (episode) => {
        observe.current(episode.type, episode.startedAt, episode.durationMs);
        clearTimeout(gazeTimer.current);
        gazeTimer.current = setTimeout(() => setGazeWarning(null), GAZE_WARNING_LINGERS_MS);
      }
    );
  }
  gaze.current.allowLookingDown = isCoding;

  const addFrame = useCallback((frame: GazeFrame) => {
    if (watchingRef.current) gaze.current?.addFrame(frame);
  }, []);

  const cameraOffSince = useRef<number | null>(null);
  const closeCameraGap = useCallback(() => {
    const since = cameraOffSince.current;
    cameraOffSince.current = null;
    if (since !== null && Date.now() - since >= CAMERA_GRACE_MS) observe.current("CAMERA_OFF", since, Date.now() - since);
  }, []);
  useEffect(() => {
    if (!isWatching || isCameraWorking) return;
    cameraOffSince.current = Date.now();
    return closeCameraGap;
  }, [isWatching, isCameraWorking, closeCameraGap]);

  /** Everything recorded so far. Call it when the interview ends. */
  const getReport = useCallback((): ProctoringReport => {
    gaze.current?.finish();
    closeCameraGap();
    const { warnings: count, ended, events } = record.current;
    return {
      warnings: count,
      endedByWarnings: ended,
      review: ended ? "pending" : "none",
      eyeTrackingWorked: (gaze.current?.faceFrames || 0) > 0,
      events: [...events].sort((a, b) => a.at.localeCompare(b.at)),
    };
  }, [closeCameraGap]);

  /** Forgets the saved copy once the result is stored. */
  const clearSaved = useCallback(() => {
    try {
      if (storageKey) localStorage.removeItem(storageKey);
    } catch { /* nothing to clear */ }
  }, [storageKey]);

  const returnToInterview = useCallback(async () => {
    await enterFullscreen();
    setIsFullscreen(Boolean(document.fullscreenElement));
    setOpenWarning(null);
  }, []);

  return {
    isDisabled,
    warnings,
    hasEnded,
    openWarning: isWatching ? openWarning : null,
    needsFullscreen: isWatching && canUseFullscreen() && !isFullscreen,
    gazeWarning: isWatching ? gazeWarning : null,
    needsCamera: isWatching && !isCameraWorking,
    returnToInterview,
    addFrame,
    getReport,
    clearSaved,
  };
}
