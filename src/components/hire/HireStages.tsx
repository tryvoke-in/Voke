import React, { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useLenis } from "lenis/react";
import {
  ArrowDown, CalendarClock, Clipboard, Code2, Eye, FileSpreadsheet, FileText, Link2, ListChecks,
  ListOrdered, MessageSquareText, Mic, MonitorX, Percent, ScanEye, Shuffle, SlidersHorizontal,
  TerminalSquare, Users, Video, type LucideIcon,
} from "lucide-react";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";

interface Stage {
  name: string;
  accent: string;
  strong: string;
  soft: string;
  body: string;
  features: Array<{ icon: LucideIcon; title: string; detail: string }>;
}

const STAGES: Stage[] = [
  {
    name: "Set the Bar",
    accent: "#34d399",
    strong: "Your questions,",
    soft: "your pass mark",
    body: "Decide once what a good answer looks like. Every candidate is held to it.",
    features: [
      { icon: ListChecks, title: "Your own questions", detail: "Type them in or paste a list." },
      { icon: FileSpreadsheet, title: "Excel or CSV upload", detail: "Bring the question bank you have." },
      { icon: SlidersHorizontal, title: "Key points to look for", detail: "Tell Voke what earns the marks." },
      { icon: Shuffle, title: "A different mix each", detail: "Randomise, so answers can't be shared." },
      { icon: Code2, title: "Theory and coding", detail: "Set how many of each to ask." },
      { icon: Percent, title: "Pass mark", detail: "Choose the score that counts." },
    ],
  },
  {
    name: "Invite Candidates",
    accent: "#2dd4bf",
    strong: "One link out,",
    soft: "zero calls to schedule",
    body: "Share it wherever people apply. They interview before your deadline, at a time they pick.",
    features: [
      { icon: Link2, title: "One link per role", detail: "Put it in an email, a post or your ATS." },
      { icon: Users, title: "Invite by list", detail: "Paste emails from a form or sheet." },
      { icon: CalendarClock, title: "Your deadline", detail: "The link closes when you say so." },
    ],
  },
  {
    name: "AI Interview",
    accent: "#7dd3fc",
    strong: "A real conversation,",
    soft: "not a form",
    body: "Voke talks, listens and asks follow-ups when an answer is thin or worth exploring.",
    features: [
      { icon: Mic, title: "Spoken interview", detail: "Candidates talk it through out loud." },
      { icon: MessageSquareText, title: "Follow-up questions", detail: "Based on what they just said." },
      { icon: TerminalSquare, title: "Built-in code editor", detail: "Write and run code in the browser." },
    ],
  },
  {
    name: "Integrity Checks",
    accent: "#fbbf24",
    strong: "Know it was them,",
    soft: "not another tab",
    body: "Voke watches for the usual shortcuts and warns the candidate as they happen.",
    features: [
      { icon: MonitorX, title: "Tab switching", detail: "The third switch ends the attempt." },
      { icon: Clipboard, title: "Copy and paste", detail: "Caught as it happens." },
      { icon: ScanEye, title: "Second-screen glances", detail: "Eye direction, read from the camera." },
    ],
  },
  {
    name: "Report",
    accent: "#a3e635",
    strong: "Read the report,",
    soft: "skip the screening call",
    body: "Each candidate comes back scored against your bar, with everything you need to check it.",
    features: [
      { icon: ListOrdered, title: "Score per question", detail: "With feedback on every answer." },
      { icon: Video, title: "Video recording", detail: "Watch the moments that matter." },
      { icon: FileText, title: "Full transcript", detail: "Every question and every reply." },
      { icon: Eye, title: "Communication", detail: "Eye contact and delivery, kept separate." },
      { icon: Percent, title: "Pass or not", detail: "Measured against your own mark." },
      { icon: Users, title: "Everyone in one place", detail: "All candidates for the role together." },
    ],
  },
];

