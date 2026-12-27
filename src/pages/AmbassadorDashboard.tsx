import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Copy,
  Check,
  LogOut,
  RefreshCw,
  Search,
  Share2,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Users,
  Wallet,
  Megaphone,
  Settings,
  Download,
  QrCode,
  FileText,
  Trophy,
  Eye,
  EyeOff,
  X,
  FolderCheck,
  Trash2,
  AlertCircle,
  Building2,
  Bell,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import {
  ambassadorService,
  AmbassadorDashboardData,
  AmbassadorSession,
  LeaderboardEntry,
  AmbassadorEventProof,
  AmbassadorCollegeDeal,
  buildAmbassadorReferralLink,
} from "@/services/ambassadorService";
import {
  generateQrDataUrl,
  downloadQrPng,
  downloadCampusPosterPng,
  downloadPayoutReceiptPdf,
} from "@/utils/ambassadorAssets";
import { AmbassadorOnboardingModal } from "@/components/ambassador/AmbassadorOnboardingModal";
import { AmbassadorTargetsSection } from "@/components/ambassador/AmbassadorTargetsSection";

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

type PortalSection =
  | "overview"
  | "targets"
  | "referrals"
  | "events"
  | "college_deals"
  | "payouts"
  | "promo"
  | "settings";

const COLLEGE_CONTACT_ROLES = [
  "Placement Officer / TPO",
  "Dean / Director",
  "Head of Department (HOD)",
  "Principal",
  "Faculty Coordinator",
  "Other Decision Maker",
];

const COLLEGE_DEAL_REMINDER_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;

const EVENT_TYPE_OPTIONS = [
  { value: "workshop", label: "Workshop / Seminar" },
  { value: "classroom_pitch", label: "Classroom Pitch" },
  { value: "college_fest", label: "College Fest / Booth" },
  { value: "poster_drive", label: "Poster / Noticeboard Drive" },
  { value: "webinar", label: "Online Webinar / Session" },
  { value: "other", label: "Other Campus Activity" },
];

const DESTINATION_OPTIONS = [
  { path: "/", label: "Homepage (/)" },
  { path: "/pricing", label: "Pricing Plans (/pricing)" },
  { path: "/interview/new", label: "AI Mock Interview (/interview/new)" },
  { path: "/elite-prep", label: "Elite Prep Track (/elite-prep)" },
  { path: "/dsa-sheet", label: "DSA Sheet (/dsa-sheet)" },
];

const MIN_PAYOUT_INR = 500;

