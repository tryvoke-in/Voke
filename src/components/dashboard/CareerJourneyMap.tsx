import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  Building2,
  Check,
  Code2,
  Layers,
  MessagesSquare,
  Mic,
  ShieldCheck,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { JourneyScene, Pine } from "./JourneyScene";

interface CareerJourneyMapProps {
  profile: any;
  allSessions?: any[];
}

interface Stage {
  id: string;
  title: string;
  icon: LucideIcon;
  description: string;
  topics: string[];
  ctaText: string;
  ctaPath: string;
  /** Only stages the platform can measure have progress. */
  progress?: { done: number; goal: number; unit: string };
}

const EASE = [0.22, 1, 0.36, 1] as const;

// Height of the trail at each stage, as a percentage from the top of the scene.
const HEIGHTS = [71, 64, 60, 51, 47, 38, 32];
const STAGE_COUNT = HEIGHTS.length;
const stageX = (index: number) => (index + 0.5) / STAGE_COUNT;

/** Trail height at x (0 to 1). It eases into each stage, so every stage sits on a small ledge. */
const trailY = (x: number) => {
  const position = x * STAGE_COUNT - 0.5;
  if (position <= 0) return HEIGHTS[0] - position * 8;
  if (position >= STAGE_COUNT - 1) return HEIGHTS[STAGE_COUNT - 1] + (position - STAGE_COUNT + 1) ** 2 * 16;
  const index = Math.floor(position);
  const t = position - index;
  const eased = 0.12 * t + 0.88 * t * t * (3 - 2 * t);
  return HEIGHTS[index] + (HEIGHTS[index + 1] - HEIGHTS[index]) * eased;
};

const buildTrail = (endX: number, shift: (x: number) => number = () => 0) => {
  const steps = 160;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = (i / steps) * endX;
    return `${i === 0 ? "M" : "L"}${(x * 100).toFixed(2)} ${(trailY(x) + shift(x)).toFixed(2)}`;
  }).join(" ");
};

const TRAIL = buildTrail(stageX(STAGE_COUNT - 1));
const HILL = `${buildTrail(1)} L100 100 L0 100 Z`;
// Map-style contour lines that follow the slope down the hill.
const CONTOURS = [7, 14, 22, 31, 41, 52].map((depth, i) =>
  buildTrail(1, (x) => depth + Math.sin(x * 9 + i * 0.9) * (1.2 + i * 0.5))
);

// Pines on the slope: position along the trail (0 to 1) and height in pixels.
const PINES: [number, number][] = [
  [0.012, 30], [0.03, 22], [0.128, 20], [0.145, 32], [0.158, 24], [0.272, 28], [0.288, 20],
  [0.418, 22], [0.432, 34], [0.446, 24], [0.565, 26], [0.578, 18], [0.708, 20], [0.722, 28],
  [0.86, 18], [0.985, 24],
];

const FLAG_SHAPES = [
  "M2 2 C9 -1 15 5 26 2 V16 C15 19 9 13 2 16 Z",
  "M2 2 C9 5 15 -1 26 3 V17 C15 13 9 19 2 16 Z",
  "M2 2 C9 -1 15 5 26 2 V16 C15 19 9 13 2 16 Z",
];

const CountUp: React.FC<{ value: number; suffix?: string; start: boolean }> = ({ value, suffix = "", start }) => {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!start) return;
    if (reduceMotion) {
      setShown(value);
      return;
    }
    const controls = animate(0, value, { duration: 1.2, ease: EASE, onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value, start, reduceMotion]);
  return <>{`${shown}${suffix}`}</>;
};