const StageArt: React.FC<{ index: number }> = ({ index }) => {
  const { accent } = STAGES[index];
  const dim = "rgba(255,255,255,0.28)";
  const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 1.1, ease: "easeOut" as const } };

  return (
    <svg viewBox="0 0 320 220" className="h-full max-h-[230px] w-full" fill="none" aria-hidden="true">
      {index === 0 && [50, 90, 130, 170].map((y, i) => (
        <g key={y}>
          <line x1="50" x2="270" y1={y} y2={y} stroke={dim} />
          <motion.line x1="50" x2={130 + ((i * 47) % 110)} y1={y} y2={y} stroke={accent} strokeWidth="2" {...draw} />
          <motion.circle r="7" cy={y} fill="#101513" stroke={accent} strokeWidth="2" initial={{ cx: 50 }} animate={{ cx: 130 + ((i * 47) % 110) }} transition={{ duration: 1.1, ease: "easeOut" }} />
        </g>
      ))}
      {index === 1 && (
        <>
          {[30, 70, 110, 150, 190].map((y) => (
            <g key={y}>
              <motion.path d={`M84 110 C 160 110, 170 ${y}, 246 ${y}`} stroke={dim} {...draw} />
              <circle cx="256" cy={y} r="9" stroke={accent} fill="#101513" />
              <circle cx="256" cy={y} r="3" fill={accent} />
            </g>
          ))}
          <circle cx="64" cy="110" r="20" stroke={accent} strokeWidth="1.5" />
          <circle cx="64" cy="110" r="6" fill={accent} />
        </>
      )}
      {index === 2 && Array.from({ length: 25 }, (_, i) => {
        const height = 24 + Math.abs(Math.sin(i * 0.72)) * 110;
        return (
          <motion.rect
            key={i} x={36 + i * 10} y={110 - height / 2} width="3" height={height} rx="1.5"
            fill={i % 4 === 0 ? accent : dim}
            animate={{ scaleY: [0.4, 1, 0.55, 0.9, 0.4] }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.06 }}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          />
        );
      })}
      {index === 3 && (
        <>
          <motion.path d="M50 110 C 100 40, 220 40, 270 110 C 220 180, 100 180, 50 110 Z" stroke={dim} strokeWidth="1.5" {...draw} />
          <circle cx="160" cy="110" r="40" stroke={dim} strokeDasharray="3 6" />
          <motion.g animate={{ x: [0, 16, 0, -14, 0] }} transition={{ duration: 5, repeat: Infinity }}>
            <circle cx="160" cy="110" r="21" stroke={accent} strokeWidth="2" />
            <circle cx="160" cy="110" r="8" fill={accent} />
          </motion.g>
        </>
      )}
      {index === 4 && [92, 84, 77, 61, 48].map((score, i) => (
        <g key={score}>
          <circle cx="58" cy={34 + i * 38} r="9" stroke={i < 3 ? accent : dim} />
          <line x1="82" x2="262" y1={34 + i * 38} y2={34 + i * 38} stroke="rgba(255,255,255,0.1)" strokeWidth="6" strokeLinecap="round" />
          <motion.line x1="82" x2={82 + score * 1.8} y1={34 + i * 38} y2={34 + i * 38} stroke={i < 3 ? accent : dim} strokeWidth="6" strokeLinecap="round" {...draw} />
        </g>
      ))}
      {index === 4 && <line x1="217" x2="217" y1="16" y2="204" stroke="#fff" strokeOpacity="0.6" strokeDasharray="3 4" />}
    </svg>
  );
};

