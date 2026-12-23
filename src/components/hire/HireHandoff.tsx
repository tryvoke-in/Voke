import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, FileText, Layers, Link2, Mic, ShieldCheck } from "lucide-react";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";

const APPLICANTS = [
  ["Ananya Rao", "Just now"],
  ["Kabir Sethi", "4 min"],
  ["Meera Iyer", "9 min"],
  ["Rohan Das", "15 min"],
  ["Sara Khan", "22 min"],
];

const STEPS = [
  { icon: Link2, title: "Candidate opens your link", detail: "From the email or message you already send" },
  { icon: Mic, title: "Voke interviews them", detail: "Your questions, plus follow-ups" },
  { icon: ShieldCheck, title: "Integrity is checked", detail: "Tabs, copy and paste, second screens" },
  { icon: FileText, title: "The report is ready", detail: "Score, recording and transcript" },
];

export const HireHandoff: React.FC = () => (
  <section data-hire-theme="light" className="bg-[#f8faf9] py-24 sm:py-28">
    <div className={CONTAINER}>
      <SectionPill>Fits around your process</SectionPill>
      <SectionHeading strong="Already have a process?" soft="Keep it." />
      <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg">
        Applicants stay where they are today. Add the Voke link to the message you already send them.
      </p>

      <div className="mt-12 grid items-center gap-4 lg:grid-cols-[1fr_72px_1fr] lg:gap-0">
        <div className="self-stretch rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-zinc-200 px-5 py-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700"><Layers className="h-4 w-4" /></span>
            <p className="text-sm font-semibold text-zinc-950">Your ATS or sheet <span className="font-normal text-zinc-500">stays the record</span></p>
          </div>
          <ul className="space-y-2.5 p-5">
            {APPLICANTS.map(([name, time], i) => (
              <li
                key={name}
                className={`flex items-center gap-3 rounded-xl border p-3 ${i === 0 ? "border-[#0F6B38] shadow-[0_0_0_4px_rgba(15,107,56,0.08)]" : "border-zinc-200"}`}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ${i === 0 ? "bg-emerald-50 text-[#0F6B38]" : "bg-zinc-100 text-zinc-500"}`}>
                  {name.split(" ").map((part) => part[0]).join("")}
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-zinc-900">{name}</span>
                  <span className="block text-xs text-zinc-500">Backend Engineer</span>
                </span>
                <span className={`text-xs ${i === 0 ? "font-semibold text-[#0F6B38]" : "text-zinc-500"}`}>{time}</span>
              </li>
            ))}
          </ul>
        </div>

        <div aria-hidden="true" className="flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F6B38] text-white shadow-lg max-lg:rotate-90">
            <ArrowRight className="h-5 w-5" />
          </span>
        </div>

        <div className="self-stretch rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b border-zinc-200 px-5 py-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50">
              <img src="/images/voke_logo_nav.png" alt="" width={22} height={22} className="h-5 w-auto object-contain" />
            </span>
            <p className="text-sm font-semibold text-zinc-950">Voke <span className="font-normal text-zinc-500">runs the interview</span></p>
          </div>
          <ol className="space-y-2.5 p-5">
            {STEPS.map(({ icon: Icon, title, detail }, i) => (
              <motion.li
                key={title}
                initial={{ opacity: 0, x: 14 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ delay: 0.15 + i * 0.18, duration: 0.4 }}
                className="flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-[#fbfcfb] p-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-600/20 bg-emerald-50 text-[#0F6B38]"><Icon className="h-4 w-4" /></span>
                <span>
                  <span className="block text-sm font-semibold text-zinc-900">{title}</span>
                  <span className="block text-xs text-zinc-500">{detail}</span>
                </span>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  </section>
);