const formatINR = (amount: number) => `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;

const formatDateShort = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

interface TierInfo {
  name: string;
  minPaid: number;
  nextMinPaid: number | null;
  nextName: string | null;
}

function getTierInfo(paidUsers: number): TierInfo {
  if (paidUsers >= 25) {
    return {
      name: "Voke Campus Fellow",
      minPaid: 25,
      nextMinPaid: null,
      nextName: null,
    };
  }
  if (paidUsers >= 10) {
    return {
      name: "Campus Lead",
      minPaid: 10,
      nextMinPaid: 25,
      nextName: "Voke Campus Fellow",
    };
  }
  if (paidUsers >= 3) {
    return {
      name: "Rising Star",
      minPaid: 3,
      nextMinPaid: 10,
      nextName: "Campus Lead",
    };
  }
  return {
    name: "Campus Starter",
    minPaid: 0,
    nextMinPaid: 3,
    nextName: "Rising Star",
  };
}

function getInitials(name?: string) {
  if (!name) return "CA";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

const AmbassadorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState<AmbassadorSession | null>(() =>
    ambassadorService.getSession()
  );
  const [data, setData] = useState<AmbassadorDashboardData | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<PortalSection>("overview");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Onboarding & New Conversion Alert
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [newPaidBannerCount, setNewPaidBannerCount] = useState(0);

  // Referrals filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "signed_up">("all");

  // Payouts & UPI
  const [upiInput, setUpiInput] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);

  // Promo Kit: Destination Link Builder + QR Code
  const [selectedDestPath, setSelectedDestPath] = useState("/");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  // Event & Drive Proofs
  const [eventProofs, setEventProofs] = useState<AmbassadorEventProof[]>([]);
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState("workshop");
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventAttendees, setEventAttendees] = useState("");
  const [eventDriveLink, setEventDriveLink] = useState("");
  const [eventNotes, setEventNotes] = useState("");
  const [submittingProof, setSubmittingProof] = useState(false);

  // College Deals (B2B College Head Introductions)
  const [collegeDeals, setCollegeDeals] = useState<AmbassadorCollegeDeal[]>([]);
  const [showCollegeReminder, setShowCollegeReminder] = useState(false);
  const [dealCollegeName, setDealCollegeName] = useState("");
  const [dealContactName, setDealContactName] = useState("");
  const [dealContactRole, setDealContactRole] = useState(COLLEGE_CONTACT_ROLES[0]);
  const [dealContactEmail, setDealContactEmail] = useState("");
  const [dealContactPhone, setDealContactPhone] = useState("");
  const [dealNotes, setDealNotes] = useState("");
  const [submittingDeal, setSubmittingDeal] = useState(false);

  // Settings: Profile & Password Change
  const [phoneInput, setPhoneInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const loadDashboard = useCallback(
    async (activeSession: AmbassadorSession, showSpin = false) => {
      if (showSpin) setRefreshing(true);
      else setLoading(true);
      try {
        const [res, lb, proofs, deals] = await Promise.all([
          ambassadorService.getAmbassadorDashboardAsync(activeSession),
          ambassadorService.getLeaderboardAsync(activeSession).catch(() => []),
          ambassadorService.listEventProofsForAmbassadorAsync(activeSession).catch(() => []),
          ambassadorService.listCollegeDealsForAmbassadorAsync(activeSession).catch(() => []),
        ]);
        setData(res);
        setLeaderboard(lb);
        setEventProofs(proofs);
        setCollegeDeals(deals);
        setUpiInput(res.ambassador.upi_id || "");
        setPhoneInput(res.ambassador.phone || "");
        setDealCollegeName((prev) => prev || res.ambassador.college_name || "");

        // Onboarding check
        const seenLocal =
          localStorage.getItem(`voke_ambassador_onboarded_${res.ambassador.id}`) === "true";
        const needsOnboarding = !res.ambassador.onboarding_completed && !seenLocal;
        if (needsOnboarding) {
          setShowOnboarding(true);
        }

        // Periodic reminder for connecting college heads / TPOs for college deals
        if (!needsOnboarding) {
          const reminderKey = `voke_ambassador_college_reminder_last_${res.ambassador.id}`;
          const lastReminderRaw = localStorage.getItem(reminderKey);
          const lastReminderMs = lastReminderRaw ? Number(lastReminderRaw) : 0;
          if (!lastReminderMs || Date.now() - lastReminderMs >= COLLEGE_DEAL_REMINDER_INTERVAL_MS) {
            setShowCollegeReminder(true);
          }
        }

        // New paid conversion alert check
        const lastSeenKey = `voke_ambassador_last_seen_paid_${res.ambassador.id}`;
        const rawLastSeen = localStorage.getItem(lastSeenKey);
        if (rawLastSeen === null) {
          localStorage.setItem(lastSeenKey, String(res.stats.paidUsersCount));
        } else {
          const prevCount = Number(rawLastSeen) || 0;
          if (res.stats.paidUsersCount > prevCount) {
            setNewPaidBannerCount(res.stats.paidUsersCount - prevCount);
          }
        }
      } catch (err: any) {
        console.error("Failed to load ambassador dashboard:", err);
        toast.error("Could not refresh your ambassador stats.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    const current = ambassadorService.getSession();
    if (!current?.ambassador?.id) {
      navigate("/ambassador/auth", { replace: true });
      return;
    }
    setSession(current);
    loadDashboard(current);
  }, [navigate, loadDashboard]);

  const ambassador = data?.ambassador || session?.ambassador;
  const stats = data?.stats || {
    totalClicks: 0,
    totalSignups: 0,
    paidUsersCount: 0,
    totalRevenueInr: 0,
    totalCommissionEarned: 0,
    totalPaidOut: 0,
    pendingPayoutInr: 0,
  };

  const referralLink = ambassador
    ? buildAmbassadorReferralLink(ambassador.referral_code, "/")
    : "";
  const customDestLink = ambassador
    ? buildAmbassadorReferralLink(ambassador.referral_code, selectedDestPath)
    : "";
  const pricingReferralLink = ambassador
    ? buildAmbassadorReferralLink(ambassador.referral_code, "/pricing")
    : "";

  // Generate QR code whenever customDestLink changes
  useEffect(() => {
    if (!customDestLink) return;
    let active = true;
    generateQrDataUrl(customDestLink, 260)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [customDestLink]);

  const handleLogout = () => {
    ambassadorService.clearSession();
    toast.info("Signed out of Ambassador Portal");
    navigate("/ambassador/auth", { replace: true });
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      toast.success(`${label} copied`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleDismissPaidBanner = () => {
    if (ambassador?.id) {
      localStorage.setItem(
        `voke_ambassador_last_seen_paid_${ambassador.id}`,
        String(stats.paidUsersCount)
      );
    }
    setNewPaidBannerCount(0);
  };

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!upiInput.trim() || !upiInput.includes("@")) {
      toast.error("Please enter a valid UPI ID (e.g. name@okicici).");
      return;
    }
    setSavingUpi(true);
    try {
      await ambassadorService.updateAmbassadorUpiAsync(session, upiInput.trim());
      toast.success("UPI ID saved");
      await loadDashboard(session, true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update UPI ID");
    } finally {
      setSavingUpi(false);
    }
  };

  const handleRequestPayout = async () => {
    if (!session || !ambassador) return;
    const savedUpi = (ambassador.upi_id || upiInput).trim();
    if (!savedUpi || !savedUpi.includes("@")) {
      toast.error("Please save your UPI ID first.");
      return;
    }
    if (stats.pendingPayoutInr < MIN_PAYOUT_INR) {
      toast.error(`Minimum payout threshold is ₹${MIN_PAYOUT_INR}.`);
      return;
    }

    setRequestingPayout(true);
    try {
      await ambassadorService.requestPayoutAsync(
        session,
        stats.pendingPayoutInr,
        savedUpi
      );
      toast.success("Payout request submitted to the Voke team");
      await loadDashboard(session, true);
    } catch (err: any) {
      toast.error(err?.message || "Could not submit payout request");
    } finally {
      setRequestingPayout(false);
    }
  };

  const handleSaveProfileSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (upiInput.trim() && !upiInput.includes("@")) {
      toast.error("Please enter a valid UPI ID.");
      return;
    }
    setSavingProfile(true);
    try {
      await ambassadorService.updateProfileAsync(session, {
        phone: phoneInput.trim(),
        upiId: upiInput.trim(),
      });
      toast.success("Profile settings updated");
      await loadDashboard(session, true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save profile settings");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!currentPassword || !newPassword) {
      toast.error("Fill in your current and new password.");
      return;
    }
    if (newPassword.length < 4) {
      toast.error("New password must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      await ambassadorService.changePasswordAsync(
        session,
        currentPassword,
        newPassword
      );
      const updatedSession = ambassadorService.getSession();
      if (updatedSession) setSession(updatedSession);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update password");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDownloadPoster = async () => {
    if (!ambassador) return;
    setDownloadingPoster(true);
    try {
      await downloadCampusPosterPng({
        url: customDestLink,
        collegeName: ambassador.college_name,
        referralCode: ambassador.referral_code,
        couponCode: ambassador.coupon_code,
        discountPercent: ambassador.coupon_discount_percent,
      });
      toast.success("Campus poster downloaded");
    } catch {
      toast.error("Could not generate campus poster");
    } finally {
      setDownloadingPoster(false);
    }
  };

  const handleSubmitEventProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!eventTitle.trim() || !eventDriveLink.trim()) {
      toast.error("Please enter the event title and Google Drive link.");
      return;
    }
    if (!/^https?:\/\/.+/i.test(eventDriveLink.trim())) {
      toast.error("Drive link must start with https://");
      return;
    }

    setSubmittingProof(true);
    try {
      await ambassadorService.submitEventProofAsync(session, {
        title: eventTitle.trim(),
        eventType,
        eventDate,
        attendeesCount: Number(eventAttendees) || 0,
        driveLink: eventDriveLink.trim(),
        notes: eventNotes.trim(),
      });
      toast.success("Event proof submitted for Voke team review");
      setEventTitle("");
      setEventAttendees("");
      setEventDriveLink("");
      setEventNotes("");
      await loadDashboard(session, true);
    } catch (err: any) {
      toast.error(err?.message || "Could not submit event proof");
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleDeleteEventProof = async (proofId: string) => {
    if (!session) return;
    try {
      await ambassadorService.deleteEventProofAsync(session, proofId);
      toast.success("Submission removed");
      setEventProofs((prev) => prev.filter((p) => p.id !== proofId));
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove submission");
    }
  };

  const handleDismissCollegeReminder = (openDealsSection = false) => {
    if (ambassador?.id) {
      localStorage.setItem(
        `voke_ambassador_college_reminder_last_${ambassador.id}`,
        String(Date.now())
      );
    }
    setShowCollegeReminder(false);
    if (openDealsSection) {
      setActiveSection("college_deals");
    }
  };

  const handleSubmitCollegeDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!dealCollegeName.trim() || !dealContactName.trim()) {
      toast.error("Please enter the college name and contact person's name.");
      return;
    }
    if (!dealContactEmail.trim() && !dealContactPhone.trim()) {
      toast.error("Please share at least an email or phone number for the contact.");
      return;
    }

    setSubmittingDeal(true);
    try {
      await ambassadorService.submitCollegeDealAsync(session, {
        collegeName: dealCollegeName.trim(),
        contactName: dealContactName.trim(),
        contactRole: dealContactRole,
        contactEmail: dealContactEmail.trim(),
        contactPhone: dealContactPhone.trim(),
        notes: dealNotes.trim(),
      });
      toast.success("College introduction submitted to the Voke Partnerships team");
      setDealContactName("");
      setDealContactEmail("");
      setDealContactPhone("");
      setDealNotes("");
      await loadDashboard(session, true);
    } catch (err: any) {
      toast.error(err?.message || "Could not submit college introduction");
    } finally {
      setSubmittingDeal(false);
    }
  };

  const filteredReferrals = useMemo(() => {
    const list = data?.referrals || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.referred_name || "").toLowerCase().includes(q) ||
        (r.referred_email_masked || "").toLowerCase().includes(q) ||
        (r.referred_email || "").toLowerCase().includes(q) ||
        (r.plan_name || "").toLowerCase().includes(q)
      );
    });
  }, [data?.referrals, searchQuery, statusFilter]);

  const openPayoutRequest = useMemo(
    () => (data?.payoutRequests || []).find((r) => r.status === "requested") || null,
    [data?.payoutRequests]
  );

  const tier = getTierInfo(stats.paidUsersCount);
  const tierProgress = tier.nextMinPaid
    ? Math.min(
        100,
        Math.round(
          ((stats.paidUsersCount - tier.minPaid) / (tier.nextMinPaid - tier.minPaid)) * 100
        )
      )
    : 100;

  const clickToSignupRate =
    stats.totalClicks > 0
      ? ((stats.totalSignups / stats.totalClicks) * 100).toFixed(1)
      : "0.0";

  const signupToPaidRate =
    stats.totalSignups > 0
      ? ((stats.paidUsersCount / stats.totalSignups) * 100).toFixed(1)
      : "0.0";

  const whatsappShareUrl = customDestLink
    ? `https://wa.me/?text=${encodeURIComponent(
        `Preparing for placements? Try Voke AI for AI mock interviews, DSA prep, and instant feedback.${
          ambassador?.coupon_code
            ? ` Use code ${ambassador.coupon_code} for ${ambassador.coupon_discount_percent || 15}% off Pro/Elite!`
            : ""
        } Join using my campus link: ${customDestLink}`
      )}`
    : "#";

  const promoTemplates = [
    {
      title: "College WhatsApp Group",
      subtitle: "Best for placement & coding groups",
      text: `Hey everyone, if you're preparing for upcoming internships or placement interviews, check out Voke AI for realistic AI mock interviews and instant feedback.${
        ambassador?.coupon_code
          ? `\n\nUse my campus code ${ambassador.coupon_code} at checkout for ${
              ambassador.coupon_discount_percent || 15
            }% off Pro or Elite.`
          : ""
      }\n\nJoin here: ${customDestLink}`,
    },
    {
      title: "Pro & Elite Upgrade Link",
      subtitle: "Best for students ready to upgrade",
      text: `Looking for unlimited AI mock interviews and company-specific Elite Prep rounds before your next interview?${
        ambassador?.coupon_code
          ? ` Apply code ${ambassador.coupon_code} for ${
              ambassador.coupon_discount_percent || 15
            }% off!`
          : ""
      }\n\nView plans here: ${pricingReferralLink}`,
    },
    {
      title: "LinkedIn / Peer Post",
      subtitle: "Best for campus community posts",
      text: `Helping students at ${
        ambassador?.college_name || "our campus"
      } prepare for technical and HR rounds with Voke AI — mock interviews, coding evaluation, and resume feedback.\n\nTry it here: ${customDestLink}`,
    },
  ];

  const commissionLabel =
    ambassador?.commission_type === "flat"
      ? `₹${ambassador.commission_value} per paid user`
      : `${ambassador?.commission_value || 40}% per paid plan`;

  const navItems: Array<{
    id: PortalSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "targets", label: "Targets", icon: Target },
    {
      id: "referrals",
      label: "Referrals",
      icon: Users,
      badge: data?.referrals?.length || 0,
    },
    {
      id: "events",
      label: "Event Proof",
      icon: FolderCheck,
      badge: eventProofs.length,
    },
    {
      id: "college_deals",
      label: "College Deals",
      icon: Building2,
      badge: collegeDeals.length,
    },
    { id: "payouts", label: "Payouts", icon: Wallet },
    { id: "promo", label: "Promo Kit", icon: Megaphone },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const sectionTitle =
    activeSection === "overview"
      ? "Partner Overview"
      : activeSection === "targets"
      ? "Targets"
      : activeSection === "referrals"
      ? "Referred Students"
      : activeSection === "events"
      ? "Campus Event & Drive Proof"
      : activeSection === "college_deals"
      ? "College Partnerships & Deals"
      : activeSection === "payouts"
      ? "Payouts & UPI Settings"
      : activeSection === "promo"
      ? "Campus Promo Kit"
      : "Account Settings";

  if (loading && !data) {
    return (
      <div
        style={LIGHT_THEME_VARS}
        className="min-h-screen bg-[#F4EFE6] flex flex-col items-center justify-center text-[#28211A] gap-3"
      >
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#D6CCBC] border-t-[#003B2D]" />
        <p className="text-xs font-medium text-[#6E6358]">Loading partner portal...</p>
      </div>
    );
  }

  return (
    <div
      style={LIGHT_THEME_VARS}
      className="min-h-screen bg-[#F4EFE6] text-[#28211A] font-sans antialiased selection:bg-[#003B2D]/15 selection:text-[#003B2D] flex flex-col md:flex-row"
    >
      {/* Minimal Animated Onboarding Modal */}
      {session && ambassador && (
        <AmbassadorOnboardingModal
          open={showOnboarding}
          session={session}
          ambassador={ambassador}
          referralLink={referralLink}
          onComplete={() => {
            setShowOnboarding(false);
            loadDashboard(session, true);
          }}
        />
      )}

      {/* Periodic College Deal Commission Reminder Modal */}
      {showCollegeReminder && !showOnboarding && ambassador && (
        <div
          className="fixed inset-0 z-50 bg-[#28211A]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="college-deal-reminder-title"
        >
          <div className="w-full max-w-md bg-[#FAF7F2] border border-[#DDD3C3] rounded-2xl shadow-xl p-6 space-y-4 text-[#28211A]">
            <div className="flex items-start justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E6F4EE] border border-[#BBE5D3] text-[11px] font-semibold text-[#003B2D]">
                <Bell className="w-3.5 h-3.5" />
                Partner Opportunity Reminder
              </div>
              <button
                type="button"
                onClick={() => handleDismissCollegeReminder(false)}
                aria-label="Close reminder"
                className="text-[#7D7165] hover:text-[#28211A] p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h2
                id="college-deal-reminder-title"
                className="text-lg font-bold tracking-tight text-[#28211A]"
              >
                Connect your College Head &amp; earn deal commission
              </h2>
              <p className="text-xs leading-relaxed text-[#5C5248]">
                In addition to your{" "}
                <span className="font-semibold text-[#28211A]">
                  {commissionLabel}
                </span>{" "}
                on student upgrades, you also earn{" "}
                <span className="font-semibold text-[#003B2D]">
                  commission on institutional college deals
                </span>
                . If you introduce Voke to your college&apos;s Training &amp; Placement Officer (TPO),
                Dean, HOD, or Principal and we crack a deal with your college, that deal commission
                is credited directly to your payouts.
              </p>
            </div>

            <div className="bg-white border border-[#E3DACB] rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#EFE9DE] text-[#003B2D] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <p className="font-semibold text-[#28211A]">Takes less than a minute</p>
                <p className="text-[#6E6358]">
                  Share their name and email or phone in College Deals—our team handles the pitch.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDismissCollegeReminder(false)}
                className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 px-3.5 rounded-lg"
              >
                Remind me later
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleDismissCollegeReminder(true)}
                className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-9 px-4 rounded-lg"
              >
                Connect College Head
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Left Sidebar (Desktop) */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:left-0 bg-[#FAF7F2] border-r border-[#E3DACB] z-30">
        <div
          className="px-5 h-16 border-b border-[#E6DEC8] flex items-center gap-2.5 cursor-pointer shrink-0"
          onClick={() => setActiveSection("overview")}
        >
          <img src="/images/voke_logo.png" alt="Voke" className="w-8 h-8 object-contain" />
          <div className="leading-tight">
            <span className="text-base font-bold tracking-tight text-[#28211A] block">
              Voke
            </span>
            <span className="text-[11px] font-medium text-[#6E6358] block">
              Campus Partners
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#EFE9DE] text-[#28211A] font-semibold"
                    : "text-[#6E6358] font-medium hover:text-[#28211A] hover:bg-[#EFE9DE]/60"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? "text-[#003B2D]" : "text-[#8C8073]"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === "number" && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? "bg-white text-[#28211A] border border-[#DDD3C3]"
                        : "bg-[#EFE9DE] text-[#6E6358]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E6DEC8] space-y-3 shrink-0">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-8 h-8 rounded-full bg-[#003B2D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(ambassador?.name)}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-semibold text-[#28211A] truncate">
                {ambassador?.name}
              </p>
              <p className="text-[11px] text-[#6E6358] truncate flex items-center gap-1">
                <GraduationCap className="w-3 h-3 shrink-0" />
                <span className="truncate">{ambassador?.college_name}</span>
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#3F362D] hover:text-[#28211A] h-8 px-3 text-xs rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5 mr-2 text-[#6E6358]" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 border-b border-[#E3DACB] bg-[#FAF7F2]/95 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="flex md:hidden items-center gap-2 cursor-pointer"
                onClick={() => setActiveSection("overview")}
              >
                <img src="/images/voke_logo.png" alt="Voke" className="w-7 h-7 object-contain" />
                <span className="text-sm font-bold text-[#28211A]">Voke Partners</span>
              </div>
              <div className="hidden md:flex items-center gap-2 text-xs text-[#6E6358]">
                <span>Campus Portal</span>
                <span>/</span>
                <span className="font-semibold text-[#28211A]">{sectionTitle}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => session && loadDashboard(session, true)}
                disabled={refreshing}
                className="text-[#6E6358] hover:text-[#28211A] hover:bg-[#EFE9DE] h-8 px-2.5 text-xs"
                title="Refresh data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline ml-1.5">Refresh</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="md:hidden border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#3F362D] hover:text-[#28211A] h-8 px-2.5 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Mobile Nav Strip */}
          <div className="md:hidden border-t border-[#E6DEC8] px-4 py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  activeSection === tab.id
                    ? "bg-[#EFE9DE] text-[#28211A] font-semibold"
                    : "text-[#6E6358]"
                }`}
              >
                {tab.label}
                {typeof tab.badge === "number" ? ` (${tab.badge})` : ""}
              </button>
            ))}
          </div>
        </header>

        <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-7 space-y-6">
          {/* New Paid Conversion Alert Banner */}
          {newPaidBannerCount > 0 && (
            <div className="bg-[#E6F4EE] border border-[#BBE5D3] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#0D6B4A]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  <span className="font-semibold">
                    {newPaidBannerCount} new paid conversion{newPaidBannerCount > 1 ? "s" : ""}
                  </span>{" "}
                  recorded since your last visit.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    handleDismissPaidBanner();
                    setActiveSection("referrals");
                  }}
                  className="text-xs font-semibold text-[#003B2D] hover:underline cursor-pointer"
                >
                  View referrals
                </button>
                <button
                  type="button"
                  onClick={handleDismissPaidBanner}
                  aria-label="Dismiss alert"
                  className="text-[#0D6B4A] hover:text-[#003B2D] p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Page Heading + Referral Link Bar */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#28211A]">
                  {sectionTitle}
                </h1>
                <p className="text-xs text-[#6E6358] mt-1">
                  {ambassador?.college_name} · Code{" "}
                  <span className="font-mono font-medium text-[#28211A]">
                    {ambassador?.referral_code}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                    ambassador?.status === "paused"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-[#E6F4EE] text-[#0D6B4A] border-[#BBE5D3]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      ambassador?.status === "paused" ? "bg-amber-500" : "bg-[#0D6B4A]"
                    }`}
                  />
                  {ambassador?.status === "paused" ? "Paused" : "Active"}
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[#FAF7F2] text-[#3F362D] border border-[#E3DACB]">
                  Commission: {commissionLabel}
                </span>
              </div>
            </div>

            {/* Compact Referral Link & Coupon Bar */}
            {activeSection !== "settings" && (
              <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <span className="text-xs font-semibold text-[#3F362D] whitespace-nowrap">
                    Referral link
                  </span>
                  <div className="flex-1 min-w-0 bg-white border border-[#DDD3C3] rounded-lg px-3 py-1.5 font-mono text-xs text-[#28211A] truncate select-all">
                    {referralLink}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Button
                    size="sm"
                    onClick={() => handleCopy(referralLink, "Referral link")}
                    className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-8 px-3.5 rounded-lg font-medium"
                  >
                    {copiedKey === "Referral link" ? (
                      <>
                        <Check className="w-3.5 h-3.5 mr-1.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 mr-1.5" />
                        Copy link
                      </>
                    )}
                  </Button>
                  {ambassador?.coupon_code && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        handleCopy(ambassador.coupon_code || "", "Student coupon")
                      }
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-8 px-3 rounded-lg font-mono"
                      title={`Gives students ${ambassador.coupon_discount_percent || 15}% off`}
                    >
                      {copiedKey === "Student coupon"
                        ? "Copied!"
                        : `${ambassador.coupon_code} (${ambassador.coupon_discount_percent || 15}% off)`}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(whatsappShareUrl, "_blank")}
                    className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-8 px-3 rounded-lg"
                  >
                    <Share2 className="w-3.5 h-3.5 mr-1.5 text-[#003B2D]" />
                    WhatsApp
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* ================= SECTION: OVERVIEW ================= */}
          {activeSection === "overview" && (
            <div className="space-y-6">
              {/* Always-visible College B2B Deal Commission Notice */}
              <div className="bg-[#FAF7F2] border border-[#D8CBB8] border-l-4 border-l-[#003B2D] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F4EE] border border-[#BBE5D3] text-[#003B2D] flex items-center justify-center shrink-0 mt-0.5">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold text-[#28211A]">
                        Earn Extra Commission on College Deals
                      </h2>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EE] text-[#0D6B4A] border border-[#BBE5D3]">
                        Campus B2B Bonus
                      </span>
                    </div>
                    <p className="text-xs text-[#5C5248] leading-relaxed max-w-2xl">
                      If you connect Voke with your college head (TPO, Dean, HOD, or Principal) and
                      we crack a campus deal with your college, you will earn extra commission on
                      that deal as well—on top of your student referrals.
                    </p>
                    {collegeDeals.length > 0 && (
                      <p className="text-[11px] font-medium text-[#003B2D] pt-0.5">
                        {collegeDeals.length} college introduction
                        {collegeDeals.length > 1 ? "s" : ""} submitted ·{" "}
                        {collegeDeals.filter((d) => d.status === "deal_cracked").length} deal
                        {collegeDeals.filter((d) => d.status === "deal_cracked").length === 1
                          ? ""
                          : "s"}{" "}
                        cracked
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveSection("college_deals")}
                    className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-9 px-4 rounded-lg"
                  >
                    Connect College Head
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </div>
              </div>

              {/* 4 Clean KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <p className="text-xs font-medium text-[#6E6358]">Link clicks</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#28211A] tabular-nums mt-1.5">
                    {stats.totalClicks.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#7D7165] mt-1.5">Unique campus sessions</p>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <p className="text-xs font-medium text-[#6E6358]">Student signups</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#28211A] tabular-nums mt-1.5">
                    {stats.totalSignups.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#7D7165] mt-1.5">
                    {clickToSignupRate}% click-to-signup
                  </p>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <p className="text-xs font-medium text-[#6E6358]">Paid conversions</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#003B2D] tabular-nums mt-1.5">
                    {stats.paidUsersCount.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#7D7165] mt-1.5">
                    {signupToPaidRate}% signup-to-paid
                  </p>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <p className="text-xs font-medium text-[#6E6358]">Commission earned</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#28211A] tabular-nums mt-1.5">
                    {formatINR(stats.totalCommissionEarned)}
                  </p>
                  <p className="text-[11px] text-[#7D7165] mt-1.5">
                    {formatINR(stats.pendingPayoutInr)} pending · {formatINR(stats.totalPaidOut)} paid
                  </p>
                </div>
              </div>

              {/* Workspace Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 8 Cols: Chart + Recent Referrals */}
                <div className="lg:col-span-8 space-y-6">
                  <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[#28211A]">
                          Referral activity (last 14 days)
                        </h2>
                        <p className="text-xs text-[#6E6358] mt-0.5">
                          Daily link clicks compared against student registrations
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] text-[#6E6358]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#0E7490]" />
                          Clicks
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#003B2D]" />
                          Signups
                        </span>
                      </div>
                    </div>

                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data?.trend || []}>
                          <defs>
                            <linearGradient id="vokeClicksCream" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#0E7490" stopOpacity={0.14} />
                              <stop offset="95%" stopColor="#0E7490" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="vokeSignupsCream" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#003B2D" stopOpacity={0.18} />
                              <stop offset="95%" stopColor="#003B2D" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                          <XAxis
                            dataKey="date"
                            stroke="#8C8073"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            stroke="#8C8073"
                            fontSize={11}
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#FFFFFF",
                              borderColor: "#E3DACB",
                              borderRadius: "10px",
                              fontSize: "12px",
                              color: "#28211A",
                              boxShadow: "0 4px 12px rgba(40, 33, 26, 0.08)",
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="clicks"
                            name="Clicks"
                            stroke="#0E7490"
                            strokeWidth={1.75}
                            fillOpacity={1}
                            fill="url(#vokeClicksCream)"
                          />
                          <Area
                            type="monotone"
                            dataKey="signups"
                            name="Signups"
                            stroke="#003B2D"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#vokeSignupsCream)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Recent Referrals Preview */}
                  <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                    <div className="px-5 py-4 border-b border-[#E6DEC8] flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-[#28211A]">Recent referrals</h2>
                        <p className="text-xs text-[#6E6358] mt-0.5">
                          Latest students attributed to your link or coupon
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection("referrals")}
                        className="text-xs font-semibold text-[#003B2D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        View all
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <Table>
                      <TableHeader>
                        <TableRow className="border-[#E6DEC8] bg-[#EFE9DE]/60 hover:bg-[#EFE9DE]/60">
                          <TableHead className="text-xs font-semibold text-[#6E6358]">Student</TableHead>
                          <TableHead className="text-xs font-semibold text-[#6E6358]">Status</TableHead>
                          <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                            Commission
                          </TableHead>
                          <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                            Date
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(data?.referrals || []).length === 0 ? (
                          <TableRow className="border-[#E6DEC8] hover:bg-transparent">
                            <TableCell
                              colSpan={4}
                              className="text-center py-8 text-xs text-[#6E6358]"
                            >
                              No referrals yet. Share your link to start tracking signups and paid upgrades.
                            </TableCell>
                          </TableRow>
                        ) : (
                          (data?.referrals || []).slice(0, 5).map((ref) => (
                            <TableRow key={ref.id} className="border-[#E6DEC8] hover:bg-[#EFE9DE]/40">
                              <TableCell>
                                <p className="text-xs font-semibold text-[#28211A]">
                                  {ref.referred_name || "Student"}
                                </p>
                                <p className="text-[11px] text-[#6E6358]">
                                  {ref.referred_email_masked ||
                                    ref.referred_email ||
                                    "Verified student"}
                                </p>
                              </TableCell>
                              <TableCell>
                                {ref.status === "paid" ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EE] text-[#0D6B4A]">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Paid
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFE9DE] text-[#5C5349]">
                                    Free signup
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold tabular-nums text-[#28211A]">
                                {ref.status === "paid"
                                  ? formatINR(ref.commission_amount_inr)
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right text-xs text-[#6E6358]">
                                {formatDateShort(ref.paid_at || ref.created_at)}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Right 4 Cols: Payout Summary, Partner Tier, Campus Leaderboard */}
                <div className="lg:col-span-4 space-y-6">
                  {/* Payout Summary Card */}
                  <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 space-y-4 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#28211A]">Payout summary</h2>
                      <button
                        type="button"
                        onClick={() => setActiveSection("payouts")}
                        className="text-xs font-semibold text-[#003B2D] hover:underline cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-[#E6DEC8]">
                        <span className="text-[#6E6358]">Pending balance</span>
                        <span className="font-bold text-sm tabular-nums text-[#28211A]">
                          {formatINR(stats.pendingPayoutInr)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-[#E6DEC8]">
                        <span className="text-[#6E6358]">Total paid out</span>
                        <span className="font-semibold tabular-nums text-[#0D6B4A]">
                          {formatINR(stats.totalPaidOut)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-[#E6DEC8]">
                        <span className="text-[#6E6358]">Revenue generated</span>
                        <span className="font-semibold tabular-nums text-[#28211A]">
                          {formatINR(stats.totalRevenueInr)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[#6E6358]">Payout UPI</span>
                        {ambassador?.upi_id ? (
                          <span className="font-mono text-xs text-[#28211A]">
                            {ambassador.upi_id}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveSection("payouts")}
                            className="text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
                          >
                            Add UPI ID
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Milestone Tier Card */}
                  <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 space-y-3.5 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#28211A]">Partner tier</h2>
                      <span className="text-xs font-semibold text-[#003B2D] bg-[#003B2D]/10 px-2.5 py-0.5 rounded-full">
                        {tier.name}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#E5DDD0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#003B2D] transition-all duration-500"
                        style={{ width: `${tierProgress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#6E6358]">
                      <span>{stats.paidUsersCount} paid referrals</span>
                      {tier.nextMinPaid ? (
                        <span>
                          {tier.nextMinPaid - stats.paidUsersCount} more to {tier.nextName}
                        </span>
                      ) : (
                        <span className="text-[#003B2D] font-medium">Top tier reached</span>
                      )}
                    </div>
                  </div>

                  {/* Anonymized Campus Leaderboard */}
                  <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 space-y-3 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#28211A] flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-[#003B2D]" />
                        Campus leaderboard
                      </h2>
                      <span className="text-[11px] text-[#6E6358]">By paid referrals</span>
                    </div>

                    {leaderboard.length === 0 ? (
                      <p className="text-xs text-[#6E6358] py-2">
                        Rankings update as campuses record paid referrals.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {leaderboard.slice(0, 6).map((entry) => (
                          <div
                            key={`${entry.rank}-${entry.college_name}`}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs ${
                              entry.is_self
                                ? "bg-[#E6F4EE] border border-[#BBE5D3] font-semibold text-[#003B2D]"
                                : "bg-white border border-[#EFE9DE] text-[#3F362D]"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 text-[11px] font-mono text-[#6E6358] shrink-0">
                                #{entry.rank}
                              </span>
                              <span className="truncate">
                                {entry.college_name}
                                {entry.is_self ? " (You)" : ""}
                              </span>
                            </div>
                            <span className="tabular-nums font-semibold shrink-0 ml-2">
                              {entry.paid_count} paid
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= SECTION: TARGETS ================= */}
          {activeSection === "targets" && <AmbassadorTargetsSection />}

          {/* ================= SECTION: REFERRALS ================= */}
          {activeSection === "referrals" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#8C8073] absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    placeholder="Search by student name or plan..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-white border-[#DDD3C3] text-[#28211A] placeholder:text-[#9B8F82] text-xs h-9 rounded-lg focus-visible:ring-[#003B2D]"
                  />
                </div>

                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v as "all" | "paid" | "signed_up")}
                >
                  <SelectTrigger className="w-48 bg-white border-[#DDD3C3] text-[#28211A] text-xs h-9 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#DDD3C3] text-[#28211A]">
                    <SelectItem value="all">All referrals</SelectItem>
                    <SelectItem value="paid">Paid conversions only</SelectItem>
                    <SelectItem value="signed_up">Free signups only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-[#E6DEC8] bg-[#EFE9DE]/60 hover:bg-[#EFE9DE]/60">
                        <TableHead className="text-xs font-semibold text-[#6E6358]">Student</TableHead>
                        <TableHead className="text-xs font-semibold text-[#6E6358]">Status</TableHead>
                        <TableHead className="text-xs font-semibold text-[#6E6358]">Plan</TableHead>
                        <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                          Plan Amount
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                          Commission
                        </TableHead>
                        <TableHead className="text-center text-xs font-semibold text-[#6E6358]">
                          Payout
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                          Date
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredReferrals.length === 0 ? (
                        <TableRow className="border-[#E6DEC8] hover:bg-transparent">
                          <TableCell colSpan={7} className="text-center py-12 text-xs text-[#6E6358]">
                            No referrals matching your current filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredReferrals.map((ref) => (
                          <TableRow key={ref.id} className="border-[#E6DEC8] hover:bg-[#EFE9DE]/40">
                            <TableCell>
                              <p className="text-xs font-semibold text-[#28211A]">
                                {ref.referred_name || "Student"}
                              </p>
                              <p className="text-[11px] text-[#6E6358]">
                                {ref.referred_email_masked ||
                                  ref.referred_email ||
                                  "Verified student"}
                              </p>
                            </TableCell>
                            <TableCell>
                              {ref.status === "paid" ? (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EE] text-[#0D6B4A]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Paid user
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFE9DE] text-[#5C5349]">
                                  Free signup
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-[#3F362D]">
                              {ref.status === "paid"
                                ? `${(ref.plan_name || "pro")
                                    .replace("voke_", "Voke ")
                                    .replace("_", " ")
                                    .replace(/\b\w/g, (l) => l.toUpperCase())} (${
                                    ref.billing_cycle || "monthly"
                                  })`
                                : "Free tier"}
                            </TableCell>
                            <TableCell className="text-right text-xs tabular-nums text-[#3F362D]">
                              {ref.status === "paid" ? formatINR(ref.payment_amount_inr) : "—"}
                            </TableCell>
                            <TableCell className="text-right text-xs font-bold tabular-nums text-[#28211A]">
                              {ref.status === "paid" ? formatINR(ref.commission_amount_inr) : "—"}
                            </TableCell>
                            <TableCell className="text-center">
                              {ref.status !== "paid" ? (
                                <span className="text-xs text-[#8C8073]">—</span>
                              ) : ref.payout_status === "paid" ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EE] text-[#0D6B4A]">
                                  Settled
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock className="w-3 h-3" />
                                  Pending
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs text-[#6E6358]">
                              {formatDateShort(ref.paid_at || ref.created_at)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* ================= SECTION: PAYOUTS & UPI ================= */}
          {activeSection === "payouts" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#6E6358]">Total commission earned</p>
                  <p className="text-2xl font-bold text-[#28211A] tabular-nums mt-1.5">
                    {formatINR(stats.totalCommissionEarned)}
                  </p>
                </div>
                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#6E6358]">Total paid out</p>
                  <p className="text-2xl font-bold text-[#0D6B4A] tabular-nums mt-1.5">
                    {formatINR(stats.totalPaidOut)}
                  </p>
                </div>
                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#6E6358]">Pending payout</p>
                    <p className="text-2xl font-bold text-[#28211A] tabular-nums mt-1.5">
                      {formatINR(stats.pendingPayoutInr)}
                    </p>
                  </div>
                  {openPayoutRequest ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                      <Clock className="w-3 h-3" />
                      Requested
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        requestingPayout ||
                        stats.pendingPayoutInr < MIN_PAYOUT_INR ||
                        !(ambassador?.upi_id || "").includes("@")
                      }
                      onClick={handleRequestPayout}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 px-3.5 rounded-lg disabled:opacity-50"
                      title={
                        !(ambassador?.upi_id || "").includes("@")
                          ? "Save your UPI ID first"
                          : stats.pendingPayoutInr < MIN_PAYOUT_INR
                          ? `Minimum ₹${MIN_PAYOUT_INR} required to request payout`
                          : "Submit payout request"
                      }
                    >
                      {requestingPayout ? "Requesting..." : "Request Payout"}
                    </Button>
                  )}
                </div>
              </div>

              {stats.pendingPayoutInr < MIN_PAYOUT_INR && !openPayoutRequest && (
                <p className="text-xs text-[#6E6358]">
                  Minimum payout threshold is <span className="font-semibold text-[#28211A]">₹{MIN_PAYOUT_INR}</span>. You need{" "}
                  <span className="font-semibold text-[#28211A]">
                    {formatINR(MIN_PAYOUT_INR - stats.pendingPayoutInr)}
                  </span>{" "}
                  more in pending commissions to request a withdrawal.
                </p>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-6 space-y-4 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <div>
                    <h2 className="text-sm font-semibold text-[#28211A]">Payout UPI details</h2>
                    <p className="text-xs text-[#6E6358] mt-1">
                      Commissions are transferred directly to your saved UPI ID.
                    </p>
                  </div>

                  <form onSubmit={handleSaveUpi} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">UPI ID</Label>
                      <Input
                        placeholder="yourname@okicici"
                        value={upiInput}
                        onChange={(e) => setUpiInput(e.target.value)}
                        className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg font-mono focus-visible:ring-[#003B2D]"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={savingUpi}
                      className="w-full bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-10 rounded-lg"
                    >
                      {savingUpi ? "Saving..." : "Save UPI ID"}
                    </Button>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                  <div className="px-5 py-4 border-b border-[#E6DEC8]">
                    <h2 className="text-sm font-semibold text-[#28211A]">Settlement history</h2>
                    <p className="text-xs text-[#6E6358] mt-0.5">
                      Completed transfers from the Voke team
                    </p>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="border-[#E6DEC8] bg-[#EFE9DE]/60 hover:bg-[#EFE9DE]/60">
                        <TableHead className="text-xs font-semibold text-[#6E6358]">Date</TableHead>
                        <TableHead className="text-xs font-semibold text-[#6E6358]">Method</TableHead>
                        <TableHead className="text-xs font-semibold text-[#6E6358]">
                          Reference / UTR
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                          Amount
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold text-[#6E6358]">
                          Receipt
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(data?.payouts || []).length === 0 ? (
                        <TableRow className="border-[#E6DEC8] hover:bg-transparent">
                          <TableCell colSpan={5} className="text-center py-10 text-xs text-[#6E6358]">
                            No payouts transferred yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        (data?.payouts || []).map((p) => (
                          <TableRow key={p.id} className="border-[#E6DEC8] hover:bg-[#EFE9DE]/40">
                            <TableCell className="text-xs text-[#3F362D]">
                              {formatDateShort(p.paid_at)}
                            </TableCell>
                            <TableCell className="text-xs text-[#3F362D]">
                              {p.payment_method}
                            </TableCell>
                            <TableCell className="text-xs font-mono text-[#28211A]">
                              {p.reference_id || "—"}
                            </TableCell>
                            <TableCell className="text-right text-xs font-bold tabular-nums text-[#0D6B4A]">
                              {formatINR(p.amount_inr)}
                            </TableCell>
                            <TableCell className="text-right">
                              {ambassador && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    downloadPayoutReceiptPdf({ payout: p, ambassador })
                                  }
                                  className="h-7 px-2 text-xs text-[#003B2D] hover:bg-[#EFE9DE] hover:text-[#003B2D]"
                                >
                                  <FileText className="w-3.5 h-3.5 mr-1" />
                                  PDF
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* ================= SECTION: PROMO KIT ================= */}
          {activeSection === "promo" && (
            <div className="space-y-6">
              {/* Feature-Specific Link Builder + QR Code Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#28211A]">
                      Feature-specific link builder
                    </h2>
                    <p className="text-xs text-[#6E6358] mt-0.5">
                      Send students directly to the Voke feature most relevant to your group.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      Destination page
                    </Label>
                    <Select value={selectedDestPath} onValueChange={setSelectedDestPath}>
                      <SelectTrigger className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-[#DDD3C3] text-[#28211A]">
                        {DESTINATION_OPTIONS.map((opt) => (
                          <SelectItem key={opt.path} value={opt.path}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="bg-white border border-[#DDD3C3] rounded-lg px-3 py-2 font-mono text-xs text-[#28211A] break-all select-all">
                    {customDestLink}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="sm"
                      onClick={() => handleCopy(customDestLink, "Custom referral link")}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 px-4 rounded-lg"
                    >
                      <Copy className="w-3.5 h-3.5 mr-1.5" />
                      {copiedKey === "Custom referral link" ? "Copied!" : "Copy link"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(customDestLink, "_blank")}
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 rounded-lg"
                    >
                      <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                      Preview
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(whatsappShareUrl, "_blank")}
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 rounded-lg"
                    >
                      <Share2 className="w-3.5 h-3.5 mr-1.5 text-[#003B2D]" />
                      Share on WhatsApp
                    </Button>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 flex flex-col sm:flex-row lg:flex-col items-center justify-between gap-4">
                  <div className="flex items-center gap-4 w-full">
                    <div className="w-28 h-28 rounded-xl bg-white border border-[#E3DACB] p-2 flex items-center justify-center shrink-0">
                      {qrDataUrl ? (
                        <img src={qrDataUrl} alt="Referral QR Code" className="w-full h-full object-contain" />
                      ) : (
                        <QrCode className="w-10 h-10 text-[#8C8073]" />
                      )}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-semibold text-[#28211A]">
                        Campus QR &amp; Poster
                      </h3>
                      <p className="text-xs text-[#6E6358] leading-snug">
                        Print for hostel noticeboards, club slides, or share as an image.
                      </p>
                      {ambassador?.coupon_code && (
                        <p className="text-[11px] font-mono text-[#003B2D] font-semibold">
                          Includes code {ambassador.coupon_code}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        ambassador && downloadQrPng(customDestLink, ambassador.referral_code)
                      }
                      className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      QR (PNG)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={downloadingPoster}
                      onClick={handleDownloadPoster}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs h-9 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                      {downloadingPoster ? "Generating..." : "Campus Poster"}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Copy-ready Message Templates */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {promoTemplates.map((tpl, idx) => (
                  <div
                    key={idx}
                    className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 flex flex-col justify-between gap-4 shadow-[0_1px_2px_rgba(40,33,26,0.03)]"
                  >
                    <div className="space-y-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#28211A]">{tpl.title}</h3>
                        <p className="text-[11px] text-[#6E6358] mt-0.5">{tpl.subtitle}</p>
                      </div>
                      <pre className="whitespace-pre-wrap text-xs text-[#3F362D] bg-white border border-[#E3DACB] rounded-lg p-3.5 font-sans leading-relaxed">
                        {tpl.text}
                      </pre>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(tpl.text, tpl.title)}
                      className="w-full border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 rounded-lg font-medium"
                    >
                      {copiedKey === tpl.title ? (
                        <>
                          <Check className="w-3.5 h-3.5 mr-1.5 text-[#0D6B4A]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 mr-1.5" />
                          Copy message
                        </>
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= SECTION: CAMPUS EVENT & DRIVE PROOF ================= */}
          {activeSection === "events" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Submit Drive Link Form */}
              <div className="lg:col-span-5 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-6 space-y-4 shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                <div>
                  <h2 className="text-sm font-semibold text-[#28211A]">
                    Submit drive / event proof
                  </h2>
                  <p className="text-xs text-[#6E6358] mt-1 leading-relaxed">
                    Upload photos and videos of your campus drives, workshops, or pitches into a Google Drive folder and share the link below.
                  </p>
                </div>

                <form onSubmit={handleSubmitEventProof} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      Event / Drive Title *
                    </Label>
                    <Input
                      placeholder="e.g. Placement Prep Workshop — CSE 3rd Year"
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      required
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg focus-visible:ring-[#003B2D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">Event Type</Label>
                      <Select value={eventType} onValueChange={setEventType}>
                        <SelectTrigger className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white border-[#DDD3C3] text-[#28211A]">
                          {EVENT_TYPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">Event Date *</Label>
                      <Input
                        type="date"
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        required
                        className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg focus-visible:ring-[#003B2D]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      Estimated Students Reached / Attendees
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="e.g. 60"
                      value={eventAttendees}
                      onChange={(e) => setEventAttendees(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg focus-visible:ring-[#003B2D]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      Google Drive Link (Images &amp; Videos) *
                    </Label>
                    <Input
                      type="url"
                      placeholder="https://drive.google.com/drive/folders/..."
                      value={eventDriveLink}
                      onChange={(e) => setEventDriveLink(e.target.value)}
                      required
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-xs font-mono h-10 rounded-lg focus-visible:ring-[#003B2D]"
                    />
                    <p className="text-[11px] text-[#6E6358]">
                      Set Drive folder access to &ldquo;Anyone with the link can view&rdquo; so Voke Admin can review your photos &amp; videos.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      Notes / Highlights (Optional)
                    </Label>
                    <Textarea
                      placeholder="Mention department, club collaboration, or student feedback..."
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-xs rounded-lg resize-none h-20 focus-visible:ring-[#003B2D]"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={submittingProof}
                    className="w-full bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-10 rounded-lg"
                  >
                    {submittingProof ? "Submitting..." : "Submit Event Proof"}
                  </Button>
                </form>
              </div>

              {/* Submitted Event Proofs History */}
              <div className="lg:col-span-7 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
                <div className="px-5 py-4 border-b border-[#E6DEC8] flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h2 className="text-sm font-semibold text-[#28211A]">
                      Submitted event proofs ({eventProofs.length})
                    </h2>
                    <p className="text-xs text-[#6E6358] mt-0.5">
                      {eventProofs.filter((p) => p.status === "verified").length} verified ·{" "}
                      {eventProofs.filter((p) => p.status === "pending").length} pending review
                    </p>
                  </div>
                </div>

                {eventProofs.length === 0 ? (
                  <div className="p-10 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-[#28211A]">
                      No event proofs submitted yet
                    </p>
                    <p className="text-xs text-[#6E6358] max-w-sm mx-auto">
                      Upload photos or short clips from your college drives to Google Drive and submit the folder link on the left.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E6DEC8]">
                    {eventProofs.map((proof) => {
                      const typeLabel =
                        EVENT_TYPE_OPTIONS.find((o) => o.value === proof.event_type)?.label ||
                        proof.event_type;
                      return (
                        <div key={proof.id} className="p-5 space-y-2.5 hover:bg-[#EFE9DE]/35">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-semibold text-[#28211A]">
                                  {proof.title}
                                </h3>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFE9DE] text-[#5C5349]">
                                  {typeLabel}
                                </span>
                              </div>
                              <p className="text-xs text-[#6E6358]">
                                {formatDateShort(proof.event_date)}
                                {proof.attendees_count > 0
                                  ? ` · ~${proof.attendees_count} attendees`
                                  : ""}
                              </p>
                            </div>

                            {proof.status === "verified" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F4EE] text-[#0D6B4A] shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                Verified
                              </span>
                            ) : proof.status === "needs_info" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-800 border border-rose-200 shrink-0">
                                <AlertCircle className="w-3 h-3" />
                                Needs Info
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                <Clock className="w-3 h-3" />
                                Pending Review
                              </span>
                            )}
                          </div>

                          {proof.notes && (
                            <p className="text-xs text-[#3F362D] leading-relaxed">{proof.notes}</p>
                          )}

                          {proof.admin_note && (
                            <div className="bg-white border border-[#E3DACB] rounded-lg px-3 py-2 text-xs text-[#3F362D]">
                              <span className="font-semibold text-[#003B2D]">Admin note: </span>
                              {proof.admin_note}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <a
                              href={proof.drive_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003B2D] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open Drive Link
                            </a>

                            {proof.status === "pending" && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteEventProof(proof.id)}
                                className="h-7 px-2 text-xs text-[#6E6358] hover:text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5 mr-1" />
                                Remove
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SECTION: COLLEGE DEALS ================= */}
          {activeSection === "college_deals" && (
            <div className="space-y-6">
              <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-[#E6F4EE] border border-[#BBE5D3] text-[#003B2D] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#28211A]">
                    How College Deal Commissions Work
                  </p>
                  <p className="text-xs text-[#5C5248] leading-relaxed">
                    Share the details of your college&apos;s Placement Officer (TPO), Dean, HOD, or
                    Principal below. Our partnerships team reaches out for an institutional campus
                    demo. Whenever a deal is cracked, your deal commission is added directly to your
                    Total Commission Earned and pending payouts.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Submit College Introduction Form */}
                <div className="lg:col-span-5 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#28211A]">
                      Introduce a College Head
                    </h2>
                    <p className="text-xs text-[#6E6358] mt-0.5">
                      Submit decision-maker details so Voke can reach out and credit your campus.
                    </p>
                  </div>

                  <form onSubmit={handleSubmitCollegeDeal} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">
                        College / University Name *
                      </Label>
                      <Input
                        placeholder="e.g., NIT Kurukshetra"
                        value={dealCollegeName}
                        onChange={(e) => setDealCollegeName(e.target.value)}
                        required
                        className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          Contact Person Name *
                        </Label>
                        <Input
                          placeholder="e.g., Dr. R. Sharma"
                          value={dealContactName}
                          onChange={(e) => setDealContactName(e.target.value)}
                          required
                          className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          Role / Designation
                        </Label>
                        <Select value={dealContactRole} onValueChange={setDealContactRole}>
                          <SelectTrigger className="bg-white border-[#DDD3C3] text-[#28211A] text-xs h-10 rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-white border-[#DDD3C3] text-[#28211A]">
                            {COLLEGE_CONTACT_ROLES.map((role) => (
                              <SelectItem key={role} value={role} className="text-xs">
                                {role}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          Official Email
                        </Label>
                        <Input
                          type="email"
                          placeholder="tpo@college.edu.in"
                          value={dealContactEmail}
                          onChange={(e) => setDealContactEmail(e.target.value)}
                          className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          Phone / WhatsApp
                        </Label>
                        <Input
                          placeholder="+91 98XXXXXXXX"
                          value={dealContactPhone}
                          onChange={(e) => setDealContactPhone(e.target.value)}
                          className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">
                        Warm Intro Context &amp; Notes
                      </Label>
                      <Textarea
                        rows={3}
                        placeholder="Share whether you have already spoken with them, student batch size, or best time for a call..."
                        value={dealNotes}
                        onChange={(e) => setDealNotes(e.target.value)}
                        className="bg-white border-[#DDD3C3] text-[#28211A] text-xs rounded-lg resize-none focus-visible:ring-[#003B2D]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={submittingDeal}
                      className="w-full bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-10 rounded-lg"
                    >
                      {submittingDeal ? "Submitting..." : "Submit college introduction"}
                    </Button>
                  </form>
                </div>

                {/* Submitted College Deals Tracker */}
                <div className="lg:col-span-7 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E6DEC8] flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-[#28211A]">
                        Your College Introductions
                      </h2>
                      <p className="text-xs text-[#6E6358] mt-0.5">
                        Track deal progress and credited B2B commissions
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#6E6358] tabular-nums">
                      {collegeDeals.length} total
                    </span>
                  </div>

                  {collegeDeals.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <Building2 className="w-7 h-7 text-[#8C8073] mx-auto" />
                      <p className="text-sm font-semibold text-[#28211A]">
                        No college introductions yet
                      </p>
                      <p className="text-xs text-[#6E6358] max-w-sm mx-auto">
                        Have a contact in your placement cell, HOD office, or administration? Submit
                        their details on the left to start earning college deal commission.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EDE6D8]">
                      {collegeDeals.map((deal) => {
                        const isCracked = deal.status === "deal_cracked";
                        const isDiscussing = deal.status === "in_discussion";
                        const isNotProceeding = deal.status === "not_proceeding";
                        return (
                          <div key={deal.id} className="p-5 space-y-2.5 bg-white/55">
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-sm font-semibold text-[#28211A]">
                                    {deal.college_name}
                                  </h3>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                      isCracked
                                        ? "bg-[#E6F4EE] text-[#0D6B4A] border-[#BBE5D3]"
                                        : isDiscussing
                                        ? "bg-sky-50 text-sky-800 border-sky-200"
                                        : isNotProceeding
                                        ? "bg-stone-100 text-stone-600 border-stone-200"
                                        : "bg-amber-50 text-amber-800 border-amber-200"
                                    }`}
                                  >
                                    {isCracked
                                      ? "Deal Cracked"
                                      : isDiscussing
                                      ? "In Discussion"
                                      : isNotProceeding
                                      ? "Not Proceeding"
                                      : "Submitted"}
                                  </span>
                                </div>
                                <p className="text-xs text-[#3F362D]">
                                  <span className="font-medium">{deal.contact_name}</span> ·{" "}
                                  <span className="text-[#6E6358]">{deal.contact_role}</span>
                                </p>
                                <div className="flex items-center gap-3 flex-wrap text-[11px] text-[#6E6358]">
                                  {deal.contact_email && <span>{deal.contact_email}</span>}
                                  {deal.contact_phone && <span>{deal.contact_phone}</span>}
                                  <span>Submitted {formatDateShort(deal.created_at)}</span>
                                </div>
                              </div>

                              {(isCracked || deal.commission_amount_inr > 0) && (
                                <div className="text-right shrink-0 bg-[#E6F4EE] border border-[#BBE5D3] rounded-lg px-3 py-1.5">
                                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0D6B4A]">
                                    Deal Commission
                                  </p>
                                  <p className="text-sm font-bold text-[#003B2D] tabular-nums">
                                    {formatINR(deal.commission_amount_inr)}
                                  </p>
                                </div>
                              )}
                            </div>

                            {deal.notes && (
                              <p className="text-xs text-[#5C5248] bg-[#FAF7F2] border border-[#E6DEC8] rounded-lg px-3 py-2">
                                {deal.notes}
                              </p>
                            )}

                            {deal.admin_note && (
                              <div className="rounded-lg bg-[#F4EFE6] border border-[#DDD3C3] px-3 py-2 text-xs text-[#3F362D] flex items-start gap-2">
                                <AlertCircle className="w-3.5 h-3.5 text-[#003B2D] shrink-0 mt-0.5" />
                                <span>
                                  <span className="font-semibold">Voke Team Update:</span>{" "}
                                  {deal.admin_note}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= SECTION: ACCOUNT SETTINGS ================= */}
          {activeSection === "settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Profile & Contact Info */}
              <div className="lg:col-span-6 bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#28211A]">Partner Profile</h2>
                  <p className="text-xs text-[#6E6358] mt-0.5">
                    Update your contact number or payout UPI ID.
                  </p>
                </div>

                <form onSubmit={handleSaveProfileSettings} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">Name</Label>
                      <Input
                        value={ambassador?.name || ""}
                        disabled
                        className="bg-[#EFE9DE]/60 border-[#DDD3C3] text-[#6E6358] text-xs h-10 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">College</Label>
                      <Input
                        value={ambassador?.college_name || ""}
                        disabled
                        className="bg-[#EFE9DE]/60 border-[#DDD3C3] text-[#6E6358] text-xs h-10 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">
                      WhatsApp / Phone Number
                    </Label>
                    <Input
                      placeholder="+91 98XXXXXXXX"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[#3F362D]">Payout UPI ID</Label>
                    <Input
                      placeholder="yourname@okicici"
                      value={upiInput}
                      onChange={(e) => setUpiInput(e.target.value)}
                      className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg font-mono focus-visible:ring-[#003B2D]"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={savingProfile}
                    className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-10 px-5 rounded-lg"
                  >
                    {savingProfile ? "Saving..." : "Save changes"}
                  </Button>
                </form>
              </div>

              {/* Password Update & Guide Replay */}
              <div className="lg:col-span-6 space-y-6">
                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-[#28211A]">Change Password</h2>
                      <p className="text-xs text-[#6E6358] mt-0.5">
                        Update the portal password assigned to your account.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      className="text-xs text-[#6E6358] hover:text-[#28211A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showPasswords ? "Hide" : "Show"}</span>
                    </button>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-[#3F362D]">
                        Current password
                      </Label>
                      <Input
                        type={showPasswords ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                        className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          New password
                        </Label>
                        <Input
                          type={showPasswords ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-[#3F362D]">
                          Confirm password
                        </Label>
                        <Input
                          type={showPasswords ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                          className="bg-white border-[#DDD3C3] text-[#28211A] text-sm h-10 rounded-lg focus-visible:ring-[#003B2D]"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={changingPassword}
                      className="bg-[#003B2D] hover:bg-[#002B21] text-white text-xs font-semibold h-10 px-5 rounded-lg"
                    >
                      {changingPassword ? "Updating..." : "Update password"}
                    </Button>
                  </form>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E3DACB] rounded-xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#28211A]">Partner onboarding guide</p>
                    <p className="text-xs text-[#6E6358] mt-0.5">
                      Revisit your referral link, coupon, and UPI setup walkthrough.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowOnboarding(true)}
                    className="border-[#DDD3C3] bg-white hover:bg-[#EFE9DE] text-[#28211A] hover:text-[#28211A] text-xs h-9 px-3.5 rounded-lg shrink-0"
                  >
                    Replay guide
                  </Button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AmbassadorDashboard;
