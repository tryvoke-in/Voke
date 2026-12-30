import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminStat } from "@/components/admin/AdminStat";
import { Badge } from "@/components/ui/badge";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Award,
  Users,
  IndianRupee,
  MousePointerClick,
  UserCheck,
  Copy,
  Check,
  Plus,
  RefreshCw,
  ArrowLeft,
  ExternalLink,
  Trash2,
  Edit3,
  Wallet,
  GraduationCap,
  Download,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Sparkles,
  Link as LinkIcon,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import {
  ambassadorService,
  CampusAmbassador,
  AmbassadorReferral,
  AmbassadorPayout,
  AmbassadorPayoutRequest,
  AmbassadorEventProof,
  AmbassadorCollegeDeal,
  sanitizeReferralCode,
  sanitizeCouponCode,
  suggestReferralCode,
  suggestCouponCode,
  buildAmbassadorReferralLink,
  computeAmbassadorCommission,
} from "@/services/ambassadorService";

export interface CampusAmbassadorsTabProps {
  activities: any[];
  users: any[];
  isLoading?: boolean;
  onRefresh?: () => void;
  externalSearchQuery?: string;
}

interface EnrichedAmbassador {
  ambassador: CampusAmbassador;
  clicks: number;
  signups: number;
  paidCount: number;
  conversionRate: number;
  totalRevenueInr: number;
  totalCommissionInr: number;
  totalPaidOutInr: number;
  pendingPayoutInr: number;
  referrals: AmbassadorReferral[];
  payouts: AmbassadorPayout[];
  openPayoutRequest: AmbassadorPayoutRequest | null;
  eventProofs: AmbassadorEventProof[];
  collegeDeals: AmbassadorCollegeDeal[];
}

const PLAN_PRESETS: Record<string, { label: string; planName: string; billing: string; amountInr: number }> = {
  pro_monthly: { label: "Voke Pro — Monthly (₹399)", planName: "voke_pro", billing: "monthly", amountInr: 399 },
  pro_annual: { label: "Voke Pro — Annual (₹3,828)", planName: "voke_pro", billing: "annual", amountInr: 3828 },
  elite_monthly: { label: "Voke Elite — Monthly (₹599)", planName: "voke_elite", billing: "monthly", amountInr: 599 },
  elite_annual: { label: "Voke Elite — Annual (₹5,748)", planName: "voke_elite", billing: "annual", amountInr: 5748 },
  custom: { label: "Custom Paid Amount", planName: "voke_pro", billing: "monthly", amountInr: 399 },
};

