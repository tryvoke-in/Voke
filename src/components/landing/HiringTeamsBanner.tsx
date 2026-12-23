import React from "react";
import { Link } from "react-router-dom";
import { Building2, ArrowUpRight, SlidersHorizontal, Terminal, CheckCheck } from "lucide-react";

export const HiringTeamsBanner: React.FC = React.memo(() => {
  return (
    <div className="relative rounded-[32px] sm:rounded-[36px] bg-gradient-to-br from-[#062c1d] via-[#093824] to-[#041c13] border border-emerald-500/25 p-7 sm:p-10 md:p-12 lg:p-14 shadow-[0_25px_65px_rgba(0,40,25,0.22)] overflow-hidden text-white mt-10 sm:mt-14">
      {/* Precision Engineering Cartesian Grid (matching screenshot) */}
      <div
        className="absolute inset-0 pointer-events-none select-none opacity-40 [mask-image:radial-gradient(ellipse_90%_80%_at_50%_50%,#000_40%,transparent_95%)]"
        style={{
          backgroundImage: "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "48px 48px"
        }}
      />

      {/* Atmospheric Ambient Lighting Glows */}
      <div className="absolute -top-32 -left-32 w-80 h-80 bg-emerald-400/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-teal-300/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 lg:gap-12">
        {/* Left Column: Copy & Pills */}
        <div className="max-w-2xl space-y-5">
          {/* Top Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-emerald-300 text-xs font-semibold uppercase tracking-wider backdrop-blur-sm shadow-2xs">
            <Building2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>For Hiring Teams &amp; Tech Recruiters</span>
          </div>

          {/* Main Headline */}
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-normal tracking-tight text-white leading-[1.12]">
            Accelerate Engineering Hiring With <br className="hidden sm:inline" />
            <span className="italic text-emerald-300">
              Adaptive AI Rounds
            </span>
          </h2>

          {/* Subtitle Description */}
          <p className="text-emerald-100/80 text-sm sm:text-base leading-relaxed max-w-xl font-normal">
            Evaluate real-time problem solving, voice reasoning, and code quality before the team round. Custom evaluation rubrics, zero scheduling bottlenecks, and comprehensive candidate dossiers.
          </p>

          {/* 3 Interactive Feature Pills in Same Line with contextual symbols */}
          <div className="flex flex-nowrap items-center gap-2 sm:gap-2.5 pt-1 overflow-x-auto no-scrollbar">
            {[
              { label: "Custom Stack Rubrics", icon: SlidersHorizontal },
              { label: "Live Voice & Code AI", icon: Terminal },
              { label: "Ranked Candidate Dossiers", icon: CheckCheck },
            ].map((chip) => {
              const Icon = chip.icon;
              return (
                <span
                  key={chip.label}
                  className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white/95 text-xs font-medium backdrop-blur-md flex items-center gap-1.5 transition-all duration-200 shadow-2xs whitespace-nowrap shrink-0"
                >
                  <Icon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{chip.label}</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Right Column: CTA & Subtext */}
        <div className="flex flex-col items-start lg:items-end justify-center gap-3 pt-2 lg:pt-0 shrink-0">
          <Link
            to="/hire"
            className="bg-white hover:bg-zinc-100 text-[#003B2D] hover:text-[#0F6B38] font-bold px-8 py-3.5 rounded-full text-base shadow-[0_12px_32px_rgba(0,0,0,0.25)] hover:shadow-[0_16px_40px_rgba(0,0,0,0.35)] hover:scale-105 transition-all duration-300 flex items-center gap-2 group border border-white/20"
          >
            <span>See Voke for Companies</span>
            <ArrowUpRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>

          {/* Trust Subtext */}
          <p className="text-xs text-emerald-200/70 text-left lg:text-right font-normal">
            Trusted by high-growth startups &amp; engineering teams to hire faster
          </p>
        </div>
      </div>
    </div>
  );
});

HiringTeamsBanner.displayName = "HiringTeamsBanner";
export default HiringTeamsBanner;
