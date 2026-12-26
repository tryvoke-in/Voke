import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Building2, GraduationCap, Sparkles, ShieldCheck, ArrowRight,
  CheckCircle2, Users, BarChart3, Bot, Key, Mail, Lock, Phone, MapPin,
  Eye, EyeOff, ShieldAlert
} from "lucide-react";
import { collegeService } from "@/services/collegeService";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { ThemeToggle } from "@/components/ThemeToggle";

const CollegeAuth = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<string>("signin");

  // Sign In state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Registration state
  const [regCollegeName, setRegCollegeName] = useState("");
  const [regShortName, setRegShortName] = useState("");
  const [regDomain, setRegDomain] = useState("");
  const [regAdminName, setRegAdminName] = useState("");
  const [regAdminEmail, setRegAdminEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regLocation, setRegLocation] = useState("");
  const [regSlots, setRegSlots] = useState(500);

  useEffect(() => {
    const requestedMode = searchParams.get("mode") || searchParams.get("tab");
    if (requestedMode === "register" || requestedMode === "new") {
      setActiveTab("register");
      return;
    }

    const requestedCollegeParam = searchParams.get("college") || searchParams.get("id");
    const session = collegeService.getCollegeSession();
    if (requestedCollegeParam) {
      const wanted = requestedCollegeParam.toLowerCase();
      if (session && [session.id, session.slug, session.shortName].some(v => v?.toLowerCase() === wanted)) {
        navigate("/college/dashboard", { replace: true });
      }
      return;
    }

    // Only redirect to dashboard if no specific college was requested and an active session exists
    if (session) {
      navigate("/college/dashboard", { replace: true });
    }
  }, [navigate, searchParams]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your college administrator email.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await collegeService.authenticateCollegeAdminAsync(email, password);
      if (res.success && res.college) {
        toast.success(`Welcome back, ${res.college.name} Placement Cell!`);
        const redirectTo = searchParams.get("redirect");
        navigate(redirectTo?.startsWith("/college/") ? redirectTo : "/college/dashboard");
      } else {
        toast.error(res.error || "Authentication failed. Please verify your credentials.");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred during authentication.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regCollegeName.trim() || !regAdminEmail.trim()) {
      toast.error("Please fill in College Name and Admin Email.");
      return;
    }

    if (!regPassword || regPassword.trim().length < 6) {
      toast.error("Password must be at least 6 characters long for security.");
      return;
    }

    if (regPassword !== regConfirmPassword) {
      toast.error("Passwords do not match. Please re-enter your password.");
      return;
    }

    setIsLoading(true);
    try {
      const cleanDomains = regDomain
        ? regDomain
          .split(",")
          .map(d => d.trim().replace(/^@/, "").toLowerCase())
          .filter(Boolean)
        : [];

      const newCollege = await collegeService.registerCollegeAsync({
        name: regCollegeName.trim(),
        shortName: regShortName.trim() || regCollegeName.slice(0, 4).toUpperCase(),
        domains: cleanDomains,
        adminEmail: regAdminEmail.trim(),
        adminName: regAdminName.trim() || "Placement Cell Head",
        password: regPassword.trim(),
        location: regLocation.trim() || "Campus Location",
        totalStudentSlots: Number(regSlots) || 500
      });

      toast.success(`Institutional partnership registered for ${newCollege.name}! Welcome to Voke.`);
      navigate("/college/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Failed to register institution.");
    } finally {
      setIsLoading(false);
    }
  };

  const steps = [
    { icon: Building2, title: "Set up your college", desc: "Create your account and add your campus in minutes", badge: "bg-purple-500/15 border-purple-500/40 text-purple-600 dark:text-purple-400" },
    { icon: Users, title: "Invite students", desc: "Add your roster manually or by email domain", badge: "bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400" },
    { icon: Bot, title: "Run AI mock drives", desc: "Voice and video interviews, scored automatically", badge: "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400" },
    { icon: BarChart3, title: "Track readiness", desc: "See who is placement-ready across every batch", badge: "bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400" },
  ];

  return (
    <div className="college-portal relative min-h-screen w-full overflow-x-hidden bg-background font-sans text-foreground antialiased selection:bg-voke-700/15">
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--foreground)/0.035)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--foreground)/0.035)_1px,transparent_1px)] bg-[size:50px_50px]" />
      </div>

      {/* Left: showcase */}
      <div className="fixed inset-y-0 left-0 z-10 hidden w-1/2 items-center justify-center overflow-hidden p-8 lg:flex xl:p-14">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="group absolute left-5 top-4 z-20 inline-flex items-center gap-0.5 xl:left-6 xl:top-5"
        >
          <img src="/images/voke_logo.png" alt="Voke" className="h-12 w-12 object-contain transition-transform duration-300 group-hover:scale-105 xl:h-14 xl:w-14" />
          <span className="text-2xl font-extrabold tracking-tight transition-colors group-hover:text-primary xl:text-3xl">Voke</span>
        </button>

        <div className="relative z-10 mt-5 w-full max-w-[480px] xl:mt-8">
          <h1 className="mb-3.5 text-4xl font-bold leading-[1.14] tracking-tight lg:text-[46px]">
            Placement Readiness, <br />
            <span className="text-[#0F6B38] dark:text-emerald-400">Measured by AI</span>
          </h1>
          <p className="mb-8 max-w-md text-base leading-relaxed text-muted-foreground">
            Run AI mock interviews and placement drives for your whole campus, and know who is ready before the drive.
          </p>

          <div className="relative space-y-3">
            {steps.map(({ icon: Icon, title, desc, badge }) => (
              <div key={title} className="group flex cursor-default items-center gap-4 rounded-2xl border border-border bg-white p-3.5 shadow-sm dark:bg-card">
                <div className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${badge}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <div className="flex-1">
                  <h4 className="text-[15.5px] font-semibold">{title}</h4>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-foreground" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: form */}
      <div className="relative z-10 flex min-h-screen w-full flex-col items-center justify-center p-4 sm:p-6 lg:ml-[50%] lg:w-1/2 lg:p-8">
        <div className="absolute right-4 top-4 flex items-center gap-2 sm:right-6 sm:top-6">
          <ThemeToggle />
        </div>

        <button type="button" onClick={() => navigate("/")} className="mb-6 flex items-center gap-2 lg:hidden">
          <img src="/images/voke_logo.png" alt="Voke" className="h-10 w-10 object-contain" />
          <span className="text-2xl font-extrabold tracking-tight">Voke</span>
        </button>

        <main className="w-full max-w-[470px] lg:mt-10">
        {/* Auth Container */}
        <div className="w-full min-w-0">
          <div className="relative overflow-hidden rounded-[32px] border border-border bg-white p-6 shadow-[0_20px_60px_rgba(40,33,26,0.16)] dark:bg-card sm:p-9">
            <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-500/40 to-transparent" />
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid h-auto grid-cols-2 gap-0 overflow-hidden rounded-full border border-zinc-400/60 bg-muted/50 p-0 dark:border-zinc-600 dark:bg-muted/30">
                <TabsTrigger
                  value="signin"
                  className="relative rounded-full data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none font-medium text-xs md:text-sm py-3 cursor-pointer"
                >
                  {activeTab === "signin" && (
                    <motion.div
                      layoutId="active-auth-tab"
                      className="absolute inset-0 rounded-full bg-[#0F6B38] shadow-sm"
                      transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                  )}
                  <span className={`relative z-10 flex items-center justify-center ${activeTab === "signin" ? "text-white" : "text-muted-foreground"}`}>
                    <GraduationCap className="w-4 h-4 mr-2" />
                    College Admin Login
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="register"
                  className="relative rounded-full data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none font-medium text-xs md:text-sm py-3 cursor-pointer"
                >
                  {activeTab === "register" && (
                    <motion.div
                      layoutId="active-auth-tab"
                      className="absolute inset-0 rounded-full bg-[#0F6B38] shadow-sm"
                      transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                  )}
                  <span className={`relative z-10 flex items-center justify-center ${activeTab === "register" ? "text-white" : "text-muted-foreground"}`}>
                    <Building2 className="w-4 h-4 mr-2" />
                    New Partnership
                  </span>
                </TabsTrigger>
              </TabsList>

              {/* Sign In Tab */}
              <TabsContent value="signin" className="mt-6 space-y-6">
                <div>
                  <h3 className="text-xl font-bold tracking-tight text-foreground">Sign In to College Admin Dashboard</h3>
                </div>

                <form onSubmit={handleSignIn} className="space-y-6">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Official Institutional Email
                    </Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        type="email"
                        placeholder="Enter your email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        className="h-11 rounded-xl pl-9 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">
                        Administrator Password
                      </Label>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter your password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="h-11 rounded-xl pl-9 pr-10 text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5"
                        tabIndex={-1}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 rounded-xl bg-[#0F6B38] font-semibold text-white transition-all text-sm cursor-pointer hover:bg-[#0B572D]"
                  >
                    {isLoading ? "Authenticating College Admin..." : "Access College Admin Dashboard"}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </form>

                <div className="pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                  <span>New university / institution?</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("register")}
                    className="text-voke-700 dark:text-voke-300 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    Register <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </TabsContent>

              {/* Register Tab */}
              <TabsContent value="register" className="mt-6 space-y-6">
                <div>
                  <h3 className="text-xl font-bold tracking-tight text-foreground">Register your college</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Takes about a minute.</p>
                </div>

                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2 space-y-1.5">
                      <Label className="text-xs font-semibold">
                        College name <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        placeholder="Your college name"
                        value={regCollegeName}
                        onChange={e => setRegCollegeName(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Short code
                      </Label>
                      <Input
                        placeholder="e.g. ABC"
                        value={regShortName}
                        onChange={e => setRegShortName(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Student email domain <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      placeholder="e.g. college.edu.in"
                      value={regDomain}
                      onChange={e => setRegDomain(e.target.value)}
                      className="h-11 rounded-xl text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Your name
                      </Label>
                      <Input
                        placeholder="Enter your name"
                        value={regAdminName}
                        onChange={e => setRegAdminName(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Admin email <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="email"
                        placeholder="you@college.edu.in"
                        value={regAdminEmail}
                        onChange={e => setRegAdminEmail(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                        required
                      />
                    </div>
                  </div>

                  {/* Password & Confirm Password */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Password <span className="text-red-500">*</span>
                      </Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          type={showRegPassword ? "text" : "password"}
                          placeholder="Min. 6 characters"
                          value={regPassword}
                          onChange={e => setRegPassword(e.target.value)}
                          className="h-11 rounded-xl pl-9 pr-10 text-sm"
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5"
                          tabIndex={-1}
                        >
                          {showRegPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Confirm Password <span className="text-red-500">*</span>
                      </Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          type={showRegConfirmPassword ? "text" : "password"}
                          placeholder="Confirm password"
                          value={regConfirmPassword}
                          onChange={e => setRegConfirmPassword(e.target.value)}
                          className="h-11 rounded-xl pl-9 pr-10 text-sm"
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)}
                          className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5"
                          tabIndex={-1}
                        >
                          {showRegConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Location
                      </Label>
                      <Input
                        placeholder="City, State"
                        value={regLocation}
                        onChange={e => setRegLocation(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Expected students
                      </Label>
                      <Input
                        type="number"
                        min="50"
                        value={regSlots}
                        onChange={e => setRegSlots(Number(e.target.value))}
                        className="h-11 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 rounded-xl bg-[#0F6B38] font-semibold text-white text-sm mt-2 cursor-pointer hover:bg-[#0B572D]"
                  >
                    {isLoading ? "Creating account..." : "Create college account"}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>

        {/* Footer Navigation */}
        <div className="text-center mt-6 space-y-2">
          <p className="text-sm text-muted-foreground">
            Are you a student preparing for interviews?{" "}
            <button
              type="button"
              onClick={() => navigate("/auth")}
              className="text-voke-700 dark:text-voke-300 font-semibold underline underline-offset-4 cursor-pointer"
            >
              Sign In to Student Account →
            </button>
          </p>
        </div>
        </div>
      </main>
      </div>
    </div>
  );
};

export default CollegeAuth;