const formatINR = (amount: number) => `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;

const formatDateShort = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const CampusAmbassadorsTab: React.FC<CampusAmbassadorsTabProps> = ({
  activities = [],
  users = [],
  isLoading = false,
  onRefresh,
  externalSearchQuery = "",
}) => {
  const [ambassadors, setAmbassadors] = useState<CampusAmbassador[]>([]);
  const [referrals, setReferrals] = useState<AmbassadorReferral[]>([]);
  const [payouts, setPayouts] = useState<AmbassadorPayout[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<AmbassadorPayoutRequest[]>([]);
  const [eventProofs, setEventProofs] = useState<AmbassadorEventProof[]>([]);
  const [reviewingProofId, setReviewingProofId] = useState<string | null>(null);
  const [reviewProofModal, setReviewProofModal] = useState<{
    proof: AmbassadorEventProof;
    action: "verified" | "needs_info";
  } | null>(null);
  const [reviewNoteInput, setReviewNoteInput] = useState("");
  const [collegeDeals, setCollegeDeals] = useState<AmbassadorCollegeDeal[]>([]);
  const [dealModal, setDealModal] = useState<AmbassadorCollegeDeal | null>(null);
  const [dealStatusInput, setDealStatusInput] = useState<AmbassadorCollegeDeal["status"]>("submitted");
  const [dealValueInput, setDealValueInput] = useState("");
  const [dealCommissionInput, setDealCommissionInput] = useState("");
  const [dealAdminNoteInput, setDealAdminNoteInput] = useState("");
  const [savingDeal, setSavingDeal] = useState(false);
  const [clickMap, setClickMap] = useState<Record<string, { total: number; daily: Record<string, number> }>>({});
  const [loadingData, setLoadingData] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add / Edit Ambassador Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editingAmbassador, setEditingAmbassador] = useState<CampusAmbassador | null>(null);
  const [submittingForm, setSubmittingForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formCollege, setFormCollege] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formCodeManuallyEdited, setFormCodeManuallyEdited] = useState(false);
  const [formCouponCode, setFormCouponCode] = useState("");
  const [formCouponManuallyEdited, setFormCouponManuallyEdited] = useState(false);
  const [formCouponDiscount, setFormCouponDiscount] = useState("15");
  const [formPassword, setFormPassword] = useState("");
  const [formCommissionType, setFormCommissionType] = useState<"percentage" | "flat">("percentage");
  const [formCommissionValue, setFormCommissionValue] = useState("40");
  const [formUpiId, setFormUpiId] = useState("");
  const [formStatus, setFormStatus] = useState<"active" | "paused">("active");
  const [formNotes, setFormNotes] = useState("");

  // Manual Paid Conversion Dialog
  const [conversionModalOpen, setConversionModalOpen] = useState(false);
  const [convEmail, setConvEmail] = useState("");
  const [convName, setConvName] = useState("");
  const [convPreset, setConvPreset] = useState<string>("elite_monthly");
  const [convCustomAmount, setConvCustomAmount] = useState("599");
  const [convPaymentId, setConvPaymentId] = useState("");
  const [savingConversion, setSavingConversion] = useState(false);

  // Payout Dialog
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("UPI");
  const [payoutRefId, setPayoutRefId] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");
  const [savingPayout, setSavingPayout] = useState(false);

  // Delete Confirmation Dialog
  const [ambassadorToDelete, setAmbassadorToDelete] = useState<CampusAmbassador | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [ambList, refList, payList, reqList, proofList, dealList, clicks] = await Promise.all([
        ambassadorService.listAmbassadorsAsync(),
        ambassadorService.listAllReferralsAsync(),
        ambassadorService.listAllPayoutsAsync(),
        ambassadorService.listAllPayoutRequestsAsync(),
        ambassadorService.listAllEventProofsAsync(),
        ambassadorService.listAllCollegeDealsAsync(),
        ambassadorService.listClickRowsAsync(),
      ]);
      setAmbassadors(ambList);
      setReferrals(refList);
      setPayouts(payList);
      setPayoutRequests(reqList);
      setEventProofs(proofList);
      setCollegeDeals(dealList);
      setClickMap(clicks);
    } catch (err: any) {
      console.error("Failed to load campus ambassadors:", err);
      toast.error("Failed to load campus ambassador data");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const effectiveSearch = (externalSearchQuery || "").trim().toLowerCase();

  // Merge stored referrals + live user_activities + click counters per ambassador
  const enrichedList: EnrichedAmbassador[] = useMemo(() => {
    const profileByEmail = new Map<string, any>();
    const profileById = new Map<string, any>();
    for (const u of users) {
      if (u?.email) profileByEmail.set(String(u.email).toLowerCase(), u);
      if (u?.id) profileById.set(u.id, u);
    }

    // Group activities by sanitized source code
    const activitySessionsByCode: Record<string, Set<string>> = {};
    const activityEventsByCode: Record<string, any[]> = {};

    for (const act of activities) {
      const details = act.action_details || {};
      const rawSrc = details.utm_source || details.ambassador || details.ca || details.ref || "";
      if (!rawSrc) continue;
      const code = sanitizeReferralCode(rawSrc);
      if (!code) continue;
      if (!activitySessionsByCode[code]) activitySessionsByCode[code] = new Set();
      if (act.session_id) activitySessionsByCode[code].add(act.session_id);
      if (!activityEventsByCode[code]) activityEventsByCode[code] = [];
      activityEventsByCode[code].push(act);
    }

    return ambassadors.map((amb) => {
      const code = sanitizeReferralCode(amb.referral_code);
      const refMap = new Map<string, AmbassadorReferral>();

      // 1. Seed from stored referrals
      for (const r of referrals) {
        if (sanitizeReferralCode(r.referral_code) !== code) continue;
        const key = String(r.referred_user_id || r.referred_email || r.id).toLowerCase();
        refMap.set(key, r);
      }

      // 2. Merge live activities (signups & payments)
      for (const act of activityEventsByCode[code] || []) {
        const userKey = String(act.user_id || act.user_email || "").toLowerCase();
        if (!userKey) continue;
        const prof =
          (act.user_id && profileById.get(act.user_id)) ||
          (act.user_email && profileByEmail.get(String(act.user_email).toLowerCase())) ||
          {};

        if (act.event_type === "user_signup" || act.event_type === "auth_login") {
          if (!refMap.has(userKey)) {
            refMap.set(userKey, {
              id: `act-${act.id}`,
              ambassador_id: amb.id,
              referral_code: code,
              referred_user_id: act.user_id || prof.id || null,
              referred_email: act.user_email || prof.email || null,
              referred_name:
                prof.full_name ||
                act.action_details?.full_name ||
                (act.user_email ? act.user_email.split("@")[0] : "Student"),
              status: "signed_up",
              payment_amount_inr: 0,
              commission_amount_inr: 0,
              payout_status: "n_a",
              created_at: prof.created_at || act.created_at,
            });
          }
        }

        if (act.event_type === "pricing_upgrade_success") {
          const details = act.action_details || {};
          const plan = String(details.plan || "voke_pro");
          const billing = String(details.billing || "monthly");
          const amountInr =
            Number(details.amount_inr) ||
            (plan.includes("elite")
              ? billing === "annual"
                ? 5748
                : 599
              : billing === "annual"
              ? 3828
              : 399);
          const existing = refMap.get(userKey);
          if (!existing || existing.status !== "paid") {
            refMap.set(userKey, {
              ...(existing || {}),
              id: existing?.id || `paid-${act.id}`,
              ambassador_id: amb.id,
              referral_code: code,
              referred_user_id: act.user_id || existing?.referred_user_id || null,
              referred_email: act.user_email || existing?.referred_email || null,
              referred_name:
                existing?.referred_name ||
                prof.full_name ||
                (act.user_email ? act.user_email.split("@")[0] : "Paid Student"),
              status: "paid",
              plan_name: plan,
              billing_cycle: billing,
              payment_amount_inr: amountInr,
              commission_amount_inr: computeAmbassadorCommission(amb, amountInr),
              payout_status: existing?.payout_status === "paid" ? "paid" : "pending",
              payment_id: details.payment_id || existing?.payment_id,
              order_id: details.order_id || existing?.order_id,
              paid_at: act.created_at,
              created_at: existing?.created_at || act.created_at,
            });
          }
        }
      }

      const mergedRefs = Array.from(refMap.values()).sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
      const myPayouts = payouts.filter((p) => p.ambassador_id === amb.id);

      const actClicks = activitySessionsByCode[code]?.size || 0;
      const storedClicks = clickMap[code]?.total || 0;
      const clicks = Math.max(actClicks, storedClicks, mergedRefs.length);
      const signups = mergedRefs.length;
      const paidRefs = mergedRefs.filter((r) => r.status === "paid");
      const paidCount = paidRefs.length;

      const myDeals = collegeDeals.filter((cd) => cd.ambassador_id === amb.id);
      const crackedDeals = myDeals.filter((cd) => cd.status === "deal_cracked");
      const crackedDealRevenue = crackedDeals.reduce(
        (sum, d) => sum + (Number(d.deal_value_inr) || 0),
        0
      );
      const crackedDealCommission = crackedDeals.reduce(
        (sum, d) => sum + (Number(d.commission_amount_inr) || 0),
        0
      );

      const totalRevenueInr =
        paidRefs.reduce((sum, r) => sum + (Number(r.payment_amount_inr) || 0), 0) +
        crackedDealRevenue;
      const totalCommissionInr =
        paidRefs.reduce((sum, r) => sum + (Number(r.commission_amount_inr) || 0), 0) +
        crackedDealCommission;
      const totalPaidOutInr = myPayouts.reduce(
        (sum, p) => sum + (Number(p.amount_inr) || 0),
        0
      );
      const pendingPayoutInr = Math.max(0, totalCommissionInr - totalPaidOutInr);
      const openPayoutRequest =
        payoutRequests.find((pr) => pr.ambassador_id === amb.id && pr.status === "requested") ||
        null;
      const myProofs = eventProofs.filter((ep) => ep.ambassador_id === amb.id);

      return {
        ambassador: amb,
        clicks,
        signups,
        paidCount,
        conversionRate: signups > 0 ? Number(((paidCount / signups) * 100).toFixed(1)) : 0,
        totalRevenueInr,
        totalCommissionInr,
        totalPaidOutInr,
        pendingPayoutInr,
        referrals: mergedRefs,
        payouts: myPayouts,
        openPayoutRequest,
        eventProofs: myProofs,
        collegeDeals: myDeals,
      };
    });
  }, [ambassadors, referrals, payouts, payoutRequests, eventProofs, collegeDeals, clickMap, activities, users]);

  const filteredList = useMemo(() => {
    return enrichedList
      .filter((item) => {
        if (statusFilter !== "all" && item.ambassador.status !== statusFilter) return false;
        if (!effectiveSearch) return true;
        const a = item.ambassador;
        return (
          a.name.toLowerCase().includes(effectiveSearch) ||
          a.email.toLowerCase().includes(effectiveSearch) ||
          a.college_name.toLowerCase().includes(effectiveSearch) ||
          a.referral_code.toLowerCase().includes(effectiveSearch)
        );
      })
      .sort(
        (a, b) =>
          b.paidCount - a.paidCount ||
          b.signups - a.signups ||
          b.clicks - a.clicks
      );
  }, [enrichedList, statusFilter, effectiveSearch]);

  const summary = useMemo(() => {
    const activeCount = enrichedList.filter((i) => i.ambassador.status === "active").length;
    const totalClicks = enrichedList.reduce((s, i) => s + i.clicks, 0);
    const totalSignups = enrichedList.reduce((s, i) => s + i.signups, 0);
    const totalPaidUsers = enrichedList.reduce((s, i) => s + i.paidCount, 0);
    const totalRevenue = enrichedList.reduce((s, i) => s + i.totalRevenueInr, 0);
    const totalCommission = enrichedList.reduce((s, i) => s + i.totalCommissionInr, 0);
    const totalPending = enrichedList.reduce((s, i) => s + i.pendingPayoutInr, 0);
    return {
      totalAmbassadors: enrichedList.length,
      activeCount,
      totalClicks,
      totalSignups,
      totalPaidUsers,
      totalRevenue,
      totalCommission,
      totalPending,
    };
  }, [enrichedList]);

  const selectedItem = useMemo(
    () => enrichedList.find((i) => i.ambassador.id === selectedId) || null,
    [enrichedList, selectedId]
  );

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(text);
      toast.success(`${label} copied!`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const openCreateModal = () => {
    setEditingAmbassador(null);
    setFormName("");
    setFormEmail("");
    setFormPhone("");
    setFormCollege("");
    setFormCode("");
    setFormCodeManuallyEdited(false);
    setFormCouponCode("");
    setFormCouponManuallyEdited(false);
    setFormCouponDiscount("15");
    setFormPassword("");
    setFormCommissionType("percentage");
    setFormCommissionValue("40");
    setFormUpiId("");
    setFormStatus("active");
    setFormNotes("");
    setShowPassword(false);
    setFormOpen(true);
  };

  const openEditModal = (amb: CampusAmbassador) => {
    setEditingAmbassador(amb);
    setFormName(amb.name);
    setFormEmail(amb.email);
    setFormPhone(amb.phone || "");
    setFormCollege(amb.college_name);
    setFormCode(amb.referral_code);
    setFormCodeManuallyEdited(true);
    setFormCouponCode(amb.coupon_code || "");
    setFormCouponManuallyEdited(true);
    setFormCouponDiscount(String(amb.coupon_discount_percent ?? 15));
    setFormPassword("");
    setFormCommissionType(amb.commission_type);
    setFormCommissionValue(String(amb.commission_value));
    setFormUpiId(amb.upi_id || "");
    setFormStatus(amb.status);
    setFormNotes(amb.notes || "");
    setShowPassword(false);
    setFormOpen(true);
  };

  const handleSaveAmbassador = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim() || !formCollege.trim()) {
      toast.error("Name, email, and college are required.");
      return;
    }
    const cleanCode = sanitizeReferralCode(formCode || suggestReferralCode(formName, formCollege));
    if (!cleanCode) {
      toast.error("Please enter a valid referral code.");
      return;
    }
    const commVal = Number(formCommissionValue);
    if (isNaN(commVal) || commVal < 0) {
      toast.error("Commission value must be 0 or greater.");
      return;
    }

    setSubmittingForm(true);
    try {
      if (editingAmbassador) {
        await ambassadorService.updateAmbassadorAsync(editingAmbassador.id, {
          name: formName.trim(),
          email: formEmail.trim().toLowerCase(),
          phone: formPhone.trim(),
          college_name: formCollege.trim(),
          referral_code: cleanCode,
          coupon_code: sanitizeCouponCode(formCouponCode),
          coupon_discount_percent: Math.min(50, Math.max(0, Number(formCouponDiscount) || 0)),
          commission_type: formCommissionType,
          commission_value: commVal,
          upi_id: formUpiId.trim(),
          status: formStatus,
          notes: formNotes.trim(),
          ...(formPassword.trim() ? { newPassword: formPassword.trim() } : {}),
        });
        toast.success(`Updated ambassador ${formName.trim()}`);
      } else {
        if (!formPassword.trim() || formPassword.trim().length < 4) {
          toast.error("Set a portal password (at least 4 characters) for the ambassador.");
          setSubmittingForm(false);
          return;
        }
        const created = await ambassadorService.createAmbassadorAsync({
          name: formName.trim(),
          email: formEmail.trim().toLowerCase(),
          phone: formPhone.trim(),
          college_name: formCollege.trim(),
          referral_code: cleanCode,
          coupon_code: sanitizeCouponCode(
            formCouponCode || suggestCouponCode(formName, Number(formCouponDiscount) || 15)
          ),
          coupon_discount_percent: Math.min(50, Math.max(0, Number(formCouponDiscount) || 0)),
          password: formPassword.trim(),
          commission_type: formCommissionType,
          commission_value: commVal,
          upi_id: formUpiId.trim(),
          status: formStatus,
          notes: formNotes.trim(),
        });
        toast.success(`Added Campus Ambassador ${created.name}!`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save ambassador");
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleRecordManualConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (!convEmail.trim()) {
      toast.error("Student email is required.");
      return;
    }
    const preset = PLAN_PRESETS[convPreset] || PLAN_PRESETS.pro_monthly;
    const amountInr =
      convPreset === "custom" ? Number(convCustomAmount) || 0 : preset.amountInr;

    if (amountInr <= 0) {
      toast.error("Payment amount must be greater than ₹0.");
      return;
    }

    setSavingConversion(true);
    try {
      const matchedUser = users.find(
        (u) => u?.email?.toLowerCase() === convEmail.trim().toLowerCase()
      );
      await ambassadorService.recordPaidConversion({
        referralCode: selectedItem.ambassador.referral_code,
        userId: matchedUser?.id || null,
        email: convEmail.trim().toLowerCase(),
        fullName: convName.trim() || matchedUser?.full_name || convEmail.split("@")[0],
        planName: preset.planName,
        billingCycle: preset.billing,
        amountInr,
        paymentId: convPaymentId.trim() || `manual_${Date.now()}`,
      });
      toast.success("Paid conversion & commission credited!");
      setConversionModalOpen(false);
      setConvEmail("");
      setConvName("");
      setConvPaymentId("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record paid conversion");
    } finally {
      setSavingConversion(false);
    }
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const amt = Number(payoutAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid payout amount.");
      return;
    }

    setSavingPayout(true);
    try {
      await ambassadorService.recordPayoutAsync({
        ambassador: selectedItem.ambassador,
        amountInr: amt,
        paymentMethod: payoutMethod,
        referenceId: payoutRefId,
        notes: payoutNotes,
        markPendingReferralsPaid: amt >= selectedItem.pendingPayoutInr,
      });
      toast.success(`Recorded ${formatINR(amt)} payout for ${selectedItem.ambassador.name}`);
      setPayoutModalOpen(false);
      setPayoutAmount("");
      setPayoutRefId("");
      setPayoutNotes("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to record payout");
    } finally {
      setSavingPayout(false);
    }
  };

  const handleDeleteAmbassador = async () => {
    if (!ambassadorToDelete) return;
    setDeleting(true);
    try {
      await ambassadorService.deleteAmbassadorAsync(ambassadorToDelete);
      toast.success(`Removed ${ambassadorToDelete.name}`);
      if (selectedId === ambassadorToDelete.id) setSelectedId(null);
      setAmbassadorToDelete(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete ambassador");
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmReviewProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewProofModal) return;
    setReviewingProofId(reviewProofModal.proof.id);
    try {
      await ambassadorService.reviewEventProofAsync(
        reviewProofModal.proof,
        reviewProofModal.action,
        reviewNoteInput
      );
      toast.success(
        reviewProofModal.action === "verified"
          ? "Event proof marked as Verified"
          : "Marked as Needs Info"
      );
      setReviewProofModal(null);
      setReviewNoteInput("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update event proof status");
    } finally {
      setReviewingProofId(null);
    }
  };

  const openEditDealModal = (deal: AmbassadorCollegeDeal) => {
    setDealModal(deal);
    setDealStatusInput(deal.status);
    setDealValueInput(deal.deal_value_inr ? String(deal.deal_value_inr) : "");
    setDealCommissionInput(deal.commission_amount_inr ? String(deal.commission_amount_inr) : "");
    setDealAdminNoteInput(deal.admin_note || "");
  };

  const handleSaveCollegeDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealModal) return;
    setSavingDeal(true);
    try {
      await ambassadorService.updateCollegeDealAsync(dealModal, {
        status: dealStatusInput,
        dealValueInr: Number(dealValueInput) || 0,
        commissionAmountInr: Number(dealCommissionInput) || 0,
        adminNote: dealAdminNoteInput,
      });
      toast.success(
        dealStatusInput === "deal_cracked"
          ? "College deal marked cracked and commission credited!"
          : "College deal status updated"
      );
      setDealModal(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update college deal");
    } finally {
      setSavingDeal(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Name",
      "Email",
      "College",
      "Referral Code",
      "Status",
      "Commission Rate",
      "Clicks",
      "Signups",
      "Paid Users",
      "Conversion %",
      "Revenue (INR)",
      "Commission Earned (INR)",
      "Paid Out (INR)",
      "Pending Payout (INR)",
      "UPI ID",
    ];
    const rows = filteredList.map((item) => {
      const a = item.ambassador;
      const rate =
        a.commission_type === "flat"
          ? `₹${a.commission_value}/paid`
          : `${a.commission_value}%`;
      return [
        a.name,
        a.email,
        a.college_name,
        a.referral_code,
        a.status,
        rate,
        item.clicks,
        item.signups,
        item.paidCount,
        `${item.conversionRate}%`,
        item.totalRevenueInr,
        item.totalCommissionInr,
        item.totalPaidOutInr,
        item.pendingPayoutInr,
        a.upi_id || "",
      ]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `voke_campus_ambassadors_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Exported Campus Ambassadors CSV");
  };

  const portalLoginUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/ambassador/auth`
      : "https://www.tryvoke.in/ambassador/auth";

  const liveModalCode = sanitizeReferralCode(
    formCode || (formName ? suggestReferralCode(formName, formCollege) : "campus_lead")
  );
  const liveModalReferralLink = buildAmbassadorReferralLink(liveModalCode || "campus_lead");

  return (
    <div className="space-y-6">
      {/* ================= VIEW 2: AMBASSADOR DRILL-DOWN DETAIL ================= */}
      {selectedItem ? (
        <div className="space-y-6">
          <button type="button" onClick={() => setSelectedId(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            All ambassadors
          </button>
          <div className="admin-card flex flex-col gap-5 p-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-voke-100 text-xl font-bold uppercase text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                {selectedItem.ambassador.name[0]}
              </span>
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2.5 text-xl font-bold">
                  {selectedItem.ambassador.name}
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${selectedItem.ambassador.status === "active" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                    {selectedItem.ambassador.status === "active" ? "Active" : "Paused"}
                  </span>
                  {selectedItem.openPayoutRequest && (
                    <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                      Asked for {formatINR(selectedItem.openPayoutRequest.amount_inr)}
                    </span>
                  )}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{selectedItem.ambassador.college_name} · {selectedItem.ambassador.email}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {[
                    selectedItem.ambassador.commission_type === "flat"
                      ? `Earns ₹${selectedItem.ambassador.commission_value} per paid user`
                      : `Earns ${selectedItem.ambassador.commission_value}% of each sale`,
                    selectedItem.ambassador.coupon_code && `Coupon ${selectedItem.ambassador.coupon_code} gives ${selectedItem.ambassador.coupon_discount_percent || 15}% off`,
                    selectedItem.ambassador.upi_id && `UPI ${selectedItem.ambassador.upi_id}`,
                  ].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  handleCopy(
                    buildAmbassadorReferralLink(selectedItem.ambassador.referral_code),
                    "Referral link"
                  )
                }
                className="border-border bg-muted/50 hover:bg-muted text-foreground text-xs"
              >
                <Copy className="w-3.5 h-3.5 mr-1.5" />
                Copy link
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEditModal(selectedItem.ambassador)}
                className="border-border bg-muted/50 hover:bg-muted text-foreground text-xs"
              >
                <Edit3 className="w-3.5 h-3.5 mr-1.5" />
                Edit
              </Button>
              <Button
                size="sm"
                onClick={() => setConversionModalOpen(true)}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Add paid user
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setPayoutAmount(
                    selectedItem.pendingPayoutInr > 0
                      ? String(selectedItem.pendingPayoutInr)
                      : ""
                  );
                  setPayoutModalOpen(true);
                }}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs"
              >
                <Wallet className="w-3.5 h-3.5 mr-1.5" />
                Add payout
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setAmbassadorToDelete(selectedItem.ambassador)}
                className="text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-500/10 h-8 w-8"
                title="Delete Ambassador"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <AdminStat label="Link clicks" value={selectedItem.clicks.toLocaleString("en-IN")} icon={MousePointerClick} tone="blue" />
            <AdminStat label="Sign-ups" value={selectedItem.signups.toLocaleString("en-IN")} icon={Users} tone="purple" />
            <AdminStat label="Paid users" value={selectedItem.paidCount} note={`${selectedItem.conversionRate}% of sign-ups`} icon={UserCheck} tone="green" />
            <AdminStat label="Revenue" value={formatINR(selectedItem.totalRevenueInr)} icon={IndianRupee} tone="amber" />
            <AdminStat label="Earned" value={formatINR(selectedItem.totalCommissionInr)} icon={Award} tone="green" />
            <AdminStat label="Left to pay" value={formatINR(selectedItem.pendingPayoutInr)} icon={Wallet} tone="rose" />
          </div>

          {/* Referred Users Table */}
          <Card className="bg-card border-border text-foreground overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Referred students ({selectedItem.referrals.length})
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Students who joined with <span className="font-mono text-primary">?ref={selectedItem.ambassador.referral_code}</span>
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">Student</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Plan</TableHead>
                    <TableHead className="text-right text-muted-foreground">Paid Amount</TableHead>
                    <TableHead className="text-right text-muted-foreground">Commission</TableHead>
                    <TableHead className="text-center text-muted-foreground">Payout Status</TableHead>
                    <TableHead className="text-right text-muted-foreground">Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedItem.referrals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground text-sm">
                        No students have joined through this ambassador yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    selectedItem.referrals.map((ref) => (
                      <TableRow key={ref.id} className="border-border hover:bg-muted">
                        <TableCell>
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {ref.referred_name || "Student"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {ref.referred_email || ref.referred_email_masked || "—"}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          {ref.status === "paid" ? (
                            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px]">
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                              Paid User
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px]">
                              Free Signup
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-foreground/80">
                          {ref.status === "paid"
                            ? `${(ref.plan_name || "pro").replace("voke_", "Voke ").toUpperCase()} (${ref.billing_cycle || "monthly"})`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right text-sm font-medium text-foreground tabular-nums">
                          {ref.status === "paid" ? formatINR(ref.payment_amount_inr) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {ref.status === "paid" ? formatINR(ref.commission_amount_inr) : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          {ref.status !== "paid" ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : ref.payout_status === "paid" ? (
                            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px]">
                              Paid Out
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px]">
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">
                          {formatDateShort(ref.paid_at || ref.created_at)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Campus Event & Drive Proofs */}
          <Card className="bg-card border-border text-foreground overflow-hidden">
            <CardHeader>
              <CardTitle className="text-base font-bold text-foreground">
                Events and drives ({selectedItem.eventProofs.length})
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Google Drive links containing photos &amp; videos from drives and workshops hosted by {selectedItem.ambassador.name}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {selectedItem.eventProofs.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  No events added yet.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="text-muted-foreground">Event / Drive</TableHead>
                      <TableHead className="text-muted-foreground">Date &amp; Reach</TableHead>
                      <TableHead className="text-center text-muted-foreground">Drive Media</TableHead>
                      <TableHead className="text-center text-muted-foreground">Status</TableHead>
                      <TableHead className="text-right text-muted-foreground">Review</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedItem.eventProofs.map((proof) => (
                      <TableRow key={proof.id} className="border-border hover:bg-muted">
                        <TableCell>
                          <div>
                            <p className="text-sm font-medium text-foreground">{proof.title}</p>
                            <p className="text-[11px] text-primary uppercase tracking-wide">
                              {proof.event_type.replace(/_/g, " ")}
                            </p>
                            {proof.notes && (
                              <p className="text-xs text-muted-foreground mt-1 max-w-md">{proof.notes}</p>
                            )}
                            {proof.admin_note && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                                Note: {proof.admin_note}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-foreground/80">
                          <div>{formatDateShort(proof.event_date)}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {proof.attendees_count > 0 ? `~${proof.attendees_count} students` : "—"}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <a
                            href={proof.drive_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/30 text-primary hover:bg-primary/10 text-xs font-medium"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Drive
                          </a>
                        </TableCell>
                        <TableCell className="text-center">
                          {proof.status === "verified" ? (
                            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px]">
                              Verified
                            </Badge>
                          ) : proof.status === "needs_info" ? (
                            <Badge className="bg-rose-500/20 text-red-700 dark:text-red-400 border border-rose-500/30 text-[10px]">
                              Needs Info
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px]">
                              Pending Review
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={reviewingProofId === proof.id}
                              onClick={() => {
                                setReviewNoteInput(proof.admin_note || "");
                                setReviewProofModal({ proof, action: "verified" });
                              }}
                              className="h-7 px-2.5 text-[11px] border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                            >
                              Verify
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={reviewingProofId === proof.id}
                              onClick={() => {
                                setReviewNoteInput(proof.admin_note || "");
                                setReviewProofModal({ proof, action: "needs_info" });
                              }}
                              className="h-7 px-2.5 text-[11px] border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400"
                            >
                              Flag
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* College Deal Introductions Table */}
          <Card className="bg-card border-border text-foreground overflow-hidden">
            <CardHeader>
              <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                College Deal Introductions ({selectedItem.collegeDeals.length})
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                College head / TPO / Dean introductions submitted by {selectedItem.ambassador.name}. Marking a deal cracked credits the deal commission to their balance.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {selectedItem.collegeDeals.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  No college head introductions submitted by this ambassador yet.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="text-muted-foreground">College &amp; Contact</TableHead>
                      <TableHead className="text-muted-foreground">Submitted</TableHead>
                      <TableHead className="text-center text-muted-foreground">Status</TableHead>
                      <TableHead className="text-right text-muted-foreground">Deal Value</TableHead>
                      <TableHead className="text-right text-muted-foreground">Commission</TableHead>
                      <TableHead className="text-right text-muted-foreground">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedItem.collegeDeals.map((deal) => (
                      <TableRow key={deal.id} className="border-border hover:bg-muted">
                        <TableCell>
                          <div>
                            <p className="text-sm font-medium text-foreground">{deal.college_name}</p>
                            <p className="text-xs text-primary mt-0.5">
                              {deal.contact_name} · {deal.contact_role}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {[deal.contact_email, deal.contact_phone].filter(Boolean).join(" · ") || "—"}
                            </p>
                            {deal.notes && (
                              <p className="text-xs text-muted-foreground mt-1 max-w-md">{deal.notes}</p>
                            )}
                            {deal.admin_note && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                                Admin note: {deal.admin_note}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-foreground/80">
                          {formatDateShort(deal.created_at)}
                        </TableCell>
                        <TableCell className="text-center">
                          {deal.status === "deal_cracked" ? (
                            <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px]">
                              Deal Cracked
                            </Badge>
                          ) : deal.status === "in_discussion" ? (
                            <Badge className="bg-primary/10 text-primary border border-primary/30 text-[10px]">
                              In Discussion
                            </Badge>
                          ) : deal.status === "not_proceeding" ? (
                            <Badge className="bg-muted text-muted-foreground border border-border text-[10px]">
                              Not Proceeding
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px]">
                              Submitted
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs text-foreground/80 tabular-nums">
                          {deal.deal_value_inr > 0 ? formatINR(deal.deal_value_inr) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {deal.commission_amount_inr > 0 ? formatINR(deal.commission_amount_inr) : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditDealModal(deal)}
                            className="h-7 px-2.5 text-[11px] border-border bg-muted/50 hover:bg-muted text-foreground"
                          >
                            Update Deal
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Payout History Table */}
          <Card className="bg-card border-border text-foreground overflow-hidden">
            <CardHeader>
              <CardTitle className="text-base font-bold text-foreground">
                Commission Payout History ({selectedItem.payouts.length})
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Total paid out: {formatINR(selectedItem.totalPaidOutInr)}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">Date</TableHead>
                    <TableHead className="text-muted-foreground">Method</TableHead>
                    <TableHead className="text-muted-foreground">Reference / UTR</TableHead>
                    <TableHead className="text-muted-foreground">Notes</TableHead>
                    <TableHead className="text-right text-muted-foreground">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedItem.payouts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-muted-foreground text-sm">
                        No payouts logged yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    selectedItem.payouts.map((p) => (
                      <TableRow key={p.id} className="border-border hover:bg-muted">
                        <TableCell className="text-xs text-foreground/80">{formatDateShort(p.paid_at)}</TableCell>
                        <TableCell className="text-xs text-foreground/80">{p.payment_method}</TableCell>
                        <TableCell className="text-xs font-mono text-primary">{p.reference_id || "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{p.notes || "—"}</TableCell>
                        <TableCell className="text-right text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatINR(p.amount_inr)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* ================= VIEW 1: ALL CAMPUS AMBASSADORS ================= */
        <>
          {/* Top Banner with Separate Ambassador Portal Link */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-sm text-muted-foreground max-w-xl">
                Students who promote Voke at their college. They can follow their own numbers in the ambassador portal.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCopy(portalLoginUrl, "Ambassador Portal URL")}
                className="text-xs"
              >
                {copiedKey === portalLoginUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <LinkIcon className="w-3.5 h-3.5 mr-1.5" />
                    Copy portal link
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open("/ambassador/auth", "_blank")}
                className="border-border bg-muted/50 hover:bg-muted text-foreground text-xs"
              >
                <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                Open portal
              </Button>
              <Button
                size="sm"
                onClick={openCreateModal}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold  "
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Add ambassador
              </Button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <AdminStat label="Ambassadors" value={summary.totalAmbassadors} note={`${summary.activeCount} active`} icon={Award} tone="green" />
            <AdminStat label="Link clicks" value={summary.totalClicks.toLocaleString()} note="Unique visits" icon={MousePointerClick} tone="blue" />
            <AdminStat label="Sign-ups" value={summary.totalSignups.toLocaleString()} note="Referred students" icon={Users} tone="purple" />
            <AdminStat
              label="Paid users"
              value={summary.totalPaidUsers.toLocaleString()}
              note={`${summary.totalSignups > 0 ? ((summary.totalPaidUsers / summary.totalSignups) * 100).toFixed(1) : 0}% of sign-ups`}
              icon={UserCheck}
              tone="green"
            />
            <AdminStat label="Revenue" value={formatINR(summary.totalRevenue)} note="From paid referrals" icon={IndianRupee} tone="amber" />
            <AdminStat label="Pending payouts" value={formatINR(summary.totalPending)} note={`${formatINR(summary.totalCommission)} earned in total`} icon={Wallet} tone="rose" />
          </div>

          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as "all" | "active" | "paused")}
              >
                <SelectTrigger className="w-36 bg-card border-border text-xs h-9 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border text-foreground">
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active Only</SelectItem>
                  <SelectItem value="paused">Paused Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  loadData();
                  onRefresh?.();
                }}
                disabled={loadingData || isLoading}
                className="border-border bg-muted/50 hover:bg-muted text-foreground/80 text-xs h-9"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingData || isLoading ? "animate-spin" : ""}`} />
                Sync
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={filteredList.length === 0}
                className="border-border bg-muted/50 hover:bg-muted text-foreground/80 text-xs h-9"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export CSV
              </Button>
            </div>
          </div>

          {/* Ambassadors Table */}
          <Card className="bg-card border-border text-foreground overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="pl-6">Ambassador</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead className="text-right">Clicks</TableHead>
                      <TableHead className="text-right">Sign-ups</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Events</TableHead>
                      <TableHead className="text-right">Colleges</TableHead>
                      <TableHead className="text-right">Earned</TableHead>
                      <TableHead className="pr-6"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingData ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-10 text-muted-foreground text-sm">
                          Loading campus ambassadors...
                        </TableCell>
                      </TableRow>
                    ) : filteredList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12">
                          <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
                              <GraduationCap className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm font-semibold text-foreground">
                                No Campus Ambassadors Added Yet
                              </p>
                              <p className="text-xs text-muted-foreground max-w-sm">
                                Add your college ambassadors to generate referral links, set commissions, and give them access to their standalone portal.
                              </p>
                            </div>
                            <Button
                              size="sm"
                              onClick={openCreateModal}
                              className="bg-primary hover:bg-primary text-primary-foreground text-xs mt-1"
                            >
                              <Plus className="w-3.5 h-3.5 mr-1.5" />
                              Add First Campus Ambassador
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredList.map((item) => {
                        const a = item.ambassador;
                        const refLink = buildAmbassadorReferralLink(a.referral_code);
                        return (
                          <TableRow
                            key={a.id}
                            className="border-border hover:bg-muted cursor-pointer transition-colors"
                            onClick={() => setSelectedId(a.id)}
                          >
                            <TableCell className="pl-6">
                              <div className="flex items-center gap-3">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-voke-100 text-sm font-semibold uppercase text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                  {a.name[0]}
                                </span>
                                <div>
                                  <button type="button" onClick={() => setSelectedId(a.id)} className="text-left text-sm font-semibold hover:underline">{a.name}</button>
                                  <p className="text-xs text-muted-foreground">
                                    {a.college_name}
                                    {a.status !== "active" && <span className="ml-1.5 font-semibold text-amber-700 dark:text-amber-400">Paused</span>}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <p className="text-sm font-medium">{a.referral_code}</p>
                              <p className="text-xs text-muted-foreground">
                                {a.commission_type === "flat" ? `₹${a.commission_value} per paid user` : `Earns ${a.commission_value}%`}
                              </p>
                            </TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{item.clicks.toLocaleString("en-IN")}</TableCell>
                            <TableCell className="text-right text-sm font-semibold tabular-nums">{item.signups.toLocaleString("en-IN")}</TableCell>
                            <TableCell className="text-right text-sm font-semibold tabular-nums">{item.paidCount.toLocaleString("en-IN")}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums">
                              {item.eventProofs.length}
                              {item.eventProofs.some((p) => p.status === "pending") && <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">To review</span>}
                            </TableCell>
                            <TableCell className="text-right text-sm tabular-nums">
                              {item.collegeDeals.length}
                              {item.collegeDeals.some((d) => d.status === "deal_cracked")
                                ? <span className="block text-xs font-medium text-emerald-700 dark:text-emerald-400">Signed</span>
                                : item.collegeDeals.some((d) => d.status === "submitted") && <span className="block whitespace-nowrap text-xs font-medium text-blue-700 dark:text-blue-400">New lead</span>}
                            </TableCell>
                            <TableCell className="text-right text-sm font-semibold tabular-nums">
                              {formatINR(item.totalCommissionInr)}
                              {item.pendingPayoutInr > 0 && (
                                <span className="block whitespace-nowrap text-xs font-medium text-red-700 dark:text-red-400">
                                  {formatINR(item.pendingPayoutInr)} {item.openPayoutRequest ? "requested" : "to pay"}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                              <Button variant="outline" size="sm" className="whitespace-nowrap bg-card" onClick={() => handleCopy(refLink, `Link for ${a.name}`)}>
                                {copiedKey === refLink ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                                {copiedKey === refLink ? "Copied" : "Copy link"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* ================= MODAL: ADD / EDIT CAMPUS AMBASSADOR ================= */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg bg-card border border-border text-foreground rounded-xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSaveAmbassador} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-foreground">
                {editingAmbassador ? "Edit Campus Ambassador" : "Onboard Campus Ambassador"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Create credentials and referral tracking for a college ambassador. They can sign in at{" "}
                <span className="font-mono text-primary">/ambassador/auth</span>.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Full Name *</Label>
                <Input
                  placeholder="e.g. Arjun Mehta"
                  value={formName}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormName(v);
                    if (!formCodeManuallyEdited && !editingAmbassador) {
                      setFormCode(suggestReferralCode(v, formCollege));
                    }
                    if (!formCouponManuallyEdited && !editingAmbassador) {
                      setFormCouponCode(suggestCouponCode(v, Number(formCouponDiscount) || 15));
                    }
                  }}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">College / Campus *</Label>
                <Input
                  placeholder="e.g. IIT Delhi / DTU"
                  value={formCollege}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormCollege(v);
                    if (!formCodeManuallyEdited && !editingAmbassador) {
                      setFormCode(suggestReferralCode(formName, v));
                    }
                  }}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Ambassador Email *</Label>
                <Input
                  type="email"
                  placeholder="arjun@iitd.ac.in"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Phone / WhatsApp</Label>
                <Input
                  placeholder="+91 98XXXXXXXX"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Referral Code *</Label>
                <Input
                  placeholder="arjun_iitd"
                  value={formCode}
                  onChange={(e) => {
                    setFormCodeManuallyEdited(true);
                    setFormCode(sanitizeReferralCode(e.target.value));
                  }}
                  required
                  className="bg-muted/50 border-border text-xs font-mono h-9 rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">
                  {editingAmbassador ? "New Portal Password (optional)" : "Portal Password *"}
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder={editingAmbassador ? "Leave blank to keep current" : "Min 4 characters"}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    required={!editingAmbassador}
                    className="bg-muted/50 border-border text-xs h-9 pr-9 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Commission Type</Label>
                <Select
                  value={formCommissionType}
                  onValueChange={(v) => setFormCommissionType(v as "percentage" | "flat")}
                >
                  <SelectTrigger className="bg-muted/50 border-border text-xs h-9 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="percentage">% of Paid Plan</SelectItem>
                    <SelectItem value="flat">Flat ₹ / Paid User</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">
                  {formCommissionType === "flat" ? "Amount (₹)" : "Rate (%)"}
                </Label>
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={formCommissionValue}
                  onChange={(e) => setFormCommissionValue(e.target.value)}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Status</Label>
                <Select
                  value={formStatus}
                  onValueChange={(v) => setFormStatus(v as "active" | "paused")}
                >
                  <SelectTrigger className="bg-muted/50 border-border text-xs h-9 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Student Coupon Code</Label>
                <Input
                  placeholder="ARJUN15"
                  value={formCouponCode}
                  onChange={(e) => {
                    setFormCouponManuallyEdited(true);
                    setFormCouponCode(sanitizeCouponCode(e.target.value));
                  }}
                  className="bg-muted/50 border-border text-xs font-mono uppercase h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Student Discount (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={formCouponDiscount}
                  onChange={(e) => setFormCouponDiscount(e.target.value)}
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">UPI ID (Optional — ambassador can also set this)</Label>
              <Input
                placeholder="arjun@okicici"
                value={formUpiId}
                onChange={(e) => setFormUpiId(e.target.value)}
                className="bg-muted/50 border-border text-xs h-9 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Internal Notes</Label>
              <Textarea
                placeholder="e.g. Semester outreach lead for CSE 3rd year batch"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="bg-muted/50 border-border text-xs rounded-lg resize-none h-16"
              />
            </div>

            <div className="bg-muted/50 border border-primary/30 rounded-lg p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Ambassador Referral Link Preview
                </span>
              </div>
              <p className="text-xs font-mono text-foreground break-all select-all">
                {liveModalReferralLink}
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                className="border-border bg-muted/50 text-foreground/80 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingForm}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold"
              >
                {submittingForm
                  ? "Saving..."
                  : editingAmbassador
                  ? "Save Changes"
                  : "Create Ambassador"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= MODAL: RECORD PAID CONVERSION ================= */}
      <Dialog open={conversionModalOpen} onOpenChange={setConversionModalOpen}>
        <DialogContent className="max-w-md bg-card border border-border text-foreground rounded-xl">
          <form onSubmit={handleRecordManualConversion} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-foreground">
                Record Paid User Conversion
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Credit {selectedItem?.ambassador.name} for a referred student who upgraded to a paid plan.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Student Email *</Label>
              <Input
                type="email"
                placeholder="student@college.edu"
                value={convEmail}
                onChange={(e) => setConvEmail(e.target.value)}
                required
                className="bg-muted/50 border-border text-xs h-9 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Student Name</Label>
              <Input
                placeholder="Optional (auto-matched if registered)"
                value={convName}
                onChange={(e) => setConvName(e.target.value)}
                className="bg-muted/50 border-border text-xs h-9 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Plan Purchased</Label>
              <Select value={convPreset} onValueChange={setConvPreset}>
                <SelectTrigger className="bg-muted/50 border-border text-xs h-9 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border text-foreground">
                  {Object.entries(PLAN_PRESETS).map(([key, item]) => (
                    <SelectItem key={key} value={key}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {convPreset === "custom" && (
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Amount Paid (₹)</Label>
                <Input
                  type="number"
                  min={1}
                  value={convCustomAmount}
                  onChange={(e) => setConvCustomAmount(e.target.value)}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Razorpay / Payment ID (Optional)</Label>
              <Input
                placeholder="pay_..."
                value={convPaymentId}
                onChange={(e) => setConvPaymentId(e.target.value)}
                className="bg-muted/50 border-border text-xs font-mono h-9 rounded-lg"
              />
            </div>

            {selectedItem && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-center justify-between text-xs">
                <span className="text-foreground/80">Calculated Commission:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                  {formatINR(
                    computeAmbassadorCommission(
                      selectedItem.ambassador,
                      convPreset === "custom"
                        ? Number(convCustomAmount) || 0
                        : PLAN_PRESETS[convPreset]?.amountInr || 0
                    )
                  )}
                </span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConversionModalOpen(false)}
                className="border-border bg-muted/50 text-foreground/80 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingConversion}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold"
              >
                {savingConversion ? "Saving..." : "Credit Conversion"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= MODAL: RECORD PAYOUT ================= */}
      <Dialog open={payoutModalOpen} onOpenChange={setPayoutModalOpen}>
        <DialogContent className="max-w-md bg-card border border-border text-foreground rounded-xl">
          <form onSubmit={handleRecordPayout} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-foreground">
                Log Commission Payout
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Record a commission payment to {selectedItem?.ambassador.name}.
                {selectedItem?.ambassador.upi_id
                  ? ` UPI: ${selectedItem.ambassador.upi_id}`
                  : " (No UPI ID added by ambassador yet)"}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Amount Paid (₹) *</Label>
                <Input
                  type="number"
                  min={1}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  required
                  className="bg-muted/50 border-border text-xs h-9 rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Method</Label>
                <Select value={payoutMethod} onValueChange={setPayoutMethod}>
                  <SelectTrigger className="bg-muted/50 border-border text-xs h-9 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">UTR / Transaction Reference</Label>
              <Input
                placeholder="e.g. 432198765432"
                value={payoutRefId}
                onChange={(e) => setPayoutRefId(e.target.value)}
                className="bg-muted/50 border-border text-xs font-mono h-9 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Notes (Optional)</Label>
              <Input
                placeholder="December batch settlement"
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                className="bg-muted/50 border-border text-xs h-9 rounded-lg"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPayoutModalOpen(false)}
                className="border-border bg-muted/50 text-foreground/80 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingPayout}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold"
              >
                {savingPayout ? "Recording..." : "Mark Paid"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      <Dialog
        open={Boolean(ambassadorToDelete)}
        onOpenChange={(open) => !open && setAmbassadorToDelete(null)}
      >
        <DialogContent className="max-w-sm bg-card border border-border text-foreground rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">
              Remove Campus Ambassador?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Are you sure you want to remove{" "}
              <span className="text-foreground font-semibold">{ambassadorToDelete?.name}</span> (
              <span className="font-mono">{ambassadorToDelete?.referral_code}</span>)? Their portal login will stop working.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAmbassadorToDelete(null)}
              className="border-border bg-muted/50 text-foreground/80 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAmbassador}
              disabled={deleting}
              className="text-xs"
            >
              {deleting ? "Removing..." : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================= MODAL: REVIEW EVENT PROOF ================= */}
      <Dialog
        open={Boolean(reviewProofModal)}
        onOpenChange={(open) => !open && setReviewProofModal(null)}
      >
        <DialogContent className="max-w-md bg-card border border-border text-foreground rounded-xl">
          <form onSubmit={handleConfirmReviewProof} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-foreground">
                {reviewProofModal?.action === "verified"
                  ? "Verify Event Proof"
                  : "Flag Event Proof (Needs Info)"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {reviewProofModal?.proof.title}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">
                Review Note for Ambassador (Optional)
              </Label>
              <Textarea
                placeholder={
                  reviewProofModal?.action === "verified"
                    ? "Great drive! Photos & video verified."
                    : "e.g. Please set Drive folder permission to 'Anyone with link can view'."
                }
                value={reviewNoteInput}
                onChange={(e) => setReviewNoteInput(e.target.value)}
                className="bg-muted/50 border-border text-xs rounded-lg resize-none h-20"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewProofModal(null)}
                className="border-border bg-muted/50 text-foreground/80 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={Boolean(reviewingProofId)}
                className={
                  reviewProofModal?.action === "verified"
                    ? "bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold"
                    : "bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                }
              >
                {reviewingProofId
                  ? "Saving..."
                  : reviewProofModal?.action === "verified"
                  ? "Mark Verified"
                  : "Request Info"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Update College Deal Modal */}
      <Dialog open={Boolean(dealModal)} onOpenChange={(open) => !open && setDealModal(null)}>
        <DialogContent className="max-w-md bg-card border border-border text-foreground rounded-xl">
          <form onSubmit={handleSaveCollegeDeal} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-foreground">
                Update College Deal Status
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {dealModal?.college_name} · Contact: {dealModal?.contact_name} ({dealModal?.contact_role})
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Deal Stage</Label>
              <Select
                value={dealStatusInput}
                onValueChange={(v) => setDealStatusInput(v as AmbassadorCollegeDeal["status"])}
              >
                <SelectTrigger className="bg-muted/50 border-border text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border text-foreground">
                  <SelectItem value="submitted">Submitted (New Lead)</SelectItem>
                  <SelectItem value="in_discussion">In Discussion / Demo Scheduled</SelectItem>
                  <SelectItem value="deal_cracked">Deal Cracked (Credits Commission)</SelectItem>
                  <SelectItem value="not_proceeding">Not Proceeding</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">College Deal Value (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="e.g. 50000"
                  value={dealValueInput}
                  onChange={(e) => setDealValueInput(e.target.value)}
                  className="bg-muted/50 border-border text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-foreground/80">Ambassador Commission (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="e.g. 5000"
                  value={dealCommissionInput}
                  onChange={(e) => setDealCommissionInput(e.target.value)}
                  className="bg-muted/50 border-border text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-foreground/80">Update Note for Ambassador (Optional)</Label>
              <Textarea
                placeholder="e.g. Demo completed with placement cell, MOU signed for 500 seats."
                value={dealAdminNoteInput}
                onChange={(e) => setDealAdminNoteInput(e.target.value)}
                className="bg-muted/50 border-border text-xs rounded-lg resize-none h-20"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDealModal(null)}
                className="border-border bg-muted/50 text-foreground/80 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingDeal}
                className="bg-primary hover:bg-primary text-primary-foreground text-xs font-semibold"
              >
                {savingDeal ? "Saving..." : "Save Deal Update"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CampusAmbassadorsTab;
