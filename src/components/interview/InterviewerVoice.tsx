import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";

export type InterviewerMood = "speaking" | "listening" | "thinking" | "idle";

interface InterviewerVoiceProps {
  mood: InterviewerMood;
  /** The words spoken so far. Each new word sends a ripple through the ribbon. */
  words?: string;
  isCandidateSpeaking?: boolean;
  /** For small tiles: fewer threads and a smaller bubble. */
  compact?: boolean;
  className?: string;
}

const TAU = Math.PI * 2;
const STEPS = 110;
/** Height of the circle's centre, as a share of the stage. Leaves room for subtitles below. */
const CENTRE = 0.45;
/** Radius of the circle that holds the animation, as a share of the stage's shorter side. */
const RADIUS = 0.27;

// Thread colours from one edge of the ribbon to the other.
const STOPS = [
  [242, 200, 121],
  [214, 226, 178],
  [110, 214, 164],
  [38, 138, 96],
];

const threadColour = (p: number) => {
  const at = p * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(at));
  return STOPS[i].map((c, k) => Math.round(c + (STOPS[i + 1][k] - c) * (at - i))).join(",");
};

/**
 * The interviewer's side of the call: a small circle holding a ribbon of fine threads that ripples
 * with their voice, rests while they listen, and closes into a turning ring while they think.
 */
export const InterviewerVoice: React.FC<InterviewerVoiceProps> = ({ mood, words = "", isCandidateSpeaking = false, compact, className }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const centre = compact ? 0.5 : CENTRE;
  const live = useRef({ mood, isCandidateSpeaking, kick: 0 });

  useEffect(() => {
    live.current.mood = mood;
    live.current.isCandidateSpeaking = isCandidateSpeaking;
  }, [mood, isCandidateSpeaking]);

  useEffect(() => {
    if (words) live.current.kick = 1;
  }, [words]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const threads = compact ? 16 : 44;
    const colours = Array.from({ length: threads }, (_, i) => threadColour(i / (threads - 1)));
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = performance.now();
    let time = 0;
    let energy = 0.2;
    let ring = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const state = live.current;
      const speaking = state.mood === "speaking";
      const thinking = state.mood === "thinking";

      const goal = speaking ? 0.5 + state.kick * 0.5 : state.isCandidateSpeaking ? 0.3 : 0.16;
      energy += (goal - energy) * Math.min(1, dt * (goal > energy ? 9 : 3.5));
      state.kick *= Math.exp(-dt * 4.5);
      ring += ((thinking ? 1 : 0) - ring) * Math.min(1, dt * 3.2);
      // Reduced motion keeps the shapes but not the constant drift.
      if (!reduced.matches) time += dt * (0.55 + energy * 1.1);

      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = compact ? 0.9 : 1.15;

      const cx = width / 2;
      const cy = height * centre;
      const size = Math.min(width, height) * (compact ? 1.4 : 1);
      const bound = size * RADIUS;
      const swing = bound * 0.5 * energy;
      const spread = bound * (0.1 + energy * 0.22);
      const morph = ring * ring * (3 - 2 * ring);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, bound, 0, TAU);
      ctx.fillStyle = "rgba(5,18,13,0.42)";
      ctx.fill();
      ctx.clip();

      for (let i = 0; i < threads; i++) {
        const p = i / (threads - 1);
        const offset = p - 0.5;
        ctx.beginPath();
        for (let s = 0; s <= STEPS; s++) {
          const u = s / STEPS;
          // Ribbon: overlapping waves, held flat at both ends, with a twist that opens and closes it.
          const hold = Math.sin(Math.PI * u) ** 1.4;
          const wave =
            Math.sin(u * 7.2 - time * 2.1 + p * 1.3) * 0.62 +
            Math.sin(u * 12.5 + time * 1.5 + p * 2.4) * 0.26 +
            Math.sin(u * 3.1 - time * 0.8) * 0.3;
          const twist = Math.cos(u * 5.4 - time * 0.9);
          const lineX = cx + (u * 2 - 1) * bound;
          const lineY = cy + hold * (wave * swing + offset * twist * spread * 2.4) + offset * size * 0.012;

          let x = lineX;
          let y = lineY;
          if (morph > 0.001) {
            // Ring: the same threads, wound into a loop.
            const angle = u * TAU - Math.PI / 2 + time * 0.55;
            const weave = Math.sin(angle * 3 - time * 2.2 + p * 3.2);
            const radius = size * (0.2 + offset * 0.055 * Math.cos(angle * 2 + time) + weave * 0.013);
            x += (cx + Math.cos(angle) * radius - lineX) * morph;
            y += (cy + Math.sin(angle) * radius - lineY) * morph;
          }
          if (s) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        const edge = 1 - Math.abs(offset) * 1.1;
        ctx.strokeStyle = `rgba(${colours[i]},${(compact ? 0.45 : 0.32) + edge * 0.34})`;
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, bound, 0, TAU);
      ctx.lineWidth = compact ? 1 : 1.5;
      ctx.strokeStyle = "rgba(196,232,214,0.3)";
      ctx.stroke();
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [compact, centre]);

  return (
    <div
      className={cn("absolute inset-0 overflow-hidden", className)}
      style={{
        containerType: "size",
        background: "linear-gradient(165deg, #17392D 0%, #0F2A21 48%, #0A1E18 100%)",
      }}
    >
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />
      <AnimatePresence>
        {mood === "thinking" && (
          <motion.div
            role="status"
            initial={{ opacity: 0, scale: 0.6, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 320, damping: 22, delay: 0.15 }}
            className={cn(
              "absolute bg-[#F6F1E6] font-semibold text-[#17392D] shadow-[0_10px_30px_rgba(3,12,9,0.4)]",
              compact
                ? "left-[calc(50%+5cqmin)] origin-bottom-left rounded-xl px-2.5 py-1 text-[11px]"
                : "right-[calc(50%+11cqmin)] origin-bottom-right sm:left-[calc(50%+18cqmin)] sm:right-auto sm:origin-bottom-left rounded-2xl px-4 py-2.5 text-[15px] sm:px-5 sm:py-3 sm:text-lg"
            )}
            // Sits just off the circle's top right edge; top left on phones, where your own video is on the right.
            style={{ bottom: `calc(${(1 - centre) * 100}% + ${compact ? 27 : 23}cqmin)` }}
          >
            <span className="flex items-baseline gap-1.5">
              Thinking
              <span aria-hidden className="flex gap-[3px]">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className={cn("rounded-full bg-[#0F6B38]", compact ? "h-[3px] w-[3px]" : "h-[5px] w-[5px]")}
                    animate={{ y: [0, compact ? -2 : -5, 0] }}
                    transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.14, ease: "easeInOut" }}
                  />
                ))}
              </span>
            </span>
            {/* Trail of the thought bubble */}
            <span aria-hidden className={cn("absolute rounded-full bg-[#F6F1E6]", compact ? "-bottom-1.5 left-1 h-1.5 w-1.5" : "-bottom-3 right-2 h-3 w-3 sm:left-2 sm:right-auto")} />
            {!compact && <span aria-hidden className="absolute -bottom-[22px] -right-1.5 h-1.5 w-1.5 sm:-left-1.5 sm:right-auto rounded-full bg-[#F6F1E6]" />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
