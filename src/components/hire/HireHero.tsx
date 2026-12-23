import React from "react";
import { ArrowRight } from "lucide-react";
import { DemoButton, CONTAINER } from "./shared";
import { ProductDemo } from "./ProductDemo";

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E\")";

const ROLES = ["Engineering", "Data & AI", "Product", "Design", "Marketing", "Campus hiring"];

export const HireHero: React.FC = () => (
  <section id="top" data-hire-theme="dark" className="relative overflow-hidden bg-[#f8faf9] pb-20 sm:pb-28">
    {/* Green light field that dissolves into the page behind the product window */}
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 h-[1080px] [mask-image:linear-gradient(to_bottom,#000_72%,transparent)]"
      style={{
        background:
          "radial-gradient(60% 45% at 78% 62%, rgba(52,168,103,0.75), transparent 70%), radial-gradient(45% 40% at 18% 78%, rgba(22,130,84,0.8), transparent 70%), radial-gradient(38% 30% at 34% 18%, rgba(20,120,76,0.6), transparent 70%), linear-gradient(160deg, #02241a 0%, #053b2a 42%, #0b5a3a 100%)",
      }}
    >
      <div className="absolute inset-0 bg-[linear-gradient(118deg,transparent_22%,rgba(167,243,208,0.10)_34%,transparent_46%,rgba(167,243,208,0.08)_60%,transparent_72%)]" />
      <div className="absolute inset-0 opacity-[0.13] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </div>
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-[420px] bg-[repeating-linear-gradient(to_right,rgba(15,107,56,0.10)_0_1px,transparent_1px_12px)] [mask-image:linear-gradient(to_bottom,transparent,#000_60%,transparent)]"
    />

    <div className="relative z-10 pt-28 sm:pt-32">
      <div className={`${CONTAINER} text-center text-white`}>
        <a
          href="#stages"
          className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[13px] transition-colors hover:bg-white/20"
        >
          <span className="font-semibold">For hiring teams</span>
          <span className="h-3 w-px bg-white/30" />
          See how it works
          <ArrowRight className="h-3.5 w-3.5" />
        </a>

        <h1 className="mx-auto mt-6 max-w-4xl font-serif text-[3.25rem] font-normal leading-[0.98] tracking-tight sm:text-7xl lg:text-[5.5rem]">
          The first interview,
          <br />
          <span className="italic text-emerald-200">done for you.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-emerald-50/90 sm:text-lg">
          Voke interviews every applicant by voice, video and code, then shows your team who is worth meeting.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <DemoButton tone="white" className="h-12 px-6 text-[15px]" />
          <a
            href="#stages"
            className="inline-flex h-12 items-center rounded-xl border border-white/25 bg-[#07130e]/60 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#07130e]/90"
          >
            How it works
          </a>
        </div>

        <p className="mt-14 text-sm font-medium text-white/90">Interviews for</p>
      </div>
      <div className="mt-3 border-y border-white/15">
        <ul className="mx-auto grid max-w-[1120px] grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {ROLES.map((role) => (
            <li key={role} className="flex h-14 items-center justify-center border-white/15 font-serif text-xl text-white/90 lg:border-l lg:first:border-l-0">
              {role}
            </li>
          ))}
        </ul>
      </div>

      <div className={`${CONTAINER} mt-14 sm:mt-16`}>
        <ProductDemo />
      </div>
    </div>
  </section>
);
