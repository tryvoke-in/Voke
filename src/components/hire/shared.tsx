import React from "react";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

export const CONTAINER = "mx-auto w-full max-w-[1120px] px-5 sm:px-8";

/** Small outlined label that sits above every section heading. */
export const SectionPill: React.FC<{ children: React.ReactNode; dark?: boolean }> = ({ children, dark }) => (
  <span
    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${dark
      ? "border-white/15 bg-white/[0.05] text-zinc-200"
      : "border-zinc-200 bg-white text-zinc-800 shadow-sm"
      }`}
  >
    {children}
  </span>
);

/** Two-tone serif heading: strong first line, quieter second line, green full stop. */
export const SectionHeading: React.FC<{ strong: string; soft?: string; dark?: boolean }> = ({ strong, soft, dark }) => (
  <motion.h2
    initial={{ opacity: 0, y: 14 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.5, ease: "easeOut" }}
    className={`mt-5 font-serif text-[2.5rem] font-normal leading-[1.04] tracking-tight sm:text-5xl lg:text-[3.5rem] ${dark ? "text-white" : "text-zinc-950"
      }`}
  >
    {strong}
    {soft && (
      <>
        <br />
        <span className={`italic ${dark ? "text-emerald-300" : "text-[#0F6B38]"}`}>{soft}</span>
      </>
    )}
  </motion.h2>
);

export const DemoButton: React.FC<{ className?: string; tone?: "green" | "dark" | "white" }> = ({
  className = "",
  tone = "green",
}) => {
  const tones = {
    green: "bg-[#0F6B38] text-white hover:bg-[#0B572D] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_6px_16px_rgba(4,44,29,0.25)]",
    dark: "bg-[#07130e] text-white hover:bg-black shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_20px_rgba(0,0,0,0.3)]",
    white: "bg-white text-[#003B2D] hover:bg-emerald-50 shadow-[0_8px_20px_rgba(0,0,0,0.2)]",
  };
  return (
    <a
      href="#book"
      className={`group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 ${tones[tone]} ${className}`}
    >
      Book a Demo
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </a>
  );
};
