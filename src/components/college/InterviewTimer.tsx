import { useEffect, useState } from "react";

const clock = (ms: number) => {
  const s = Math.floor(Math.abs(ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Counts down to the planned end, and warns in the last five minutes. */
export default function InterviewTimer({ startsAt, durationMin }: { startsAt: string; durationMin: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = Date.parse(startsAt);
  const left = start + durationMin * 60_000 - now;
  const text = now < start ? `Starts in ${clock(start - now)}` : left >= 0 ? `${clock(left)} left` : `Over time by ${clock(left)}`;
  return (
    <span role="timer" className={`rounded-full border px-3 py-1 text-sm font-semibold tabular-nums ${left < 5 * 60_000 ? "border-destructive/50 text-destructive" : ""}`}>
      {text}
    </span>
  );
}
