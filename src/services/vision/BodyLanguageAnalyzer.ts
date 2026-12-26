import type { FinalVisionReport } from "../../types/vision";
import { lookDirection, usualPose, type GazeFrame } from "../proctoring/GazeMonitor.ts";

/** One analysed camera frame. Position is roughly in centimetres, from the face model. */
export interface BodyFrame extends GazeFrame {
  /** Head position in front of the camera: x to the side, y up, distance away. */
  x: number;
  y: number;
  distance: number;
  /** Head tilt towards a shoulder, in degrees. */
  roll: number;
  /** Looking down at the keyboard is normal while writing code. */
  isCoding: boolean;
  lighting: "optimal" | "backlit" | "underexposed";
}

interface Span { start: number; seconds: number }

// Below this there is not enough to judge, so no score is given.
const MIN_SECONDS = 30;
// A gap longer than this means the camera or page was paused; that time was not measured.
const MAX_FRAME_SECONDS = 0.6;
const POSTURE_BASELINE_SECONDS = 60;
const SANK_CM = 5;
const TILT_DEGREES = 15;
const POSTURE_MIN_SECONDS = 5;
// Nodding and talking move the head by about 1 cm; rocking or swivelling moves it much more.
const SWING_CM = 3;
// Changing position once is normal. Three swings back and forth this close together are not.
const RESTLESS_SWINGS = 3;
const RESTLESS_SECONDS = 6;
const LOOK_AWAY_MIN_SECONDS = 1.5;

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
/** 100 at `best` or better, 0 at `worst`, a straight line between. */
const scale = (value: number, worst: number, best: number) => clamp(((value - worst) / (best - worst)) * 100);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** The times at which a value turned around after moving at least `size`. */
function findSwings(points: { at: number; value: number }[], size: number): number[] {
  const swings: number[] = [];
  let low = points[0].value, high = low, direction = 0;
  for (const { at, value } of points) {
    low = Math.min(low, value);
    high = Math.max(high, value);
    if (direction >= 0 && high - value >= size) { swings.push(at); direction = -1; low = value; }
    else if (direction <= 0 && value - low >= size) { swings.push(at); direction = 1; high = value; }
  }
  return swings;
}

/** Joins frames where `matches` is true into spans, ignoring breaks shorter than `gap` seconds. */
function findSpans(frames: { at: number; seconds: number; matches: boolean }[], minimum: number, gap = 0.6): Span[] {
  const spans: { start: number; end: number }[] = [];
  for (const f of frames) {
    if (!f.matches) continue;
    const last = spans[spans.length - 1];
    if (last && f.at - last.end <= gap) last.end = Math.max(last.end, f.at + f.seconds);
    else spans.push({ start: f.at, end: f.at + f.seconds });
  }
  return spans.map((s) => ({ start: s.start, seconds: s.end - s.start })).filter((s) => s.seconds >= minimum);
}

/**
 * Turns the camera frames of a whole interview into a body language report.
 * Everything is compared with how this student normally sits and looks, and is worked out
 * at the end, so one bad moment or an unusual camera position does not skew the result.
 */
export class BodyLanguageAnalyzer {
  private frames: BodyFrame[] = [];

  addFrame(frame: BodyFrame): void {
    this.frames.push(frame);
  }

