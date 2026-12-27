import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { InterviewerVoice } from "@/components/interview/InterviewerVoice";
import { FeedbackFormDialog } from "./FeedbackFormDialog";

interface InterviewGateProps {
  credits: number;
  hasGivenFeedback: boolean;
  isPremium: boolean;
  onFeedbackSuccess?: () => void;
  grantFeedbackCredits?: () => Promise<boolean>;
}

// Keep in step with the plans on the pricing page.
const PLANS = [
  {
    name: "Voke Pro",
    price: "₹399",
    points: ["4 Pro interviews", "Voice and body language analysis", "Detailed report after each one"],
    cta: "Choose Pro",
    highlighted: true,
  },
  {
    name: "Voke Elite",
    price: "₹599",
    points: ["4 company interviews, up to 16 rounds", "2 Pro interviews included", "Resume help and a verified scorecard"],
    cta: "Choose Elite",
    highlighted: false,
  },
];

const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-emerald-400";

/** Shown in place of an interview once the free credits are used. */
export const InterviewGate = ({
  credits,
  hasGivenFeedback,
  isPremium,
  onFeedbackSuccess,
  grantFeedbackCredits,
}: InterviewGateProps) => {
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  // If premium or has credits, don't show the gate
  if (isPremium || credits > 0) return null;

  const handleGrantSuccess = () => {
    setShowFeedbackModal(false);
    onFeedbackSuccess?.();
  };

  return (
    // Wraps by available width, so it also fits inside narrow pages.
    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-8 lg:gap-12">
      <div className="relative h-52 min-w-0 flex-[1_1_20rem] overflow-hidden rounded-3xl shadow-[0_24px_60px_-20px_rgba(20,30,20,0.45)] sm:h-72 lg:h-[30rem]">
        <InterviewerVoice mood="idle" />
        <p className="absolute inset-x-4 bottom-4 text-center text-sm font-medium text-white/80 sm:bottom-6">
          Ready for your next interview
        </p>
      </div>

      <div className="min-w-0 flex-[1.25_1_22rem]">
        <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
          {hasGivenFeedback ? "You've used all your free interviews" : "Get 2 more free interviews"}
        </h1>
        <p className="mt-3 max-w-prose text-pretty text-base leading-relaxed text-muted-foreground">
          {hasGivenFeedback
            ? "Pick a plan to keep practising. Your past reports stay on your dashboard."
            : "You've used your free interview. Tell us how it went and we'll add 2 more to your account right away. It takes about a minute."}
        </p>

        {hasGivenFeedback ? (
          <>
            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={cn(
                    "flex flex-col rounded-2xl border bg-card p-5",
                    plan.highlighted ? "border-[#0F6B38] dark:border-emerald-500/70" : "border-border"
                  )}
                >
                  <h2 className="text-base font-semibold text-foreground">{plan.name}</h2>
                  <p className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight text-foreground">{plan.price}</span>
                    <span className="text-sm text-muted-foreground">for 30 days</span>
                  </p>
                  <ul className="mb-6 mt-4 space-y-2.5">
                    {plan.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm leading-snug text-foreground/85">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F6B38] dark:text-emerald-400" strokeWidth={2.5} />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to="/pricing"
                    className={cn(
                      "mt-auto flex h-12 items-center justify-center rounded-xl text-sm font-semibold transition-colors",
                      FOCUS,
                      plan.highlighted
                        ? "bg-[#0F6B38] text-white hover:bg-[#0B572D]"
                        : "border border-border text-foreground hover:bg-muted"
                    )}
                  >
                    {plan.cta}
                  </Link>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              One-time payment, no automatic renewal.{" "}
              <Link to="/daily-challenge" className={cn("rounded font-medium text-foreground underline underline-offset-4 hover:no-underline", FOCUS)}>
                Practise coding for free
              </Link>
            </p>
          </>
        ) : (
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <button
              type="button"
              onClick={() => setShowFeedbackModal(true)}
              className={cn(
                "group flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#0F6B38] px-8 text-base font-semibold text-white transition-colors hover:bg-[#0B572D] sm:w-auto",
                FOCUS
              )}
            >
              Give feedback
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            <Link to="/pricing" className={cn("mx-auto rounded text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:mx-0", FOCUS)}>
              See paid plans
            </Link>
          </div>
        )}
      </div>

      <FeedbackFormDialog
        open={showFeedbackModal}
        onOpenChange={setShowFeedbackModal}
        onSuccess={handleGrantSuccess}
        grantFeedbackCredits={grantFeedbackCredits}
      />
    </div>
  );
};
