import React, { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Megaphone,
  Users,
  TrendingUp,
  MousePointerClick,
  Copy,
  Check,
  ExternalLink,
  Download,
  Search,
  Sparkles,
  Share2,
  Award,
  ArrowUpRight,
  RefreshCw,
  Plus,
  Trash2,
  UserPlus,
  Clock,
  CheckCircle2,
  ArrowLeft,
  Activity,
  Globe,
  Link as LinkIcon,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import { buildUTMLink } from "@/utils/utm";

export interface InfluencerCampaignsTabProps {
  activities: any[];
  users: any[];
  isLoading?: boolean;
  onRefresh?: () => void;
}

export interface SavedInfluencer {
  id: string;
  name: string;
  source: string;
  platform: string;
  campaign: string;
  targetPage: string;
  notes?: string;
  createdAt: string;
}

interface InfluencerUser {
  id: string;
  email: string;
  name: string;
  signedUpAt: string;
  location?: string;
  interviewsCompleted: number;
  totalPageViews: number;
}

interface InfluencerData {
  source: string;
  displayName: string;
  campaigns: string[];
  mediums: string[];
  targetPage: string;
  notes?: string;
  isSaved: boolean;
  savedId?: string;
  totalVisits: number;
  totalPageViews: number;
  totalSignups: number;
  conversionRate: number;
  interviewsCompleted: number;
  lastActive: string | null;
  firstSeen: string | null;
  users: InfluencerUser[];
  rawActivities: any[];
}

const SAVED_INFLUENCERS_KEY = "voke_saved_influencers";

export const InfluencerCampaignsTab: React.FC<InfluencerCampaignsTabProps> = ({
  activities = [],
  users = [],
  isLoading = false,
  onRefresh,
}) => {
  // Saved Influencers state (persisted in localStorage)
  const [savedInfluencers, setSavedInfluencers] = useState<SavedInfluencer[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_INFLUENCERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Save to localStorage whenever list changes
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_INFLUENCERS_KEY, JSON.stringify(savedInfluencers));
    } catch (e) {
      console.warn("Failed to save influencers to storage:", e);
    }
  }, [savedInfluencers]);

  // Selected influencer handle (if set, switches to dedicated influencer detail view)
  const [selectedSource, setSelectedSource] = useState<string | null>(null);

  // Filters & Search
  const [timeRange, setTimeRange] = useState<"24h" | "7d" | "30d" | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Add Influencer Modal State (with live link generation)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newInfName, setNewInfName] = useState("");
  const [newInfSource, setNewInfSource] = useState("");
  const [newInfPlatform, setNewInfPlatform] = useState("instagram_reel");
  const [newInfCampaign, setNewInfCampaign] = useState("creator_promo");
  const [newInfTarget, setNewInfTarget] = useState("/");
  const [newInfCustomTarget, setNewInfCustomTarget] = useState("");
  const [newInfNotes, setNewInfNotes] = useState("");
  const [modalCopied, setModalCopied] = useState(false);

  // Helper to sanitize tracking handle
  const sanitizeHandle = (val: string) => {
    return val.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  };

  // Live generated link in Add Influencer modal
  const liveModalLink = useMemo(() => {
    const target = newInfTarget === "custom" ? newInfCustomTarget || "/" : newInfTarget;
    const source = newInfSource ? sanitizeHandle(newInfSource) : "creator_name";
    return buildUTMLink(target, {
      source,
      medium: newInfPlatform || "instagram_reel",
      campaign: newInfCampaign || "creator_promo",
    });
  }, [newInfTarget, newInfCustomTarget, newInfSource, newInfPlatform, newInfCampaign]);

  // Short link alternative in Add modal
  const liveModalShortLink = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.tryvoke.in";
    const source = newInfSource ? sanitizeHandle(newInfSource) : "creator_name";
    return `${origin}/?ref=${source}`;
  }, [newInfSource]);

  // 1. Filter activities by time range
  const filteredActivities = useMemo(() => {
    if (timeRange === "all") return activities;
    const now = Date.now();
    const windowMs =
      timeRange === "24h"
        ? 24 * 60 * 60 * 1000
        : timeRange === "7d"
        ? 7 * 24 * 60 * 60 * 1000
        : 30 * 24 * 60 * 60 * 1000;

    return activities.filter((a) => {
      if (!a.created_at) return false;
      return now - new Date(a.created_at).getTime() <= windowMs;
    });
  }, [activities, timeRange]);

  // 2. Extract & Aggregate Influencer metrics (combining saved influencers + live traffic)
  const { influencerMap, campaignSummary, dailyTrendData, mediumShareData } = useMemo(() => {
    const map: Record<string, InfluencerData> = {};
    const sessionsBySource: Record<string, Set<string>> = {};
    const signupsBySource: Record<string, Set<string>> = {};
    const interviewsBySource: Record<string, Set<string>> = {};
    const userMapBySource: Record<string, Map<string, InfluencerUser>> = {};
    const rawActivitiesBySource: Record<string, any[]> = {};

    // First: Initialize map with all pre-saved influencers
    savedInfluencers.forEach((saved) => {
      const src = saved.source.toLowerCase();
      map[src] = {
        source: src,
        displayName: saved.name || src,
        campaigns: [saved.campaign],
        mediums: [saved.platform],
        targetPage: saved.targetPage || "/",
        notes: saved.notes,
        isSaved: true,
        savedId: saved.id,
        totalVisits: 0,
        totalPageViews: 0,
        totalSignups: 0,
        conversionRate: 0,
        interviewsCompleted: 0,
        lastActive: null,
        firstSeen: null,
        users: [],
        rawActivities: [],
      };
      sessionsBySource[src] = new Set();
      signupsBySource[src] = new Set();
      interviewsBySource[src] = new Set();
      userMapBySource[src] = new Map();
      rawActivitiesBySource[src] = [];
    });

    // Helper map of profiles by email and id
    const profileByEmail = new Map<string, any>();
    const profileById = new Map<string, any>();
    users.forEach((u) => {
      if (u.email) profileByEmail.set(u.email.toLowerCase(), u);
      if (u.id) profileById.set(u.id, u);
    });

    // Process activities from database
    filteredActivities.forEach((act) => {
      const details = act.action_details || {};
      const rawSource = (
        details.utm_source ||
        details.influencer ||
        details.creator ||
        details.ref ||
        ""
      ).trim().toLowerCase();

      if (!rawSource) return; // Not an influencer / UTM activity

      const source = sanitizeHandle(rawSource);
      const medium = (details.utm_medium || "influencer").trim().toLowerCase();
      const campaign = (details.utm_campaign || `${source}_campaign`).trim().toLowerCase();
      const sessionId = act.session_id || "unknown";
      const userIdentifier = act.user_email || act.user_id || null;

      if (!map[source]) {
        // Auto-detected creator from traffic who wasn't pre-saved
        map[source] = {
          source,
          displayName: source,
          campaigns: [],
          mediums: [],
          targetPage: act.page_path || "/",
          isSaved: false,
          totalVisits: 0,
          totalPageViews: 0,
          totalSignups: 0,
          conversionRate: 0,
          interviewsCompleted: 0,
          lastActive: act.created_at,
          firstSeen: act.created_at,
          users: [],
          rawActivities: [],
        };
        sessionsBySource[source] = new Set();
        signupsBySource[source] = new Set();
        interviewsBySource[source] = new Set();
        userMapBySource[source] = new Map();
        rawActivitiesBySource[source] = [];
      }

      const inf = map[source];
      if (!inf.campaigns.includes(campaign)) inf.campaigns.push(campaign);
      if (!inf.mediums.includes(medium)) inf.mediums.push(medium);

      sessionsBySource[source].add(sessionId);
      rawActivitiesBySource[source].push(act);

      if (act.event_type === "page_view") {
        inf.totalPageViews += 1;
      }

      // Track sign-up
      if (
        act.event_type === "user_signup" ||
        (userIdentifier && act.event_type === "auth_login")
      ) {
        if (userIdentifier) {
          signupsBySource[source].add(userIdentifier);
        }
      }

      // Track interview actions
      if (
        act.event_type?.includes("interview") ||
        act.page_path?.includes("/interview") ||
        act.event_type === "interview_start" ||
        act.event_type === "interview_complete"
      ) {
        if (userIdentifier) {
          interviewsBySource[source].add(userIdentifier);
        }
      }

      // Maintain user drill-down info
      if (userIdentifier) {
        const emailLower = act.user_email ? act.user_email.toLowerCase() : "";
        const profile =
          (emailLower && profileByEmail.get(emailLower)) ||
          (act.user_id && profileById.get(act.user_id)) ||
          {};

        const existingUser = userMapBySource[source].get(userIdentifier) || {
          id: act.user_id || profile.id || userIdentifier,
          email: act.user_email || profile.email || "Unknown",
          name: profile.full_name || details.full_name || details.name || "Student",
          signedUpAt: profile.created_at || act.created_at,
          location:
            details.ip_city && details.ip_country
              ? `${details.ip_city}, ${details.ip_country}`
              : profile.location || "Online",
          interviewsCompleted: 0,
          totalPageViews: 0,
        };

        if (act.event_type === "page_view") {
          existingUser.totalPageViews += 1;
        }
        if (
          act.event_type === "interview_complete" ||
          act.event_type === "interview_start"
        ) {
          existingUser.interviewsCompleted += 1;
        }

        userMapBySource[source].set(userIdentifier, existingUser);
      }

      // Timestamps
      if (!inf.lastActive || new Date(act.created_at) > new Date(inf.lastActive)) {
        inf.lastActive = act.created_at;
      }
      if (!inf.firstSeen || new Date(act.created_at) < new Date(inf.firstSeen)) {
        inf.firstSeen = act.created_at;
      }
    });

    // Finalize totals & conversion rates
    const list: InfluencerData[] = Object.values(map).map((inf) => {
      const visits = sessionsBySource[inf.source]?.size || 0;
      const signups = signupsBySource[inf.source]?.size || 0;
      const interviews = interviewsBySource[inf.source]?.size || 0;
      const userList = Array.from(userMapBySource[inf.source]?.values() || []);
      const rawList = rawActivitiesBySource[inf.source] || [];

      return {
        ...inf,
        totalVisits: visits,
        totalSignups: signups,
        conversionRate: visits > 0 ? Number(((signups / visits) * 100).toFixed(1)) : 0,
        interviewsCompleted: interviews,
        users: userList,
        rawActivities: rawList,
      };
    });

    // Sort: highest visits first, then saved items
    list.sort((a, b) => b.totalVisits - a.totalVisits || (b.isSaved ? 1 : 0) - (a.isSaved ? 1 : 0));

    // Summary Scorecard Totals
    const totalVisits = list.reduce((acc, curr) => acc + curr.totalVisits, 0);
    const totalSignups = list.reduce((acc, curr) => acc + curr.totalSignups, 0);
    const totalInterviews = list.reduce((acc, curr) => acc + curr.interviewsCompleted, 0);
    const avgConversionRate =
      totalVisits > 0 ? Number(((totalSignups / totalVisits) * 100).toFixed(1)) : 0;

    // Daily Trend Chart (Last 14 days)
    const trendDays: Record<string, { date: string; visits: Set<string>; signups: Set<string> }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split("T")[0];
      const dateLabel = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
      trendDays[iso] = { date: dateLabel, visits: new Set(), signups: new Set() };
    }

    filteredActivities.forEach((act) => {
      const details = act.action_details || {};
      if (!details.utm_source && !details.influencer && !details.ref) return;
      const iso = new Date(act.created_at).toISOString().split("T")[0];
      if (trendDays[iso]) {
        if (act.session_id) trendDays[iso].visits.add(act.session_id);
        if (act.event_type === "user_signup" && (act.user_email || act.user_id)) {
          trendDays[iso].signups.add(act.user_email || act.user_id);
        }
      }
    });

    const dailyTrend = Object.values(trendDays).map((day) => ({
      date: day.date,
      Visits: day.visits.size,
      Signups: day.signups.size,
    }));

    // Medium distribution
    const mediumCounts: Record<string, number> = {};
    list.forEach((item) => {
      item.mediums.forEach((m) => {
        mediumCounts[m] = (mediumCounts[m] || 0) + item.totalVisits;
      });
    });

    const mediumShare = Object.entries(mediumCounts)
      .map(([medium, count]) => ({ medium, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      influencerMap: list,
      campaignSummary: {
        totalVisits,
        totalSignups,
        totalInterviews,
        avgConversionRate,
        activeInfluencers: list.length,
      },
      dailyTrendData: dailyTrend,
      mediumShareData: mediumShare,
    };
  }, [filteredActivities, users, savedInfluencers]);

  // Current selected influencer object (if any)
  const currentInfluencer = useMemo(() => {
    if (!selectedSource) return null;
    return influencerMap.find((inf) => inf.source.toLowerCase() === selectedSource.toLowerCase()) || null;
  }, [influencerMap, selectedSource]);

  // Daily trend specifically for the selected influencer
  const currentInfluencerDailyTrend = useMemo(() => {
    if (!currentInfluencer) return [];
    const trendDays: Record<string, { date: string; visits: Set<string>; signups: Set<string> }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split("T")[0];
      const dateLabel = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
      trendDays[iso] = { date: dateLabel, visits: new Set(), signups: new Set() };
    }

    currentInfluencer.rawActivities.forEach((act) => {
      const iso = new Date(act.created_at).toISOString().split("T")[0];
      if (trendDays[iso]) {
        if (act.session_id) trendDays[iso].visits.add(act.session_id);
        if (act.event_type === "user_signup" && (act.user_email || act.user_id)) {
          trendDays[iso].signups.add(act.user_email || act.user_id);
        }
      }
    });

    return Object.values(trendDays).map((day) => ({
      date: day.date,
      Visits: day.visits.size,
      Signups: day.signups.size,
    }));
  }, [currentInfluencer]);

  // Filtered leaderboard table based on search input
  const searchedInfluencers = useMemo(() => {
    if (!searchQuery.trim()) return influencerMap;
    const q = searchQuery.toLowerCase();
    return influencerMap.filter(
      (inf) =>
        inf.source.toLowerCase().includes(q) ||
        inf.displayName.toLowerCase().includes(q) ||
        inf.campaigns.some((c) => c.toLowerCase().includes(q)) ||
        inf.mediums.some((m) => m.toLowerCase().includes(q))
    );
  }, [influencerMap, searchQuery]);

  // Filtered users for the selected influencer
  const filteredInfluencerUsers = useMemo(() => {
    if (!currentInfluencer) return [];
    if (!userSearchQuery.trim()) return currentInfluencer.users;
    const q = userSearchQuery.toLowerCase();
    return currentInfluencer.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.location && u.location.toLowerCase().includes(q))
    );
  }, [currentInfluencer, userSearchQuery]);

  // Save new influencer
  const handleSaveInfluencer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInfName.trim() || !newInfSource.trim()) {
      toast.error("Please provide both an Influencer Name and a Tracking Code.");
      return;
    }

    const cleanSource = sanitizeHandle(newInfSource);

    // Check if handle already exists
    if (savedInfluencers.some((s) => s.source.toLowerCase() === cleanSource)) {
      toast.error(`An influencer with handle '${cleanSource}' already exists.`);
      return;
    }

    const target = newInfTarget === "custom" ? newInfCustomTarget || "/" : newInfTarget;
    const newEntry: SavedInfluencer = {
      id: `inf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: newInfName.trim(),
      source: cleanSource,
      platform: newInfPlatform,
      campaign: newInfCampaign.trim() || `${cleanSource}_promo`,
      targetPage: target || "/",
      notes: newInfNotes.trim(),
      createdAt: new Date().toISOString(),
    };

    setSavedInfluencers((prev) => [newEntry, ...prev]);

    // Copy link to clipboard
    const fullLink = buildUTMLink(newEntry.targetPage, {
      source: newEntry.source,
      medium: newEntry.platform,
      campaign: newEntry.campaign,
    });
    navigator.clipboard.writeText(fullLink);

    toast.success(`Influencer "${newEntry.name}" added! UTM link copied to clipboard.`);

    // Reset & Immediately Select the newly created influencer
    setNewInfName("");
    setNewInfSource("");
    setNewInfNotes("");
    setIsAddModalOpen(false);
    setSelectedSource(cleanSource);
  };

  // Delete a saved influencer
  const handleDeleteInfluencer = (source: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm(`Are you sure you want to remove '${source}' from saved influencers?`)) return;

    setSavedInfluencers((prev) => prev.filter((s) => s.source.toLowerCase() !== source.toLowerCase()));
    if (selectedSource?.toLowerCase() === source.toLowerCase()) {
      setSelectedSource(null);
    }
    toast.success(`Influencer removed.`);
  };

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    toast.success(`${label} copied to clipboard!`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleExportCSV = () => {
    if (influencerMap.length === 0) {
      toast.error("No influencer data to export.");
      return;
    }

    const headers = [
      "Creator Name",
      "Tracking Code (utm_source)",
      "Channels (Medium)",
      "Campaigns",
      "Visits (Clicks)",
      "Sign-ups",
      "Conversion Rate (%)",
      "Interview Engagements",
      "Status",
      "Last Active",
    ];

    const rows = influencerMap.map((inf) => [
      `"${inf.displayName}"`,
      `"${inf.source}"`,
      `"${inf.mediums.join(", ")}"`,
      `"${inf.campaigns.join(", ")}"`,
      inf.totalVisits,
      inf.totalSignups,
      `${inf.conversionRate}%`,
      inf.interviewsCompleted,
      inf.totalVisits > 0 ? "Active" : "Awaiting Traffic",
      `"${inf.lastActive ? new Date(inf.lastActive).toLocaleString() : "Never"}"`,
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `voke_influencers_report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported influencer report CSV");
  };

  const getMediumBadgeClass = (medium: string) => {
    const m = medium.toLowerCase();
    if (m.includes("instagram") || m.includes("reel") || m.includes("story")) {
      return "bg-pink-500/10 text-pink-400 border-pink-500/20";
    }
    if (m.includes("youtube") || m.includes("video")) {
      return "bg-red-500/10 text-red-400 border-red-500/20";
    }
    if (m.includes("linkedin")) {
      return "bg-blue-500/10 text-blue-400 border-blue-500/20";
    }
    if (m.includes("twitter") || m.includes("x")) {
      return "bg-zinc-500/10 text-zinc-300 border-zinc-500/20";
    }
    if (m.includes("telegram")) {
      return "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
    }
    return "bg-sky-500/10 text-sky-400 border-sky-500/20";
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* ================= TOP NAVIGATION & HEADER ================= */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-sky-400" />
            <h2 className="text-xl font-bold text-white tracking-tight">Influencer & Campaign Tracking</h2>
            <Badge className="bg-sky-500/20 text-sky-300 border border-sky-500/30 font-medium text-xs">
              Live Attribution
            </Badge>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            Add influencers, generate custom links, and select any creator to view dedicated real-time insights, sign-ups, and user conversions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Creator Selector Dropdown */}
          <div className="w-56">
            <Select
              value={selectedSource || "all"}
              onValueChange={(val) => setSelectedSource(val === "all" ? null : val)}
            >
              <SelectTrigger className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-9">
                <SelectValue placeholder="All Creators (Overview)" />
              </SelectTrigger>
              <SelectContent className="bg-zinc-950 border-white/10 text-white">
                <SelectItem value="all">
                  <span className="font-semibold text-sky-400">📊 All Influencers (Overview)</span>
                </SelectItem>
                {influencerMap.map((inf) => (
                  <SelectItem key={inf.source} value={inf.source}>
                    <span className="font-medium">{inf.displayName}</span>
                    <span className="text-[11px] text-gray-500 ml-1.5 font-mono">(@{inf.source})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Time range selector */}
          <div className="flex items-center bg-black/40 border border-white/10 rounded-xl p-1">
            {[
              { id: "24h", label: "24h" },
              { id: "7d", label: "7 Days" },
              { id: "30d", label: "30 Days" },
              { id: "all", label: "All Time" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTimeRange(t.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  timeRange === t.id
                    ? "bg-sky-600 text-white shadow-md shadow-sky-600/30"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isLoading}
              className="border-white/10 bg-white/5 hover:bg-white/10 text-gray-200 text-xs h-9"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="border-white/10 bg-white/5 hover:bg-white/10 text-gray-200 text-xs h-9"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Export CSV
          </Button>

          {/* + ADD INFLUENCER BUTTON */}
          <Button
            size="sm"
            onClick={() => setIsAddModalOpen(true)}
            className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-lg shadow-sky-600/20 h-9"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Influencer
          </Button>
        </div>
      </div>

      {/* ================= VIEW 1: DEDICATED INFLUENCER INSIGHTS VIEW (WHEN AN INFLUENCER IS SELECTED) ================= */}
      {currentInfluencer ? (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Header Banner for Selected Creator */}
          <div className="bg-gradient-to-r from-sky-950/40 via-purple-950/20 to-black/40 border border-sky-500/20 p-6 rounded-2xl relative overflow-hidden backdrop-blur-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedSource(null)}
                  className="border-white/10 bg-white/5 hover:bg-white/10 text-gray-300 text-xs h-9 rounded-xl shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                  All Creators
                </Button>

                <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 font-bold text-xl shadow-lg shadow-sky-500/20 shrink-0">
                  {currentInfluencer.displayName.charAt(0).toUpperCase()}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-extrabold text-white tracking-tight">
                      {currentInfluencer.displayName}
                    </h3>
                    <Badge variant="outline" className="font-mono text-xs border-sky-500/30 text-sky-300">
                      @{currentInfluencer.source}
                    </Badge>
                    {currentInfluencer.totalVisits > 0 ? (
                      <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Active Traffic
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px]">
                        <Clock className="w-3 h-3 mr-1" />
                        Awaiting Clicks
                      </Badge>
                    )}
                    {currentInfluencer.isSaved && (
                      <Badge variant="outline" className="text-[10px] border-white/10 text-gray-400">
                        Saved Partner
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-gray-400 mt-1">
                    Campaign: <span className="text-gray-200 font-semibold">{currentInfluencer.campaigns.join(", ") || "General"}</span> • Channel:{" "}
                    <span className="text-gray-200 capitalize">{currentInfluencer.mediums.join(", ").replace(/_/g, " ")}</span>
                    {currentInfluencer.firstSeen && ` • First active: ${new Date(currentInfluencer.firstSeen).toLocaleDateString("en-GB")}`}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2">
                {currentInfluencer.isSaved && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => handleDeleteInfluencer(currentInfluencer.source, e)}
                    className="text-gray-400 hover:text-red-400 hover:bg-red-500/10 text-xs h-9"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {/* Notes banner if present */}
            {currentInfluencer.notes && (
              <div className="mt-4 pt-3 border-t border-white/10 text-xs text-gray-300 flex items-start gap-2">
                <span className="font-semibold text-gray-400 shrink-0">Agreement / Notes:</span>
                <span>{currentInfluencer.notes}</span>
              </div>
            )}
          </div>

          {/* Dedicated UTM Tracking Links for This Influencer */}
          <Card className="bg-white/5 border-white/10 shadow-xl">
            <CardHeader className="pb-3 border-b border-white/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <LinkIcon className="w-4 h-4 text-sky-400" />
                  <CardTitle className="text-sm font-bold text-white">
                    Official Tracking Links for {currentInfluencer.displayName}
                  </CardTitle>
                </div>
                <span className="text-[11px] text-gray-400">Give either link to the creator</span>
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-4">
              {/* Full Standard UTM Link */}
              {(() => {
                const fullLink = buildUTMLink(currentInfluencer.targetPage || "/", {
                  source: currentInfluencer.source,
                  medium: currentInfluencer.mediums[0] || "instagram_reel",
                  campaign: currentInfluencer.campaigns[0] || `${currentInfluencer.source}_promo`,
                });
                const origin = typeof window !== "undefined" ? window.location.origin : "https://www.tryvoke.in";
                const shortLink = `${origin}/?ref=${currentInfluencer.source}`;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Link 1: Full UTM Link */}
                    <div className="bg-black/50 border border-white/10 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" />
                          Full Standard UTM Link
                        </span>
                        <Badge variant="outline" className="text-[10px] border-sky-500/30 text-sky-300">
                          Recommended
                        </Badge>
                      </div>
                      <p className="text-xs font-mono text-gray-200 select-all break-all bg-white/5 p-2 rounded-lg">
                        {fullLink}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          onClick={() => handleCopy(fullLink, "Standard UTM link")}
                          className="bg-sky-600 hover:bg-sky-500 text-white text-xs h-8 px-3 rounded-lg"
                        >
                          {copiedCode === fullLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-400" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" />
                              Copy Link
                            </>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(fullLink, "_blank")}
                          className="border-white/10 bg-white/5 text-gray-300 text-xs h-8 px-2.5 rounded-lg"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Link 2: Short Bio Link */}
                    <div className="bg-black/50 border border-white/10 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Clean Short Link (For Bio / Stories)
                        </span>
                        <Badge variant="outline" className="text-[10px] border-purple-500/30 text-purple-300">
                          Short URL
                        </Badge>
                      </div>
                      <p className="text-xs font-mono text-gray-200 select-all break-all bg-white/5 p-2 rounded-lg">
                        {shortLink}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          onClick={() => handleCopy(shortLink, "Short Bio link")}
                          className="bg-purple-600 hover:bg-purple-500 text-white text-xs h-8 px-3 rounded-lg"
                        >
                          {copiedCode === shortLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 mr-1 text-emerald-400" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 mr-1" />
                              Copy Short Link
                            </>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(shortLink, "_blank")}
                          className="border-white/10 bg-white/5 text-gray-300 text-xs h-8 px-2.5 rounded-lg"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* 4 Dedicated Scorecards for This Creator */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="bg-white/5 border-white/10 shadow-lg">
              <CardContent className="p-5">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Unique Clicks</span>
                    <h4 className="text-3xl font-extrabold text-white mt-1">
                      {currentInfluencer.totalVisits.toLocaleString()}
                    </h4>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400">
                    <MousePointerClick className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">{currentInfluencer.totalPageViews} total page impressions</p>
              </CardContent>
            </Card>

            <Card className="bg-white/5 border-white/10 shadow-lg">
              <CardContent className="p-5">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Registered Sign-Ups</span>
                    <h4 className="text-3xl font-extrabold text-emerald-400 mt-1">
                      {currentInfluencer.totalSignups.toLocaleString()}
                    </h4>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
                    <Users className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">Verified student accounts</p>
              </CardContent>
            </Card>

            <Card className="bg-white/5 border-white/10 shadow-lg">
              <CardContent className="p-5">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Conversion Rate</span>
                    <h4 className="text-3xl font-extrabold text-purple-400 mt-1">
                      {currentInfluencer.conversionRate}%
                    </h4>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">Clicks converted to sign-ups</p>
              </CardContent>
            </Card>

            <Card className="bg-white/5 border-white/10 shadow-lg">
              <CardContent className="p-5">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Practiced AI</span>
                    <h4 className="text-3xl font-extrabold text-amber-400 mt-1">
                      {currentInfluencer.interviewsCompleted}
                    </h4>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400">
                    <Award className="w-5 h-5" />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">Completed mock interviews</p>
              </CardContent>
            </Card>
          </div>

          {/* Chart & Live Activity for This Creator */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Trend for this specific influencer */}
            <Card className="lg:col-span-2 bg-white/5 border-white/10 shadow-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  Daily Traffic & Sign-ups for {currentInfluencer.displayName}
                </CardTitle>
                <p className="text-xs text-gray-400">Last 14 days performance</p>
              </CardHeader>
              <CardContent className="h-60 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={currentInfluencerDailyTrend}>
                    <defs>
                      <linearGradient id="singleVisits" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="singleSignups" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} />
                    <YAxis stroke="#6b7280" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#09090b",
                        borderColor: "rgba(255,255,255,0.15)",
                        borderRadius: "12px",
                        color: "#fff",
                      }}
                    />
                    <Area type="monotone" dataKey="Visits" stroke="#38bdf8" strokeWidth={2} fill="url(#singleVisits)" />
                    <Area type="monotone" dataKey="Signups" stroke="#34d399" strokeWidth={2} fill="url(#singleSignups)" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Live Activity Stream from this influencer */}
            <Card className="bg-white/5 border-white/10 shadow-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Recent Actions from this Link
                </CardTitle>
                <p className="text-xs text-gray-400">Live audience engagement log</p>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                  {currentInfluencer.rawActivities.length === 0 ? (
                    <p className="text-xs text-gray-500 py-8 text-center">No live activity recorded yet.</p>
                  ) : (
                    currentInfluencer.rawActivities.slice(0, 8).map((act, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2 border-b border-white/5 pb-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-200 capitalize truncate">
                            {act.event_type.replace(/_/g, " ")}
                          </p>
                          <span className="text-[10px] text-gray-400 truncate block">
                            {act.user_email || act.action_details?.ip_city || act.page_path || "Visitor"}
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-500 shrink-0">
                          {act.created_at ? new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ""}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Registered Students Table for This Specific Creator */}
          <Card className="bg-white/5 border-white/10 shadow-xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/5 pb-4">
              <div>
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  Students Registered from {currentInfluencer.displayName} ({filteredInfluencerUsers.length})
                </CardTitle>
                <p className="text-xs text-gray-400 mt-0.5">
                  Every user who signed up after visiting {currentInfluencer.displayName}'s link
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                  <Input
                    placeholder="Search by student name or email..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="pl-8 bg-black/40 border-white/10 text-white placeholder:text-gray-500 text-xs rounded-xl h-9"
                  />
                </div>

                {currentInfluencer.users.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const headers = ["Student Name", "Email", "Location", "Interviews Completed", "Registered At"];
                      const rows = currentInfluencer.users.map((u) => [
                        `"${u.name}"`,
                        `"${u.email}"`,
                        `"${u.location || "Online"}"`,
                        u.interviewsCompleted,
                        `"${new Date(u.signedUpAt).toLocaleString()}"`,
                      ]);
                      const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
                      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${currentInfluencer.source}_students.csv`;
                      a.click();
                      toast.success("Exported creator audience CSV");
                    }}
                    className="border-white/10 bg-white/5 hover:bg-white/10 text-gray-300 text-xs h-9 px-3 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 mr-1" />
                    Export
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10 hover:bg-white/5">
                      <TableHead className="text-gray-400 text-xs">Student Name</TableHead>
                      <TableHead className="text-gray-400 text-xs">Email</TableHead>
                      <TableHead className="text-gray-400 text-xs">Location</TableHead>
                      <TableHead className="text-gray-400 text-xs text-center">Interviews Practiced</TableHead>
                      <TableHead className="text-gray-400 text-xs text-right">Registered On</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInfluencerUsers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-gray-500 text-xs">
                          {userSearchQuery
                            ? "No matching students found."
                            : "No students have registered through this creator's link yet. Once they sign up, their name, email, and interview progress will appear here automatically."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredInfluencerUsers.map((user, uIdx) => (
                        <TableRow key={uIdx} className="border-white/5 hover:bg-white/5">
                          <TableCell className="font-semibold text-white text-xs">{user.name}</TableCell>
                          <TableCell className="text-gray-300 text-xs font-mono">{user.email}</TableCell>
                          <TableCell className="text-gray-400 text-xs flex items-center gap-1.5 py-3">
                            <Globe className="w-3.5 h-3.5 text-gray-500" />
                            {user.location || "Online"}
                          </TableCell>
                          <TableCell className="text-center">
                            {user.interviewsCompleted > 0 ? (
                              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                                {user.interviewsCompleted} Completed
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-gray-500 border-white/10 text-[10px]">
                                Registered
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-gray-400 text-xs">
                            {user.signedUpAt ? new Date(user.signedUpAt).toLocaleDateString("en-GB") : "Recently"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* ================= VIEW 2: OVERVIEW VIEW (WHEN NO SINGLE INFLUENCER IS SELECTED) ================= */
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* KPI Metrics Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                title: "Influencer Visits",
                value: campaignSummary.totalVisits.toLocaleString(),
                desc: "Unique visitor clicks from links",
                icon: MousePointerClick,
                color: "text-sky-400",
                bg: "bg-sky-500/10",
              },
              {
                title: "Total Sign-Ups",
                value: campaignSummary.totalSignups.toLocaleString(),
                desc: "Students registered through creators",
                icon: Users,
                color: "text-emerald-400",
                bg: "bg-emerald-500/10",
              },
              {
                title: "Avg. Conversion Rate",
                value: `${campaignSummary.avgConversionRate}%`,
                desc: "Visits converted to registered accounts",
                icon: TrendingUp,
                color: "text-purple-400",
                bg: "bg-purple-500/10",
              },
              {
                title: "Tracked Influencers",
                value: campaignSummary.activeInfluencers,
                desc: `${savedInfluencers.length} saved creators in directory`,
                icon: Award,
                color: "text-amber-400",
                bg: "bg-amber-500/10",
              },
            ].map((stat, i) => (
              <Card
                key={i}
                className="bg-white/5 border-white/10 shadow-xl group hover:bg-white/10 transition-all duration-300"
              >
                <CardContent className="p-6">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{stat.title}</p>
                      <h3 className="text-3xl font-extrabold mt-2 tracking-tight text-white">{stat.value}</h3>
                    </div>
                    <div className={`p-3 rounded-2xl ${stat.color} ${stat.bg} group-hover:scale-110 transition-transform duration-300`}>
                      <stat.icon className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-3">{stat.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Visual Analytics Row: Daily Trends & Platform Share */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Visits & Sign-ups Trend */}
            <Card className="lg:col-span-2 bg-white/5 border-white/10 shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-sky-400" />
                    Overall Campaign Traffic & Signups Trend
                  </CardTitle>
                  <p className="text-xs text-gray-400 mt-0.5">Daily performance across all creators (Last 14 days)</p>
                </div>
              </CardHeader>
              <CardContent className="h-64 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTrendData}>
                    <defs>
                      <linearGradient id="colorVisitsUtm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorSignupsUtm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} />
                    <YAxis stroke="#6b7280" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#09090b",
                        borderColor: "rgba(255,255,255,0.15)",
                        borderRadius: "12px",
                        color: "#fff",
                      }}
                    />
                    <Area type="monotone" dataKey="Visits" stroke="#38bdf8" strokeWidth={2} fill="url(#colorVisitsUtm)" />
                    <Area type="monotone" dataKey="Signups" stroke="#34d399" strokeWidth={2} fill="url(#colorSignupsUtm)" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Top Channels Distribution */}
            <Card className="bg-white/5 border-white/10 shadow-xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-purple-400" />
                  Traffic by Channel / Platform
                </CardTitle>
                <p className="text-xs text-gray-400 mt-0.5">Top performing marketing channels</p>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {mediumShareData.length === 0 ? (
                  <div className="h-48 flex items-center justify-center text-xs text-gray-500">
                    No campaign traffic recorded yet
                  </div>
                ) : (
                  mediumShareData.map((item, idx) => {
                    const total = campaignSummary.totalVisits || 1;
                    const pct = Math.round((item.count / total) * 100);
                    return (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-semibold text-gray-200 capitalize">{item.medium.replace(/_/g, " ")}</span>
                          <span className="text-gray-400">
                            {item.count} visits ({pct}%)
                          </span>
                        </div>
                        <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-gradient-to-r from-sky-500 to-purple-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Influencer Directory Table */}
          <Card className="bg-white/5 border-white/10 shadow-xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/5 pb-5">
              <div>
                <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  Influencer Performance Directory
                </CardTitle>
                <p className="text-xs text-gray-400 mt-1">
                  Click on any influencer row or click "View Insights" to open their dedicated analytics and student list.
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <Input
                    placeholder="Search creator, code, or channel..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-black/40 border-white/10 text-white placeholder:text-gray-500 text-xs rounded-xl h-9"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsAddModalOpen(true)}
                  className="bg-sky-600 hover:bg-sky-500 text-white text-xs h-9 px-3 rounded-xl shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10 hover:bg-white/5">
                      <TableHead className="text-gray-400 text-xs font-semibold">Creator Name & Handle</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold">Channel</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-center">Status</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-right">Clicks (Visits)</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-right">Sign-Ups</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-right">Conv. Rate</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-right">Practiced AI</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-center">Tracking Link</TableHead>
                      <TableHead className="text-gray-400 text-xs font-semibold text-center">Dedicated Insights</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {searchedInfluencers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12 text-gray-500 text-sm">
                          <div className="max-w-md mx-auto space-y-3">
                            <Users className="w-8 h-8 text-gray-600 mx-auto" />
                            <p className="text-gray-400 text-xs">
                              {searchQuery
                                ? "No influencers match your search query."
                                : "No influencers added yet. Click '+ Add Influencer' above to create tracking links for your promotional partners."}
                            </p>
                            {!searchQuery && (
                              <Button
                                size="sm"
                                onClick={() => setIsAddModalOpen(true)}
                                className="bg-sky-600 hover:bg-sky-500 text-white text-xs"
                              >
                                <Plus className="w-3.5 h-3.5 mr-1" />
                                Add Your First Influencer
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      searchedInfluencers.map((inf, idx) => {
                        const fullLink = buildUTMLink(inf.targetPage || "/", {
                          source: inf.source,
                          medium: inf.mediums[0] || "instagram_reel",
                          campaign: inf.campaigns[0] || `${inf.source}_promo`,
                        });

                        return (
                          <TableRow
                            key={inf.source}
                            className="border-white/5 hover:bg-white/5 cursor-pointer transition-colors"
                            onClick={() => setSelectedSource(inf.source)}
                          >
                            {/* Name & Handle */}
                            <TableCell className="font-medium text-white">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 font-bold text-xs shrink-0">
                                  #{idx + 1}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-sm text-gray-100 hover:text-sky-400 transition-colors truncate">
                                      {inf.displayName}
                                    </span>
                                    {inf.isSaved && (
                                      <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-sky-500/30 text-sky-300">
                                        Saved
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-gray-500 font-mono truncate">
                                    @{inf.source} {inf.campaigns[0] && `• ${inf.campaigns[0]}`}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            {/* Channel Badges */}
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {inf.mediums.map((med, mIdx) => (
                                  <Badge
                                    key={mIdx}
                                    variant="outline"
                                    className={`text-[10px] uppercase font-semibold px-2 py-0.5 border ${getMediumBadgeClass(
                                      med
                                    )}`}
                                  >
                                    {med.replace(/_/g, " ")}
                                  </Badge>
                                ))}
                              </div>
                            </TableCell>

                            {/* Status */}
                            <TableCell className="text-center">
                              {inf.totalVisits > 0 ? (
                                <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                                  <CheckCircle2 className="w-3 h-3 mr-1" />
                                  Active
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px]">
                                  <Clock className="w-3 h-3 mr-1" />
                                  Awaiting Clicks
                                </Badge>
                              )}
                            </TableCell>

                            {/* Visits */}
                            <TableCell className="text-right font-semibold text-gray-200">
                              {inf.totalVisits.toLocaleString()}
                            </TableCell>

                            {/* Signups */}
                            <TableCell className="text-right font-bold text-emerald-400">
                              {inf.totalSignups.toLocaleString()}
                            </TableCell>

                            {/* Conv Rate */}
                            <TableCell className="text-right">
                              <span
                                className={`font-semibold text-xs px-2 py-0.5 rounded-full ${
                                  inf.conversionRate >= 10
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : inf.conversionRate >= 5
                                    ? "bg-blue-500/20 text-blue-300"
                                    : "bg-gray-500/20 text-gray-400"
                                }`}
                              >
                                {inf.conversionRate}%
                              </span>
                            </TableCell>

                            {/* Practiced AI */}
                            <TableCell className="text-right font-medium text-purple-300">
                              {inf.interviewsCompleted}
                            </TableCell>

                            {/* Quick Copy Link */}
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleCopy(fullLink, `Link for ${inf.displayName}`)}
                                className="h-7 px-2.5 text-[11px] border-white/10 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white"
                              >
                                {copiedCode === fullLink ? (
                                  <>
                                    <Check className="w-3 h-3 mr-1 text-emerald-400" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 mr-1" />
                                    Copy Link
                                  </>
                                )}
                              </Button>
                            </TableCell>

                            {/* Select / View Insights Button */}
                            <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedSource(inf.source)}
                                className="h-8 px-2.5 text-xs text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 font-medium"
                              >
                                View Insights ({inf.users.length})
                                <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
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
        </div>
      )}

      {/* ================= MODAL: ADD INFLUENCER (WITH LIVE UTM GENERATION) ================= */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-lg bg-zinc-950 border border-white/10 text-white backdrop-blur-2xl p-6 rounded-2xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSaveInfluencer} className="space-y-5">
            <DialogHeader>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-bold text-white">Add Influencer & Generate UTM Link</DialogTitle>
                  <DialogDescription className="text-xs text-gray-400 mt-0.5">
                    Configure your promotional partner. A live UTM link generates automatically as you type.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4">
              {/* Creator Name */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-300">
                  Influencer Name <span className="text-sky-400">*</span>
                </Label>
                <Input
                  placeholder="e.g. Rahul Sharma, Tech With Tim"
                  value={newInfName}
                  onChange={(e) => {
                    setNewInfName(e.target.value);
                    if (!newInfSource) {
                      setNewInfSource(sanitizeHandle(e.target.value));
                    }
                  }}
                  required
                  className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-10"
                />
              </div>

              {/* Tracking Code / Handle */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-300">
                  Tracking Code / Handle <span className="text-sky-400">*</span>
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs font-mono">@</span>
                  <Input
                    placeholder="e.g. tech_rahul"
                    value={newInfSource}
                    onChange={(e) => setNewInfSource(sanitizeHandle(e.target.value))}
                    required
                    className="pl-7 bg-black/40 border-white/10 text-white font-mono text-xs rounded-xl h-10"
                  />
                </div>
                <p className="text-[10px] text-gray-500">Appears in URL as ?utm_source={newInfSource || "handle"}</p>
              </div>

              {/* Channel & Target Landing Page */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-300">Channel / Platform</Label>
                  <Select value={newInfPlatform} onValueChange={setNewInfPlatform}>
                    <SelectTrigger className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-zinc-900 border-white/10 text-white">
                      <SelectItem value="instagram_reel">Instagram Reel</SelectItem>
                      <SelectItem value="instagram_bio">Instagram Bio Link</SelectItem>
                      <SelectItem value="instagram_story">Instagram Story</SelectItem>
                      <SelectItem value="youtube_video">YouTube Video</SelectItem>
                      <SelectItem value="youtube_bio">YouTube Bio / Community</SelectItem>
                      <SelectItem value="linkedin_post">LinkedIn Post</SelectItem>
                      <SelectItem value="telegram">Telegram Channel</SelectItem>
                      <SelectItem value="twitter">Twitter / X</SelectItem>
                      <SelectItem value="campus_ambassador">Campus Ambassador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-300">Destination Page</Label>
                  <Select value={newInfTarget} onValueChange={setNewInfTarget}>
                    <SelectTrigger className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-zinc-900 border-white/10 text-white">
                      <SelectItem value="/">Homepage (/)</SelectItem>
                      <SelectItem value="/pricing">Pricing Plans (/pricing)</SelectItem>
                      <SelectItem value="/interview/new">AI Mock Interview (/interview)</SelectItem>
                      <SelectItem value="/elite-prep">Elite Prep Track (/elite-prep)</SelectItem>
                      <SelectItem value="/waitlist">Waitlist (/waitlist)</SelectItem>
                      <SelectItem value="custom">Custom Path</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {newInfTarget === "custom" && (
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-300">Custom Path</Label>
                  <Input
                    placeholder="/dsa-sheet or /career-plan"
                    value={newInfCustomTarget}
                    onChange={(e) => setNewInfCustomTarget(e.target.value)}
                    className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-10"
                  />
                </div>
              )}

              {/* Campaign Name */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-300">Campaign Tag</Label>
                <Input
                  placeholder="e.g. nov_launch, placement_drive"
                  value={newInfCampaign}
                  onChange={(e) => setNewInfCampaign(e.target.value)}
                  className="bg-black/40 border-white/10 text-white text-xs rounded-xl h-10"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-300">Notes / Agreement (Optional)</Label>
                <Textarea
                  placeholder="e.g. 1 Reel scheduled for 20th Nov, agreed fee ₹5,000"
                  value={newInfNotes}
                  onChange={(e) => setNewInfNotes(e.target.value)}
                  className="bg-black/40 border-white/10 text-white text-xs rounded-xl resize-none h-16"
                />
              </div>

              {/* LIVE UTM LINK PREVIEW BOX (INSIDE MODAL) */}
              <div className="bg-black/60 border border-sky-500/30 rounded-xl p-3.5 space-y-2 mt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    Live Generated UTM Link
                  </span>
                  <Badge variant="outline" className="text-[10px] border-sky-500/30 text-sky-300">
                    Auto-updates
                  </Badge>
                </div>
                <p className="text-xs font-mono text-gray-200 select-all break-all bg-black/40 p-2 rounded-lg border border-white/5">
                  {liveModalLink}
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-gray-500 font-mono">
                    Short Bio Alt: {liveModalShortLink}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(liveModalLink);
                      setModalCopied(true);
                      toast.success("Link copied!");
                      setTimeout(() => setModalCopied(false), 2000);
                    }}
                    className="border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 text-xs h-7 px-2.5 rounded-lg"
                  >
                    {modalCopied ? (
                      <>
                        <Check className="w-3 h-3 mr-1 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 mr-1" />
                        Copy Preview
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddModalOpen(false)}
                className="border-white/10 bg-white/5 text-gray-300 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 shadow-lg shadow-sky-600/30"
              >
                <Check className="w-3.5 h-3.5 mr-1.5" />
                Add & View Insights
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InfluencerCampaignsTab;
