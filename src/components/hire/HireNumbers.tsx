import React from "react";
import { motion } from "framer-motion";
import { SectionHeading, SectionPill } from "./shared";

// Facts about how the product works, not usage claims.
const NUMBERS = [
  { value: "0", label: "interviewers needed for the first round" },
  { value: "1", label: "link to share for each role" },
  { value: "5", label: "coding languages in the interview editor" },
  { value: "3rd", label: "tab switch ends the attempt" },
];

const CURVE = "M0 330 C 300 325, 620 250, 1120 10";

export const HireNumbers: React.FC = () => (
  <section data-hire-theme="dark" className="relative overflow-hidden bg-[#063b29] text-white">
    <div className="relative mx-auto min-h-[680px] max-w-[1120px] border-x border-white/15 px-5 pt-24 sm:px-16">
      <svg aria-hidden="true" viewBox="0 0 1120 340" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[28%] w-full sm:h-[46%]">
        <defs>
          <pattern id="hire-bars" width="10" height="340" patternUnits="userSpaceOnUse">
            <rect width="10" height="340" fill="rgba(110,231,183,0.10)" />
            <line x1="0.5" x2="0.5" y1="0" y2="340" stroke="rgba(167,243,208,0.28)" />
          </pattern>
        </defs>
        <path d={`${CURVE} L1120 340 L0 340 Z`} fill="url(#hire-bars)" />
        <motion.path
          d={CURVE} fill="none" stroke="#d1fae5" strokeWidth="2" vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: "easeOut" }}
        />
      </svg>
      <div className="relative">
        <SectionPill dark>By design</SectionPill>
        <SectionHeading dark strong="One bar, for everyone." />
        <dl className="mt-10 grid max-w-xl grid-cols-2 gap-x-8 gap-y-9 pb-56 sm:pb-64">
          {NUMBERS.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse justify-end border-l-2 border-emerald-200/70 pl-4">
              <dt className="mt-1 text-sm leading-snug text-emerald-50/90">{label}</dt>
              <dd className="font-serif text-5xl leading-none">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  </section>
);
