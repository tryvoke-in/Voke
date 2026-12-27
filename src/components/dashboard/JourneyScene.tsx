import React from "react";
import { motion, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

/**
 * The landscape behind the career path: sky, three mountain ranges and a treeline.
 * Everything is drawn once from fixed points, so it looks the same on every visit.
 */

type Point = [number, number];

const W = 1200;
const H = 360;

// Peaks and valleys alternate, starting and ending on a valley.
const FAR: Point[] = [
  [-40, 250], [70, 172], [150, 222], [250, 138], [345, 205], [430, 160], [520, 214],
  [640, 104], [735, 178], [815, 128], [890, 172], [1010, 48], [1120, 150], [1190, 108], [1260, 190],
];
const MID: Point[] = [
  [-40, 290], [30, 232], [120, 276], [205, 208], [310, 270], [400, 222], [480, 262],
  [585, 178], [690, 244], [770, 196], [850, 236], [940, 150], [1050, 220], [1130, 168], [1260, 240],
];

const polygon = (points: Point[]) =>
  `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} L${W + 60} ${H} L-60 ${H} Z`;

/** The side of each peak that faces away from the light. */
const shadedFaces = (points: Point[]) =>
  points
    .map(([x, y], i) => {
      if (i % 2 === 0) return "";
      const [vx, vy] = points[i + 1];
      const drop = vy - y;
      return `M${x} ${y} L${vx} ${vy} L${vx - 6} ${H} L${x - 14} ${H} L${x + 10} ${y + drop * 1.15} L${x - 12} ${y + drop * 0.72} L${x + 7} ${y + drop * 0.36} Z`;
    })
    .join(" ");

const snowCaps = (points: Point[]) =>
  points
    .map(([x, y], i) => {
      if (i % 2 === 0 || y > 140) return "";
      const [lx, ly] = points[i - 1];
      const [rx, ry] = points[i + 1];
      const left: Point = [x + (lx - x) * 0.28, y + (ly - y) * 0.28];
      const right: Point = [x + (rx - x) * 0.3, y + (ry - y) * 0.3];
      const w = right[0] - left[0];
      return `M${x} ${y} L${right[0]} ${right[1]} L${left[0] + w * 0.74} ${right[1] - 7} L${left[0] + w * 0.56} ${right[1] + 5} L${left[0] + w * 0.38} ${left[1] - 8} L${left[0] + w * 0.2} ${left[1] + 3} Z`;
    })
    .join(" ");

const treeline = (() => {
  let d = `M-60 ${H}`;
  for (let i = 0; i <= 108; i++) {
    const x = -50 + i * 12;
    const base = 296 - x * 0.092 + Math.sin(x / 95) * 13 + Math.sin(x / 41) * 5;
    const height = 13 + ((i * 7) % 11);
    d += ` L${x} ${base.toFixed(1)} L${x + 6} ${(base - height).toFixed(1)} L${x + 12} ${base.toFixed(1)}`;
  }
  return `${d} L${W + 60} ${H} Z`;
})();

const STARS: [number, number, number][] = [
  [4, 14, 1], [9, 32, 1.4], [15, 10, 1], [20, 24, 1], [26, 8, 1.6], [31, 30, 1], [37, 14, 1],
  [42, 26, 1.4], [47, 7, 1], [55, 17, 1], [60, 6, 1.5], [66, 20, 1], [71, 9, 1], [77, 22, 1.4],
  [91, 7, 1], [95, 19, 1.5],
];

const Range: React.FC<{
  drift: MotionValue<number>;
  depth: number;
  delay: number;
  show: boolean;
  children: React.ReactNode;
}> = ({ drift, depth, delay, show, children }) => {
  const reduceMotion = useReducedMotion();
  const x = useTransform(drift, (v) => v * depth);
  return (
    <motion.div className="absolute inset-y-0 -left-[3%] w-[106%]" style={{ x }}>
      <motion.svg
        className="h-full w-full"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMaxYMax slice"
        initial={reduceMotion ? false : { y: 46, opacity: 0 }}
        animate={show ? { y: 0, opacity: 1 } : undefined}
        transition={{ duration: 1.1, delay, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.svg>
    </motion.div>
  );
};

export const JourneyScene: React.FC<{ pointer: MotionValue<number>; show: boolean }> = ({ pointer, show }) => {
  const drift = useSpring(pointer, { stiffness: 50, damping: 18 });

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-b from-[#A9D3D6] via-[#D6E6D8] to-[#F7E6C4] dark:from-[#0A1220] dark:via-[#12283A] dark:to-[#2B5157]"
    >
      {/* Stars by night, clouds by day */}
      <div className="absolute inset-0 hidden dark:block">
        {STARS.map(([x, y, size], i) => (
          <span
            key={i}
            className={i % 3 === 0 ? "absolute rounded-full bg-white motion-safe:animate-star" : "absolute rounded-full bg-white/60"}
            style={{ left: `${x}%`, top: `${y}%`, width: size * 1.6, height: size * 1.6, animationDelay: `${i * 0.45}s` }}
          />
        ))}
      </div>
      <svg className="absolute overflow-visible left-[8%] top-[10%] w-28 text-white/70 motion-safe:animate-cloud dark:hidden" viewBox="0 0 120 36" fill="currentColor">
        <path d="M14 34a12 12 0 0 1 2-23.8A20 20 0 0 1 54 8a15 15 0 0 1 26 6 10.5 10.5 0 0 1 24 20Z" />
      </svg>
      <svg className="absolute overflow-visible left-[44%] top-[6%] w-20 text-white/60 motion-safe:animate-cloud dark:hidden" style={{ animationDelay: "-14s" }} viewBox="0 0 120 36" fill="currentColor">
        <path d="M14 34a12 12 0 0 1 2-23.8A20 20 0 0 1 54 8a15 15 0 0 1 26 6 10.5 10.5 0 0 1 24 20Z" />
      </svg>

      {/* Sun or moon, behind the highest peak */}
      <div className="absolute right-[19%] top-[7%] h-14 w-14 rounded-full bg-[#FFF6DC] shadow-[0_0_70px_30px_rgba(255,236,186,0.75)] dark:h-11 dark:w-11 dark:bg-[#E9F1EC] dark:shadow-[0_0_70px_24px_rgba(190,225,220,0.22)]" />

      <Range drift={drift} depth={6} delay={0} show={show}>
        <path d={polygon(FAR)} className="fill-[#9CC3BE] dark:fill-[#28495A]" />
        <path d={shadedFaces(FAR)} className="fill-[#7FAEA9] dark:fill-[#1F3C4D]" />
        <path d={snowCaps(FAR)} className="fill-white/90 dark:fill-[#C6DAE0]/80" />
      </Range>
      <Range drift={drift} depth={12} delay={0.12} show={show}>
        <path d={polygon(MID)} className="fill-[#6A9F92] dark:fill-[#1B3D45]" />
        <path d={shadedFaces(MID)} className="fill-[#528A7C] dark:fill-[#153239]" />
      </Range>
      {/* Haze between the ranges */}
      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#EAF1DF]/80 to-transparent dark:from-[#3A6A6C]/45" />
      <Range drift={drift} depth={20} delay={0.24} show={show}>
        <path d={treeline} className="fill-[#2F6E57] dark:fill-[#12352F]" />
      </Range>
    </div>
  );
};

/** A small pine, drawn from its base. */
export const Pine: React.FC<{ size: number; className?: string }> = ({ size, className }) => (
  <svg width={size * 0.6} height={size} viewBox="0 0 24 40" className={className}>
    <path d="M12 0 L18 12 H15 L21 23 H17 L24 35 H13.5 V40 H10.5 V35 H0 L7 23 H3 L9 12 H6 Z" fill="currentColor" />
  </svg>
);
