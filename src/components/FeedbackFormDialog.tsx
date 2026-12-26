import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { Star, Send, Check, CheckCircle, Sparkles, Loader2, ArrowLeft, ArrowRight, GraduationCap, Lock } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface FeedbackFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  grantFeedbackCredits?: () => Promise<boolean>;
  compulsory?: boolean;
  compulsoryNotice?: string;
  collegeContext?: {
    collegeName?: string;
    driveTitle?: string;
    studentEmail?: string;
    driveId?: string;
  };
}

const STEPS = ["Experience", "Assessment", "Insights"];
const RATING_WORDS = ["Tap a star to rate", "Needs a lot of work", "Below expectations", "Okay", "Very good and helpful", "Outstanding and realistic!"];

type Choice = { value: string; label: string };

/** One-tap answers in place of a dropdown. The stored value is unchanged. */
const Choices = ({ question, options, isOn, onPick, multiple = false }: {
  question: string;
  options: Choice[];
  isOn: (value: string) => boolean;
  onPick: (value: string) => void;
  multiple?: boolean;
}) => (
  <fieldset className="space-y-2.5">
    <legend className="mb-2.5 text-sm font-semibold text-foreground">{question}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role={multiple ? "checkbox" : "radio"}
          aria-checked={isOn(value)}
          onClick={() => onPick(value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-card",
            isOn(value)
              ? "border-[#0F6B38] bg-[#0F6B38] text-white shadow-md shadow-[#0F6B38]/25"
              : "border-border bg-background/60 text-foreground/80 hover:border-[#0F6B38]/50 hover:bg-[#0F6B38]/5"
          )}
        >
          {isOn(value) && <Check className="h-3.5 w-3.5" />}
          {label}
        </button>
      ))}
    </div>
  </fieldset>
);

