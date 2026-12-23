import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Check, Copy, Eye, FileSpreadsheet, Link2, Mic, MonitorX, Play, ShieldCheck } from "lucide-react";

const STEP_MS = 6500;

const enter = (delay = 0) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.35, ease: "easeOut" as const },
});

const Avatar: React.FC<{ name: string }> = ({ name }) => (
  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-[#0F6B38]">
    {name.split(" ").map((part) => part[0]).join("")}
  </span>
);

const SetBar = () => (
  <div className="grid gap-5 md:grid-cols-[1.35fr_1fr]">
    <div>
      <h3 className="font-serif text-3xl text-zinc-950">What does good look like?</h3>
      <p className="mt-1 text-sm text-zinc-500">Backend Engineer · 45 minutes</p>
      <div className="mt-5 space-y-2.5">
        {[
          ["Explain how you would design a rate limiter.", "System design"],
          ["Find the first non-repeating character in a string.", "Coding"],
          ["Tell me about a production issue you owned.", "Behavioural"],
        ].map(([question, type], i) => (
          <motion.div key={question} {...enter(0.25 + i * 0.35)} className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
            <span className="text-xs font-semibold tabular-nums text-zinc-400">{i + 1}</span>
            <span className="flex-1 text-sm font-medium text-zinc-800">{question}</span>
            <span className="hidden rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-600 sm:inline">{type}</span>
          </motion.div>
        ))}
      </div>
    </div>
    <div className="space-y-3">
      <motion.div {...enter(1.4)} className="rounded-xl border border-dashed border-emerald-600/40 bg-emerald-50/60 p-4">
        <FileSpreadsheet className="h-5 w-5 text-[#0F6B38]" />
        <p className="mt-2 text-sm font-semibold text-zinc-900">question-bank.xlsx</p>
        <p className="text-xs text-zinc-600">Each candidate gets a different mix</p>
      </motion.div>
      <motion.div {...enter(1.7)} className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-zinc-700">Pass mark</span>
          <span className="text-lg font-bold text-zinc-950">75%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100">
          <motion.div initial={{ width: "20%" }} animate={{ width: "75%" }} transition={{ delay: 1.9, duration: 0.8 }} className="h-full rounded-full bg-[#0F6B38]" />
        </div>
      </motion.div>
    </div>
  </div>
);

const Invite = () => (
  <div className="mx-auto max-w-2xl">
    <h3 className="text-center font-serif text-3xl text-zinc-950">One link. Every applicant.</h3>
    <motion.div {...enter(0.3)} className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-600/40 bg-white p-2.5 pl-4 shadow-[0_0_0_4px_rgba(15,107,56,0.07)]">
      <Link2 className="h-4 w-4 shrink-0 text-[#0F6B38]" />
      <span className="flex-1 truncate text-sm text-zinc-700">Backend Engineer interview link</span>
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F6B38] px-3 py-2 text-xs font-semibold text-white">
        <Copy className="h-3.5 w-3.5" /> Copied
      </span>
    </motion.div>
    <div className="mt-5 divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
      {[
        ["Ananya Rao", "Completed", "bg-emerald-50 text-[#0F6B38]"],
        ["Kabir Sethi", "In progress", "bg-sky-50 text-sky-800"],
        ["Meera Iyer", "In progress", "bg-sky-50 text-sky-800"],
        ["Rohan Das", "Invited", "bg-zinc-100 text-zinc-600"],
      ].map(([name, status, tone], i) => (
        <motion.div key={name} {...enter(0.7 + i * 0.25)} className="flex items-center gap-3 px-4 py-3">
          <Avatar name={name} />
          <span className="flex-1 text-sm font-medium text-zinc-900">{name}</span>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{status}</span>
        </motion.div>
      ))}
    </div>
  </div>
);

