import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { ambassadorService } from "@/services/ambassadorService";

const LIGHT_THEME_VARS: React.CSSProperties = {
  ["--background" as any]: "38 42% 93.5%",
  ["--foreground" as any]: "28 20% 14%",
  ["--card" as any]: "38 36% 97.5%",
  ["--card-foreground" as any]: "28 20% 14%",
  ["--popover" as any]: "38 36% 97.5%",
  ["--popover-foreground" as any]: "28 20% 14%",
  ["--primary" as any]: "165 100% 12%",
  ["--primary-foreground" as any]: "0 0% 100%",
  ["--secondary" as any]: "36 28% 88%",
  ["--secondary-foreground" as any]: "28 20% 14%",
  ["--muted" as any]: "36 28% 88%",
  ["--muted-foreground" as any]: "30 12% 40%",
  ["--accent" as any]: "36 28% 89%",
  ["--accent-foreground" as any]: "28 20% 14%",
  ["--border" as any]: "36 22% 83%",
  ["--input" as any]: "36 22% 83%",
  ["--ring" as any]: "165 100% 12%",
};

const AmbassadorAuth: React.FC = () => {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const existingSession = ambassadorService.getSession();
    if (existingSession?.ambassador?.id) {
      navigate("/ambassador/dashboard", { replace: true });
    }
  }, [navigate]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Please enter your email (or referral code) and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await ambassadorService.authenticateAmbassadorAsync(identifier, password);
      if (res.success && res.session) {
        toast.success(`Welcome back, ${res.session.ambassador.name}`);
        navigate("/ambassador/dashboard", { replace: true });
      } else {
        toast.error(res.error || "Invalid credentials. Please check with Voke Admin.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={LIGHT_THEME_VARS}
      className="min-h-screen bg-[#F4EFE6] text-[#28211A] flex flex-col justify-between font-sans antialiased selection:bg-[#003B2D]/15 selection:text-[#003B2D]"
    >
      {/* Top Bar */}
      <header className="border-b border-[#E3DACB] bg-[#FAF7F2]/90 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/voke_logo.png"
              alt="Voke"
              className="w-8 h-8 object-contain"
            />
            <span className="text-lg font-bold tracking-tight text-[#28211A]">Voke</span>
            <span className="h-4 w-px bg-[#D8CEBE] mx-1" />
            <span className="text-xs font-medium text-[#6E6358]">
              Campus Partners
            </span>
          </div>
          <span className="text-xs font-medium text-[#6E6358] hidden sm:inline">
            Ambassador Portal
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Clear Program Overview */}
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#003B2D]">
              Voke Campus Ambassador Program
            </p>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#28211A] leading-[1.15]">
              Track referrals, conversions, and payouts in one place.
            </h1>

            <p className="text-sm text-[#6E6358] leading-relaxed max-w-md">
              Sign in to your dedicated partner portal to access your referral link, monitor student signups and paid upgrades from your campus, and manage your UPI payout details.
            </p>

            <ul className="space-y-3 pt-1">
              {[
                "Real-time link clicks, student signups, and paid conversions",
                "Transparent commission ledger for Voke Pro and Elite upgrades",
                "Direct UPI payout tracking and ready-to-share campus templates",
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-[#3F362D]">
                  <span className="w-5 h-5 rounded-full bg-[#003B2D]/10 text-[#003B2D] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Column: Clean Sign-In Card */}
          <div className="lg:col-span-6">
            <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-2xl shadow-[0_2px_12px_rgba(40,33,26,0.06)] p-7 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-[#28211A] tracking-tight">
                  Partner Sign In
                </h2>
                <p className="text-xs text-[#6E6358] mt-1">
                  Enter the email or referral code issued by the Voke team.
                </p>
              </div>

              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[#3F362D]">
                    Email or Referral Code
                  </Label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8C8073] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="you@college.edu or arjun_iitd"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className="pl-10 bg-white border-[#DDD3C3] text-[#28211A] placeholder:text-[#9B8F82] text-sm h-11 rounded-xl focus-visible:ring-[#003B2D]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[#3F362D]">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8C8073] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="pl-10 pr-10 bg-white border-[#DDD3C3] text-[#28211A] placeholder:text-[#9B8F82] text-sm h-11 rounded-xl focus-visible:ring-[#003B2D]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8C8073] hover:text-[#28211A]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-[#003B2D] hover:bg-[#002B21] text-white font-semibold text-sm transition-colors mt-2"
                >
                  {loading ? "Signing in..." : "Sign in to Portal"}
                  {!loading && <ArrowRight className="w-4 h-4 ml-2" />}
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#E6DEC8] text-xs text-[#6E6358]">
                Need credentials or a password reset? Reach out to your Voke campus coordinator.
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E3DACB] py-4 px-6 text-center text-xs text-[#7D7165]">
        Voke · Campus Ambassador Partner Portal
      </footer>
    </div>
  );
};

export default AmbassadorAuth;