  /** Null when the student was not visible for long enough to say anything fair. */
  getReport(): FinalVisionReport | null {
    if (this.frames.length < 2) return null;
    const first = this.frames[0].time;
    const timed = this.frames.map((f, i) => {
      const next = this.frames[i + 1];
      const step = next ? (next.time - f.time) / 1000 : 0;
      return { ...f, at: (f.time - first) / 1000, seconds: step > 0 && step <= MAX_FRAME_SECONDS ? step : 0 };
    });
    const total = (list: { seconds: number }[]) => list.reduce((sum, f) => sum + f.seconds, 0);
    const watched = total(timed);
    const face = timed.filter((f) => f.faceVisible);
    const measured = total(face);
    if (measured < MIN_SECONDS) return null;

    // ── Eye contact: share of time facing the screen, blinks left out ──
    const open = face.filter((f) => !f.blinking);
    if (open.length === 0) return null;
    const pose = usualPose(open);
    const looks = open.map((f) => ({ ...f, direction: lookDirection(f, pose, f.isCoding) }));
    const eyeContact = clamp((total(looks.filter((f) => f.direction === null)) / Math.max(0.001, total(looks))) * 100);
    const lookAways = findSpans(looks.map((f) => ({ ...f, matches: f.direction !== null })), LOOK_AWAY_MIN_SECONDS);
    const sides = { LOOK_LEFT: 0, LOOK_RIGHT: 0, LOOK_UP: 0, LOOK_DOWN: 0 };
    for (const f of looks) if (f.direction) sides[f.direction] += f.seconds;
    const mostly = (Object.keys(sides) as (keyof typeof sides)[]).sort((a, b) => sides[b] - sides[a])[0];

    // ── Posture: sinking or leaning over, compared with how they sat at the start ──
    const settled: BodyFrame[] = [];
    let settledSeconds = 0;
    for (const f of face) {
      if (settledSeconds >= POSTURE_BASELINE_SECONDS) break;
      settled.push(f);
      settledSeconds += f.seconds;
    }
    const usualY = median(settled.map((f) => f.y));
    const usualRoll = median(settled.map((f) => f.roll));
    const sank = findSpans(face.map((f) => ({ ...f, matches: usualY - f.y > SANK_CM })), POSTURE_MIN_SECONDS);
    const tilted = findSpans(face.map((f) => ({ ...f, matches: Math.abs(f.roll - usualRoll) > TILT_DEGREES })), POSTURE_MIN_SECONDS);
    const sankSeconds = total(sank);
    const badPosture = Math.min(measured, sankSeconds + total(tilted));

    // ── Steadiness: moving back and forth again and again ──
    const swings = [...findSwings(face.map((f) => ({ at: f.at, value: f.x })), SWING_CM), ...findSwings(face.map((f) => ({ at: f.at, value: f.y })), SWING_CM)]
      .sort((a, b) => a - b);
    const restless = findSpans(swings.flatMap((at, i) => {
      const end = swings[i + RESTLESS_SWINGS - 1];
      return end !== undefined && end - at <= RESTLESS_SECONDS ? [{ at, seconds: end - at, matches: true }] : [];
    }), 0, 3);
    const restlessShare = total(restless) / measured;

    // Looking away for part of the time is normal while thinking, so 90% already earns full marks.
    const eyeContactScore = scale(eyeContact, 40, 90);
    const postureScore = scale(badPosture / measured, 0.5, 0.05);
    const steadinessScore = scale(restlessShare, 0.5, 0.05);
    const overall = clamp(eyeContactScore * 0.5 + postureScore * 0.25 + steadinessScore * 0.25);

    const share = (status: BodyFrame["lighting"]) => total(face.filter((f) => f.lighting === status)) / measured;
    const lighting = share("backlit") > 0.3 ? "backlit" : share("underexposed") > 0.3 ? "underexposed" : "optimal";
    const usualDistance = median(face.map((f) => f.distance));
    const framing = usualDistance > 110 ? "too_far" : usualDistance < 25 ? "too_close" : "optimal";
    const inFrame = clamp((measured / watched) * 100);

    const strengths: string[] = [];
    const improvements: string[] = [];
    const longest = [...lookAways].sort((a, b) => b.seconds - a.seconds)[0];
    const DIRECTION = { LOOK_LEFT: "to your left", LOOK_RIGHT: "to your right", LOOK_UP: "up", LOOK_DOWN: "down" };
    const times = (n: number) => (n === 1 ? "once" : `${n} times`);

    if (eyeContactScore >= 80) strengths.push(`You faced the screen ${eyeContact}% of the time.`);
    else improvements.push(`You faced the screen ${eyeContact}% of the time and mostly looked ${DIRECTION[mostly]} when you looked away. Keep the interview window near your camera and return to it after each thought.`);
    if (longest && longest.seconds >= 4) improvements.push(`Your longest look away was ${Math.round(longest.seconds)} seconds, at ${clock(longest.start)}. If you need time to think, say so and keep facing the screen.`);

    if (sank.length > 0) improvements.push(`You sank lower in your seat ${times(sank.length)}, first at ${clock(sank[0].start)}. Sit back against the chair and keep your head at the height you started.`);
    if (tilted.length > 0) improvements.push(`You held your head tilted to one side ${times(tilted.length)}, first at ${clock(tilted[0].start)}. Rest both feet on the floor to sit evenly.`);
    if (sank.length === 0 && tilted.length === 0) strengths.push("You kept the same upright position from start to finish.");

    if (restless.length > 0) improvements.push(`You moved around a lot ${times(restless.length)}, first at ${clock(restless[0].start)}. Use a chair that does not swivel and rest your hands on the table.`);
    else strengths.push("You sat still without rocking or shifting around.");

    if (inFrame < 90) improvements.push(`Your face was in view ${inFrame}% of the time. Place the camera so that your whole face stays in the picture.`);
    if (lighting === "backlit") improvements.push("The light behind you was brighter than the light on your face. Face a window or lamp next time.");
    if (lighting === "underexposed") improvements.push("Your video was dark. Put a lamp in front of you next time.");
    if (framing === "too_far") improvements.push("You sat far from the camera. Move closer so that your head and shoulders fill the picture.");
    if (framing === "too_close") improvements.push("You sat very close to the camera. Move back a little.");

    return {
      version: 2,
      overallNonVerbalScore: overall,
      measuredSeconds: Math.round(measured),
      inFramePercentage: inFrame,
      eyeContactPercentage: eyeContact,
      eyeContactScore,
      lookAwayCount: lookAways.length,
      longestLookAwaySeconds: Math.round(longest?.seconds ?? 0),
      postureScore,
      slouchDurationSeconds: Math.round(sankSeconds),
      headTiltSeconds: Math.round(total(tilted)),
      steadinessScore,
      fidgetEventsCount: restless.length,
      lightingQuality: lighting,
      framingQuality: framing,
      strengths,
      areasOfImprovement: improvements,
      flags: [],
    };
  }
}
