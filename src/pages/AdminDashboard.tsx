import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  LayoutDashboard, Users, Settings, LogOut, Activity, 
  Shield, AlertTriangle, Search, Bell, Database, TrendingUp,
  MoreVertical, CheckCircle2, XCircle, Clock, FileText, Plus, Image as ImageIcon, Trash2, Edit, MessageSquare, Flag, Ban, Code2, Mail, MapPin,
  GraduationCap, Building2, ExternalLink, ShieldCheck, Award, Megaphone, Star, RefreshCw, ThumbsUp, Bug
} from "lucide-react";
import { collegeService, College } from "@/services/collegeService";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ADMIN_EMAIL, ADMIN_EMAILS, isAdminEmail } from "@/config/admin";
import { motion, AnimatePresence } from "framer-motion";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { AdminShell, useAdminPalette, adminTabPath, isAdminTab } from "@/components/admin/AdminShell";
import { AdminStat } from "@/components/admin/AdminStat";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { InfluencerCampaignsTab } from "@/components/admin/InfluencerCampaignsTab";
import { DeviceFlagsCard } from "@/components/admin/DeviceFlagsCard";
import { CampusAmbassadorsTab } from "@/components/admin/CampusAmbassadorsTab";
import { fetchPlatformInterviewStats, getISTDateKey, PlatformModuleBreakdown } from "@/services/adminInterviewStatsService";

const formatDate = (dateString: string) => {
  if (!dateString) return "N/A";
  const d = new Date(dateString);
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatDuration = (totalSeconds: number) => {
  if (!totalSeconds || totalSeconds <= 0) return "0s";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) {
    const seconds = totalSeconds % 60;
    return `${minutes}m ${seconds}s`;
  }
  const hours = (totalSeconds / 3600).toFixed(1);
  return `${hours}h`;
};

