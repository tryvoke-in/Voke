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
import { collegeService, College, sanitizeAndRenameCollege } from "@/services/collegeService";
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
    if (requestedCollegeParam) {
      const findMatch = (list: College[]) =>
        list.find(c =>
          c.slug === requestedCollegeParam ||
          c.id === requestedCollegeParam ||
          c.shortName?.toLowerCase() === requestedCollegeParam.toLowerCase()
        );

      const cachedMatch = findMatch(collegeService.getColleges());
      if (cachedMatch) {
        setEmail(cachedMatch.adminEmail);
        const currentSession = collegeService.getCollegeSession();
        if (currentSession && currentSession.id === cachedMatch.id) {
          navigate(`/college/dashboard?college=${cachedMatch.id}`);
          return;
        }
      } else {
        collegeService.getCollegesAsync().then(list => {
          const matched = findMatch(list);
          if (matched) {
            setEmail(matched.adminEmail);
            const currentSession = collegeService.getCollegeSession();
            if (currentSession && currentSession.id === matched.id) {
              navigate(`/college/dashboard?college=${matched.id}`);
            }
          }
        });
      }
      return;
    }

    // Only redirect to dashboard if no specific college was requested and an active session exists
    const rawSession = collegeService.getCollegeSession();
    const session = rawSession ? sanitizeAndRenameCollege(rawSession) : null;
    if (session) {
      navigate(`/college/dashboard?college=${session.id}`, { replace: true });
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
        navigate(redirectTo ? decodeURIComponent(redirectTo) : `/college/dashboard?college=${res.college.id}`);
      } else {
        toast.error(res.error || "Authentication failed. Please verify your credentials.");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred during authentication.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickDemoSignIn = (college: College) => {
    collegeService.setCollegeSession(college);
    toast.success(`Logged in as ${college.name} Admin!`);
    navigate(`/college/dashboard?college=${college.id}`);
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
      navigate(`/college/dashboard?college=${newCollege.id}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to register institution.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="college-portal flex min-h-screen flex-col bg-background font-sans text-foreground antialiased selection:bg-voke-700/15">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img src="/images/voke_logo.png" alt="" className="h-8 w-8 object-contain" />
            <span className="text-lg font-bold tracking-tight">Voke</span>
            <span className="mx-1 h-4 w-px bg-border" />
            <span className="text-xs font-medium text-muted-foreground">for Universities</span>
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[5fr_6fr] lg:gap-14">
        <div>
          <h1 className="text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl">
            Institutional Placement & AI Mock Assessment Portal
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">
            Empower your students with enterprise AI technical interviews, automated placement drives, and real-time candidate readiness analytics.
          </p>
        </div>

        {/* Auth Container */}
        <div className="min-w-0">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[0_2px_12px_rgba(40,33,26,0.06)] sm:p-8">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid grid-cols-2 bg-muted/50 dark:bg-muted/30 border border-border p-1 rounded-full h-auto">
                <TabsTrigger
                  value="signin"
                  className="relative rounded-full data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none font-medium text-xs md:text-sm py-2 cursor-pointer"
                >
                  {activeTab === "signin" && (
                    <motion.div
                      layoutId="active-auth-tab"
                      className="absolute inset-0 rounded-full border border-input bg-white shadow-sm dark:bg-background"
                      transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center">
                    <GraduationCap className="w-4 h-4 mr-2" />
                    College Admin Login
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="register"
                  className="relative rounded-full data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none font-medium text-xs md:text-sm py-2 cursor-pointer"
                >
                  {activeTab === "register" && (
                    <motion.div
                      layoutId="active-auth-tab"
                      className="absolute inset-0 rounded-full border border-input bg-white shadow-sm dark:bg-background"
                      transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center">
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
                    className="w-full h-12 rounded-xl font-semibold transition-all text-sm cursor-pointer"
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
              <TabsContent value="register" className="mt-6 space-y-8">
                <div>
                  <h3 className="text-xl font-bold tracking-tight text-foreground">Onboard Your University / Institution</h3>
                </div>

                <form onSubmit={handleRegister} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2 space-y-1.5">
                      <Label className="text-xs font-semibold">
                        College / University Name <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        placeholder="e.g. Newton School of Technology"
                        value={regCollegeName}
                        onChange={e => setRegCollegeName(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Short Code
                      </Label>
                      <Input
                        placeholder="e.g. NST"
                        value={regShortName}
                        onChange={e => setRegShortName(e.target.value)}
                        className="h-11 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">
                        Official Student Email Domain(s) <span className="text-xs font-normal text-muted-foreground lowercase">(optional)</span>
                      </Label>
                      <span className="text-xs text-muted-foreground">Not required for manual student management</span>
                    </div>
                    <Input
                      placeholder="e.g. nst.edu.in (optional – leave blank to add students manually)"
                      value={regDomain}
                      onChange={e => setRegDomain(e.target.value)}
                      className="h-11 rounded-xl text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      Optional: Students with this domain can automatically map to your portal. If not set, you can manually add students directly from your dashboard.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Placement Head / Admin Name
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
                        Admin Login Email <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="email"
                        placeholder="admin@nst.edu.in"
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
                        Admin Password <span className="text-red-500">*</span>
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
                        Campus Location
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
                        Student Scale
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
                    className="w-full h-12 rounded-xl font-semibold text-sm mt-2 cursor-pointer"
                  >
                    {isLoading ? "Registering Institution..." : "Register & Launch College Portal"}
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
          <p className="text-xs text-muted-foreground">
            Need institutional API access or customized campus licensing? Contact us at{" "}
            <a href="mailto:partnerships@tryvoke.in" className="text-muted-foreground underline">
              partnerships@tryvoke.in
            </a>
          </p>
        </div>
        </div>
      </main>
    </div>
  );
};

export default CollegeAuth;