export const FeedbackFormDialog = ({
  open,
  onOpenChange,
  onSuccess,
  grantFeedbackCredits,
  compulsory = false,
  compulsoryNotice,
  collegeContext,
}: FeedbackFormDialogProps) => {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Step 1 State: Experience & Ratings
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [technicalPerformance, setTechnicalPerformance] = useState("");
  const [difficultyLevel, setDifficultyLevel] = useState("");
  const [recommended, setRecommended] = useState("");

  // Step 2 State: Modes & AI Feedback
  const [modesPracticed, setModesPracticed] = useState<string[]>([]);
  const [feedbackHelpfulness, setFeedbackHelpfulness] = useState("");
  const [valuableFeedbackPart, setValuableFeedbackPart] = useState("");

  // Step 3 State: Text Written Insights
  const [liked, setLiked] = useState("");
  const [improvements, setImprovements] = useState("");
  const [inputIssues, setInputIssues] = useState("");
  const [bugsFaced, setBugsFaced] = useState("");

  // Reset form when opened / closed
  const resetForm = () => {
    setStep(1);
    setRating(0);
    setHoverRating(0);
    setTechnicalPerformance("");
    setDifficultyLevel("");
    setRecommended("");
    setModesPracticed([]);
    setFeedbackHelpfulness("");
    setValuableFeedbackPart("");
    setLiked("");
    setImprovements("");
    setInputIssues("");
    setBugsFaced("");
    setSubmitted(false);
  };

  // Prevent closing window / reloading before mandatory feedback is submitted
  useEffect(() => {
    if (!open || !compulsory || submitted) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Please submit your mandatory interview feedback before closing this page.";
      return "Please submit your mandatory interview feedback before closing this page.";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [open, compulsory, submitted]);

  const handleClose = (newOpen: boolean) => {
    if (!newOpen && compulsory && !submitted) {
      toast({
        title: "Mandatory Feedback",
        description: "Please complete and submit your interview feedback to finish.",
        variant: "destructive",
      });
      return;
    }
    onOpenChange(newOpen);
    if (!newOpen) {
      setTimeout(resetForm, 300);
    }
  };

  const handleModeChange = (mode: string, checked: boolean) => {
    if (checked) {
      setModesPracticed((prev) => [...prev, mode]);
    } else {
      setModesPracticed((prev) => prev.filter((m) => m !== mode));
    }
  };

  const nextStep = () => {
    if (step === 1) {
      if (rating === 0) {
        toast({
          title: "Rating required",
          description: "Please select a star rating before proceeding.",
          variant: "destructive",
        });
        return;
      }
      if (!technicalPerformance) {
        toast({
          title: "Technical performance required",
          description: "Please select a technical performance rating before proceeding.",
          variant: "destructive",
        });
        return;
      }
      if (!difficultyLevel) {
        toast({
          title: "Difficulty level required",
          description: "Please select a difficulty level before proceeding.",
          variant: "destructive",
        });
        return;
      }
      if (!recommended) {
        toast({
          title: "Recommendation required",
          description: "Please indicate if you would recommend Voke to a friend.",
          variant: "destructive",
        });
        return;
      }
    }

    if (step === 2) {
      if (modesPracticed.length === 0) {
        toast({
          title: "Interview modes required",
          description: "Please select at least one interview mode you practiced.",
          variant: "destructive",
        });
        return;
      }
      if (!feedbackHelpfulness) {
        toast({
          title: "Feedback helpfulness required",
          description: "Please select how helpful the AI feedback was.",
          variant: "destructive",
        });
        return;
      }
      if (!valuableFeedbackPart) {
        toast({
          title: "Valuable feedback part required",
          description: "Please select which part of the feedback was most valuable.",
          variant: "destructive",
        });
        return;
      }
    }

    setStep((prev) => prev + 1);
  };

  const prevStep = () => {
    setStep((prev) => prev - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const finalLiked = liked.trim() || "Constructive and realistic interview experience.";
    const finalImprovements = improvements.trim() || "No specific improvements needed, session went smoothly.";
    const finalInputIssues = inputIssues.trim() || "None";
    const finalBugs = bugsFaced.trim() || "None";

    setIsSubmitting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

      // Insert extended feedback into Supabase if user exists
      const feedbackLiked = collegeContext
        ? `[College Assessment: ${collegeContext.collegeName || 'Placement Drive'}${collegeContext.driveTitle ? ` - ${collegeContext.driveTitle}` : ''}] ${finalLiked}`
        : finalLiked;

      const effectiveModes = modesPracticed.length > 0
        ? modesPracticed
        : (collegeContext ? ["Voice & Video Call", "Coding Assessment"] : ["Voice-based Interview"]);

      // 1. Attempt user_feedback table insert if user authenticated
      if (user?.id) {
        try {
          const { error: insertErr } = await supabase.from("user_feedback").insert([
            {
              user_id: user.id,
              rating,
              liked: feedbackLiked,
              improvements: improvements.trim() || null,
              modes_practiced: effectiveModes,
              technical_performance: technicalPerformance || null,
              difficulty_level: difficultyLevel || null,
              feedback_helpfulness: feedbackHelpfulness || null,
              valuable_feedback_part: valuableFeedbackPart || null,
              input_issues: inputIssues.trim() || null,
              recommended: recommended || null,
              bugs_faced: bugsFaced.trim() || null,
            },
          ]);
          if (insertErr) {
            console.warn("[Feedback] user_feedback insert notice:", insertErr);
          }
        } catch (dbErr) {
          console.warn("[Feedback] user_feedback insert exception:", dbErr);
        }
      }

      // 2. ALWAYS save to Supabase waitlist table (status: 'interview_feedback')
      // This guarantees cross-device persistence in Supabase even for unauthenticated / college guest users
      try {
        const feedbackPayload = {
          rating,
          liked: feedbackLiked,
          improvements: finalImprovements,
          modes_practiced: effectiveModes,
          technical_performance: technicalPerformance,
          difficulty_level: difficultyLevel,
          feedback_helpfulness: feedbackHelpfulness,
          valuable_feedback_part: valuableFeedbackPart,
          input_issues: finalInputIssues,
          recommended,
          bugs_faced: finalBugs,
          collegeContext: collegeContext || null,
          studentEmail: collegeContext?.studentEmail || user?.email || "anonymous_student",
          studentName: user?.user_metadata?.full_name || collegeContext?.studentEmail?.split("@")[0] || "Interview Student",
          userId: user?.id || null,
          submittedAt: new Date().toISOString()
        };

        const { error: waitlistInsertErr } = await supabase.from("waitlist").insert({
          email: collegeContext?.studentEmail || user?.email || `feedback-${Date.now()}@voke.internal`,
          college_name: collegeContext?.collegeName || collegeContext?.driveTitle || "Platform Interview",
          phone_number: JSON.stringify(feedbackPayload),
          status: "interview_feedback"
        });
        if (waitlistInsertErr) {
          console.warn("[Feedback] waitlist backup insert notice:", waitlistInsertErr);
        }
      } catch (waitlistErr) {
        console.warn("[Feedback] waitlist backup insert notice:", waitlistErr);
      }

      // 3. Mark drive feedback completed in localStorage
      if (collegeContext?.driveId) {
        try {
          localStorage.setItem(`voke_feedback_submitted_${collegeContext.driveId}`, "true");
          if (collegeContext.studentEmail) {
            localStorage.setItem(`voke_feedback_submitted_${collegeContext.driveId}_${collegeContext.studentEmail.toLowerCase()}`, "true");
          }
        } catch (e) { }
      }

      // 4. Save local backup in localStorage
      try {
        const backupFeedback = {
          rating,
          liked: feedbackLiked,
          improvements: finalImprovements,
          modes_practiced: effectiveModes,
          technical_performance: technicalPerformance,
          difficulty_level: difficultyLevel,
          feedback_helpfulness: feedbackHelpfulness,
          valuable_feedback_part: valuableFeedbackPart,
          input_issues: finalInputIssues,
          recommended,
          bugs_faced: finalBugs,
          collegeContext: collegeContext || null,
          timestamp: new Date().toISOString(),
        };
        const existingBackup = JSON.parse(localStorage.getItem("voke_feedback_backup") || "[]");
        existingBackup.push(backupFeedback);
        localStorage.setItem("voke_feedback_backup", JSON.stringify(existingBackup));
      } catch (e) { }

      // 5. Grant feedback credits if eligible
      if (grantFeedbackCredits) {
        try {
          const granted = await grantFeedbackCredits();
          if (granted) {
            toast({
              title: "🎉 Credits Unlocked!",
              description: "You've earned 2 bonus mock interview credits.",
            });
          }
        } catch (e) { }
      }

      toast({
        title: "Feedback Recorded Successfully!",
        description: collegeContext 
          ? "Your institutional assessment feedback has been securely synchronized." 
          : "Thank you for helping us improve Voke.",
      });

      setSubmitted(true);
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      console.error("Feedback submit error:", err);
      // Guarantee progress even on local unexpected error
      setSubmitted(true);
      if (onSuccess) {
        onSuccess();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const pick = (set: (value: string) => void, current: string) => ({
    isOn: (value: string) => value === current,
    onPick: set,
  });
  const shownRating = hoverRating || rating;
  const writtenQuestions = [
    { id: "liked", label: "What did you like the most?", placeholder: "e.g. Realistic voice, clear questions, instant feedback", value: liked, set: setLiked },
    { id: "improvements", label: "What should we improve?", placeholder: "e.g. Hints, an answer timer, more follow-ups", value: improvements, set: setImprovements },
    { id: "inputIssues", label: "Any mic, video or audio issues?", placeholder: "e.g. None, or mic delay on question 2", value: inputIssues, set: setInputIssues },
    { id: "bugsFaced", label: "Any glitches or bugs?", placeholder: "e.g. None, or a button that did not respond", value: bugsFaced, set: setBugsFaced },
  ];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={cn(
          "flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-3xl border-border bg-card p-0 text-foreground shadow-2xl focus:outline-none focus-visible:outline-none sm:rounded-3xl [&>button]:z-20 [&>button]:text-white",
          compulsory && "[&>button]:hidden"
        )}
        onPointerDownOutside={(e) => {
          if (compulsory && !submitted) {
            e.preventDefault();
          }
        }}
        onEscapeKeyDown={(e) => {
          if (compulsory && !submitted) {
            e.preventDefault();
          }
        }}
      >
        {!submitted ? (
          <>
            {/* Header */}
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#0B4F2A] via-[#0F6B38] to-[#15935A] px-6 pb-5 pt-6 text-white sm:px-8">
              <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-20 right-24 h-36 w-36 rounded-full bg-white/[0.07]" />
              <DialogHeader className="relative flex-row items-center gap-4 space-y-0 text-left">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                  {collegeContext ? <GraduationCap className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
                </div>
                <div className="min-w-0 space-y-1">
                  <DialogTitle className="text-xl font-bold leading-tight sm:text-2xl">
                    {collegeContext ? "How was your interview?" : "Help us improve Voke"}
                  </DialogTitle>
                  <DialogDescription className="text-xs leading-relaxed text-white/80">
                    {collegeContext
                      ? [collegeContext.collegeName, collegeContext.driveTitle].filter(Boolean).join(" · ") || "Your assessment"
                      : "Share your feedback and unlock 2 bonus mock interviews."}
                  </DialogDescription>
                </div>
              </DialogHeader>

              {/* Progress */}
              <ol className="relative mt-5 grid grid-cols-3 gap-2">
                {STEPS.map((label, i) => (
                  <li key={label} aria-current={step === i + 1 ? "step" : undefined}>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                      <div className={cn("h-full rounded-full bg-white transition-all duration-500", step > i ? "w-full" : "w-0")} />
                    </div>
                    <span className={cn("mt-1.5 block text-[11px] font-semibold", step === i + 1 ? "text-white" : "text-white/60")}>
                      {i + 1}. {label}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Questions */}
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
              className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6 sm:px-8"
            >
              {step === 1 && (
                <>
                  <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-b from-amber-400/10 to-transparent px-4 py-4 text-center">
                    <p className="text-sm font-semibold">Your overall experience</p>
                    <div className="my-2 flex items-center justify-center gap-1 sm:gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`${star} star${star > 1 ? "s" : ""}`}
                          aria-pressed={rating === star}
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          className="rounded-lg p-1 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <Star
                            className={cn(
                              "h-10 w-10 transition-colors",
                              star <= shownRating ? "fill-amber-400 text-amber-400" : "fill-muted text-muted-foreground/30"
                            )}
                          />
                        </button>
                      ))}
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">{RATING_WORDS[shownRating]}</p>
                  </div>

                  <Choices
                    question="How did the platform perform?"
                    options={[
                      { value: "Excellent (Smooth, no lag)", label: "Smooth, no lag" },
                      { value: "Good (Minor hiccups but usable)", label: "Minor hiccups" },
                      { value: "Average (Slow loading/latency issues)", label: "Slow at times" },
                      { value: "Poor (Glitchy/Unusable)", label: "Glitchy" },
                    ]}
                    {...pick(setTechnicalPerformance, technicalPerformance)}
                  />
                  <Choices
                    question="How difficult was the interview?"
                    options={[
                      { value: "Too Easy", label: "Too easy" },
                      { value: "Just Right / Realistic", label: "Just right" },
                      { value: "Too Hard / Stressful", label: "Too hard" },
                    ]}
                    {...pick(setDifficultyLevel, difficultyLevel)}
                  />
                  <Choices
                    question="Would you recommend Voke to classmates and colleagues?"
                    options={[
                      { value: "Definitely", label: "Definitely" },
                      { value: "Maybe", label: "Maybe" },
                      { value: "No", label: "Not yet" },
                    ]}
                    {...pick(setRecommended, recommended)}
                  />
                </>
              )}

              {step === 2 && (
                <>
                  <Choices
                    multiple
                    question="Which interview modes did you practice today?"
                    options={[
                      { value: "Video-based Interview", label: "Video interview" },
                      { value: "Voice-based Interview", label: "Voice interview" },
                      { value: "Coding Assessment", label: "Coding" },
                    ]}
                    isOn={(mode) => modesPracticed.includes(mode)}
                    onPick={(mode) => handleModeChange(mode, !modesPracticed.includes(mode))}
                  />
                  <Choices
                    question="How helpful was the AI feedback and score?"
                    options={[
                      { value: "Extremely helpful (Actionable insights)", label: "Very helpful" },
                      { value: "Somewhat helpful (Good to know, but needed more depth)", label: "Somewhat helpful" },
                      { value: "Not helpful (Too vague or inaccurate)", label: "Not helpful" },
                    ]}
                    {...pick(setFeedbackHelpfulness, feedbackHelpfulness)}
                  />
                  <Choices
                    question="Which part was most valuable?"
                    options={[
                      { value: "Technical Accuracy / Answer Content", label: "Answer content" },
                      { value: "Communication & Tone Analysis", label: "Communication and tone" },
                      { value: "Body Language & Eye Contact", label: "Body language" },
                      { value: "Confidence & Pacing Metrics", label: "Confidence and pacing" },
                    ]}
                    {...pick(setValuableFeedbackPart, valuableFeedbackPart)}
                  />
                </>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">These are optional. A line or two helps a lot.</p>
                  {writtenQuestions.map(({ id, label, placeholder, value, set }) => (
                    <div key={id} className="space-y-1.5">
                      <Label htmlFor={id} className="text-sm font-semibold">{label}</Label>
                      <Textarea
                        id={id}
                        placeholder={placeholder}
                        value={value}
                        onChange={(e) => set(e.target.value)}
                        className="min-h-[64px] resize-none rounded-2xl border-border bg-background/60 text-sm focus-visible:ring-[#0F6B38]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </motion.div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border/70 bg-card px-6 py-4 sm:px-8">
              <div className="flex gap-3">
                {step > 1 && (
                  <Button type="button" variant="outline" onClick={prevStep} className="h-12 gap-1.5 rounded-2xl px-5 font-semibold">
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={step < 3 ? nextStep : handleSubmit}
                  disabled={isSubmitting}
                  className="h-12 flex-1 gap-2 rounded-2xl bg-[#0F6B38] font-semibold text-white shadow-lg shadow-[#0F6B38]/25 hover:bg-[#0B5A2F]"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : step < 3 ? (
                    <>Continue <ArrowRight className="h-4 w-4" /></>
                  ) : (
                    <>{collegeContext ? "Submit and view results" : "Submit and unlock"} <Send className="h-4 w-4" /></>
                  )}
                </Button>
              </div>
              {compulsory && (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
                  <Lock className="h-3 w-3 shrink-0" />
                  {compulsoryNotice || "Submit this to see your evaluation results"}
                </p>
              )}
            </div>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", duration: 0.4 }}
            className="space-y-5 overflow-y-auto px-6 py-10 text-center sm:px-8"
          >
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#0F6B38]/10 text-[#0F6B38] ring-8 ring-[#0F6B38]/5 dark:text-emerald-400">
              <CheckCircle className="h-10 w-10" />
            </div>
            <div className="space-y-2">
              <DialogTitle className="text-2xl font-bold">Thank you!</DialogTitle>
              <DialogDescription className="text-sm leading-relaxed">
                {collegeContext
                  ? `Your feedback is saved and your scorecard has been shared with ${collegeContext.collegeName || "your college placement cell"}.`
                  : "Your feedback helps us make Voke better. You have 2 free mock interviews waiting."}
              </DialogDescription>
            </div>
            <Button
              onClick={() => {
                if (onSuccess) onSuccess();
                onOpenChange(false);
              }}
              className="h-12 w-full rounded-2xl bg-[#0F6B38] font-semibold text-white hover:bg-[#0B5A2F]"
            >
              {collegeContext ? "View my results" : "Let's go"}
            </Button>
          </motion.div>
        )}
      </DialogContent>
    </Dialog>
  );
};