const formatRelativeTime = (dateString?: string | null) => {
  if (!dateString) return "Never";
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  
  if (isNaN(date.getTime())) return "Never";
  if (diffMs < 0 || diffMs < 45000) return "Just now";
  
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.round((Date.parse(getISTDateKey(now)) - Date.parse(getISTDateKey(date))) / 864e5);

  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffDay === 0 || diffHour < 12) return `${diffHour}h ago`;
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  if (diffDay < 30) return `${Math.floor(diffDay / 7)}w ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

const isPositiveRecommendation = (value?: string | null) => {
  if (!value) return false;
  const normalized = String(value).trim().toLowerCase();
  return (
    normalized.startsWith("definitely") ||
    normalized.startsWith("yes") ||
    normalized === "sure" ||
    normalized === "true"
  );
};

const hasReportedIssue = (value?: string | null) => {
  if (!value) return false;
  const normalized = String(value)
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:\s]+$/g, "");
  if (!normalized) return false;
  return ![
    "none",
    "no",
    "na",
    "n/a",
    "nil",
    "nothing",
    "no issues",
    "no issue",
    "no bugs",
    "no bug",
    "none faced",
    "-",
    "--",
  ].includes(normalized);
};

const stripCollegePrefix = (text?: string | null) => {
  if (!text) return "";
  return String(text).replace(/^\[College Assessment:\s*[^\]]+\]\s*/i, "").trim();
};

const isDefaultImprovementText = (text?: string | null) => {
  if (!text) return true;
  const normalized = String(text).trim().toLowerCase();
  return (
    !normalized ||
    normalized === "no specific improvements needed, session went smoothly." ||
    normalized === "none" ||
    normalized === "n/a" ||
    normalized === "na"
  );
};

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab = isAdminTab(tabParam) ? tabParam! : "overview";
  const setActiveTab = (tab: string) => {
    navigate(adminTabPath(tab));
    window.scrollTo(0, 0);
  };
  useAdminPalette();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [settings, setSettings] = useState({
    siteName: "Voke AI",
    maintenanceMode: false,
    allowRegistrations: true,
    emailNotifications: true,
    systemAnnouncements: "",
    sessionTimeout: [30],
    enforce2FA: false
  });
  const [blogs, setBlogs] = useState<any[]>([]);
  const [newBlog, setNewBlog] = useState({ title: "", image: "", content: "", category: "General" });
  const [newChallenge, setNewChallenge] = useState({ 
    title: "", 
    difficulty: "Easy", 
    description: "", 
    testCases: '[\n  { "input": "[1,2,3]", "output": "[3,2,1]" }\n]', 
    starterCode: "// Write your solution here..." 
  });
  const [users, setUsers] = useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [locations, setLocations] = useState<any[]>([]);
  const [newLocationName, setNewLocationName] = useState("");
  const [isLoadingLocations, setIsLoadingLocations] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);

  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [isLoadingWaitlist, setIsLoadingWaitlist] = useState(false);
  const [waitlistSearchQuery, setWaitlistSearchQuery] = useState("");
  const [totalSessions, setTotalSessions] = useState(0);
  const [interviewDailyCounts, setInterviewDailyCounts] = useState<Record<string, number>>({});
  const [firstInterviewDate, setFirstInterviewDate] = useState<string | null>(null);
  const [interviewBreakdown, setInterviewBreakdown] = useState<PlatformModuleBreakdown | null>(null);
  const [isRecountingSessions, setIsRecountingSessions] = useState(false);
  const [avgAiScore, setAvgAiScore] = useState("0.0%");
  const [activities, setActivities] = useState<any[]>([]);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [newUsersOnly, setNewUsersOnly] = useState(false);

  // Partner Colleges State
  const [colleges, setColleges] = useState<College[]>([]);
  const [isLoadingColleges, setIsLoadingColleges] = useState(false);
  const [collegeSearchQuery, setCollegeSearchQuery] = useState("");
  const [deletingCollegeId, setDeletingCollegeId] = useState<string | null>(null);
  const [collegeToDelete, setCollegeToDelete] = useState<College | null>(null);

  // Candidate & User Feedback State
  const [feedbackEntries, setFeedbackEntries] = useState<any[]>([]);
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(false);
  const [feedbackSearchQuery, setFeedbackSearchQuery] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState<"all" | "college" | "bugs" | "low_rating">("all");
  const [adminSessionEmail, setAdminSessionEmail] = useState<string>("");
  const [showFeedbackRlsHelp, setShowFeedbackRlsHelp] = useState(false);
  const [visibleFeedbackCount, setVisibleFeedbackCount] = useState(25);
  const [visibleUsersCount, setVisibleUsersCount] = useState(50);
  const [visibleEngagementCount, setVisibleEngagementCount] = useState(50);
  const [visibleActivityCount, setVisibleActivityCount] = useState(50);

  const usersById = useMemo(() => {
    const map = new Map<string, any>();
    for (const u of users) {
      if (u?.id) map.set(u.id, u);
    }
    return map;
  }, [users]);

  const usersByEmail = useMemo(() => {
    const map = new Map<string, any>();
    for (const u of users) {
      if (u?.email) map.set(String(u.email).toLowerCase(), u);
    }
    return map;
  }, [users]);

  const activityIndex = useMemo(() => {
    const byKey = new Map<string, {
      sessions: Set<string>;
      count: number;
      latestAt: string | null;
      location: string | null;
    }>();

    const record = (key: string, a: any) => {
      let entry = byKey.get(key);
      if (!entry) {
        entry = { sessions: new Set<string>(), count: 0, latestAt: null, location: null };
        byKey.set(key, entry);
      }
      entry.count += 1;
      if (a.session_id) entry.sessions.add(a.session_id);
      if (!entry.latestAt && a.created_at) entry.latestAt = a.created_at;
      if (!entry.location && a.action_details?.ip_city) {
        entry.location = `${a.action_details.ip_city}, ${a.action_details.ip_country || ''}`;
      }
    };

    for (const a of activities) {
      if (a.user_id) record(`id:${a.user_id}`, a);
      if (a.user_email) record(`em:${String(a.user_email).toLowerCase()}`, a);
    }
    return byKey;
  }, [activities]);

  const getUserActivitySummary = (user: any) => {
    const idEntry = user?.id ? activityIndex.get(`id:${user.id}`) : undefined;
    const emEntry = user?.email ? activityIndex.get(`em:${String(user.email).toLowerCase()}`) : undefined;
    const entry = idEntry || emEntry;
    const lastSeenDate = entry?.latestAt || user.updated_at || user.created_at;
    const sessionsCount = entry?.sessions.size || 1;
    const hasRevisited = sessionsCount > 1;
    const isOnlineNow = Boolean(entry?.latestAt && (Date.now() - new Date(entry.latestAt).getTime() < 5 * 60 * 1000));

    return {
      lastSeenDate,
      sessionsCount,
      pageViews: entry?.count || 0,
      hasRevisited,
      isOnlineNow,
      location: entry?.location || user.college_name || "Unknown"
    };
  };

  const isNewUser = (userEmail?: string | null, userId?: string | null) => {
    if (!userEmail && !userId) return false;
    const foundUser =
      (userId ? usersById.get(userId) : undefined) ||
      (userEmail ? usersByEmail.get(String(userEmail).toLowerCase()) : undefined);
    if (!foundUser || !foundUser.created_at) return false;
    const joinedMs = new Date(foundUser.created_at).getTime();
    if (isNaN(joinedMs)) return false;
    const diffMs = Date.now() - joinedMs;
    return diffMs >= 0 && diffMs <= 7 * 24 * 60 * 60 * 1000;
  };
  const [analyticsRange, setAnalyticsRange] = useState<"7d" | "30d" | "all">("all");
  const [analyticsSearchQuery, setAnalyticsSearchQuery] = useState("");
  const [analyticsFilterEvent, setAnalyticsFilterEvent] = useState("all");
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const searchLower = searchQuery.toLowerCase().trim();
    if (!searchLower) return users;
    return users.filter(user => {
      const nameMatch = (user.full_name || "").toLowerCase().includes(searchLower);
      const emailMatch = (user.email || "").toLowerCase().includes(searchLower);
      const dateMatch = formatDate(user.created_at).toLowerCase().includes(searchLower);
      return nameMatch || emailMatch || dateMatch;
    });
  }, [users, searchQuery]);

  const filteredColleges = useMemo(() => {
    const query = collegeSearchQuery.trim() || searchQuery.trim();
    if (!query) return colleges;
    const searchLower = query.toLowerCase();
    return colleges.filter(item => {
      const nameMatch = (item.name || "").toLowerCase().includes(searchLower);
      const shortMatch = (item.shortName || "").toLowerCase().includes(searchLower);
      const emailMatch = (item.adminEmail || "").toLowerCase().includes(searchLower);
      const domainMatch = (item.domains || []).some(d => d.toLowerCase().includes(searchLower));
      const locationMatch = (item.location || "").toLowerCase().includes(searchLower);
      return nameMatch || shortMatch || emailMatch || domainMatch || locationMatch;
    });
  }, [colleges, collegeSearchQuery, searchQuery]);

  const sortedUsers = useMemo(() => {
    if (!sortConfig) return filteredUsers;
    return [...filteredUsers].sort((a, b) => {
      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];

      if (sortConfig.key === 'created_at') {
        aVal = new Date(aVal).getTime();
        bVal = new Date(bVal).getTime();
      } else {
        aVal = (aVal || '').toLowerCase();
        bVal = (bVal || '').toLowerCase();
      }

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredUsers, sortConfig]);

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  useEffect(() => {
    fetchUsers();
    fetchBlogs();
    fetchWaitlist();
    fetchFeedback();
    fetchSessionStats();
    fetchAnalytics();
    fetchLocations();
    fetchColleges();

    // Subscribe to new users in real-time
    const channel = supabase
      .channel('public:profiles')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, payload => {
        setUsers(current => [payload.new, ...current]);
        toast.info(`New user registered: ${payload.new.full_name || payload.new.email || 'Unknown'}`);
      })
      .subscribe();

    // Subscribe to new waitlist entries in real-time
    const waitlistChannel = supabase
      .channel('public:waitlist')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'waitlist' }, payload => {
        setWaitlist(current => [payload.new, ...current]);
        if (payload.new?.status === 'interview_feedback') {
          fetchFeedback();
          toast.info(`New interview feedback received from ${payload.new.email}`);
        } else if (
          !payload.new?.status?.startsWith('college_') &&
          !payload.new?.status?.startsWith('ambassador_') &&
          payload.new?.status !== 'platform_daily_stats'
        ) {
          toast.info(`New waitlist sign-up: ${payload.new.email}`);
        }
      })
      .subscribe();

    // Subscribe to new activities in real-time
    const activitiesChannel = supabase
      .channel('public:user_activities')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'user_activities' }, payload => {
        setActivities(current => [payload.new, ...current]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(waitlistChannel);
      supabase.removeChannel(activitiesChannel);
    };
  }, []);

  const fetchBlogs = async () => {
    try {
      const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setBlogs(data || []);
    } catch (error) {
      console.error('Error fetching blogs:', error);
      toast.error("Failed to fetch blogs");
    }
  };

  
  const fetchLocations = async () => {
    setIsLoadingLocations(true);
    try {
      const { data, error } = await supabase
        .from('monitored_locations')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setLocations(data || []);
    } catch (error) {
      console.error('Error fetching locations:', error);
      toast.error("Failed to fetch locations");
    } finally {
      setIsLoadingLocations(false);
    }
  };

  const handleAddLocation = async () => {
    if (!newLocationName.trim()) return;
    try {
      const { error } = await supabase
        .from('monitored_locations')
        .insert([{ location_name: newLocationName.trim() }]);
      if (error) throw error;
      toast.success("Location added");
      setNewLocationName("");
      fetchLocations();
    } catch (err: any) {
      toast.error("Failed to add location: " + err.message);
    }
  };

  
  const handleToggleLocation = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('monitored_locations')
        .update({ is_active: !currentStatus })
        .eq('id', id);
      if (error) throw error;
      toast.success("Location status updated");
      fetchLocations();
    } catch (err: any) {
      toast.error("Failed to update location");
    }
  };

  const handleDeleteLocation = async (id: string) => {
    try {
      const { error } = await supabase
        .from('monitored_locations')
        .delete()
        .eq('id', id);
      if (error) throw error;
      toast.success("Location deleted");
      fetchLocations();
    } catch (err: any) {
      toast.error("Failed to delete location");
    }
  };

  const fetchUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, created_at, updated_at, role');
      
      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast.error("Failed to fetch users");
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const fetchWaitlist = async () => {
    setIsLoadingWaitlist(true);
    try {
      const { data, error } = await supabase
        .from('waitlist')
        .select('id, created_at, status')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      const realWaitlist = (data || []).filter(
        (row: any) =>
          !row?.status?.startsWith('college_') &&
          !row?.status?.startsWith('ambassador_') &&
          row?.status !== 'platform_daily_stats' &&
          row?.status !== 'interview_feedback'
      );
      setWaitlist(realWaitlist);
    } catch (error) {
      console.error('Error fetching waitlist:', error);
      toast.error("Failed to fetch waitlist entries");
    } finally {
      setIsLoadingWaitlist(false);
    }
  };

  const fetchColleges = async () => {
    setIsLoadingColleges(true);
    try {
      const list = await collegeService.getCollegesForAdminAsync();
      setColleges(list);
    } catch (error) {
      console.error('Error fetching colleges:', error);
      toast.error("Failed to fetch partner colleges");
    } finally {
      setIsLoadingColleges(false);
    }
  };

  const fetchFeedback = async () => {
    setIsLoadingFeedback(true);
    try {
      const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      if (authData?.user?.email) {
        setAdminSessionEmail(authData.user.email);
      }

      const [{ data: wlRows }, { data: ufRows, error: ufErr }, { data: profileRows }] = await Promise.all([
        supabase
          .from('waitlist')
          .select('*')
          .eq('status', 'interview_feedback')
          .order('created_at', { ascending: false }),
        supabase
          .from('user_feedback')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, email, full_name')
      ]);

      if (ufErr) {
        console.warn('[AdminDashboard] user_feedback query notice:', ufErr);
      }

      const profileById = new Map<string, { email?: string; full_name?: string }>();
      (profileRows || []).forEach((p: any) => {
        if (p?.id) profileById.set(p.id, p);
      });

      const merged: any[] = [];
      const seenKeys = new Set<string>();

      // 1. Primary cross-device entries stored in waitlist (interview_feedback)
      (wlRows || []).forEach((row: any) => {
        try {
          const parsed = JSON.parse(row.phone_number || '{}');
          const prof = parsed.userId ? profileById.get(parsed.userId) : undefined;
          const studentEmail = parsed.studentEmail || row.email || prof?.email || 'Candidate';
          const createdAt = parsed.submittedAt || row.created_at;
          const dedupKey = `${studentEmail.toLowerCase()}__${parsed.rating}__${(createdAt || '').slice(0, 16)}`;
          seenKeys.add(dedupKey);
          merged.push({
            id: `wl-${row.id}`,
            rating: Number(parsed.rating) || 0,
            liked: parsed.liked || '',
            improvements: parsed.improvements || '',
            bugs_faced: parsed.bugs_faced || '',
            input_issues: parsed.input_issues || '',
            modes_practiced: Array.isArray(parsed.modes_practiced) ? parsed.modes_practiced : [],
            technical_performance: parsed.technical_performance || '',
            difficulty_level: parsed.difficulty_level || '',
            feedback_helpfulness: parsed.feedback_helpfulness || '',
            valuable_feedback_part: parsed.valuable_feedback_part || '',
            recommended: parsed.recommended || '',
            studentEmail,
            studentName: parsed.studentName || prof?.full_name || studentEmail.split('@')[0],
            collegeContext: parsed.collegeContext || null,
            collegeLabel: parsed.collegeContext?.driveTitle
              ? `${parsed.collegeContext.collegeName || 'Drive'} • ${parsed.collegeContext.driveTitle}`
              : (row.college_name || 'Platform Interview'),
            createdAt,
            source: 'waitlist'
          });
        } catch { }
      });

      // 2. Direct user_feedback rows (deduplicated against waitlist)
      (ufRows || []).forEach((row: any) => {
        const prof = row.user_id ? profileById.get(row.user_id) : undefined;
        const studentEmail = prof?.email || row.user_id || 'Authenticated User';
        const dedupKey = `${String(studentEmail).toLowerCase()}__${row.rating}__${(row.created_at || '').slice(0, 16)}`;
        if (seenKeys.has(dedupKey)) return;
        merged.push({
          id: `uf-${row.id}`,
          rating: Number(row.rating) || 0,
          liked: row.liked || '',
          improvements: row.improvements || '',
          bugs_faced: row.bugs_faced || '',
          input_issues: row.input_issues || '',
          modes_practiced: Array.isArray(row.modes_practiced) ? row.modes_practiced : [],
          technical_performance: row.technical_performance || '',
          difficulty_level: row.difficulty_level || '',
          feedback_helpfulness: row.feedback_helpfulness || '',
          valuable_feedback_part: row.valuable_feedback_part || '',
          recommended: row.recommended || '',
          studentEmail,
          studentName: prof?.full_name || String(studentEmail).split('@')[0],
          collegeContext: null,
          collegeLabel: String(row.liked || '').startsWith('[College Assessment:')
            ? String(row.liked).match(/^\[College Assessment:\s*([^\]]+)\]/)?.[1] || 'College Assessment'
            : 'Platform Interview',
          createdAt: row.created_at,
          source: 'user_feedback'
        });
      });

      merged.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setFeedbackEntries(merged);
    } catch (err) {
      console.error('Error fetching feedback:', err);
      toast.error("Failed to fetch interview feedback");
    } finally {
      setIsLoadingFeedback(false);
    }
  };

  const handleDeleteCollege = async (college: College) => {
    setDeletingCollegeId(college.id);
    try {
      const success = await collegeService.deleteCollegeAsync(college.id);
      if (success) {
        toast.success(`Removed ${college.name} successfully.`);
        setColleges(prev => prev.filter(c => c.id !== college.id && c.slug !== college.slug));
        setCollegeToDelete(null);
      } else {
        toast.error(`Failed to remove ${college.name}.`);
      }
    } catch (err: any) {
      console.error('Error deleting college:', err);
      toast.error(err.message || "Failed to delete college.");
    } finally {
      setDeletingCollegeId(null);
    }
  };

  const fetchSessionStats = async (forceRecount = false) => {
    setIsRecountingSessions(true);
    try {
      const result = await fetchPlatformInterviewStats({ forceRecount });
      setTotalSessions(result.totalInterviews);
      setInterviewDailyCounts(result.dailyCounts || {});
      setFirstInterviewDate(result.firstInterviewDate || null);
      setInterviewBreakdown(result.moduleBreakdown || null);
      if (result.avgAiScore) {
        setAvgAiScore(result.avgAiScore);
      }
      if (forceRecount) {
        toast.success(`Synced ${result.totalInterviews} total interviews across all modules from DB.`);
      }
    } catch (err) {
      console.error('Error fetching session stats:', err);
      if (forceRecount) {
        toast.error("Failed to sync interview counts from DB.");
      }
    } finally {
      setIsRecountingSessions(false);
    }
  };

  const fetchAnalytics = async () => {
    setIsLoadingAnalytics(true);
    try {
      // 1. Try direct paginated query first
      const allActivities: any[] = [];
      const pageSize = 1000;
      let from = 0;
      for (let page = 0; page < 20; page++) {
        const { data, error } = await supabase
          .from('user_activities')
          .select('id, user_id, user_email, session_id, event_type, page_path, action_details, user_agent, created_at')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.warn('Direct user_activities query notice:', error);
          break;
        }
        if (!data || data.length === 0) break;
        allActivities.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (allActivities.length > 0) {
        setActivities(allActivities);
        return;
      }

      // 2. Fallback via admin edge function (handles RLS across all admin emails)
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-interview-stats', {
        body: { action: 'fetch_analytics' }
      });

      if (fnErr) throw fnErr;
      const fallbackRows = Array.isArray(fnData?.activities) ? fnData.activities : [];
      setActivities(fallbackRows);
    } catch (error) {
      console.error('Error fetching analytics:', error);
      toast.error("Failed to fetch analytics logs");
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  const handleDeleteWaitlist = async (id: string) => {
    try {
      const { error } = await supabase
        .from('waitlist')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success("Waitlist entry deleted successfully");
      fetchWaitlist();
    } catch (error) {
      console.error('Error deleting waitlist entry:', error);
      toast.error("Failed to delete waitlist entry");
    }
  };

  const handlePublishBlog = async () => {
    if (!newBlog.title || !newBlog.content) {
      toast.error("Please fill in all fields");
      return;
    }
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const blog = {
        title: newBlog.title,
        content: newBlog.content,
        image_url: newBlog.image,
        category: newBlog.category,
        author: user?.email || "Admin",
        status: "Published",
        published_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('blogs')
        .insert([blog]);

      if (error) throw error;
      
      toast.success("Blog published successfully!");
      setNewBlog({ title: "", image: "", content: "", category: "General" });
      fetchBlogs();
    } catch (error: any) {
      console.error('Error publishing blog:', error);
      toast.error(`Failed to publish blog: ${error.message || error.error_description || "Unknown error"}`);
    }
  };

  const handleDeleteBlog = async (id: number) => {
    try {
      const { error } = await supabase
        .from('blogs')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success("Blog deleted");
      fetchBlogs();
    } catch (error) {
      console.error('Error deleting blog:', error);
      toast.error("Failed to delete blog");
    }
  };

  const handleSaveSettings = () => {
    // In a real app, this would make an API call
    setTimeout(() => {
      toast.success("System settings saved successfully");
    }, 500);
  };

  const handlePublishChallenge = () => {
    if (!newChallenge.title || !newChallenge.description) {
      toast.error("Please fill in the required fields");
      return;
    }
    // Simulate API call
    setTimeout(() => {
      toast.success("Challenge published successfully!");
      setNewChallenge({ 
        title: "", 
        difficulty: "Easy", 
        description: "", 
        testCases: '[\n  { "input": "[1,2,3]", "output": "[3,2,1]" }\n]', 
        starterCode: "// Write your solution here..." 
      });
    }, 500);
  };

  useEffect(() => {
    checkAdminAuth();
  }, []);

  const checkAdminAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    
    if (!isAdminEmail(session.user.email)) {
      setIsAuthorized(false);
    } else {
      setIsAuthorized(true);
    }
    setChecking(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const getChartData = () => {
    const data = [];
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    // Calculate initial running counts before the last 7 days window
    let runningUsers = users.filter(user => {
      if (!user.created_at) return false;
      const userDate = new Date(user.created_at);
      return userDate.getTime() < sevenDaysAgo.getTime();
    }).length;

    let runningWaitlist = waitlist.filter(item => {
      if (!item.created_at) return false;
      const itemDate = new Date(item.created_at);
      return itemDate.getTime() < sevenDaysAgo.getTime();
    }).length;

    // Build day-by-day counts
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayName = days[d.getDay()];

      const userCountToday = users.filter(user => {
        if (!user.created_at) return false;
        const userDate = new Date(user.created_at);
        return userDate.toDateString() === d.toDateString();
      }).length;

      const waitlistCountToday = waitlist.filter(item => {
        if (!item.created_at) return false;
        const itemDate = new Date(item.created_at);
        return itemDate.toDateString() === d.toDateString();
      }).length;

      runningUsers += userCountToday;
      runningWaitlist += waitlistCountToday;

      data.push({
        name: dayName,
        users: runningUsers,
        waitlist: runningWaitlist
      });
    }

    return data;
  };

  const chartData = getChartData();



  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary/30"></div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 text-center text-foreground">
        <Shield className="mb-4 h-8 w-8 text-muted-foreground" />
        <h1 className="mb-2 text-xl font-semibold">You can't open the admin panel</h1>
        <p className="mb-6 max-w-sm text-sm text-muted-foreground">This account is not an administrator.</p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate("/dashboard")}>Go to dashboard</Button>
          <Button onClick={handleLogout}>Sign out</Button>
        </div>
      </div>
    );
  }

  const searchFields: Record<string, [string, (value: string) => void, string]> = {
    users: [searchQuery, setSearchQuery, "Search by name or email"],
    ambassadors: [searchQuery, setSearchQuery, "Search by name or email"],
    colleges: [collegeSearchQuery, setCollegeSearchQuery, "Search colleges, domains, admins"],
    analytics: [analyticsSearchQuery, setAnalyticsSearchQuery, "Search activities"],
    feedback: [feedbackSearchQuery, setFeedbackSearchQuery, "Search feedback"],
  };
  const search = searchFields[activeTab];

  return (
    <AdminShell
      active={activeTab}
      onSelect={setActiveTab}
      onLogout={handleLogout}
      email={adminSessionEmail || ADMIN_EMAIL}
      actions={search && (
        <div className="relative hidden md:block">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={search[2]}
            placeholder={search[2]}
            value={search[0]}
            onChange={(e) => search[1](e.target.value)}
            className="h-10 w-72 rounded-full pl-10 text-sm"
          />
        </div>
      )}
    >
        <div className="space-y-6">
            {activeTab === "overview" && (
              <AdminOverview
                users={users}
                waitlist={waitlist}
                activities={activities}
                collegeCount={colleges.length}
                feedback={feedbackEntries}
                totalSessions={totalSessions}
                interviewDailyCounts={interviewDailyCounts}
                firstInterviewDate={firstInterviewDate}
                breakdown={interviewBreakdown}
                isSyncing={isRecountingSessions}
                onSync={() => fetchSessionStats(true)}
                onSelect={setActiveTab}
                onOpenUser={(id) => navigate(`/admin/users/${id}`)}
              />
            )}

            {activeTab === "campaigns" && (
              <div>
                <InfluencerCampaignsTab
                  activities={activities}
                  users={users}
                  isLoading={isLoadingAnalytics}
                  onRefresh={fetchAnalytics}
                />
              </div>
            )}

            {activeTab === "ambassadors" && (
              <div>
                <DeviceFlagsCard />
                <CampusAmbassadorsTab
                  activities={activities}
                  users={users}
                  isLoading={isLoadingAnalytics}
                  onRefresh={fetchAnalytics}
                  externalSearchQuery={searchQuery}
                />
              </div>
            )}

            {activeTab === "colleges" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <AdminStat label="Colleges" value={colleges.length} note="Partner campuses" icon={GraduationCap} tone="purple" />
                  <AdminStat label="Student email domains" value={colleges.reduce((acc, c) => acc + (c.domains?.length || 0), 0)} note="Students with these emails join automatically" icon={ShieldCheck} tone="green" />
                  <AdminStat label="Student places" value={colleges.reduce((acc, c) => acc + (c.totalStudentSlots || 500), 0).toLocaleString()} note="Across all colleges" icon={Users} tone="blue" />
                </div>

                <section className="admin-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
                    <h2 className="text-base font-bold">
                      All colleges <span className="ml-1 text-sm font-medium text-muted-foreground">{filteredColleges.length}</span>
                    </h2>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" className="bg-card" onClick={fetchColleges} disabled={isLoadingColleges}>
                        <RefreshCw className={`mr-1.5 h-4 w-4 ${isLoadingColleges ? "animate-spin" : ""}`} />
                        Refresh
                      </Button>
                      <Button size="sm" onClick={() => window.open("/college/auth?mode=register", "_blank")}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        Add college
                      </Button>
                    </div>
                  </div>

                  <ul className="divide-y divide-border border-t border-border">
                    {filteredColleges.map((college) => (
                      <li key={college.id} className="grid items-center gap-x-6 gap-y-3 px-6 py-4 transition-colors hover:bg-muted/50 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-50 text-xs font-bold uppercase text-purple-700 dark:bg-purple-500/15 dark:text-purple-300">
                            {(college.shortName || college.name).slice(0, 3)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{college.name}</p>
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              {college.location || "No location"}
                            </p>
                          </div>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{college.adminName || "No admin name"}</p>
                          <p className="truncate text-xs text-muted-foreground" title={college.adminEmail}>{college.adminEmail}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium" title={college.domains?.join(", ")}>
                            {college.domains?.length ? college.domains.map((d) => `@${d}`).join(", ") : <span className="font-normal text-muted-foreground">No email domain</span>}
                          </p>
                          <p className="text-xs text-muted-foreground">{(college.totalStudentSlots || 500).toLocaleString("en-IN")} student places</p>
                        </div>
                        <div className="flex items-center gap-1 xl:justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            className="bg-card"
                            onClick={async () => {
                              const portalTab = window.open("", "_blank");
                              try {
                                await collegeService.openCollegeAsAdminAsync(college.id);
                                if (portalTab) portalTab.location.href = "/college/dashboard";
                                else window.location.href = "/college/dashboard";
                              } catch (err) {
                                portalTab?.close();
                                toast.error((err as Error).message || "Failed to open this college.");
                              }
                            }}
                          >
                            Open portal
                            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-muted-foreground hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400"
                            onClick={() => setCollegeToDelete(college)}
                            disabled={deletingCollegeId === college.id}
                            aria-label={`Delete ${college.name}`}
                            title="Delete college"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </li>
                    ))}
                    {!filteredColleges.length && (
                      <li className="px-6 py-12 text-center text-sm text-muted-foreground">
                        {isLoadingColleges ? "Loading colleges…" : collegeSearchQuery ? "No college matches your search." : "No colleges yet."}
                      </li>
                    )}
                  </ul>
                </section>

                {/* Delete College Confirmation Modal */}
                {collegeToDelete && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70  animate-in fade-in duration-200">
                    <div className="bg-card border border-border rounded-xl max-w-md w-full p-6  space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-full bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20">
                          <Trash2 className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-foreground">Delete Registered College?</h3>
                          <p className="text-xs text-muted-foreground">This action cannot be undone.</p>
                        </div>
                      </div>

                      <div className="bg-muted/50 border border-border rounded-lg p-4 space-y-2 text-sm text-foreground/80">
                        <p>
                          You are about to remove <strong className="text-foreground">{collegeToDelete.name}</strong> ({collegeToDelete.shortName || collegeToDelete.slug}) from the Voke University Network.
                        </p>
                        <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                          <li>Admin account: <code className="text-foreground/80 font-mono">{collegeToDelete.adminEmail}</code></li>
                          <li>Domains: <code className="text-foreground/80 font-mono">@{collegeToDelete.domains?.join(", @")}</code></li>
                          <li>Students from this domain will no longer be auto-rostered to this college.</li>
                        </ul>
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-2">
                        <Button
                          variant="ghost"
                          onClick={() => setCollegeToDelete(null)}
                          disabled={deletingCollegeId === collegeToDelete.id}
                          className="hover:bg-muted text-foreground/80 hover:text-foreground text-xs cursor-pointer"
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => handleDeleteCollege(collegeToDelete)}
                          disabled={deletingCollegeId === collegeToDelete.id}
                          className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold px-4 cursor-pointer"
                        >
                          {deletingCollegeId === collegeToDelete.id ? "Deleting Institution..." : "Confirm & Delete College"}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "analytics" && ((allActivities) => {
              const todayKey = getISTDateKey(new Date());
              const cutoffKey = (() => {
                if (analyticsRange === "all") return null;
                const d = new Date();
                d.setDate(d.getDate() - (analyticsRange === "7d" ? 6 : 29));
                return getISTDateKey(d);
              })();

              const activities = allActivities.filter(activity => {
                if (cutoffKey && activity.created_at) {
                  if (getISTDateKey(activity.created_at) < cutoffKey) return false;
                }
                if (!newUsersOnly) return true;
                return isNewUser(activity.user_email, activity.user_id);
              });

              const scopedUsers = users.filter(u => {
                if (cutoffKey && u.created_at && getISTDateKey(u.created_at) < cutoffKey) return false;
                if (!newUsersOnly) return true;
                return isNewUser(u.email, u.id);
              });

              const pageViewsCount = activities.filter(a => a.event_type === 'page_view').length;
              const visitsCount = new Set(activities.map(a => a.session_id).filter(Boolean)).size;
              const uniqueUsersSet = new Set<string>();
              activities.forEach(a => {
                if (a.user_email) uniqueUsersSet.add(a.user_email.toLowerCase());
                else if (a.user_id) uniqueUsersSet.add(a.user_id);
              });
              const totalInterviewsInRange = Object.entries(interviewDailyCounts)
                .filter(([k]) => !cutoffKey || k >= cutoffKey)
                .reduce((sum, [, c]) => sum + c, 0);

              return (
                <div className="space-y-8">
                  {/* Analytics Control Bar */}
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border">
                        {([
                          { id: "7d", label: "7 Days" },
                          { id: "30d", label: "30 Days" },
                          { id: "all", label: "All Time" },
                        ] as const).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setAnalyticsRange(opt.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              analyticsRange === opt.id
                                ? "bg-primary text-primary-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 bg-muted/50 px-4 py-2 rounded-lg border border-border">
                        <Label htmlFor="new-users-toggle" className="text-xs font-semibold text-foreground/80 cursor-pointer">
                          Only users from the last 7 days
                        </Label>
                        <Switch
                          id="new-users-toggle"
                          checked={newUsersOnly}
                          onCheckedChange={setNewUsersOnly}
                         
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => { fetchAnalytics(); fetchUsers(); fetchSessionStats(); }}
                        className="border-border bg-muted/50 hover:bg-muted text-foreground h-9 rounded-lg text-xs gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAnalytics ? 'animate-spin' : ''}`} />
                        Refresh
                      </Button>
                    </div>
                  </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <AdminStat label="Page views" value={pageViewsCount.toLocaleString()} note={`${activities.length.toLocaleString()} events tracked`} icon={Activity} tone="blue" />
                  <AdminStat label="Visits" value={visitsCount.toLocaleString()} note="Separate browsing sessions" icon={TrendingUp} tone="purple" />
                  <AdminStat label="Active users" value={uniqueUsersSet.size.toLocaleString()} note={`${scopedUsers.length.toLocaleString()} registered`} icon={Users} tone="amber" />
                  <AdminStat label="Interviews" value={totalInterviewsInRange.toLocaleString()} note={`${totalSessions.toLocaleString()} all time`} icon={Award} tone="green" />
                </div>

                {/* Main Activity Chart */}
                <Card className="bg-card border-border text-foreground ">
                  <CardHeader>
                    <CardTitle className="text-xl font-bold text-foreground flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-primary" />
                      Activity by day
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">Page views, visits and interviews, in Indian time</p>
                  </CardHeader>
                  <CardContent className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={(() => {
                        const buckets: Record<string, { dateStr: string; visits: Set<string>; pageViews: number; interviews: number; signups: number }> = {};
                        const addBucket = (key: string) => {
                          if (!buckets[key]) {
                            const [y, m, d] = key.split('-');
                            buckets[key] = {
                              dateStr: `${d}/${m}`,
                              visits: new Set(),
                              pageViews: 0,
                              interviews: 0,
                              signups: 0
                            };
                          }
                        };

                        if (cutoffKey) {
                          const daysBack = analyticsRange === "7d" ? 6 : 29;
                          for (let i = daysBack; i >= 0; i--) {
                            const dt = new Date();
                            dt.setDate(dt.getDate() - i);
                            addBucket(getISTDateKey(dt));
                          }
                        }

                        activities.forEach(a => {
                          if (!a.created_at) return;
                          const dKey = getISTDateKey(a.created_at);
                          if (cutoffKey && dKey < cutoffKey) return;
                          addBucket(dKey);
                          if (a.session_id) buckets[dKey].visits.add(a.session_id);
                          if (a.event_type === 'page_view') buckets[dKey].pageViews += 1;
                        });

                        Object.entries(interviewDailyCounts).forEach(([dKey, count]) => {
                          if (cutoffKey && dKey < cutoffKey) return;
                          addBucket(dKey);
                          buckets[dKey].interviews += count;
                        });

                        scopedUsers.forEach(u => {
                          if (!u.created_at) return;
                          const dKey = getISTDateKey(u.created_at);
                          if (cutoffKey && dKey < cutoffKey) return;
                          addBucket(dKey);
                          buckets[dKey].signups += 1;
                        });

                        // Ensure today is always represented
                        addBucket(todayKey);

                        return Object.keys(buckets)
                          .sort()
                          .map(key => ({
                            date: buckets[key].dateStr,
                            "Page Views": buckets[key].pageViews,
                            "Unique Visits": buckets[key].visits.size,
                            "Signups": buckets[key].signups,
                            "Interviews": buckets[key].interviews
                          }));
                      })()}>
                        <defs>
                          <linearGradient id="colorPageViews" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15}/>
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorVisits" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#9333ea" stopOpacity={0.15}/>
                            <stop offset="95%" stopColor="#9333ea" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorInterviewsTrend" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0F6B38" stopOpacity={0.15}/>
                            <stop offset="95%" stopColor="#0F6B38" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} />
                        <YAxis stroke="#6b7280" fontSize={11} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--foreground))', borderRadius: '12px' }} />
                        <Area type="monotone" dataKey="Page Views" stroke="#2563eb" fillOpacity={1} fill="url(#colorPageViews)" strokeWidth={2} />
                        <Area type="monotone" dataKey="Unique Visits" stroke="#9333ea" fillOpacity={1} fill="url(#colorVisits)" strokeWidth={2} />
                        <Area type="monotone" dataKey="Interviews" stroke="#0F6B38" fillOpacity={1} fill="url(#colorInterviewsTrend)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                {/* Popular Breakdown Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Top Pages */}
                  <Card className="bg-muted/50 border-border text-foreground ">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold text-foreground">Most visited pages</CardTitle>
                      <p className="text-xs text-muted-foreground">By number of views</p>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {(() => {
                          const counts: Record<string, number> = {};
                          activities.forEach(a => {
                            if (a.event_type === 'page_view') {
                              counts[a.page_path] = (counts[a.page_path] || 0) + 1;
                            }
                          });
                          const sorted = Object.entries(counts)
                            .map(([path, count]) => ({ path, count }))
                            .sort((a, b) => b.count - a.count)
                            .slice(0, 5);
                          
                          const maxCount = sorted[0]?.count || 1;

                          if (sorted.length === 0) {
                            return <p className="text-sm text-muted-foreground py-4 text-center">No page views recorded yet</p>;
                          }

                          return sorted.map((page, index) => (
                            <div key={index} className="space-y-1.5">
                              <div className="flex justify-between text-sm">
                                <span className="font-mono text-foreground/80 truncate max-w-[80%]">{page.path}</span>
                                <span className="font-bold text-primary">{page.count} hits</span>
                              </div>
                              <div className="w-full bg-muted/50 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-primary h-full rounded-full transition-all duration-500" 
                                  style={{ width: `${(page.count / maxCount) * 100}%` }}
                                />
                              </div>
                            </div>
                          ));
                        })()}
                      </div>
                    </CardContent>
                  </Card>

                  {/* User Locations Analysis */}
                  <Card className="bg-muted/50 border-border text-foreground ">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold text-foreground">Where users are</CardTitle>
                      <p className="text-xs text-muted-foreground">By country and city</p>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4 max-h-[250px] overflow-y-auto pr-2 custom-scrollbar">
                        {(() => {
                          const locationCounts: Record<string, number> = {};
                          const uniqueUsersTracked = new Set<string>();

                          activities.forEach(a => {
                            const identifier = a.user_email || a.user_id || a.session_id;
                            if (identifier && !uniqueUsersTracked.has(identifier)) {
                               const city = a.action_details?.ip_city;
                               const country = a.action_details?.ip_country;
                               if (city && country) {
                                  const locKey = `${city}, ${country}`;
                                  locationCounts[locKey] = (locationCounts[locKey] || 0) + 1;
                                  uniqueUsersTracked.add(identifier);
                               }
                            }
                          });

                          const sorted = Object.entries(locationCounts)
                            .map(([loc, count]) => ({ loc, count }))
                            .sort((a, b) => b.count - a.count);
                          
                          const maxCount = sorted[0]?.count || 1;

                          if (sorted.length === 0) {
                            return <p className="text-sm text-muted-foreground py-4 text-center">No location data recorded yet</p>;
                          }

                          return sorted.map((item, index) => (
                            <div key={index} className="space-y-1.5">
                              <div className="flex justify-between text-sm">
                                <span className="font-medium text-foreground/80 truncate max-w-[80%]">{item.loc}</span>
                                <span className="font-bold text-emerald-700 dark:text-emerald-400">{item.count} user{item.count > 1 ? 's' : ''}</span>
                              </div>
                              <div className="w-full bg-muted/50 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-primary h-full rounded-full transition-all duration-500" 
                                  style={{ width: `${(item.count / maxCount) * 100}%` }}
                                />
                              </div>
                            </div>
                          ));
                        })()}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* User Engagement Summary (Visits Breakdown) */}
                <Card className="bg-muted/50 border-border text-foreground ">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Users className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                        User Engagement Summary
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">Complete list of registered users and visitors, total visits (sessions), page views/actions, and last active time</p>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="border-border hover:bg-muted">
                            <TableHead className="text-muted-foreground">User / Visitor</TableHead>
                            <TableHead className="text-muted-foreground">Total Visits (Sessions)</TableHead>
                            <TableHead className="text-muted-foreground">Total Page Views</TableHead>
                            <TableHead className="text-muted-foreground">Location</TableHead>
                            <TableHead className="text-muted-foreground">Total Time Spent</TableHead>
                            <TableHead className="text-muted-foreground">Last Active</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(() => {
                            const breakdown = (() => {
                              const userStats: Record<string, { 
                                name: string | null;
                                email: string; 
                                userId: string | null; 
                                sessions: Set<string>; 
                                pageViews: number; 
                                totalDuration: number; 
                                lastActive: string; 
                                location: string | null;
                                isRegistered: boolean;
                              }> = {};

                              // 1. Seed registered users matching the active scope
                              scopedUsers.forEach(u => {
                                const email = u.email || `User #${u.id.slice(0, 6)}`;
                                userStats[email] = {
                                  name: u.full_name || null,
                                  email: email,
                                  userId: u.id,
                                  sessions: new Set<string>(),
                                  pageViews: 0,
                                  totalDuration: 0,
                                  lastActive: u.updated_at || u.created_at || new Date().toISOString(),
                                  location: u.college_name || null,
                                  isRegistered: true
                                };
                              });

                              // 2. Process all activities and merge into userStats
                              activities.forEach(activity => {
                                let targetKey: string | null = null;

                                if (activity.user_id) {
                                  const matchingUser = usersById.get(activity.user_id);
                                  if (matchingUser?.email && userStats[matchingUser.email]) {
                                    targetKey = matchingUser.email;
                                  }
                                }

                                if (!targetKey && activity.user_email && userStats[activity.user_email]) {
                                  targetKey = activity.user_email;
                                }

                                const identifier = targetKey || activity.user_email || "Guest (Anonymous)";
                                if (!userStats[identifier]) {
                                  userStats[identifier] = {
                                    name: null,
                                    email: identifier,
                                    userId: activity.user_id || null,
                                    sessions: new Set<string>(),
                                    pageViews: 0,
                                    totalDuration: 0,
                                    lastActive: activity.created_at,
                                    location: null,
                                    isRegistered: Boolean(activity.user_id)
                                  };
                                }

                                if (activity.user_id && !userStats[identifier].userId) {
                                  userStats[identifier].userId = activity.user_id;
                                }
                                
                                if (activity.action_details?.ip_city && activity.action_details?.ip_country) {
                                  userStats[identifier].location = `${activity.action_details.ip_city}, ${activity.action_details.ip_country}`;
                                }

                                if (activity.session_id) {
                                  userStats[identifier].sessions.add(activity.session_id);
                                }
                                userStats[identifier].pageViews += 1;
                                
                                if (activity.event_type === "page_leave" && activity.action_details) {
                                  const details = activity.action_details as any;
                                  if (details.duration_seconds) {
                                    userStats[identifier].totalDuration += details.duration_seconds;
                                  }
                                }

                                if (new Date(activity.created_at) > new Date(userStats[identifier].lastActive)) {
                                  userStats[identifier].lastActive = activity.created_at;
                                }
                              });

                              let list = Object.values(userStats).map(stat => ({
                                name: stat.name,
                                email: stat.email,
                                userId: stat.userId,
                                visitCount: stat.sessions.size,
                                pageViews: stat.pageViews,
                                totalDuration: stat.totalDuration,
                                lastActive: stat.lastActive,
                                location: stat.location,
                                isRegistered: stat.isRegistered
                              }));

                              if (analyticsSearchQuery.trim()) {
                                const q = analyticsSearchQuery.toLowerCase();
                                list = list.filter(u => 
                                  u.email.toLowerCase().includes(q) ||
                                  (u.name && u.name.toLowerCase().includes(q)) ||
                                  (u.location && u.location.toLowerCase().includes(q))
                                );
                              }

                              return list.sort((a, b) => {
                                if (b.visitCount !== a.visitCount) {
                                  return b.visitCount - a.visitCount;
                                }
                                return new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime();
                              });
                            })();

                            if (breakdown.length === 0) {
                              return (
                                <TableRow>
                                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                    No users found
                                  </TableCell>
                                </TableRow>
                              );
                            }

                            return (
                              <>
                                {breakdown.slice(0, visibleEngagementCount).map((userBreakdown, index) => (
                                  <TableRow key={userBreakdown.userId || userBreakdown.email || index} className="border-border hover:bg-muted">
                                    <TableCell className="font-medium text-foreground/80">
                                      {userBreakdown.userId ? (() => {
                                        const profile = usersById.get(userBreakdown.userId);
                                        const displayName = profile?.full_name 
                                          ? `${profile.full_name} (${userBreakdown.email})` 
                                          : (userBreakdown.name ? `${userBreakdown.name} (${userBreakdown.email})` : userBreakdown.email);
                                        return (
                                          <button
                                            onClick={() => navigate(`/admin/users/${userBreakdown.userId}`)}
                                            className="text-primary hover:text-primary hover:underline font-semibold text-left transition-colors cursor-pointer"
                                          >
                                            {displayName}
                                          </button>
                                        );
                                      })() : (
                                        <span className="text-muted-foreground italic">{userBreakdown.email}</span>
                                      )}
                                    </TableCell>
                                    <TableCell className="font-bold text-primary">
                                      <div className="space-y-0.5">
                                        <div className="text-primary font-bold">{userBreakdown.visitCount} visits</div>
                                        {userBreakdown.visitCount > 1 && (
                                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] border-0 py-0 px-1.5 font-medium">
                                            Revisited
                                          </Badge>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-foreground/80 text-sm">
                                      {userBreakdown.pageViews} hits
                                    </TableCell>
                                    <TableCell className="text-foreground/80 text-sm">
                                      {userBreakdown.location || 'Unknown'}
                                    </TableCell>
                                    <TableCell className="text-foreground/80 font-mono text-sm">
                                      {formatDuration(userBreakdown.totalDuration)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground text-sm">
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5 font-medium">
                                          <span className={`w-2 h-2 rounded-full ${
                                            Date.now() - new Date(userBreakdown.lastActive).getTime() < 5 * 60 * 1000 
                                              ? "bg-emerald-400" 
                                              : "bg-muted-foreground/50"
                                          }`} />
                                          <span className="text-foreground">{formatRelativeTime(userBreakdown.lastActive)}</span>
                                        </div>
                                        <div className="text-[11px] text-muted-foreground font-mono">
                                          {new Date(userBreakdown.lastActive).toLocaleString('en-GB')}
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))}
                                {breakdown.length > visibleEngagementCount && (
                                  <TableRow className="border-border">
                                    <TableCell colSpan={6} className="text-center py-3">
                                      <button
                                        type="button"
                                        onClick={() => setVisibleEngagementCount(prev => prev + 50)}
                                        className="text-xs font-medium text-primary hover:text-primary px-3 py-1.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                                      >
                                        Show more ({breakdown.length - visibleEngagementCount} remaining)
                                      </button>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </>
                            );
                          })()}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                {/* Live Activity Log Table */}
                <Card className="bg-muted/50 border-border text-foreground ">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg font-bold text-foreground">Activity Logs</CardTitle>
                      <p className="text-xs text-muted-foreground">Granular view of user activities on the website</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground mr-1">Filter Type:</span>
                      <Select value={analyticsFilterEvent} onValueChange={setAnalyticsFilterEvent}>
                        <SelectTrigger className="w-[180px] bg-muted/50 border-border text-foreground/80 rounded-lg">
                          <SelectValue placeholder="Event Type" />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border text-foreground rounded-lg">
                          <SelectItem value="all">All Events</SelectItem>
                          <SelectItem value="page_view">Page Views</SelectItem>
                          <SelectItem value="auth_login">Logins</SelectItem>
                          <SelectItem value="user_signup">Registrations</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {isLoadingAnalytics ? (
                      <div className="py-20 text-center text-muted-foreground">Loading activity logs...</div>
                    ) : (() => {
                      const filtered = activities.filter(activity => {
                        if (analyticsFilterEvent !== "all") {
                          if (analyticsFilterEvent === "custom_actions" && activity.event_type === "page_view") {
                            return false;
                          } else if (analyticsFilterEvent !== "custom_actions" && activity.event_type !== analyticsFilterEvent) {
                            return false;
                          }
                        }

                        if (!analyticsSearchQuery) return true;
                        const searchLower = analyticsSearchQuery.toLowerCase();
                        const emailMatch = (activity.user_email || "guest").toLowerCase().includes(searchLower);
                        const pathMatch = activity.page_path.toLowerCase().includes(searchLower);
                        const typeMatch = activity.event_type.toLowerCase().includes(searchLower);
                        const detailsMatch = JSON.stringify(activity.action_details || {}).toLowerCase().includes(searchLower);

                        return emailMatch || pathMatch || typeMatch || detailsMatch;
                      });

                      if (filtered.length === 0) {
                        return <div className="py-20 text-center text-muted-foreground">No matching activities found</div>;
                      }

                      return (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-border hover:bg-muted">
                                <TableHead className="text-muted-foreground w-[240px]">User</TableHead>
                                <TableHead className="text-muted-foreground">Event</TableHead>
                                <TableHead className="text-muted-foreground">Path</TableHead>
                                <TableHead className="text-muted-foreground">Time</TableHead>
                                <TableHead className="text-right text-muted-foreground w-[120px]">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filtered.slice(0, visibleActivityCount).map((activity) => {
                                const isExpanded = expandedActivityId === activity.id;
                                const isGuest = !activity.user_email;
                                
                                let badgeColor = "bg-muted text-muted-foreground";
                                if (activity.event_type === "waitlist_signup") badgeColor = "bg-green-500/10 text-emerald-700 dark:text-emerald-400";
                                else if (activity.event_type === "auth_login" || activity.event_type === "user_signup") badgeColor = "bg-muted text-muted-foreground";
                                else if (activity.event_type === "pricing_upgrade_success") badgeColor = "bg-yellow-500/10 text-amber-700 dark:text-amber-400";
                                else if (activity.event_type === "pricing_upgrade_click") badgeColor = "bg-amber-500/10 text-amber-700 dark:text-amber-400";
                                else if (activity.event_type === "interview_start" || activity.event_type === "interview_complete") badgeColor = "bg-muted text-muted-foreground";

                                return (
                                  <>
                                    <TableRow 
                                      key={activity.id} 
                                      className="border-border hover:bg-muted transition-colors"
                                    >
                                      <TableCell className="font-medium text-foreground/80">
                                        {isGuest ? (
                                          <span className="text-muted-foreground italic">Guest User</span>
                                        ) : (
                                          <div className="truncate max-w-[220px]" title={activity.user_email}>
                                            {activity.user_email}
                                          </div>
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        <Badge variant="outline" className={`${badgeColor} border-0 capitalize font-medium`}>
                                          {activity.event_type.replace(/_/g, ' ')}
                                        </Badge>
                                      </TableCell>
                                      <TableCell className="font-mono text-xs text-muted-foreground">
                                        {activity.page_path}
                                      </TableCell>
                                      <TableCell className="text-muted-foreground text-sm">
                                        {new Date(activity.created_at).toLocaleString('en-GB')}
                                      </TableCell>
                                      <TableCell className="text-right">
                                        <Button 
                                          variant="ghost" 
                                          size="sm" 
                                          onClick={() => setExpandedActivityId(isExpanded ? null : activity.id)}
                                          className="text-primary hover:text-foreground hover:bg-primary/10 rounded-lg text-xs"
                                        >
                                          {isExpanded ? "Hide Details" : "View Details"}
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                    {isExpanded && (
                                      <TableRow className="bg-muted/50 hover:bg-muted">
                                        <TableCell colSpan={5} className="py-4 px-6 border-border">
                                          <div className="bg-muted/50 p-4 rounded-lg border border-border space-y-3 font-sans text-xs text-left">
                                            <div>
                                              <span className="font-semibold text-muted-foreground block mb-1">User Agent (Browser & Device)</span>
                                              <p className="text-foreground/80 bg-muted/50 p-2 rounded-lg font-mono truncate">{activity.user_agent || "Unknown"}</p>
                                            </div>
                                            <div>
                                              <span className="font-semibold text-muted-foreground block mb-1">Payload Details (action_details)</span>
                                              <pre className="text-emerald-700 dark:text-emerald-400 bg-muted/50 p-3 rounded-lg overflow-x-auto font-mono text-[11px] leading-relaxed">
                                                {JSON.stringify(activity.action_details || {}, null, 2)}
                                              </pre>
                                            </div>
                                          </div>
                                        </TableCell>
                                      </TableRow>
                                    )}
                                  </>
                                );
                              })}
                              {filtered.length > visibleActivityCount && (
                                <TableRow className="border-border">
                                  <TableCell colSpan={5} className="text-center py-3">
                                    <button
                                      type="button"
                                      onClick={() => setVisibleActivityCount(prev => prev + 50)}
                                      className="text-xs font-medium text-primary hover:text-primary px-3 py-1.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                                    >
                                      Show more ({filtered.length - visibleActivityCount} remaining)
                                    </button>
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              </div>
            );
          })(activities)}

            {activeTab === "users" && (
              <div>
                <Card className="bg-card border-border text-foreground">
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <CardTitle className="flex items-center gap-2 text-foreground">
                      <Users className="w-5 h-5 text-muted-foreground" />
                      All users
                      <span className="ml-2 px-2.5 py-0.5 rounded-full bg-muted text-xs text-muted-foreground font-normal">
                        {users.length}
                      </span>
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Select 
                        value={sortConfig ? `${sortConfig.key}-${sortConfig.direction}` : "none"}
                        onValueChange={(val) => {
                          if (val === "none") setSortConfig(null);
                          else {
                            const [key, direction] = val.split('-');
                            setSortConfig({ key, direction: direction as 'asc' | 'desc' });
                          }
                        }}
                      >
                        <SelectTrigger className="w-[160px] bg-muted/50 border-border text-foreground h-9 text-xs">
                          <SelectValue placeholder="Sort By..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Default</SelectItem>
                          <SelectItem value="full_name-asc">Name (A-Z)</SelectItem>
                          <SelectItem value="full_name-desc">Name (Z-A)</SelectItem>
                          <SelectItem value="created_at-desc">Newest First</SelectItem>
                          <SelectItem value="created_at-asc">Oldest First</SelectItem>
                        </SelectContent>
                      </Select>
                      <button onClick={fetchUsers} className="border border-border hover:bg-muted text-foreground hover:text-foreground px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                        Refresh
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-md border border-border overflow-hidden">
                      <Table>
                        <TableHeader className="bg-muted/50">
                          <TableRow className="border-border hover:bg-muted">
                            <TableHead className="text-foreground/80 cursor-pointer hover:text-foreground" onClick={() => requestSort('full_name')}>
                              Name {sortConfig?.key === 'full_name' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-foreground/80 cursor-pointer hover:text-foreground" onClick={() => requestSort('email')}>
                              Email {sortConfig?.key === 'email' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-foreground/80 cursor-pointer hover:text-foreground" onClick={() => requestSort('created_at')}>
                              Joined Date {sortConfig?.key === 'created_at' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-foreground/80">Last seen</TableHead>
                            <TableHead className="text-foreground/80">Location</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isLoadingUsers ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                                Loading users...
                              </TableCell>
                            </TableRow>
                          ) : sortedUsers.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                                {searchQuery ? "No matching users found" : "No users found"}
                              </TableCell>
                            </TableRow>
                          ) : (
                            <>
                              {sortedUsers.slice(0, visibleUsersCount).map((user) => {
                                const summary = getUserActivitySummary(user);
                                return (
                                  <TableRow 
                                    key={user.id} 
                                    className="border-border hover:bg-muted cursor-pointer transition-colors"
                                    onClick={() => navigate(`/admin/users/${user.id}`)}
                                  >
                                    <TableCell className="font-semibold text-foreground">
                                      <span className="flex items-center gap-3">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-voke-100 text-sm font-semibold uppercase text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                          {(user.full_name || user.email || "?")[0]}
                                        </span>
                                        {user.full_name || "No name"}
                                      </span>
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">{user.email || "N/A"}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                      {formatDate(user.created_at)}
                                    </TableCell>
                                    <TableCell>
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                          <span className={`w-2 h-2 rounded-full ${summary.isOnlineNow ? "bg-emerald-400" : "bg-muted-foreground/50"}`} />
                                          <span>{formatRelativeTime(summary.lastSeenDate)}</span>
                                        </div>
                                        <div className="text-[10px] text-muted-foreground">
                                          {summary.hasRevisited ? (
                                            <span className="text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded">
                                              Revisited ({summary.sessionsCount} visits)
                                            </span>
                                          ) : (
                                            <span className="text-muted-foreground">1 visit</span>
                                          )}
                                        </div>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                      {summary.location}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                              {sortedUsers.length > visibleUsersCount && (
                                <TableRow className="border-border">
                                  <TableCell colSpan={5} className="text-center py-3">
                                    <button
                                      type="button"
                                      onClick={() => setVisibleUsersCount(prev => prev + 50)}
                                      className="text-xs font-medium text-primary hover:text-primary px-3 py-1.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                                    >
                                      Show more ({sortedUsers.length - visibleUsersCount} remaining)
                                    </button>
                                  </TableCell>
                                </TableRow>
                              )}
                            </>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === "blogs" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Create Blog Form */}
                  <div className="lg:col-span-2 space-y-6">
                    <Card className="bg-card border-border text-foreground">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-foreground">
                          <Plus className="w-5 h-5 text-primary" />
                          Create New Blog
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Blog Title</Label>
                          <Input 
                            placeholder="Enter blog title..." 
                            value={newBlog.title}
                            onChange={(e) => setNewBlog({...newBlog, title: e.target.value})}
                            className="bg-muted/50 border-border text-foreground"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Cover Image URL</Label>
                          <div className="flex gap-2">
                            <Input 
                              placeholder="https://..." 
                              value={newBlog.image}
                              onChange={(e) => setNewBlog({...newBlog, image: e.target.value})}
                              className="bg-muted/50 border-border text-foreground"
                            />
                            <button type="button" className="border border-border hover:bg-muted text-foreground hover:text-foreground h-10 w-10 flex items-center justify-center rounded-lg transition-colors">
                              <ImageIcon className="w-4 h-4 text-muted-foreground" />
                            </button>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Category</Label>
                          <Select 
                            value={newBlog.category} 
                            onValueChange={(value) => setNewBlog({...newBlog, category: value})}
                          >
                            <SelectTrigger className="bg-muted/50 border-border text-foreground">
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="General">General</SelectItem>
                              <SelectItem value="AI & Tech">AI & Tech</SelectItem>
                              <SelectItem value="Career Advice">Career Advice</SelectItem>
                              <SelectItem value="Soft Skills">Soft Skills</SelectItem>
                              <SelectItem value="Interview Tips">Interview Tips</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Content</Label>
                          <Textarea 
                            placeholder="Write your blog content here..." 
                            value={newBlog.content}
                            onChange={(e) => setNewBlog({...newBlog, content: e.target.value})}
                            className="bg-muted/50 border-border text-foreground min-h-[300px]"
                          />
                        </div>
                        <div className="flex justify-end">
                          <Button onClick={handlePublishBlog} className="bg-primary hover:bg-primary">
                            Publish Blog
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Existing Blogs List */}
                  <div className="space-y-6">
                    <Card className="bg-card border-border text-foreground h-full">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-foreground">
                          <FileText className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                          Recent Blogs
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {blogs.map((blog) => (
                          <div key={blog.id} className="p-4 rounded-lg bg-muted/50 border border-border group hover:border-border transition-all">
                            <div className="flex justify-between items-start mb-2">
                              <h4 className="font-medium text-foreground line-clamp-1">{blog.title}</h4>
                              <Badge variant="outline" className={`border-0 ${blog.status === 'Published' ? 'bg-green-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-yellow-500/10 text-amber-700 dark:text-amber-400'}`}>
                                {blog.status}
                              </Badge>
                            </div>
                            <div className="flex justify-between items-center text-xs text-muted-foreground mt-2">
                              <div className="flex gap-3">
                                <span>{new Date(blog.created_at).toLocaleDateString()}</span>
                                <span>{blog.views || 0} views</span>
                              </div>
                              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button variant="ghost" size="icon" className="h-6 w-6 hover:text-muted-foreground">
                                  <Edit className="w-3 h-3" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-6 w-6 hover:text-red-700 dark:hover:text-red-400" onClick={() => handleDeleteBlog(blog.id)}>
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "challenges" && (
              <div className="space-y-6">
                 <Card className="bg-card border-border text-foreground">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-foreground">
                        <Code2 className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                        Create Daily Challenge
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Challenge Title</Label>
                          <Input 
                            placeholder="e.g. Reverse Linked List" 
                            value={newChallenge.title}
                            onChange={(e) => setNewChallenge({...newChallenge, title: e.target.value})}
                            className="bg-muted/50 border-border text-foreground"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-foreground/80">Difficulty</Label>
                          <Select 
                            value={newChallenge.difficulty} 
                            onValueChange={(value) => setNewChallenge({...newChallenge, difficulty: value})}
                          >
                            <SelectTrigger className="bg-muted/50 border-border text-foreground">
                              <SelectValue placeholder="Select difficulty" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Easy">Easy</SelectItem>
                              <SelectItem value="Medium">Medium</SelectItem>
                              <SelectItem value="Hard">Hard</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-foreground/80">Problem Description (Markdown supported)</Label>
                        <Textarea 
                          placeholder="Describe the problem..." 
                          value={newChallenge.description}
                          onChange={(e) => setNewChallenge({...newChallenge, description: e.target.value})}
                          className="bg-muted/50 border-border text-foreground min-h-[150px]"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                           <Label className="text-foreground/80">Test Cases (JSON format)</Label>
                           <Textarea 
                              value={newChallenge.testCases}
                              onChange={(e) => setNewChallenge({...newChallenge, testCases: e.target.value})}
                              className="bg-muted/50 border-border text-foreground font-mono text-xs min-h-[200px]"
                           />
                        </div>
                        <div className="space-y-2">
                           <Label className="text-foreground/80">Starter Code (Template)</Label>
                           <Textarea 
                              value={newChallenge.starterCode}
                              onChange={(e) => setNewChallenge({...newChallenge, starterCode: e.target.value})}
                              className="bg-muted/50 border-border text-foreground font-mono text-xs min-h-[200px]"
                           />
                        </div>
                      </div>

                      <div className="flex justify-end pt-4 border-t border-border">
                        <Button 
                          onClick={handlePublishChallenge} 
                          className="bg-primary hover:bg-primary text-primary-foreground"
                        >
                          <Code2 className="mr-2 h-4 w-4" />
                          Publish Challenge
                        </Button>
                      </div>
                    </CardContent>
                 </Card>
              </div>
            )}
            {activeTab === "settings" && (
              <div className="relative pb-24">

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                  {/* Platform Settings Card */}
                  <div>
                    <Card className="h-full bg-card border-border text-foreground overflow-hidden">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-foreground">
                          <div className="p-2 rounded-lg bg-primary/10 text-primary group-hover:text-primary transition-colors">
                            <Settings className="w-6 h-6" />
                          </div>
                          Platform
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="space-y-3">
                          <Label htmlFor="siteName" className="text-foreground/80 font-medium">Site Name</Label>
                          <Input 
                            id="siteName" 
                            value={settings.siteName} 
                            onChange={(e) => setSettings({...settings, siteName: e.target.value})}
                            className="bg-muted/50 border-border text-foreground focus:border-primary/30 focus:ring-ring transition-all h-11"
                          />
                        </div>
                        
                        <div className="space-y-6">
                          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border hover:border-border transition-colors">
                            <div className="space-y-1">
                              <Label className="text-base text-foreground font-medium">Maintenance Mode</Label>
                              <p className="text-xs text-muted-foreground">Disable user access</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`text-xs font-medium ${settings.maintenanceMode ? 'text-primary' : 'text-muted-foreground'}`}>
                                {settings.maintenanceMode ? 'ON' : 'OFF'}
                              </span>
                              <Switch 
                                checked={settings.maintenanceMode}
                                onCheckedChange={(checked) => setSettings({...settings, maintenanceMode: checked})}
                               
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border hover:border-border transition-colors">
                            <div className="space-y-1">
                              <Label className="text-base text-foreground font-medium">Registrations</Label>
                              <p className="text-xs text-muted-foreground">Allow new sign-ups</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`text-xs font-medium ${settings.allowRegistrations ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                                {settings.allowRegistrations ? 'OPEN' : 'CLOSED'}
                              </span>
                              <Switch 
                                checked={settings.allowRegistrations}
                                onCheckedChange={(checked) => setSettings({...settings, allowRegistrations: checked})}
                               
                              />
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Security Policy Card */}
                  <div>
                    <Card className="h-full bg-card border-border text-foreground overflow-hidden">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-foreground">
                          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                            <Shield className="w-6 h-6" />
                          </div>
                          Security
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="space-y-6">
                          <div className="space-y-4">
                            <div className="flex justify-between items-end">
                              <Label className="text-foreground/80 font-medium">Session Timeout</Label>
                              <div className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-mono border border-emerald-500/20">
                                {settings.sessionTimeout[0]} min
                              </div>
                            </div>
                            <Slider 
                              value={settings.sessionTimeout} 
                              onValueChange={(val) => setSettings({...settings, sessionTimeout: val})}
                              max={120} 
                              step={5}
                              className="py-2 [&>span:first-child]:bg-muted"
                            />
                            <div className="flex justify-between text-xs text-muted-foreground font-mono">
                              <span>5m</span>
                              <span>120m</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border hover:border-border transition-colors">
                          <div className="space-y-1">
                            <Label className="text-base text-foreground font-medium">Enforce 2FA</Label>
                            <p className="text-xs text-muted-foreground">Mandatory for admins</p>
                          </div>
                          <Switch 
                            checked={settings.enforce2FA}
                            onCheckedChange={(checked) => setSettings({...settings, enforce2FA: checked})}
                           
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Notifications Card */}
                  <div className="lg:col-span-2 xl:col-span-1">
                    <Card className="h-full bg-card border-border text-foreground hover:border-orange-500/30 transition-all duration-500 group overflow-hidden">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-foreground">
                          <div className="p-2 rounded-lg bg-orange-500/10 text-amber-700 dark:text-amber-400 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                            <Bell className="w-6 h-6" />
                          </div>
                          Notifications
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border hover:border-border transition-colors">
                          <div className="space-y-1">
                            <Label className="text-base text-foreground font-medium">Email Alerts</Label>
                            <p className="text-xs text-muted-foreground">Daily system reports</p>
                          </div>
                          <Switch 
                            checked={settings.emailNotifications}
                            onCheckedChange={(checked) => setSettings({...settings, emailNotifications: checked})}
                           
                          />
                        </div>

                        <div className="space-y-3">
                          <Label className="text-foreground/80 font-medium">System Announcement</Label>
                          <Textarea 
                            placeholder="Broadcast message to all users..." 
                            value={settings.systemAnnouncements}
                            onChange={(e) => setSettings({...settings, systemAnnouncements: e.target.value})}
                            className="bg-muted/50 border-border text-foreground min-h-[120px] focus:border-orange-500/50 focus:ring-orange-500/20 transition-all resize-none"
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Floating Action Bar */}
                <div className="fixed bottom-8 right-8 left-8 lg:left-64 z-40">
                  <div className="bg-card border border-border p-4 rounded-xl  flex items-center justify-between max-w-4xl mx-auto">
                    <span />
                    <div className="flex gap-4">
                      <Button 
                        variant="ghost" 
                        className="text-muted-foreground hover:text-foreground hover:bg-muted"
                        onClick={() => setSettings({
                          siteName: "Voke AI",
                          maintenanceMode: false,
                          allowRegistrations: true,
                          emailNotifications: true,
                          systemAnnouncements: "",
                          sessionTimeout: [30],
                          enforce2FA: false
                        })}
                      >
                        Reset Defaults
                      </Button>
                      <Button 
                        onClick={handleSaveSettings} 
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-2" />
                        Save Changes
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "locations" && (
              <div className="space-y-6">
                <Card className="bg-card border-border text-foreground">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-foreground">
                      <MapPin className="w-5 h-5 text-primary" />
                      Manage Monitored Locations
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex gap-4">
                      <Input 
                        placeholder="E.g., Pune, Mumbai, London" 
                        value={newLocationName}
                        onChange={(e) => setNewLocationName(e.target.value)}
                        className="bg-muted/50 border-border text-foreground flex-1"
                      />
                      <Button onClick={handleAddLocation} className="bg-primary hover:bg-primary text-primary-foreground">
                        <Plus className="w-4 h-4 mr-2" /> Add Location
                      </Button>
                    </div>

                    <div className="rounded-lg border border-border overflow-hidden">
                      <Table>
                        <TableHeader className="bg-muted/50">
                          <TableRow className="border-border">
                            <TableHead className="text-muted-foreground">Location Name</TableHead>
                            <TableHead className="text-muted-foreground">Status</TableHead>
                            <TableHead className="text-muted-foreground">Added On</TableHead>
                            <TableHead className="text-right text-muted-foreground">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isLoadingLocations ? (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Loading locations...</TableCell>
                            </TableRow>
                          ) : locations.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No locations tracked yet.</TableCell>
                            </TableRow>
                          ) : (
                            locations.map(loc => (
                              <TableRow key={loc.id} className="border-border hover:bg-muted">
                                <TableCell className="font-medium text-foreground">{loc.location_name}</TableCell>
                                <TableCell>
                                  <Switch 
                                    checked={loc.is_active}
                                    onCheckedChange={() => handleToggleLocation(loc.id, loc.is_active)}
                                   
                                  />
                                </TableCell>
                                <TableCell className="text-muted-foreground">{formatDate(loc.created_at)}</TableCell>
                                <TableCell className="text-right">
                                  <Button variant="ghost" size="icon" onClick={() => handleDeleteLocation(loc.id)} className="text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-400/10">
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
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
            )}

            {activeTab === "feedback" && (() => {
              const q = feedbackSearchQuery.toLowerCase().trim();
              const itemHasIssue = (f: any) =>
                hasReportedIssue(f.bugs_faced) || hasReportedIssue(f.input_issues);

              const collegeCount = feedbackEntries.filter((f) =>
                Boolean(f.collegeContext || (f.collegeLabel && f.collegeLabel !== "Platform Interview"))
              ).length;
              const bugCount = feedbackEntries.filter(itemHasIssue).length;
              const lowRatingCount = feedbackEntries.filter((f) => f.rating > 0 && f.rating <= 3).length;

              const filteredFeedback = feedbackEntries.filter((f) => {
                const isCollege = Boolean(f.collegeContext || (f.collegeLabel && f.collegeLabel !== "Platform Interview"));
                const hasBugs = itemHasIssue(f);
                if (feedbackFilter === "college" && !isCollege) return false;
                if (feedbackFilter === "bugs" && !hasBugs) return false;
                if (feedbackFilter === "low_rating" && f.rating > 3) return false;
                if (!q) return true;
                return (
                  (f.studentEmail || "").toLowerCase().includes(q) ||
                  (f.studentName || "").toLowerCase().includes(q) ||
                  (f.collegeLabel || "").toLowerCase().includes(q) ||
                  stripCollegePrefix(f.liked).toLowerCase().includes(q) ||
                  (f.improvements || "").toLowerCase().includes(q) ||
                  (f.bugs_faced || "").toLowerCase().includes(q) ||
                  (f.input_issues || "").toLowerCase().includes(q)
                );
              });

              const avgRating = feedbackEntries.length > 0
                ? (feedbackEntries.reduce((sum, f) => sum + (f.rating || 0), 0) / feedbackEntries.length).toFixed(1)
                : "0.0";
              const recommendable = feedbackEntries.filter((f) => f.recommended);
              const positiveCount = recommendable.filter((f) => isPositiveRecommendation(f.recommended)).length;
              const recommendPct = recommendable.length > 0
                ? Math.round((positiveCount / recommendable.length) * 100)
                : 0;

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <AdminStat label="Responses" value={feedbackEntries.length} note="After interviews" icon={MessageSquare} tone="blue" />
                    <AdminStat label="Average rating" value={avgRating} note="Out of 5" icon={Star} tone="amber" />
                    <AdminStat label="Would recommend" value={`${recommendPct}%`} note={`${positiveCount} of ${recommendable.length} who answered`} icon={ThumbsUp} tone="green" />
                    <AdminStat label="Bug reports" value={bugCount} note="Including mic problems" icon={Bug} tone="rose" />
                  </div>

                  {/* Clean Detailed Feedback Feed */}
                  <div className="admin-card overflow-hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-5 border-b border-border">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-bold text-foreground">All responses</h3>
                        <span className="text-xs text-muted-foreground tabular-nums">({filteredFeedback.length})</span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="inline-flex flex-wrap items-center rounded-lg bg-card border border-border p-0.5">
                          {[
                            { id: "all", label: `All (${feedbackEntries.length})` },
                            { id: "college", label: `Colleges (${collegeCount})` },
                            { id: "bugs", label: `Problems (${bugCount})` },
                            { id: "low_rating", label: `3 stars or less (${lowRatingCount})` },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setFeedbackFilter(tab.id as any)}
                              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                feedbackFilter === tab.id
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={fetchFeedback}
                          disabled={isLoadingFeedback}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs text-foreground/80 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFeedback ? "animate-spin" : ""}`} />
                          Refresh
                        </button>
                      </div>
                    </div>

                    {isLoadingFeedback ? (
                      <div className="py-14 text-center text-muted-foreground text-sm">Loading feedback...</div>
                    ) : filteredFeedback.length === 0 ? (
                      <div className="py-12 px-6 text-center space-y-3">
                        <p className="text-sm text-muted-foreground">
                          {feedbackEntries.length === 0
                            ? "No feedback responses found for this session."
                            : "No responses match your current filter."}
                        </p>
                        {feedbackEntries.length === 0 && (
                          <div className="space-y-3">
                            <button
                              type="button"
                              onClick={() => setShowFeedbackRlsHelp((prev) => !prev)}
                              className="text-xs text-muted-foreground hover:text-foreground/80 underline underline-offset-4 cursor-pointer"
                            >
                              {showFeedbackRlsHelp ? "Hide RLS instructions" : "Expecting older rows? Check Supabase RLS policy"}
                            </button>
                            {showFeedbackRlsHelp && (
                              <div className="max-w-xl mx-auto p-4 rounded-lg bg-card border border-border text-left text-xs text-foreground/80 space-y-2.5">
                                <p className="text-muted-foreground leading-relaxed">
                                  Historical <code className="px-1 py-0.5 rounded bg-card text-foreground">user_feedback</code> rows require a <code className="px-1 py-0.5 rounded bg-card text-foreground">SELECT</code> policy for your admin email{adminSessionEmail ? ` (${adminSessionEmail})` : ""}.
                                </p>
                                <div className="flex items-center gap-3 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const emailsForPolicy = adminSessionEmail && !ADMIN_EMAILS.includes(adminSessionEmail.toLowerCase())
                                        ? [...ADMIN_EMAILS, adminSessionEmail]
                                        : ADMIN_EMAILS;
                                      const sql = `DROP POLICY IF EXISTS "Admins can view feedback" ON public.user_feedback;\nCREATE POLICY "Admins can view feedback"\n  ON public.user_feedback FOR SELECT\n  USING (\n    lower(auth.jwt() ->> 'email') IN (\n      ${emailsForPolicy.map((e) => `'${e.toLowerCase()}'`).join(",\n      ")}\n    )\n  );`;
                                      navigator.clipboard.writeText(sql);
                                      toast.success("Copied SQL policy to clipboard");
                                    }}
                                    className="px-3 py-1.5 rounded-md bg-muted hover:bg-muted text-foreground font-medium text-xs cursor-pointer"
                                  >
                                    Copy SQL Policy
                                  </button>
                                  <a
                                    href="https://supabase.com/dashboard/project/qjytxvnszdfzvrlzcbzy/sql/new"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                  >
                                    Open SQL Editor <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {filteredFeedback.slice(0, visibleFeedbackCount).map((item) => {
                          const likedText = stripCollegePrefix(item.liked);
                          const hasCustomImprovement = !isDefaultImprovementText(item.improvements);
                          const realBug = hasReportedIssue(item.bugs_faced);
                          const realMicIssue = hasReportedIssue(item.input_issues);
                          const problems = [realBug && item.bugs_faced, realMicIssue && item.input_issues].filter(Boolean);
                          const details = [
                            { label: "Practised", value: Array.isArray(item.modes_practiced) ? item.modes_practiced.join(", ") : "" },
                            { label: "How it ran", value: item.technical_performance },
                            { label: "Difficulty", value: item.difficulty_level },
                            { label: "AI feedback", value: item.feedback_helpfulness },
                            { label: "Most useful", value: item.valuable_feedback_part },
                            { label: "Would recommend", value: item.recommended },
                          ].filter((d) => d.value);

                          return (
                            <article key={item.id} className="space-y-4 px-6 py-5">
                              <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-voke-100 text-sm font-semibold uppercase text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    {(item.studentName || item.studentEmail || "?")[0]}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold">{item.studentName || item.studentEmail}</p>
                                    <p className="truncate text-xs text-muted-foreground">
                                      {[item.studentEmail !== item.studentName && item.studentEmail, item.collegeLabel !== "Platform Interview" && item.collegeLabel].filter(Boolean).join(" · ")}
                                    </p>
                                  </div>
                                </div>
                                <div className="shrink-0 sm:text-right">
                                  <span className="flex gap-0.5 sm:justify-end" role="img" aria-label={`${item.rating} out of 5 stars`}>
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <Star key={n} className={n <= item.rating ? "h-4 w-4 fill-amber-500 text-amber-500" : "h-4 w-4 text-border"} />
                                    ))}
                                  </span>
                                  <p className="mt-1 text-xs text-muted-foreground" title={item.createdAt ? formatDate(item.createdAt) : undefined}>
                                    {item.createdAt ? formatRelativeTime(item.createdAt) : "Recent"}
                                  </p>
                                </div>
                              </header>

                              {(likedText || hasCustomImprovement) && (
                                <div className="grid gap-4 md:grid-cols-2">
                                  {likedText && (
                                    <div>
                                      <p className="text-xs font-medium text-muted-foreground">Liked</p>
                                      <p className="mt-1 text-sm leading-relaxed">{likedText}</p>
                                    </div>
                                  )}
                                  {hasCustomImprovement && (
                                    <div>
                                      <p className="text-xs font-medium text-muted-foreground">Could be better</p>
                                      <p className="mt-1 text-sm leading-relaxed">{item.improvements}</p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {problems.length > 0 && (
                                <div className="flex gap-2.5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
                                  <Bug className="mt-0.5 h-4 w-4 shrink-0" />
                                  <p><span className="font-semibold">Problem:</span> {problems.join(" · ")}</p>
                                </div>
                              )}

                              {details.length > 0 && (
                                <dl className="flex flex-wrap gap-2 text-xs">
                                  {details.map((d) => (
                                    <div key={d.label} className="flex gap-1.5 rounded-lg bg-muted px-2.5 py-1.5">
                                      <dt className="text-muted-foreground">{d.label}</dt>
                                      <dd className="font-medium">{d.value}</dd>
                                    </div>
                                  ))}
                                </dl>
                              )}
                            </article>
                          );
                        })}
                        {filteredFeedback.length > visibleFeedbackCount && (
                          <div className="px-5 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => setVisibleFeedbackCount(prev => prev + 25)}
                              className="text-xs font-medium text-primary hover:text-primary px-3 py-1.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                            >
                              Show more ({filteredFeedback.length - visibleFeedbackCount} remaining)
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

        </div>
    </AdminShell>
  );
};

export default AdminDashboard;
