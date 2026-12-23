import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileSearch, Scale, TriangleAlert, UserCheck } from "lucide-react";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";

const POINTS = [
  { icon: UserCheck, title: "People decide", body: "Voke scores and explains. Who moves forward is always your team's call." },
  { icon: Scale, title: "Same bar for all", body: "Every candidate is measured against the key points and pass mark you set." },
  { icon: FileSearch, title: "Scores you can check", body: "The transcript sits beside the score, with the recording when a camera was on." },
  { icon: TriangleAlert, title: "Warnings are shown", body: "Candidates are told when a tab switch is counted, before it ends their attempt." },
];

export const HireTrust: React.FC = () => (
  <section id="trust" data-hire-theme="light" className="scroll-mt-10 bg-[#f8faf9] py-24 sm:py-28">
    <div className={CONTAINER}>
      <SectionPill>Trust</SectionPill>
      <SectionHeading strong="Fair to candidates." soft="Clear to your team." />
      <div className="mt-6 flex flex-wrap gap-2">
        {[["Privacy Policy", "/privacy"], ["Terms of Service", "/terms"]].map(([label, to]) => (
          <Link key={to} to={to} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[13px] font-medium text-zinc-800 transition-colors hover:border-[#0F6B38] hover:text-[#0F6B38]">
            {label} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        ))}
      </div>
      <div className="mt-12 grid border-l border-t border-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
        {POINTS.map(({ icon: Icon, title, body }) => (
          <div key={title} className="border-b border-r border-zinc-200">
            <div className="p-6">
              <Icon className="h-6 w-6 text-[#0F6B38]" strokeWidth={1.6} />
              <h3 className="mt-5 font-serif text-2xl text-zinc-950">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 lg:min-h-[92px]">{body}</p>
            </div>
            <div aria-hidden="true" className="h-10 bg-[repeating-linear-gradient(to_right,rgba(15,107,56,0.16)_0_1px,transparent_1px_9px)]" />
          </div>
        ))}
      </div>
    </div>
  </section>
);