const StageCard: React.FC<{ index: number }> = ({ index }) => {
  const stage = STAGES[index];
  return (
    <article className="overflow-hidden rounded-2xl border border-white/[0.12] bg-[#101513]">
      <div className="grid items-center gap-4 p-6 sm:p-8 md:grid-cols-[1.25fr_1fr]">
        <div>
          <p className="text-sm font-semibold" style={{ color: stage.accent }}>
            <span className="tabular-nums">0{index + 1}</span>&ensp;{stage.name}
          </p>
          <h3 className="mt-3 font-serif text-4xl leading-[1.05] text-white lg:text-[2.9rem]">
            {stage.strong}
            <br />
            <span className="italic" style={{ color: stage.accent }}>{stage.soft}</span>
          </h3>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-zinc-300">{stage.body}</p>
        </div>
        <div className="flex h-[180px] items-center md:h-[210px]"><StageArt index={index} /></div>
      </div>
      <ul className="grid gap-px border-t border-white/[0.12] bg-white/[0.12] sm:grid-cols-3">
        {stage.features.map(({ icon: Icon, title, detail }) => (
          <li key={title} className="flex items-start gap-3 bg-[#141a17] px-5 py-4">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12]">
              <Icon className="h-4 w-4" style={{ color: stage.accent }} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
};

export const HireStages: React.FC = () => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const lenis = useLenis();
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ["start start", "end end"] });

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setActive(Math.max(0, Math.min(STAGES.length - 1, Math.floor(value * STAGES.length))));
  });

  const goTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const start = track.getBoundingClientRect().top + window.scrollY;
    const distance = track.offsetHeight - window.innerHeight;
    const target = start + (distance * (index + 0.5)) / STAGES.length;
    if (lenis) lenis.scrollTo(target);
    else window.scrollTo({ top: target });
  };

  const accent = STAGES[active].accent;

  return (
    <section id="stages" data-hire-theme="dark" className="relative bg-[#05070c] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.10)_1px,transparent_1px)] bg-[size:16px_16px] [mask-image:linear-gradient(to_bottom,#000,transparent_620px)]" />
      <div className={`${CONTAINER} relative pt-24 sm:pt-28 lg:pl-24`}>
        <SectionPill dark>How it works</SectionPill>
        <SectionHeading dark strong="Voke runs the first round." soft="You make every decision." />
        <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
          From setting the bar to reading the report, in five steps.
        </p>
      </div>

      {/* Desktop: one pinned card that changes as you scroll */}
      <div ref={trackRef} className="relative -mt-10 hidden lg:block" style={{ height: `${STAGES.length * 85 + 100}vh` }}>
        <div className="sticky top-0 flex h-screen items-center pt-14">
          <div className={`${CONTAINER} relative lg:pl-24`}>
            <div className="absolute bottom-0 left-8 top-0 w-10">
              <div className="absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-white/15" />
              <motion.div
                className="absolute inset-y-3 left-1/2 w-0.5 origin-top -translate-x-1/2"
                style={{ scaleY: scrollYProgress, backgroundColor: accent }}
              />
              <ol className="relative flex h-full flex-col items-center justify-between">
                {STAGES.map((stage, i) => (
                  <li key={stage.name}>
                    <button
                      type="button"
                      onClick={() => goTo(i)}
                      aria-label={`Go to step ${i + 1}, ${stage.name}`}
                      aria-current={i === active ? "step" : undefined}
                      className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <span
                        className={`flex items-center justify-center rounded-full border bg-[#05070c] transition-all duration-300 ${i === active ? "h-9 w-9" : "h-4 w-4 border-zinc-500"}`}
                        style={i === active ? { borderColor: accent } : undefined}
                      >
                        <span className={`rounded-full ${i === active ? "h-3 w-3" : "h-1.5 w-1.5 bg-zinc-300"}`} style={i === active ? { backgroundColor: accent } : undefined} />
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>

            <motion.div key={active} initial={{ opacity: 0.2, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: "easeOut" }}>
              <StageCard index={active} />
            </motion.div>

            <div className="mt-4 flex h-6 justify-end text-[13px] text-zinc-400">
              {active < STAGES.length - 1 && (
                <button type="button" onClick={() => goTo(active + 1)} className="inline-flex items-center gap-2 hover:text-white">
                  Next
                  <span className="font-semibold text-zinc-200">0{active + 2} {STAGES[active + 1].name}</span>
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile and tablet: the same cards, stacked */}
      <div className={`${CONTAINER} relative space-y-5 pb-24 pt-12 lg:hidden`}>
        {STAGES.map((stage, i) => <StageCard key={stage.name} index={i} />)}
      </div>
    </section>
  );
};
