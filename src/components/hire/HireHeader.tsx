import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";

type HeaderTheme = "hero" | "light" | "dark";

const LINKS = [
  { label: "Why Voke", href: "#why" },
  { label: "How it works", href: "#stages" },
  { label: "Trust", href: "#trust" },
  { label: "FAQ", href: "#faq" },
];

const SHELL: Record<HeaderTheme, string> = {
  hero: "border-transparent bg-transparent text-white",
  light: "border-zinc-200/80 bg-white/85 text-zinc-900 shadow-[0_10px_30px_rgba(6,44,29,0.10)] backdrop-blur-xl",
  dark: "border-white/[0.12] bg-[#101513]/85 text-white shadow-[0_10px_30px_rgba(0,0,0,0.4)] backdrop-blur-xl",
};

export const HireHeader: React.FC = () => {
  const [theme, setTheme] = useState<HeaderTheme>("hero");
  const [open, setOpen] = useState(false);

  // The bar takes its colours from whichever section is passing underneath it.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      if (window.scrollY < 24) {
        setTheme("hero");
        return;
      }
      let next: HeaderTheme = "dark";
      document.querySelectorAll<HTMLElement>("[data-hire-theme]").forEach((section) => {
        const { top, bottom } = section.getBoundingClientRect();
        if (top <= 40 && bottom > 40) next = section.dataset.hireTheme as HeaderTheme;
      });
      setTheme(next);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const isLight = theme === "light" || open;
  const shell = open ? SHELL.light : SHELL[theme];

  return (
    <header className="fixed inset-x-0 top-2 z-50 px-3 sm:px-5">
      <div className={`mx-auto max-w-[1128px] rounded-2xl border transition-colors duration-300 ${shell}`}>
        <div className="flex h-14 items-center justify-between gap-4 px-3 sm:px-4">
          <Link to="/hire" className="flex items-center gap-2.5" aria-label="Voke for Companies">
            <img src="/images/voke_logo_nav.png" alt="" width={30} height={30} className="-mx-1 h-9 w-auto object-contain" />
            <span className="text-lg font-extrabold tracking-tight">Voke</span>
            <span
              className={`hidden whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold sm:inline md:hidden lg:inline ${isLight ? "bg-emerald-50 text-[#0F6B38]" : "bg-white/[0.12] text-emerald-100"
                }`}
            >
              for Companies
            </span>
          </Link>

          <nav aria-label="Page sections" className="hidden items-center gap-4 text-[13.5px] font-medium md:flex lg:gap-7">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} className="whitespace-nowrap opacity-85 transition-opacity hover:opacity-100">
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className={`hidden h-9 items-center rounded-xl border px-3.5 text-[13px] font-medium transition-colors lg:inline-flex ${isLight
                ? "border-zinc-200 bg-white hover:bg-zinc-50"
                : "border-white/25 bg-white/10 hover:bg-white/20"
                }`}
            >
              For Candidates
            </Link>
            <Link
              to="/hire/signup?mode=signin"
              className="hidden h-9 items-center whitespace-nowrap rounded-xl px-2 text-[13px] font-semibold opacity-90 hover:opacity-100 sm:inline-flex lg:px-3"
            >
              Sign in
            </Link>
            <Link
              to="/hire/signup"
              className={`hidden h-9 items-center whitespace-nowrap rounded-xl border px-3.5 text-[13px] font-semibold transition-colors sm:inline-flex ${isLight
                ? "border-[#0F6B38] text-[#0F6B38] hover:bg-emerald-50"
                : "border-white/40 text-white hover:bg-white/15"
                }`}
            >
              Sign up
            </Link>
            <a
              href="#book"
              onClick={() => setOpen(false)}
              className={`inline-flex h-9 items-center whitespace-nowrap rounded-xl px-4 text-[13px] font-semibold text-white transition-colors ${theme === "hero" && !open ? "bg-[#07130e] hover:bg-black" : "bg-[#0F6B38] hover:bg-[#0B572D]"
                }`}
            >
              Book a Demo
            </a>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="flex h-10 w-10 items-center justify-center md:hidden"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav aria-label="Page sections" className="flex flex-col border-t border-zinc-200 px-4 py-2 md:hidden">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="py-3 text-base font-medium">
                {link.label}
              </a>
            ))}
            <Link to="/hire/signup?mode=signin" className="py-3 text-base font-semibold text-[#0F6B38]">
              Sign in
            </Link>
            <Link to="/hire/signup" className="py-3 text-base font-semibold text-[#0F6B38]">
              Sign up
            </Link>
            <Link to="/" className="py-3 text-base font-medium text-[#0F6B38]">
              For Candidates
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
};
