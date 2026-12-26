import React from "react";
import { Check } from "lucide-react";

export const STEPS = ["Describe", "Draft", "Publish"] as const;
export type Step = (typeof STEPS)[number];

/** Describe -> Draft -> Publish progress pills shown above the opening form. */
export const Steps: React.FC<{ current: Step }> = ({ current }) => {
  const at = STEPS.indexOf(current);
  return (
    <ol aria-label="Progress" className="flex items-center justify-center gap-1.5 text-sm">
      {STEPS.map((step, i) => (
        <li key={step} aria-current={i === at ? "step" : undefined}
          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 font-medium transition-colors ${
            i === at ? "bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200" : i < at ? "text-[#0F6B38]" : "text-zinc-400"}`}>
          {i < at && <Check className="h-3.5 w-3.5" />}
          {step}
        </li>
      ))}
    </ol>
  );
};
