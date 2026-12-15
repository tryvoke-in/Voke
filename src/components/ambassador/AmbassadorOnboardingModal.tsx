import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  Share2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ambassadorService,
  AmbassadorSession,
  CampusAmbassador,
} from "@/services/ambassadorService";

interface AmbassadorOnboardingModalProps {
  open: boolean;
  session: AmbassadorSession;
  ambassador: Omit<CampusAmbassador, "access_password_hash">;
  referralLink: string;
  onComplete: () => void;
}

export const AmbassadorOnboardingModal: React.FC<AmbassadorOnboardingModalProps> = ({
  open,
  session,
  ambassador,
  referralLink,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [copiedItem, setCopiedItem] = useState<string | null>(null);

  // Step 2: Payout UPI & Phone
  const [upiInput, setUpiInput] = useState(ambassador.upi_id || "");
  const [phoneInput, setPhoneInput] = useState(ambassador.phone || "");
  const [savingStep2, setSavingStep2] = useState(false);

  // Step 3: Optional Password Change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [finishing, setFinishing] = useState(false);

  if (!open) return null;

  const goStep = (next: 1 | 2 | 3) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItem(label);
      toast.success(`${label} copied`);
      setTimeout(() => setCopiedItem(null), 1800);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleSaveStep2 = async () => {
    const cleanUpi = upiInput.trim();
    if (cleanUpi && !cleanUpi.includes("@")) {
      toast.error("Enter a valid UPI ID (e.g. yourname@okicici) or clear it to skip.");
      return;
    }
    setSavingStep2(true);
    try {
      await ambassadorService.updateProfileAsync(session, {
        ...(cleanUpi ? { upiId: cleanUpi } : {}),
        ...(phoneInput.trim() ? { phone: phoneInput.trim() } : {}),
      });
      if (cleanUpi) toast.success("Payout details saved");
      goStep(3);
    } catch (err: any) {
      toast.error(err?.message || "Could not save details");
    } finally {
      setSavingStep2(false);
    }
  };

  const markCompleteAndClose = async () => {
    setFinishing(true);
    try {
      if (currentPassword && newPassword) {
        if (newPassword.length < 4) {
          toast.error("New password must be at least 4 characters.");
          setFinishing(false);
          return;
        }
        await ambassadorService.changePasswordAsync(
          session,
          currentPassword,
          newPassword
        );
        toast.success("Password updated");
      }
      await ambassadorService.updateProfileAsync(session, {
        onboardingCompleted: true,
      });
    } catch (err: any) {
      if (err?.message?.includes("password")) {
        toast.error(err.message);
        setFinishing(false);
        return;
      }
    } finally {
      localStorage.setItem(`voke_ambassador_onboarded_${ambassador.id}`, "true");
      setFinishing(false);
      onComplete();
    }
  };

  const commissionText =
    ambassador.commission_type === "flat"
      ? `₹${ambassador.commission_value} per paid upgrade`
      : `${ambassador.commission_value || 40}% commission on every paid upgrade`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Preparing for placements? Try Voke AI for AI mock interviews, DSA prep, and instant feedback.${
      ambassador.coupon_code
        ? ` Use code ${ambassador.coupon_code} for ${ambassador.coupon_discount_percent || 15}% off Pro/Elite!`
        : ""
    } Join here: ${referralLink}`
  )}`;

  const slideVariants = {
    enter: (dir: number) => ({ opacity: 0, x: dir > 0 ? 18 : -18 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => ({ opacity: 0, x: dir > 0 ? -18 : 18 }),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#28211A]/35 backdrop-blur-[3px]">
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="w-full max-w-lg bg-[#FAF7F2] border border-[#E3DACB] rounded-2xl shadow-[0_20px_50px_rgba(40,33,26,0.16)] overflow-hidden text-[#28211A]"
      >
        {/* Top Progress Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#E6DEC8]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <img src="/images/voke_logo.png" alt="Voke" className="w-6 h-6 object-contain" />
              <span className="text-xs font-semibold text-[#6E6358]">
                Partner Onboarding · Step {step} of 3
              </span>
            </div>
            <button
              type="button"
              onClick={markCompleteAndClose}
              className="text-xs font-medium text-[#6E6358] hover:text-[#28211A] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Skip</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Minimal Animated Progress Bar */}
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-1.5 rounded-full bg-[#E6DEC8] overflow-hidden"
              >
                <motion.div
                  initial={false}
                  animate={{ width: step >= idx ? "100%" : "0%" }}
                  transition={{ duration: 0.28, ease: "easeOut" }}
                  className="h-full bg-[#003B2D] rounded-full"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Animated Step Body */}
        <div className="p-6 min-h-[290px] flex flex-col justify-between overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            {step === 1 && (
              <motion.div
                key="step-1"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold text-[#28211A]">
                    Welcome, {ambassador.name.split(" ")[0]}
                  </h2>
                  <p className="text-xs text-[#6E6358] mt-1 leading-relaxed">
                    You&apos;re active for <span className="font-medium text-[#28211A]">{ambassador.college_name}</span> at{" "}
                    <span className="font-semibold text-[#003B2D]">{commissionText}</span>. Share your link or personal coupon with peers on campus.
                  </p>
                </div>

                <div className="space-y-2.5 bg-white border border-[#E3DACB] rounded-xl p-4">
                  <div>
                    <p className="text-[11px] font-semibold text-[#6E6358] uppercase tracking-wider">
                      Your Referral Link
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="flex-1 bg-[#F4EFE6] border border-[#E3DACB] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#28211A] truncate">
                        {referralLink}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleCopy(referralLink, "link")}
                        className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-8 px-3 rounded-lg shrink-0"
                      >
                        {copiedItem === "link" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>

                  {ambassador.coupon_code && (
                    <div className="pt-2 border-t border-[#EFE9DE] flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#6E6358] uppercase tracking-wider">
                          Personal Student Coupon ({ambassador.coupon_discount_percent || 15}% Off)
                        </p>
                        <p className="font-mono text-sm font-bold text-[#003B2D] mt-0.5">
                          {ambassador.coupon_code}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopy(ambassador.coupon_code || "", "coupon")}
                        className="border-[#DDD3C3] bg-[#FAF7F2] hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-8 px-3 rounded-lg"
                      >
                        {copiedItem === "coupon" ? "Copied" : "Copy code"}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="button"
                    onClick={() => goStep(2)}
                    className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 px-4 rounded-lg font-medium"
                  >
                    Continue
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold text-[#28211A]">
                    Set up your payout UPI
                  </h2>
                  <p className="text-xs text-[#6E6358] mt-1 leading-relaxed">
                    Once your pending balance reaches ₹500, you can request a 1-click payout directly to this UPI ID.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      UPI ID
                    </Label>
                    <Input
                      placeholder="yourname@okicici"
                      value={upiInput}
                      onChange={(e) => setUpiInput(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg font-mono focus-visible:ring-[#003B2D]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      WhatsApp / Phone Number (Optional)
                    </Label>
                    <Input
                      placeholder="+91 98XXXXXXXX"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => goStep(1)}
                    className="text-[#6E6358] hover:text-[#28211A] hover:bg-[#EFE9DE] text-xs h-9"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                    Back
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => goStep(3)}
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#3F362D] hover:text-[#28211A] text-xs h-9 rounded-lg"
                    >
                      Skip for now
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingStep2}
                      onClick={handleSaveStep2}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 px-4 rounded-lg font-medium"
                    >
                      {savingStep2 ? "Saving..." : "Save & Continue"}
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold text-[#28211A]">
                    Secure your account &amp; start sharing
                  </h2>
                  <p className="text-xs text-[#6E6358] mt-1 leading-relaxed">
                    Optionally update the temporary password issued by Voke Admin, or jump straight into your dashboard.
                  </p>
                </div>

                <div className="space-y-3 bg-white border border-[#E3DACB] rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#3F362D]">
                      Update Password (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      className="text-[11px] text-[#6E6358] hover:text-[#28211A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showPasswords ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showPasswords ? "Hide" : "Show"}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      type={showPasswords ? "text" : "password"}
                      placeholder="Current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="bg-[#FAF7F2] border-[#DDD3C3] text-[#28211A] text-xs h-9 rounded-lg"
                    />
                    <Input
                      type={showPasswords ? "text" : "password"}
                      placeholder="New password (min 4 chars)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="bg-[#FAF7F2] border-[#DDD3C3] text-[#28211A] text-xs h-9 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => goStep(2)}
                    className="text-[#6E6358] hover:text-[#28211A] hover:bg-[#EFE9DE] text-xs h-9"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                    Back
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(whatsappUrl, "_blank")}
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 rounded-lg"
                    >
                      <Share2 className="w-3.5 h-3.5 mr-1.5 text-[#003B2D]" />
                      Share on WhatsApp
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={finishing}
                      onClick={markCompleteAndClose}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 px-4 rounded-lg font-medium"
                    >
                      {finishing ? "Finishing..." : "Go to Dashboard"}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};