export const CareerJourneyMap: React.FC<CareerJourneyMapProps> = ({ profile, allSessions = [] }) => {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const company = profile?.dream_company || "Google";

  const { solved, interviews, systemDesign, averageScore } = useMemo(() => {
    const mentionsSystem = (value?: string) => !!value?.toLowerCase().includes("system");
    const scores = allSessions.map((s) => s.score).filter((v) => typeof v === "number" && v > 0);
    return {
      solved: allSessions.filter((s) => s.type === "Coding Practice" || s.question_id).length,
      interviews: allSessions.filter((s) => ["Text", "Video", "Peer"].includes(s.type)).length,
      systemDesign: allSessions.filter(
        (s) => mentionsSystem(s.category) || mentionsSystem(s.role) || mentionsSystem(s.title)
      ).length,
      averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    };
  }, [allSessions]);

  const stages: Stage[] = [
    {
      id: "dsa",
      title: "DSA preparation",
      icon: Code2,
      description: "Learn the core problem patterns and get comfortable reasoning about time and space.",
      topics: ["Arrays, strings and hashing", "Trees, graphs and recursion", "Time and space complexity"],
      ctaText: "Solve questions",
      ctaPath: "/dsa-sheet",
      progress: { done: solved, goal: 5, unit: "problems" },
    },
    {
      id: "mocks",
      title: "Mock interviews",
      icon: Mic,
      description: "Practise live with the AI interviewer and get scored feedback after every round.",
      topics: ["Thinking out loud under time", "Handling follow-up questions", "Reading your feedback report"],
      ctaText: "Start an interview",
      ctaPath: "/interview/new",
      progress: { done: interviews, goal: 3, unit: "interviews" },
    },
    {
      id: "system-design",
      title: "System design",
      icon: Layers,
      description: "Talk through a large system the way you would in the real round.",
      topics: ["Caching and load balancing", "Sharding and the CAP theorem", "Designing for failure"],
      ctaText: "Practise system design",
      ctaPath: "/voice-assistant",
      progress: { done: systemDesign, goal: 1, unit: "session" },
    },
    {
      id: "behavioral",
      title: "Behavioral",
      icon: MessagesSquare,
      description: "Prepare the stories that show how you work with other people.",
      topics: ["Five stories in STAR format", "Ownership and leadership", "Conflict and hard feedback"],
      ctaText: "Practise behavioral",
      ctaPath: "/interview/new",
    },
    {
      id: "company",
      title: `${company} rounds`,
      icon: Building2,
      description: `See how ${company} interviews, round by round, and what each one looks for.`,
      topics: ["Technical screen", "Architecture deep dive", "Leadership round"],
      ctaText: "Open company guide",
      ctaPath: `/companies/${company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    },
    {
      id: "bar-raiser",
      title: "Bar raiser",
      icon: ShieldCheck,
      description: "Defend your trade-offs and judgment in the hardest round of the loop.",
      topics: ["Explaining your trade-offs", "Judgment at scale", "Staying calm when challenged"],
      ctaText: "Start an interview",
      ctaPath: "/interview/new",
    },
    {
      id: "offer",
      title: "Offer",
      icon: Trophy,
      description: `The summit: a signed offer from ${company}.`,
      topics: ["Reading the written offer", "Negotiating pay and equity", "Choosing the right team"],
      ctaText: "See matching jobs",
      ctaPath: "/job-recommendations",
    },
  ];

  // Stages are cleared in order. The first one that isn't cleared is where the user is now.
  const currentIndex = stages.findIndex((s) => !s.progress || s.progress.done < s.progress.goal);

  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const selectedIndex = pickedIndex ?? currentIndex;
  const selected = stages[selectedIndex];
  const isCurrent = selectedIndex === currentIndex;
  const isDone = selectedIndex < currentIndex;

  // The climb: one value drives the line, the marker and the stage badges.
  const sceneRef = useRef<HTMLDivElement>(null);
  const inView = useInView(sceneRef, { once: true, amount: 0.4 });
  const climb = useMotionValue(0);
  const pointer = useMotionValue(0);
  const [reached, setReached] = useState(-1);

  useMotionValueEvent(climb, "change", (x) => {
    setReached(Math.floor(x * STAGE_COUNT - 0.5 + 0.02));
  });

  useEffect(() => {
    if (!inView) return;
    const target = stageX(currentIndex);
    if (reduceMotion) {
      climb.set(target);
      return;
    }
    const controls = animate(climb, target, {
      duration: 1.2 + currentIndex * 0.4,
      delay: 0.5,
      ease: [0.45, 0, 0.15, 1],
    });
    return () => controls.stop();
  }, [inView, currentIndex, reduceMotion, climb]);

  const climbedClip = useTransform(climb, (x) => `inset(-12px ${(1 - x) * 100}% 0 0)`);
  const markerLeft = useTransform(climb, (x) => `${x * 100}%`);
  const markerTop = useTransform(climb, (x) => `${trailY(x)}%`);
  const markerOpacity = useTransform(climb, [0, 0.04], [0, 1]);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    pointer.set(0.5 - (event.clientX - box.left) / box.width);
  };

  const stats = [
    { label: "Problems solved", value: solved },
    { label: "Interviews done", value: interviews },
    { label: "Average score", value: averageScore, suffix: "%" },
  ];

  return (
    <section
      aria-labelledby="career-path-heading"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-border/90 dark:bg-card"
    >
      <header className="flex flex-col gap-5 px-5 py-5 sm:px-7 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 id="career-path-heading" className="text-xl font-bold tracking-tight text-foreground">
            Your path to {company}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {currentIndex} of {STAGE_COUNT - 1} stages complete. You're on{" "}
            <span className="font-medium text-foreground">{stages[currentIndex].title}</span>.
          </p>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-border">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse justify-end px-4 first:pl-0 last:pr-0 sm:px-6">
              <dt className="mt-0.5 text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="text-2xl font-bold leading-none tracking-tight tabular-nums text-foreground">
                {stat.value === null ? "–" : <CountUp value={stat.value} suffix={stat.suffix} start={inView} />}
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <div
        ref={sceneRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => pointer.set(0)}
        className="relative h-64 overflow-hidden sm:h-[23rem]"
      >
        <JourneyScene pointer={pointer} show={inView} />

        {/* Pines stand behind the crest, so the hill hides their base */}
        <div aria-hidden className="pointer-events-none absolute inset-0 text-[#1C5A43] dark:text-[#0C2A22]">
          {PINES.map(([x, size], i) => (
            <span
              key={i}
              className={cn("absolute -translate-x-1/2 -translate-y-[88%]", i % 2 === 0 && "hidden sm:block")}
              style={{ left: `${x * 100}%`, top: `${trailY(x)}%` }}
            >
              <Pine size={size} />
            </span>
          ))}
        </div>

        {/* Summit flag */}
        <div
          aria-hidden
          className="pointer-events-none absolute origin-bottom-left -translate-y-full scale-50 sm:scale-100"
          style={{ left: `${(stageX(STAGE_COUNT - 1) + 0.022) * 100}%`, top: `${trailY(0.955) + 1}%` }}
        >
          <svg width="30" height="58" viewBox="0 0 30 58" className="overflow-visible">
            <path d="M1.5 0 V58" className="stroke-[#5B4A2F] dark:stroke-[#D9D2C0]" strokeWidth="2" strokeLinecap="round" />
            <motion.path
              d={FLAG_SHAPES[0]}
              initial={{ d: FLAG_SHAPES[0] }}
              fill="#E8A93A"
              animate={reduceMotion ? undefined : { d: FLAG_SHAPES }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            />
          </svg>
        </div>

        {/* The hill the path climbs */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
        >
          <defs>
            <linearGradient id="career-hill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#17614A" />
              <stop offset="100%" stopColor="#06281E" />
            </linearGradient>
          </defs>
          <path d={HILL} fill="url(#career-hill)" />
          {CONTOURS.map((d, i) => (
            <path key={i} d={d} stroke="#A7E3C8" strokeOpacity={0.13 - i * 0.012} vectorEffect="non-scaling-stroke" />
          ))}
          <path
            d={TRAIL}
            stroke="#E6F5EC"
            strokeOpacity="0.55"
            strokeWidth="2.5"
            strokeDasharray="2 8"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <motion.svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ clipPath: climbedClip }}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
        >
          <path d={TRAIL} stroke="#6EE7B7" strokeOpacity="0.28" strokeWidth="11" vectorEffect="non-scaling-stroke" />
          <path d={TRAIL} stroke="#6EE7B7" strokeWidth="4" vectorEffect="non-scaling-stroke" />
        </motion.svg>
        <motion.span
          aria-hidden
          className="pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-white shadow-[0_0_14px_5px_rgba(110,231,183,0.8)]"
          style={{ left: markerLeft, top: markerTop, opacity: markerOpacity, x: "-50%", y: "-50%" }}
        />

        {/* One full-height button per stage */}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${STAGE_COUNT}, minmax(0, 1fr))` }}>
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            const done = index < currentIndex && index <= reached;
            const here = index === currentIndex && index <= reached;
            const isSelected = index === selectedIndex;
            const isOffer = index === STAGE_COUNT - 1;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setPickedIndex(index)}
                aria-pressed={isSelected}
                aria-current={index === currentIndex ? "step" : undefined}
                aria-label={`${stage.title}${index < currentIndex ? ", complete" : index === currentIndex ? ", current stage" : ""}`}
                className="group relative min-w-0 cursor-pointer outline-none"
              >
                <motion.span
                  className="absolute inset-x-0 flex flex-col items-center"
                  style={{ top: `${HEIGHTS[index]}%` }}
                  initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={inView ? { opacity: 1, y: 0 } : undefined}
                  transition={{ duration: 0.5, delay: 0.35 + index * 0.07, ease: EASE }}
                >
                  <span className="relative -mt-[18px] block h-9 w-9 sm:-mt-[22px] sm:h-11 sm:w-11">
                    {here && <span className="absolute inset-0 rounded-full bg-white motion-safe:animate-beacon" />}
                    <span
                      className={cn(
                        "relative flex h-full w-full items-center justify-center rounded-full border-2 shadow-[0_6px_16px_rgba(3,25,18,0.4)] transition-[background-color,border-color,color,transform,box-shadow] duration-300 group-hover:-translate-y-1 group-focus-visible:ring-4 group-focus-visible:ring-white",
                        done
                          ? "border-[#6EE7B7] bg-[#6EE7B7] text-[#063A2A]"
                          : here
                            ? "border-white bg-white text-[#0F6B38]"
                            : isOffer
                              ? "border-[#F0BC5E] bg-[#3A2F14] text-[#F5CB7A]"
                              : "border-[#5E9C85] bg-[#0D3F30] text-[#CDE9DC]",
                        isSelected && "ring-4 ring-white/35"
                      )}
                    >
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </span>
                    <motion.span
                      className="absolute -bottom-0.5 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-[#0D3F30] bg-white text-[#0F6B38]"
                      initial={false}
                      animate={{ scale: done ? 1 : 0 }}
                      transition={reduceMotion ? { duration: 0 } : { duration: 0.35, delay: 0.1, ease: EASE }}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={4} />
                    </motion.span>
                  </span>

                  <span className="relative mt-2 hidden px-2.5 py-1 text-center sm:block">
                    {isSelected && (
                      <motion.span
                        layoutId="career-stage-label"
                        className="absolute inset-0 rounded-lg bg-white/[0.14]"
                        transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: EASE }}
                      />
                    )}
                    <span className="relative line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                      {stage.title}
                    </span>
                    {index <= currentIndex && (
                      <span className="relative mt-0.5 block text-xs leading-tight text-[#A9E6CB]">
                        {index < currentIndex
                          ? "Complete"
                          : stage.progress
                            ? `${stage.progress.done} of ${stage.progress.goal} done`
                            : "In progress"}
                      </span>
                    )}
                  </span>
                </motion.span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-5 py-6 sm:px-7">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.3, ease: EASE }}
            className="grid gap-6 md:min-h-[7.5rem] md:grid-cols-[1.3fr_1fr] lg:grid-cols-[1.4fr_1fr_15rem] lg:gap-10"
          >
            <div className="flex gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0F6B38]/10 text-[#0F6B38] dark:bg-emerald-400/10 dark:text-emerald-300">
                <selected.icon className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <h4 className="text-lg font-bold leading-tight tracking-tight text-foreground">{selected.title}</h4>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {selectedIndex === STAGE_COUNT - 1 ? "Final goal" : `Stage ${selectedIndex + 1} of ${STAGE_COUNT - 1}`}
                </p>
                <p className="mt-2 max-w-[52ch] text-pretty text-sm leading-relaxed text-muted-foreground">
                  {selected.description}
                </p>
              </div>
            </div>

            <div>
              <h5 className="text-sm font-semibold text-foreground">What you'll work on</h5>
              <ul className="mt-2.5 space-y-2">
                {selected.topics.map((topic, i) => (
                  <motion.li
                    key={topic}
                    initial={reduceMotion ? false : { opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: 0.08 + i * 0.05, ease: EASE }}
                    className="flex items-center gap-2.5 text-sm text-muted-foreground"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F6B38] dark:bg-emerald-400" />
                    {topic}
                  </motion.li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-center gap-4 md:col-span-2 md:flex-row md:items-center md:justify-between lg:col-span-1 lg:flex-col lg:items-stretch lg:justify-center">
              {selected.progress && (
                <div className="md:w-60 lg:w-auto">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="tabular-nums text-foreground">
                      {Math.min(selected.progress.done, selected.progress.goal)} of {selected.progress.goal}{" "}
                      {selected.progress.unit}
                    </span>
                    {isDone && <span className="font-medium text-[#0F6B38] dark:text-emerald-400">Complete</span>}
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <motion.div
                      className="h-full origin-left rounded-full bg-[#0F6B38] dark:bg-emerald-400"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.min(1, selected.progress.done / selected.progress.goal) }}
                      transition={reduceMotion ? { duration: 0 } : { duration: 0.7, delay: 0.15, ease: EASE }}
                    />
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => navigate(selected.ctaPath)}
                className={cn(
                  "group inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-emerald-400",
                  isCurrent
                    ? "bg-[#0F6B38] text-white hover:bg-[#0B572D]"
                    : "border border-slate-200 text-foreground hover:bg-slate-50 dark:border-border dark:hover:bg-muted"
                )}
              >
                {selected.ctaText}
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};
