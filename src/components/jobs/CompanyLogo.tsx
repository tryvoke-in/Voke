import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const KNOWN_DOMAINS: Record<string, string> = {
  elevenlabs: "elevenlabs.io",
  lemonio: "lemon.io",
  forwardtelecom: "forward.com",
};

/** A company's logo, or its first letter when no logo is found. */
export function CompanyLogo({ company, className }: { company: string; className?: string }) {
  const key = company.toLowerCase().replace(/[^a-z0-9]/g, "");
  const domain = KNOWN_DOMAINS[key] || `${key}.com`;
  const sources = [
    `https://img.logo.dev/${domain}?token=pk_X-1ZO13GSgeOoUrIuJ6BeA&size=128&format=png`,
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
  ];
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setAttempt(0);
    setLoaded(false);
  }, [domain]);

  return (
    <span
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white font-semibold text-[#2A251C]",
        className
      )}
    >
      {!loaded && (company.trim()[0] || "?").toUpperCase()}
      {key && attempt < sources.length && (
        <img
          src={sources[attempt]}
          alt=""
          onLoad={() => setLoaded(true)}
          onError={() => setAttempt((n) => n + 1)}
          className={cn("absolute inset-0 h-full w-full object-contain p-1.5", !loaded && "opacity-0")}
        />
      )}
    </span>
  );
}
