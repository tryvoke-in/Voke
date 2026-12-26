import type { ObservationType } from "../../types/proctoring";

/** One analysed camera frame. Angles are in degrees, from the student's own point of view. */
export interface GazeFrame {
  time: number;
  faceVisible: boolean;
  /** Head turn: positive is the student's left. */
  yaw: number;
  /** Head tilt: positive is up. */
  pitch: number;
  /** Eye direction inside the head, -1 to 1: positive is the student's left. */
  eyeX: number;
  /** Eye direction inside the head, -1 to 1: positive is up. */
  eyeY: number;
  blinking: boolean;
}

export type GazeObservation = Exclude<ObservationType, "CAMERA_OFF">;

export interface GazeEpisode {
  type: GazeObservation;
  startedAt: number;
  durationMs: number;
}

// Eyes turned as far as they go add about this many degrees to where the head points.
const EYE_RANGE_X = 35;
const EYE_RANGE_Y = 25;
// Measured degrees. The model reads turns a little low: a real 28 degree turn measures about 22.
const SIDE_LIMIT = 22;
const UP_LIMIT = 20;
const DOWN_LIMIT = 22;
// A glance is normal, so only looking away for this long counts. People look up or down to think.
const MIN_MS: Record<GazeObservation, number> = {
  LOOK_LEFT: 1500,
  LOOK_RIGHT: 1500,
  LOOK_UP: 4000,
  LOOK_DOWN: 4000,
  FACE_NOT_VISIBLE: 3000,
};
const GAP_MS = 600;
const PAUSE_MS = 2000;
const CALIBRATION_FRAMES = 20;
// The camera may sit to one side of the screen, but not so far that a second screen looks normal.
const MAX_BASELINE = { yaw: 12, pitch: 20, eyeX: 0.3, eyeY: 0.3 };
type Pose = typeof MAX_BASELINE;
const AXES = ["yaw", "pitch", "eyeX", "eyeY"] as const;

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * Head and eyes add up when they point the same way. When they disagree the stronger one counts:
 * the model reports turned heads as having eyes that look back, which would hide a real turn.
 */
const combine = (head: number, eyes: number) =>
  head * eyes >= 0 ? head + eyes : Math.abs(head) > Math.abs(eyes) ? head : eyes;

/** Where this student normally points their head and eyes, limited so that a second screen is never "normal". */
export function usualPose(frames: Pose[]): Pose {
  const usual = { ...MAX_BASELINE };
  for (const axis of AXES) {
    const limit = MAX_BASELINE[axis];
    usual[axis] = Math.max(-limit, Math.min(limit, median(frames.map((f) => f[axis]))));
  }
  return usual;
}

/** Null when facing the screen. */
export function lookDirection(frame: Pose, usual: Pose, allowLookingDown = false) {
  const dx = combine(frame.yaw - usual.yaw, (frame.eyeX - usual.eyeX) * EYE_RANGE_X);
  const dy = combine(frame.pitch - usual.pitch, (frame.eyeY - usual.eyeY) * EYE_RANGE_Y);
  if (Math.abs(dx) > SIDE_LIMIT) return dx > 0 ? "LOOK_LEFT" as const : "LOOK_RIGHT" as const;
  if (dy > UP_LIMIT) return "LOOK_UP" as const;
  if (dy < -DOWN_LIMIT && !allowLookingDown) return "LOOK_DOWN" as const;
  return null;
}

/** Turns camera frames into "looked away" episodes, using the head and the eyes together. */
export class GazeMonitor {
  /** Set while coding, when looking down at the keyboard is normal. */
  allowLookingDown = false;
  /** Frames in which a face was found and measured. */
  faceFrames = 0;

  private calibration: Pose[] = [];
  private baseline: Pose | null = null;
  private current: { type: GazeObservation; startedAt: number; lastSeenAt: number; reported: boolean } | null = null;
  private lastFrameAt = 0;

  private readonly onStart: (type: GazeObservation) => void;
  private readonly onEnd: (episode: GazeEpisode) => void;

  constructor(onStart: (type: GazeObservation) => void, onEnd: (episode: GazeEpisode) => void) {
    this.onStart = onStart;
    this.onEnd = onEnd;
  }

  addFrame(frame: GazeFrame): void {
    // Frames stop while the page is hidden; that time was not watched, so it is not counted.
    if (this.lastFrameAt && frame.time - this.lastFrameAt > PAUSE_MS) this.finish();
    this.lastFrameAt = frame.time;
    if (frame.faceVisible) this.faceFrames++;

    // Eyelids hide the eyes during a blink, so that frame says nothing about direction.
    if (frame.faceVisible && frame.blinking) {
      if (this.current && this.current.type !== "FACE_NOT_VISIBLE") this.current.lastSeenAt = frame.time;
      return;
    }

    const type = this.classify(frame);
    if (this.current && type !== this.current.type) {
      if (type === null && frame.time - this.current.lastSeenAt < GAP_MS) return;
      this.finish();
    }
    if (type === null) return;
    if (!this.current) this.current = { type, startedAt: frame.time, lastSeenAt: frame.time, reported: false };
    this.current.lastSeenAt = frame.time;
    if (!this.current.reported && frame.time - this.current.startedAt >= MIN_MS[type]) {
      this.current.reported = true;
      this.onStart(type);
    }
  }

  /** Closes an episode that is still going on, for example when the interview ends. */
  finish(): void {
    const episode = this.current;
    this.current = null;
    if (episode?.reported) {
      this.onEnd({ type: episode.type, startedAt: episode.startedAt, durationMs: episode.lastSeenAt - episode.startedAt });
    }
  }

  private classify(frame: GazeFrame): GazeObservation | null {
    if (!frame.faceVisible) return "FACE_NOT_VISIBLE";
    if (!this.baseline) {
      this.calibration.push(frame);
      if (this.calibration.length < CALIBRATION_FRAMES) return null;
      this.baseline = usualPose(this.calibration);
    }
    return lookDirection(frame, this.baseline, this.allowLookingDown);
  }
}
