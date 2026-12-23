import React from "react";
import { Link } from "react-router-dom";
import { SALES_EMAIL } from "./content";

const LINK = "text-sm text-zinc-600 transition-colors hover:text-[#0F6B38]";

export const HireFooter: React.FC = () => (
  <footer data-hire-theme="light" className="relative overflow-hidden bg-[#f8faf9] pt-20">
    <div className="mx-auto grid max-w-[1120px] gap-12 px-5 sm:px-8 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <div>
        <Link to="/hire" className="inline-flex items-center gap-2.5 text-zinc-950">
          <img src="/images/voke_logo_nav.png" alt="" width={30} height={30} className="-mx-1 h-9 w-auto object-contain" />
          <span className="text-xl font-extrabold tracking-tight">Voke</span>
        </Link>
        <p className="mt-4 font-serif text-2xl text-zinc-900">The first interview, done for you.</p>
        <p className="mt-6 text-[13px] text-zinc-500">© {new Date().getFullYear()} Voke AI. All rights reserved.</p>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-zinc-950">For companies</h2>
        <ul className="mt-4 space-y-3">
          <li><a href="#stages" className={LINK}>How it works</a></li>
          <li><a href="#trust" className={LINK}>Trust</a></li>
          <li><a href="#faq" className={LINK}>FAQ</a></li>
          <li><a href="#book" className={LINK}>Book a demo</a></li>
        </ul>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-zinc-950">For candidates</h2>
        <ul className="mt-4 space-y-3">
          <li><Link to="/" className={LINK}>Mock interviews</Link></li>
          <li><Link to="/companies" className={LINK}>Company questions</Link></li>
          <li><Link to="/pricing" className={LINK}>Pricing</Link></li>
        </ul>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-zinc-950">Voke</h2>
        <ul className="mt-4 space-y-3">
          <li><Link to="/about" className={LINK}>About</Link></li>
          <li><a href="https://www.linkedin.com/company/vokeaii/" target="_blank" rel="noopener noreferrer" className={LINK}>LinkedIn</a></li>
          <li><a href={`mailto:${SALES_EMAIL}`} className={LINK}>Email us</a></li>
          <li><Link to="/privacy" className={LINK}>Privacy</Link></li>
          <li><Link to="/terms" className={LINK}>Terms</Link></li>
        </ul>
      </div>
    </div>
    <div aria-hidden="true" className="relative mt-14 select-none">
      <svg viewBox="0 0 1120 290" className="relative mx-auto block w-full max-w-[1200px]">
        <text x="560" y="285" textAnchor="middle" fontSize="390" fontWeight="800" letterSpacing="-14" fontFamily="Inter, sans-serif" fill="#f8faf9" stroke="#0F6B38" strokeWidth="2.6" paintOrder="stroke">Voke</text>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-emerald-300/40 to-transparent" />
    </div>
  </footer>
);