const Interview = () => (
  <div className="grid gap-4 md:grid-cols-[1fr_1.15fr]">
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl bg-[#07130e] p-6 text-white">
      <div className="flex h-20 items-center gap-1.5" aria-hidden="true">
        {[0.4, 0.7, 1, 0.6, 0.9, 0.5, 0.8, 1, 0.55, 0.35].map((height, i) => (
          <motion.span
            key={i}
            className="w-1.5 rounded-full bg-emerald-400"
            style={{ height: `${height * 100}%` }}
            animate={{ scaleY: [0.35, 1, 0.5, 0.85, 0.35] }}
            transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.09 }}
          />
        ))}
      </div>
      <p className="mt-5 text-sm font-semibold">Voke is listening</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-100/70">
        <Mic className="h-3 w-3" /> Question 1 of 6
      </p>
    </div>
    <div className="space-y-3">
      <motion.p {...enter(0.3)} className="w-fit max-w-[88%] rounded-2xl rounded-tl-sm bg-zinc-100 px-4 py-3 text-sm text-zinc-800">
        How would you design a rate limiter for a public API?
      </motion.p>
      <motion.p {...enter(1.5)} className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-tr-sm bg-[#0F6B38] px-4 py-3 text-sm text-white">
        I'd keep a token bucket per API key in Redis, refilled every second.
      </motion.p>
      <motion.div {...enter(2.9)} className="w-fit max-w-[88%] rounded-2xl rounded-tl-sm border border-emerald-600/30 bg-emerald-50 px-4 py-3">
        <p className="text-[11px] font-semibold text-[#0F6B38]">Follow-up</p>
        <p className="mt-0.5 text-sm text-zinc-800">What happens if two servers read the same bucket at once?</p>
      </motion.div>
      <motion.p {...enter(4.2)} className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-tr-sm bg-[#0F6B38] px-4 py-3 text-sm text-white">
        I'd make the check atomic with a Lua script.
      </motion.p>
    </div>
  </div>
);

const Integrity = () => (
  <div className="mx-auto max-w-2xl">
    <h3 className="text-center font-serif text-3xl text-zinc-950">See how it was answered, too.</h3>
    <div className="mt-6 space-y-2.5">
      {[
        { icon: MonitorX, title: "Left the interview tab", detail: "Warning 1 of 3 shown to the candidate", tag: "Flagged", warn: true },
        { icon: Eye, title: "Looking at a second screen", detail: "4 seconds, during question 3", tag: "Flagged", warn: true },
        { icon: Copy, title: "Copy and paste", detail: "No attempts", tag: "Clear", warn: false },
        { icon: ShieldCheck, title: "Browser developer tools", detail: "Not opened", tag: "Clear", warn: false },
      ].map(({ icon: Icon, title, detail, tag, warn }, i) => (
        <motion.div key={title} {...enter(0.3 + i * 0.45)} className="flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-white p-3.5">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${warn ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-[#0F6B38]"}`}>
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-zinc-900">{title}</p>
            <p className="text-xs text-zinc-500">{detail}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${warn ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-[#0F6B38]"}`}>{tag}</span>
        </motion.div>
      ))}
    </div>
  </div>
);

const Report = () => (
  <div className="grid gap-5 md:grid-cols-[1fr_1.25fr]">
    <div className="rounded-2xl border border-zinc-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <Avatar name="Ananya Rao" />
        <div>
          <p className="text-sm font-semibold text-zinc-900">Ananya Rao</p>
          <p className="text-xs text-zinc-500">Backend Engineer</p>
        </div>
      </div>
      <p className="mt-5 font-serif text-6xl text-zinc-950">86<span className="text-2xl text-zinc-400">%</span></p>
      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F6B38]">
        <Check className="h-4 w-4" /> Above your 75% pass mark
      </p>
      <div className="mt-5 flex items-center gap-2.5 rounded-xl bg-[#07130e] p-3 text-xs font-medium text-white">
        <Play className="h-4 w-4 text-emerald-400" /> Interview recording
      </div>
    </div>
    <div className="space-y-2.5">
      {[
        ["Rate limiter design", 90, "Handled the race condition when asked."],
        ["Coding: first unique character", 88, "Correct, and explained the time complexity."],
        ["Production incident", 79, "Clear ownership. Light on prevention."],
      ].map(([title, score, note], i) => (
        <motion.div key={title as string} {...enter(0.3 + i * 0.4)} className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex justify-between text-sm font-semibold text-zinc-900">
            <span>{title}</span>
            <span className="tabular-nums">{score}</span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-zinc-100">
            <motion.div initial={{ width: 0 }} animate={{ width: `${score}%` }} transition={{ delay: 0.5 + i * 0.4, duration: 0.7 }} className="h-full rounded-full bg-[#0F6B38]" />
          </div>
          <p className="mt-2 text-xs text-zinc-500">{note}</p>
        </motion.div>
      ))}
    </div>
  </div>
);

const TABS = [
  { label: "Set the Bar", title: "New role", Screen: SetBar },
  { label: "Invite", title: "Candidates", Screen: Invite },
  { label: "AI Interview", title: "Live interview", Screen: Interview },
  { label: "Integrity", title: "Integrity checks", Screen: Integrity },
  { label: "Report", title: "Candidate report", Screen: Report },
];

export const ProductDemo: React.FC = () => {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [hovered, setHovered] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const inView = useInView(ref, { amount: 0.3 });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!autoplay || hovered || !inView || reduceMotion) return;
    const timer = window.setTimeout(() => setActive((index) => (index + 1) % TABS.length), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [active, autoplay, hovered, inView, reduceMotion]);

  const select = (index: number) => {
    setAutoplay(false);
    setActive(index);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (active + step + TABS.length) % TABS.length;
    select(next);
    tabRefs.current[next]?.focus();
  };

  const { Screen, title } = TABS[active];

  return (
    <div ref={ref} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div
        role="tablist"
        aria-label="Voke hiring steps"
        onKeyDown={onKeyDown}
        className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-white/20 bg-white/15 p-1 backdrop-blur-md"
      >
        {TABS.map((tab, i) => (
          <button
            key={tab.label}
            ref={(element) => { tabRefs.current[i] = element; }}
            type="button"
            role="tab"
            id={`hire-tab-${i}`}
            aria-selected={i === active}
            aria-controls="hire-demo-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => select(i)}
            className={`flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${i === active ? "bg-white text-zinc-900 shadow-sm" : "text-white hover:bg-white/10"
              }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${i === active ? "bg-[#0F6B38]" : "bg-white/60"}`} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mx-auto mt-5 overflow-hidden rounded-2xl border border-black/10 bg-[#fbfcfb] shadow-[0_40px_90px_-20px_rgba(3,40,26,0.45)] sm:mx-6">
        <div className="relative flex h-10 items-center border-b border-zinc-200 bg-zinc-100 px-4">
          <div className="flex gap-2" aria-hidden="true">
            <span className="h-3 w-3 rounded-full bg-[#ed6a5e]" />
            <span className="h-3 w-3 rounded-full bg-[#f4bf4f]" />
            <span className="h-3 w-3 rounded-full bg-[#61c554]" />
          </div>
          <p className="absolute inset-x-20 truncate text-center text-xs font-medium text-zinc-500">Voke · {title}</p>
          <span className="ml-auto hidden text-[11px] text-zinc-500 sm:inline">Sample data</span>
        </div>
        <div
          id="hire-demo-panel"
          role="tabpanel"
          aria-labelledby={`hire-tab-${active}`}
          className="min-h-[560px] p-5 sm:p-8 md:min-h-[430px] md:p-10"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={active} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Screen />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
