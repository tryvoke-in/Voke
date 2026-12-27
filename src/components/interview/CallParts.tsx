import React from "react";
import { AnimatePresence, motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Four bars that move while someone is talking. */
export const VoiceBars: React.FC<{ active: boolean; className?: string }> = ({ active, className }) => (
  <span aria-hidden className={cn("flex h-3.5 items-center gap-[2px]", className)}>
    {[0, 0.18, 0.32, 0.1].map((delay, i) => (
      <span
        key={i}
        className={cn("h-full w-[2.5px] origin-center rounded-full bg-current", active ? "animate-voice" : "scale-y-[0.28]")}
        style={{ animationDelay: `-${delay * 3}s` }}
      />
    ))}
  </span>
);

/** Live subtitles. Only the most recent lines stay visible, like captions on a call. */
export const Subtitles: React.FC<{ speaker: string; text: string; isYou: boolean; className?: string }> = ({
  speaker,
  text,
  isYou,
  className,
}) => (
  <AnimatePresence>
    {text && (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className={cn("rounded-2xl bg-[#07100D]/80 px-4 py-3 text-white shadow-lg backdrop-blur-md sm:px-5", className)}
      >
        <p className={cn("text-[13px] font-semibold", isYou ? "text-[#F2C879]" : "text-[#8DE0BC]")}>{speaker}</p>
        <div className="mt-0.5 flex max-h-[4.2em] flex-col justify-end overflow-hidden text-base leading-[1.4] sm:text-xl sm:leading-[1.4]">
          <p className="text-pretty">{text}</p>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

interface CallButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  /** Used on phones when the full label is too wide. */
  shortLabel?: string;
  tone?: "default" | "off" | "danger";
}

/** A round call control with its name underneath. */
export const CallButton = React.forwardRef<HTMLButtonElement, CallButtonProps>(
  ({ icon: Icon, label, shortLabel, tone = "default", className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        "group flex w-[3.5rem] shrink-0 cursor-pointer flex-col items-center gap-1.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 sm:w-[4.5rem]",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "flex h-11 w-11 items-center justify-center rounded-full transition-[background-color,transform] duration-200 group-focus-visible:ring-2 group-focus-visible:ring-[#0F6B38] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background group-enabled:group-active:scale-95 dark:group-focus-visible:ring-emerald-400 sm:h-12 sm:w-12",
          tone === "danger"
            ? "bg-[#D93A2F] text-white group-hover:bg-[#BD2D23]"
            : tone === "off"
              ? "bg-[#D93A2F]/15 text-[#C22F25] group-hover:bg-[#D93A2F]/25 dark:text-[#FF8E84]"
              : "bg-[#E2DBCC] text-[#2A251C] group-hover:bg-[#D6CDBA] dark:bg-[#24302C] dark:text-[#E6EFEA] dark:group-hover:bg-[#31403B]"
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      {shortLabel && <span className="whitespace-nowrap sm:hidden">{shortLabel}</span>}
      <span className={cn("whitespace-nowrap", shortLabel && "hidden sm:inline")}>{label}</span>
    </button>
  )
);
CallButton.displayName = "CallButton";

/** What shows in place of the camera picture. */
export const CameraOff: React.FC<{ name: string; compact?: boolean; children?: React.ReactNode }> = ({
  name,
  compact,
  children,
}) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#1C2B26] p-4 text-center text-white">
      <span
        className={cn(
          "flex items-center justify-center rounded-full bg-[#2F6E57] font-semibold",
          compact ? "h-12 w-12 text-lg" : "h-24 w-24 text-3xl"
        )}
      >
        {initials || "You"}
      </span>
      {!compact && children}
    </div>
  );
};
