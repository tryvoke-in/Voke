/** Proctoring for interviews scheduled by a college. */

export const MAX_WARNINGS = 3;

/** Each of these gives the student a warning. The third one ends the interview. */
export type WarningType = "TAB_SWITCH" | "WINDOW_SWITCH" | "FULLSCREEN_EXIT" | "SCREENSHOT" | "DEVTOOLS";

/** These are only recorded for the reviewer. They never end an interview. */
export type ObservationType =
  | "LOOK_LEFT" | "LOOK_RIGHT" | "LOOK_UP" | "LOOK_DOWN" | "FACE_NOT_VISIBLE" | "CAMERA_OFF";

export interface ProctoringEvent {
  type: WarningType | ObservationType;
  at: string;
  /** Seconds since the interview (and its recording) started. Missing if the page was reloaded afterwards. */
  offsetSeconds?: number;
  durationSeconds?: number;
  /** Which warning this was: 1, 2 or 3. */
  warning?: number;
}

export type ProctoringReview = "none" | "pending" | "cleared" | "disqualified";

export interface ProctoringReport {
  warnings: number;
  /** True when the third warning ended the interview. */
  endedByWarnings: boolean;
  review: ProctoringReview;
  reviewedAt?: string;
  /** False when the camera or the eye-tracking model never worked, so "no events" proves nothing. */
  eyeTrackingWorked: boolean;
  events: ProctoringEvent[];
}

export const EVENT_LABELS: Record<ProctoringEvent["type"], string> = {
  TAB_SWITCH: "Switched tab or minimised the window",
  WINDOW_SWITCH: "Switched to another window or app",
  FULLSCREEN_EXIT: "Left full screen",
  SCREENSHOT: "Pressed the screenshot keys",
  DEVTOOLS: "Tried to open developer tools",
  LOOK_LEFT: "Looked away to the left",
  LOOK_RIGHT: "Looked away to the right",
  LOOK_UP: "Looked up, away from the screen",
  LOOK_DOWN: "Looked down, away from the screen",
  FACE_NOT_VISIBLE: "Face not visible",
  CAMERA_OFF: "Camera off",
};
