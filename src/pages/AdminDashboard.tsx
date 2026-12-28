import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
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
import { TractionChartWidget } from "@/components/admin/TractionChartWidget";
import { InfluencerCampaignsTab } from "@/components/admin/InfluencerCampaignsTab";
import { VoiceUsageCard } from "@/components/admin/VoiceUsageCard";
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
  const diffDay = Math.floor(diffHour / 24);

  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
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
  const [activeTab, setActiveTab] = useState("overview");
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

  const recentInterviewSparkline = (() => {
    const dayKeys = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      return getISTDateKey(d);
    });
    const firstWindowKey = dayKeys[0];
    let running = Object.entries(interviewDailyCounts)
      .filter(([k]) => k < firstWindowKey)
      .reduce((acc, [, v]) => acc + v, 0);
    return dayKeys.map((k) => {
      running += interviewDailyCounts[k] || 0;
      return running;
    });
  })();

  const avgFeedbackRating = feedbackEntries.length > 0
    ? (feedbackEntries.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedbackEntries.length).toFixed(1)
    : "0.0";

  const stats = [
    { title: "Total Users", value: users.length.toString(), change: `Registered`, icon: Users, color: "text-blue-400", bg: "bg-blue-500/10", data: [40, 30, 45, 50, 65, 60, 70] },
    { title: "Partner Colleges", value: colleges.length.toString(), change: "Active", icon: GraduationCap, color: "text-indigo-400", bg: "bg-indigo-500/10", data: [2, 3, 4, 6, 8, 10, colleges.length] },
    {
      title: "Interviews Conducted",
      value: totalSessions.toString(),
      change: "Live DB",
      icon: Activity,
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
      data: recentInterviewSparkline.some((v) => v > 0) ? recentInterviewSparkline : [0, 0, 0, 0, 0, 0, totalSessions],
      subtitle: firstInterviewDate
        ? `Since ${formatDate(firstInterviewDate)}${interviewBreakdown ? ` • AI ${interviewBreakdown.aiTextAndPro} • Vid ${interviewBreakdown.video} • Peer ${interviewBreakdown.peer} • Col ${interviewBreakdown.college} • Elite ${interviewBreakdown.elite}` : ""}`
        : "All modules cumulative total",
      onSync: () => fetchSessionStats(true),
      isSyncing: isRecountingSessions
    },
    {
      title: "Total Feedbacks",
      value: feedbackEntries.length.toString(),
      change: "Responses",
      icon: Star,
      color: "text-amber-400",
      bg: "bg-amber-500/10",
      subtitle: feedbackEntries.length > 0 ? `Avg ${avgFeedbackRating} / 5 ★ rating` : "Post-interview submissions",
      data: [10, 20, 35, 50, 65, 80, feedbackEntries.length]
    },
  ];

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
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-500"></div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white p-4 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(124,58,237,0.1),transparent_70%)]" />
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative z-10 flex flex-col items-center text-center max-w-md p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl"
        >
          <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
            <Shield className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-3xl font-bold mb-2">Access Denied</h1>
          <p className="text-gray-400 mb-8">
            You do not have permission to access the Admin Portal. 
            This area is restricted to administrators only.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 w-full">
            <button className="flex-1 border border-white/10 hover:bg-white/5 text-white hover:text-white rounded-xl h-10 font-medium text-sm transition-colors flex items-center justify-center" onClick={() => navigate("/dashboard")}>
              Go to Dashboard
            </button>
            <Button className="flex-1 bg-red-600 hover:bg-red-700" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-[#09090b] text-white flex overflow-hidden font-sans selection:bg-sky-500/30">
      {/* Sidebar */}
      <aside className="w-72 bg-zinc-950 border-r border-white/10 flex flex-col relative z-20 shrink-0">
        <div className="p-8 flex items-center gap-3">
          <img 
            src="/images/voke_logo.png" 
            alt="Voke Logo" 
            className="w-10 h-10 object-contain"
          />
          <div>
            <span className="text-xl font-bold tracking-tight text-white block leading-none">Voke</span>
            <span className="text-xs text-gray-400 uppercase tracking-wider font-medium">Admin Portal</span>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-1.5">
          {[
            { id: "overview", label: "Overview", icon: LayoutDashboard },
            { id: "feedback", label: "Interview Feedback", icon: Star },
            { id: "ambassadors", label: "Campus Ambassadors", icon: Award },
            { id: "campaigns", label: "Influencer Campaigns", icon: Megaphone },
            { id: "colleges", label: "Partner Colleges", icon: GraduationCap },
            { id: "analytics", label: "Analytics", icon: TrendingUp },
            { id: "users", label: "User Management", icon: Users },
            { id: "community", label: "Community", icon: MessageSquare },
            { id: "challenges", label: "Daily Challenges", icon: Code2 },
            { id: "locations", label: "Job Locations", icon: MapPin },
            { id: "settings", label: "System Settings", icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-colors cursor-pointer ${
                activeTab === item.id 
                  ? "bg-sky-600 text-white" 
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="font-medium text-sm">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-6 border-t border-white/10">
          <div className="flex items-center gap-3 mb-6 px-2">
            <Avatar className="h-10 w-10 border-2 border-sky-500/30">
              <AvatarImage src="https://github.com/shadcn.png" />
              <AvatarFallback>AD</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">Admin User</p>
              <p className="text-xs text-gray-500 truncate">{ADMIN_EMAIL}</p>
            </div>
          </div>
          <Button 
            variant="destructive" 
            className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20" 
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative z-10">
        {/* Header */}
        <header className="h-20 flex items-center justify-between px-8 sticky top-0 z-30 bg-[#09090b]/95 border-b border-white/5">
          <div>
            <h2 className="text-2xl font-bold capitalize tracking-tight">{activeTab}</h2>
            <p className="text-sm text-gray-500">Welcome back, here's what's happening today.</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input 
                placeholder={
                  activeTab === "colleges"
                    ? "Search colleges, domains, admins..."
                    : activeTab === "analytics"
                      ? "Search activities..."
                      : activeTab === "feedback"
                        ? "Search feedback, email, drive, bugs..."
                        : "Search by name, email..."
                } 
                value={
                  activeTab === "colleges"
                    ? collegeSearchQuery
                    : activeTab === "analytics"
                      ? analyticsSearchQuery
                      : activeTab === "feedback"
                        ? feedbackSearchQuery
                        : searchQuery
                }
                onChange={(e) => {
                  if (activeTab === "colleges") {
                    setCollegeSearchQuery(e.target.value);
                  } else if (activeTab === "analytics") {
                    setAnalyticsSearchQuery(e.target.value);
                  } else if (activeTab === "feedback") {
                    setFeedbackSearchQuery(e.target.value);
                  } else {
                    setSearchQuery(e.target.value);
                  }
                }}
                className="pl-10 bg-white/5 border-white/10 text-sm w-64 rounded-full focus:bg-white/10 transition-all"
              />
            </div>
            <Button variant="ghost" size="icon" className="rounded-full hover:bg-white/10 relative">
              <Bell className="h-5 w-5 text-gray-400" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            </Button>
          </div>
        </header>

        <div className="p-8 space-y-8">
            {activeTab === "overview" && (
              <div className="space-y-8">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {stats.map((stat, i) => (
                    <div
                      key={i}
                      className="group relative overflow-hidden rounded-2xl bg-zinc-900/70 border border-white/10 p-6 hover:bg-zinc-900 transition-colors"
                    >
                      <div className="flex justify-between items-start mb-4 relative z-10">
                        <div className={`p-3 rounded-xl ${stat.bg}`}>
                          <stat.icon className={`w-6 h-6 ${stat.color}`} />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(stat as any).onSync && (
                            <button
                              type="button"
                              onClick={(stat as any).onSync}
                              disabled={(stat as any).isSyncing}
                              title="Full recount across all interview modules in DB"
                              className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-gray-300 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${(stat as any).isSyncing ? 'animate-spin' : ''}`} />
                            </button>
                          )}
                          <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                            stat.change.startsWith('+') || stat.change === 'Stable' || stat.change === 'Active' || stat.change === 'Registered' || stat.change === 'Live DB' || stat.change === 'Responses'
                              ? 'bg-green-500/10 text-green-400' 
                              : 'bg-red-500/10 text-red-400'
                          }`}>
                            {stat.change}
                          </span>
                        </div>
                      </div>
                      <div className="space-y-1 relative z-10">
                        <h3 className="text-3xl font-bold text-white tabular-nums">{stat.value}</h3>
                        <p className="text-sm text-gray-400">{stat.title}</p>
                        {(stat as any).subtitle && (
                          <p className="text-[11px] text-gray-500 truncate" title={(stat as any).subtitle}>
                            {(stat as any).subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Charts Section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2">
                    <TractionChartWidget 
                      users={users} 
                      waitlist={waitlist} 
                      totalSessions={totalSessions} 
                      activities={activities}
                      interviewDailyCounts={interviewDailyCounts}
                      firstInterviewDate={firstInterviewDate}
                    />
                  </div>

                  <Card className="bg-zinc-900/60 border-white/10 text-white">
                    <CardHeader>
                      <CardTitle className="text-white">System Logs</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {[
                          { time: "10:42", msg: "Server started", type: "success" },
                          { time: "10:45", msg: "High memory usage", type: "warning" },
                          { time: "10:48", msg: "User #12345 reset password", type: "info" },
                          { time: "10:55", msg: "DB Connection timeout", type: "error" },
                          { time: "10:55", msg: "DB Connection restored", type: "success" },
                        ].map((log, i) => (
                          <div key={i} className="flex gap-3 items-start text-sm group">
                            <span className="text-gray-500 font-mono text-xs mt-0.5">{log.time}</span>
                            <div className="flex-1">
                              <p className={`font-medium ${
                                log.type === 'success' ? 'text-green-400' :
                                log.type === 'warning' ? 'text-yellow-400' :
                                log.type === 'error' ? 'text-red-400' : 'text-blue-400'
                              }`}>
                                {log.type.toUpperCase()}
                              </p>
                              <p className="text-gray-400 text-xs group-hover:text-gray-300 transition-colors">{log.msg}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Recent Users Table */}
                <Card className="bg-zinc-900/60 border-white/10 text-white overflow-hidden">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-white">Recent Registrations</CardTitle>
                    <Button variant="ghost" size="sm" className="text-sky-400 hover:text-sky-300">View All</Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-white/10 hover:bg-white/5">
                          <TableHead className="text-gray-400">User</TableHead>
                          <TableHead className="text-gray-400">Status</TableHead>
                          <TableHead className="text-gray-400">Last Seen / Revisits</TableHead>
                          <TableHead className="text-gray-400">Location</TableHead>
                          <TableHead className="text-gray-400">Joined</TableHead>
                          <TableHead className="text-right text-gray-400">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {isLoadingUsers ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-8 text-gray-400">Loading...</TableCell>
                          </TableRow>
                        ) : users.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-8 text-gray-400">No recent registrations</TableCell>
                          </TableRow>
                        ) : (
                          users.slice(0, 5).map((user) => {
                            const summary = getUserActivitySummary(user);
                            return (
                              <TableRow 
                                key={user.id} 
                                className="border-white/10 hover:bg-white/5 cursor-pointer transition-colors"
                                onClick={() => navigate(`/admin/users/${user.id}`)}
                              >
                                <TableCell>
                                  <div className="flex items-center gap-3">
                                    <Avatar className="h-8 w-8 border border-white/10">
                                      <AvatarFallback className="bg-sky-500/20 text-sky-300">{(user.full_name || "U")[0]}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                      <p className="font-medium text-gray-200">{user.full_name || "Unknown User"}</p>
                                      <p className="text-xs text-gray-500">{user.email}</p>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge 
                                    variant="outline" 
                                    className="bg-green-500/10 text-green-400 border-0"
                                  >
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                    Active
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-200">
                                      <span className={`w-2 h-2 rounded-full ${summary.isOnlineNow ? "bg-emerald-400 animate-pulse" : "bg-gray-500"}`} />
                                      <span>{formatRelativeTime(summary.lastSeenDate)}</span>
                                    </div>
                                    <div className="text-[10px] text-gray-400">
                                      {summary.hasRevisited ? (
                                        <span className="text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded">
                                          Revisited ({summary.sessionsCount} visits)
                                        </span>
                                      ) : (
                                        <span className="text-gray-500">1 visit</span>
                                      )}
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="text-gray-400">
                                  {summary.location}
                                </TableCell>
                                <TableCell className="text-gray-400">{formatDate(user.created_at)}</TableCell>
                                <TableCell className="text-right">
                                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-white hover:bg-white/10">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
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
                {/* Stats Summary Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-5 flex items-center gap-4">
                    <div className="p-3.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wider">Registered Colleges</p>
                      <h3 className="text-2xl font-bold text-white mt-0.5">{colleges.length} Institutions</h3>
                      <p className="text-[11px] text-blue-400/80 mt-0.5">Active Campus Partnerships</p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/5 border border-white/10 p-5 flex items-center gap-4">
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wider">Mapped Student Domains</p>
                      <h3 className="text-2xl font-bold text-white mt-0.5">
                        {colleges.reduce((acc, c) => acc + (c.domains?.length || 0), 0)} Domains
                      </h3>
                      <p className="text-[11px] text-emerald-400/80 mt-0.5">Auto-roster domain verification</p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/5 border border-white/10 p-5 flex items-center gap-4">
                    <div className="p-3.5 rounded-xl bg-violet-500/10 text-violet-400 border border-violet-500/20">
                      <Users className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wider">Total Student Capacity</p>
                      <h3 className="text-2xl font-bold text-white mt-0.5">
                        {colleges.reduce((acc, c) => acc + (c.totalStudentSlots || 500), 0).toLocaleString()} Slots
                      </h3>
                      <p className="text-[11px] text-violet-400/80 mt-0.5">AI assessment drive quota</p>
                    </div>
                  </div>
                </div>

                {/* College Directory Card */}
                <Card className="bg-zinc-900/60 border-white/10 text-white overflow-hidden">
                  <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-white">
                        <Building2 className="w-5 h-5 text-blue-400" />
                        Partner Colleges & Universities
                        <span className="ml-2 px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-xs text-blue-400 font-medium">
                          {colleges.length} Total
                        </span>
                      </CardTitle>
                      <p className="text-xs text-gray-400 mt-1">
                        View registered institutions, verified email domains, admin login accounts, and manage campus access.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={fetchColleges}
                        className="border border-white/10 hover:bg-white/5 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      >
                        Refresh
                      </button>
                      <Button
                        onClick={() => window.open("/college/auth?mode=register", "_blank")}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-xs px-3.5 py-1.5 h-auto rounded-lg shadow-lg shadow-blue-600/20 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Onboard New College
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-xl border border-white/10 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-white/5">
                          <TableRow className="border-white/10 hover:bg-white/5">
                            <TableHead className="text-gray-300">College / University</TableHead>
                            <TableHead className="text-gray-300">Official Email Domains</TableHead>
                            <TableHead className="text-gray-300">Admin Account</TableHead>
                            <TableHead className="text-gray-300">Location & Scale</TableHead>
                            <TableHead className="text-gray-300">Partnership Tier</TableHead>
                            <TableHead className="text-right text-gray-300">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isLoadingColleges ? (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center py-12 text-gray-400">
                                <div className="flex flex-col items-center justify-center gap-2">
                                  <GraduationCap className="w-6 h-6 animate-pulse text-blue-400" />
                                  <p className="text-sm">Loading partner colleges...</p>
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : filteredColleges.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center py-12 text-gray-400">
                                <div className="flex flex-col items-center justify-center gap-2">
                                  <Building2 className="w-8 h-8 text-gray-600" />
                                  <p className="text-sm font-medium">No matching colleges found</p>
                                  <p className="text-xs text-gray-500">
                                    {collegeSearchQuery ? "Try a different search query." : "No partner colleges registered yet."}
                                  </p>
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : (
                            filteredColleges.map((college) => (
                              <TableRow
                                key={college.id}
                                className="border-white/10 hover:bg-white/5 transition-colors group"
                              >
                                <TableCell className="font-medium text-gray-200">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border border-blue-500/30 flex items-center justify-center text-blue-300 font-bold text-xs shrink-0">
                                      {college.shortName ? college.shortName.slice(0, 3) : "COL"}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-white truncate">{college.name}</span>
                                        {college.shortName && (
                                          <Badge variant="outline" className="bg-white/5 border-white/10 text-[10px] text-gray-300 py-0 px-1.5">
                                            {college.shortName}
                                          </Badge>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                                        <span className="font-mono text-[11px] text-gray-500">slug: {college.slug}</span>
                                      </div>
                                    </div>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div className="flex flex-wrap gap-1 max-w-[200px]">
                                    {college.domains && college.domains.length > 0 ? (
                                      college.domains.map((d, i) => (
                                        <Badge
                                          key={i}
                                          variant="secondary"
                                          className="bg-blue-500/10 text-blue-300 border border-blue-500/20 text-[10px] py-0 px-1.5 font-mono"
                                        >
                                          @{d}
                                        </Badge>
                                      ))
                                    ) : (
                                      <span className="text-xs text-gray-500">No domains</span>
                                    )}
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div>
                                    <p className="text-xs font-medium text-gray-200">{college.adminName || "Placement Coordinator"}</p>
                                    <p className="text-xs text-gray-400 font-mono mt-0.5">{college.adminEmail}</p>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div>
                                    <div className="flex items-center gap-1.5 text-xs text-gray-300">
                                      <Users className="w-3.5 h-3.5 text-gray-500" />
                                      <span>{(college.totalStudentSlots || 500).toLocaleString()} Slots</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5">
                                      <MapPin className="w-3.5 h-3.5 text-gray-500" />
                                      <span className="truncate max-w-[140px]">{college.location || "India"}</span>
                                    </div>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div>
                                    <Badge className="bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-[11px] font-normal">
                                      {college.tier || "Enterprise Campus Partner"}
                                    </Badge>
                                    <p className="text-[10px] text-gray-500 mt-1">
                                      {college.contractPeriod || "2025 - 2026 Academic Year"}
                                    </p>
                                  </div>
                                </TableCell>

                                <TableCell className="text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2.5 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 text-xs cursor-pointer"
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
                                      title="Open College Dashboard"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 mr-1" />
                                      Portal
                                    </Button>

                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                      onClick={() => setCollegeToDelete(college)}
                                      disabled={deletingCollegeId === college.id}
                                      title="Delete College"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                {/* Delete College Confirmation Modal */}
                {collegeToDelete && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-zinc-900 border border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">
                          <Trash2 className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-white">Delete Registered College?</h3>
                          <p className="text-xs text-gray-400">This action cannot be undone.</p>
                        </div>
                      </div>

                      <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2 text-sm text-gray-300">
                        <p>
                          You are about to remove <strong className="text-white">{collegeToDelete.name}</strong> ({collegeToDelete.shortName || collegeToDelete.slug}) from the Voke University Network.
                        </p>
                        <ul className="text-xs text-gray-400 space-y-1 list-disc list-inside">
                          <li>Admin account: <code className="text-gray-300 font-mono">{collegeToDelete.adminEmail}</code></li>
                          <li>Domains: <code className="text-gray-300 font-mono">@{collegeToDelete.domains?.join(", @")}</code></li>
                          <li>Students from this domain will no longer be auto-rostered to this college.</li>
                        </ul>
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-2">
                        <Button
                          variant="ghost"
                          onClick={() => setCollegeToDelete(null)}
                          disabled={deletingCollegeId === collegeToDelete.id}
                          className="hover:bg-white/5 text-gray-300 hover:text-white text-xs cursor-pointer"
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
                  <VoiceUsageCard />
                  {/* Analytics Control Bar */}
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white/5 border border-white/10 p-4 rounded-2xl">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-200">Analytics Scope</h3>
                      <p className="text-xs text-gray-400">Real database telemetry across all tracked visits, signups, and interviews</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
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
                                ? "bg-sky-600 text-white shadow-sm"
                                : "text-gray-400 hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 bg-black/30 px-4 py-2 rounded-xl border border-white/5">
                        <Label htmlFor="new-users-toggle" className="text-xs font-semibold text-gray-300 cursor-pointer">
                          New Users Only (Registered ≤ 7 Days)
                        </Label>
                        <Switch
                          id="new-users-toggle"
                          checked={newUsersOnly}
                          onCheckedChange={setNewUsersOnly}
                          className="data-[state=checked]:bg-sky-600"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => { fetchAnalytics(); fetchUsers(); fetchSessionStats(); }}
                        className="border-white/10 bg-white/5 hover:bg-white/10 text-gray-200 h-9 rounded-xl text-xs gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAnalytics ? 'animate-spin' : ''}`} />
                        Refresh
                      </Button>
                    </div>
                  </div>
                {/* Metrics Summary Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    {
                      title: "Total Page Views",
                      value: pageViewsCount,
                      desc: `${activities.length} total tracked events in DB`,
                      icon: Activity,
                      color: "text-sky-400",
                      bg: "bg-sky-500/10"
                    },
                    {
                      title: "Total Visits",
                      value: visitsCount,
                      desc: "Unique browsing sessions recorded",
                      icon: Database,
                      color: "text-blue-400",
                      bg: "bg-blue-500/10"
                    },
                    {
                      title: "Unique Tracked Users",
                      value: uniqueUsersSet.size,
                      desc: `${scopedUsers.length} registered in profiles (${users.length} total)`,
                      icon: Users,
                      color: "text-emerald-400",
                      bg: "bg-emerald-500/10"
                    },
                    {
                      title: "Interviews (Period)",
                      value: totalInterviewsInRange,
                      desc: `${totalSessions} total conducted across all modules`,
                      icon: Award,
                      color: "text-amber-400",
                      bg: "bg-amber-500/10"
                    }
                  ].map((card, i) => (
                    <Card key={i} className="bg-white/5 border-white/10 text-white shadow-xl overflow-hidden group hover:bg-white/10 transition-all duration-300">
                      <CardContent className="p-6 relative">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="text-sm font-medium text-gray-400">{card.title}</p>
                            <h3 className="text-3xl font-extrabold text-white mt-2 tracking-tight tabular-nums">{card.value}</h3>
                          </div>
                          <div className={`p-3 rounded-2xl ${card.color} ${card.bg} group-hover:scale-110 transition-transform duration-300`}>
                            <card.icon className="w-6 h-6" />
                          </div>
                        </div>
                        <p className="text-xs text-gray-500 mt-4">{card.desc}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Main Activity Chart */}
                <Card className="bg-zinc-900/60 border-white/10 text-white shadow-xl">
                  <CardHeader>
                    <CardTitle className="text-xl font-bold text-white flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-sky-400" />
                      Web Activity Trends
                    </CardTitle>
                    <p className="text-xs text-gray-400">Daily IST breakdown of page views, unique visits, signups, and interviews</p>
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
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorVisits" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorInterviewsTrend" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickLine={false} />
                        <YAxis stroke="#6b7280" fontSize={11} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#09090b', borderColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: '12px' }} />
                        <Area type="monotone" dataKey="Page Views" stroke="#8b5cf6" fillOpacity={1} fill="url(#colorPageViews)" strokeWidth={2} />
                        <Area type="monotone" dataKey="Unique Visits" stroke="#3b82f6" fillOpacity={1} fill="url(#colorVisits)" strokeWidth={2} />
                        <Area type="monotone" dataKey="Interviews" stroke="#10b981" fillOpacity={1} fill="url(#colorInterviewsTrend)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                {/* Popular Breakdown Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Top Pages */}
                  <Card className="bg-white/5 border-white/10 text-white shadow-xl">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold text-white">Top Pages Visited</CardTitle>
                      <p className="text-xs text-gray-400">Routes with highest hit rates</p>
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
                            return <p className="text-sm text-gray-500 py-4 text-center">No page views recorded yet</p>;
                          }

                          return sorted.map((page, index) => (
                            <div key={index} className="space-y-1.5">
                              <div className="flex justify-between text-sm">
                                <span className="font-mono text-gray-300 truncate max-w-[80%]">{page.path}</span>
                                <span className="font-bold text-sky-400">{page.count} hits</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-sky-600 h-full rounded-full transition-all duration-500" 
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
                  <Card className="bg-white/5 border-white/10 text-white shadow-xl">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold text-white">User Demographics (Locations)</CardTitle>
                      <p className="text-xs text-gray-400">Total users grouped by country and city</p>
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
                            return <p className="text-sm text-gray-500 py-4 text-center">No location data recorded yet</p>;
                          }

                          return sorted.map((item, index) => (
                            <div key={index} className="space-y-1.5">
                              <div className="flex justify-between text-sm">
                                <span className="font-medium text-gray-300 truncate max-w-[80%]">{item.loc}</span>
                                <span className="font-bold text-emerald-400">{item.count} user{item.count > 1 ? 's' : ''}</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div 
                                  className="bg-emerald-600 h-full rounded-full transition-all duration-500" 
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
                <Card className="bg-white/5 border-white/10 text-white shadow-xl">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                        <Users className="w-5 h-5 text-emerald-400" />
                        User Engagement Summary
                      </CardTitle>
                      <p className="text-xs text-gray-400">Complete list of registered users and visitors, total visits (sessions), page views/actions, and last active time</p>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="border-white/10 hover:bg-white/5">
                            <TableHead className="text-gray-400">User / Visitor</TableHead>
                            <TableHead className="text-gray-400">Total Visits (Sessions)</TableHead>
                            <TableHead className="text-gray-400">Total Page Views</TableHead>
                            <TableHead className="text-gray-400">Location</TableHead>
                            <TableHead className="text-gray-400">Total Time Spent</TableHead>
                            <TableHead className="text-gray-400">Last Active</TableHead>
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
                                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                                    No users found
                                  </TableCell>
                                </TableRow>
                              );
                            }

                            return (
                              <>
                                {breakdown.slice(0, visibleEngagementCount).map((userBreakdown, index) => (
                                  <TableRow key={userBreakdown.userId || userBreakdown.email || index} className="border-white/10 hover:bg-white/5">
                                    <TableCell className="font-medium text-gray-300">
                                      {userBreakdown.userId ? (() => {
                                        const profile = usersById.get(userBreakdown.userId);
                                        const displayName = profile?.full_name 
                                          ? `${profile.full_name} (${userBreakdown.email})` 
                                          : (userBreakdown.name ? `${userBreakdown.name} (${userBreakdown.email})` : userBreakdown.email);
                                        return (
                                          <button
                                            onClick={() => navigate(`/admin/users/${userBreakdown.userId}`)}
                                            className="text-sky-400 hover:text-sky-300 hover:underline font-semibold text-left transition-colors cursor-pointer"
                                          >
                                            {displayName}
                                          </button>
                                        );
                                      })() : (
                                        <span className="text-gray-500 italic">{userBreakdown.email}</span>
                                      )}
                                    </TableCell>
                                    <TableCell className="font-bold text-sky-400">
                                      <div className="space-y-0.5">
                                        <div className="text-sky-300 font-bold">{userBreakdown.visitCount} visits</div>
                                        {userBreakdown.visitCount > 1 && (
                                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 text-[10px] border-0 py-0 px-1.5 font-medium">
                                            Revisited
                                          </Badge>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-gray-300 text-sm">
                                      {userBreakdown.pageViews} hits
                                    </TableCell>
                                    <TableCell className="text-gray-300 text-sm">
                                      {userBreakdown.location || 'Unknown'}
                                    </TableCell>
                                    <TableCell className="text-gray-300 font-mono text-sm">
                                      {formatDuration(userBreakdown.totalDuration)}
                                    </TableCell>
                                    <TableCell className="text-gray-400 text-sm">
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5 font-medium">
                                          <span className={`w-2 h-2 rounded-full ${
                                            Date.now() - new Date(userBreakdown.lastActive).getTime() < 5 * 60 * 1000 
                                              ? "bg-emerald-400" 
                                              : "bg-gray-500"
                                          }`} />
                                          <span className="text-gray-200">{formatRelativeTime(userBreakdown.lastActive)}</span>
                                        </div>
                                        <div className="text-[11px] text-gray-500 font-mono">
                                          {new Date(userBreakdown.lastActive).toLocaleString('en-GB')}
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))}
                                {breakdown.length > visibleEngagementCount && (
                                  <TableRow className="border-white/10">
                                    <TableCell colSpan={6} className="text-center py-3">
                                      <button
                                        type="button"
                                        onClick={() => setVisibleEngagementCount(prev => prev + 50)}
                                        className="text-xs font-medium text-sky-400 hover:text-sky-300 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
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
                <Card className="bg-white/5 border-white/10 text-white shadow-xl">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg font-bold text-white">Activity Logs</CardTitle>
                      <p className="text-xs text-gray-400">Granular view of user activities on the website</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400 mr-1">Filter Type:</span>
                      <Select value={analyticsFilterEvent} onValueChange={setAnalyticsFilterEvent}>
                        <SelectTrigger className="w-[180px] bg-white/5 border-white/10 text-gray-300 rounded-xl">
                          <SelectValue placeholder="Event Type" />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-950 border-white/10 text-white rounded-xl">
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
                      <div className="py-20 text-center text-gray-400">Loading activity logs...</div>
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
                        return <div className="py-20 text-center text-gray-500">No matching activities found</div>;
                      }

                      return (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow className="border-white/10 hover:bg-white/5">
                                <TableHead className="text-gray-400 w-[240px]">User</TableHead>
                                <TableHead className="text-gray-400">Event</TableHead>
                                <TableHead className="text-gray-400">Path</TableHead>
                                <TableHead className="text-gray-400">Time</TableHead>
                                <TableHead className="text-right text-gray-400 w-[120px]">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filtered.slice(0, visibleActivityCount).map((activity) => {
                                const isExpanded = expandedActivityId === activity.id;
                                const isGuest = !activity.user_email;
                                
                                let badgeColor = "bg-gray-500/10 text-gray-400";
                                if (activity.event_type === "waitlist_signup") badgeColor = "bg-green-500/10 text-green-400";
                                else if (activity.event_type === "auth_login" || activity.event_type === "user_signup") badgeColor = "bg-blue-500/10 text-blue-400";
                                else if (activity.event_type === "pricing_upgrade_success") badgeColor = "bg-yellow-500/10 text-yellow-400";
                                else if (activity.event_type === "pricing_upgrade_click") badgeColor = "bg-amber-500/10 text-amber-400";
                                else if (activity.event_type === "interview_start" || activity.event_type === "interview_complete") badgeColor = "bg-blue-500/10 text-blue-400";

                                return (
                                  <>
                                    <TableRow 
                                      key={activity.id} 
                                      className="border-white/10 hover:bg-white/5 transition-colors"
                                    >
                                      <TableCell className="font-medium text-gray-300">
                                        {isGuest ? (
                                          <span className="text-gray-500 italic">Guest User</span>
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
                                      <TableCell className="font-mono text-xs text-gray-400">
                                        {activity.page_path}
                                      </TableCell>
                                      <TableCell className="text-gray-400 text-sm">
                                        {new Date(activity.created_at).toLocaleString('en-GB')}
                                      </TableCell>
                                      <TableCell className="text-right">
                                        <Button 
                                          variant="ghost" 
                                          size="sm" 
                                          onClick={() => setExpandedActivityId(isExpanded ? null : activity.id)}
                                          className="text-sky-400 hover:text-white hover:bg-sky-600/20 rounded-lg text-xs"
                                        >
                                          {isExpanded ? "Hide Details" : "View Details"}
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                    {isExpanded && (
                                      <TableRow className="bg-white/[0.01] hover:bg-white/[0.01]">
                                        <TableCell colSpan={5} className="py-4 px-6 border-white/5">
                                          <div className="bg-black/50 p-4 rounded-xl border border-white/5 space-y-3 font-sans text-xs text-left">
                                            <div>
                                              <span className="font-semibold text-gray-400 block mb-1">User Agent (Browser & Device)</span>
                                              <p className="text-gray-300 bg-white/5 p-2 rounded-lg font-mono truncate">{activity.user_agent || "Unknown"}</p>
                                            </div>
                                            <div>
                                              <span className="font-semibold text-gray-400 block mb-1">Payload Details (action_details)</span>
                                              <pre className="text-emerald-400 bg-white/5 p-3 rounded-lg overflow-x-auto font-mono text-[11px] leading-relaxed">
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
                                <TableRow className="border-white/10">
                                  <TableCell colSpan={5} className="text-center py-3">
                                    <button
                                      type="button"
                                      onClick={() => setVisibleActivityCount(prev => prev + 50)}
                                      className="text-xs font-medium text-sky-400 hover:text-sky-300 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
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
                <Card className="bg-zinc-900/60 border-white/10 text-white">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-white">
                      <Users className="w-5 h-5 text-blue-400" />
                      User Management
                      <span className="ml-2 px-2.5 py-0.5 rounded-full bg-white/10 text-xs text-gray-400 font-normal">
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
                        <SelectTrigger className="w-[160px] bg-white/5 border-white/10 text-white h-9 text-xs">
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
                      <button onClick={fetchUsers} className="border border-white/10 hover:bg-white/5 text-gray-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                        Refresh List
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-md border border-white/10 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-white/5">
                          <TableRow className="border-white/10 hover:bg-white/5">
                            <TableHead className="text-gray-300 cursor-pointer hover:text-white" onClick={() => requestSort('full_name')}>
                              Name {sortConfig?.key === 'full_name' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-gray-300 cursor-pointer hover:text-white" onClick={() => requestSort('email')}>
                              Email {sortConfig?.key === 'email' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-gray-300 cursor-pointer hover:text-white" onClick={() => requestSort('created_at')}>
                              Joined Date {sortConfig?.key === 'created_at' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                            </TableHead>
                            <TableHead className="text-gray-300">Last Seen & Retention</TableHead>
                            <TableHead className="text-gray-300">Location</TableHead>
                            <TableHead className="text-gray-300">Status</TableHead>
                            <TableHead className="text-right text-gray-300">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isLoadingUsers ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center py-8 text-gray-400">
                                Loading users...
                              </TableCell>
                            </TableRow>
                          ) : sortedUsers.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center py-8 text-gray-400">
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
                                    className="border-white/10 hover:bg-white/5 cursor-pointer transition-colors"
                                    onClick={() => navigate(`/admin/users/${user.id}`)}
                                  >
                                    <TableCell className="font-medium text-gray-200">
                                      {user.full_name || "N/A"}
                                    </TableCell>
                                    <TableCell className="text-gray-400">{user.email || "N/A"}</TableCell>
                                    <TableCell className="text-gray-400">
                                      {formatDate(user.created_at)}
                                    </TableCell>
                                    <TableCell>
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-200">
                                          <span className={`w-2 h-2 rounded-full ${summary.isOnlineNow ? "bg-emerald-400" : "bg-gray-500"}`} />
                                          <span>{formatRelativeTime(summary.lastSeenDate)}</span>
                                        </div>
                                        <div className="text-[10px] text-gray-400">
                                          {summary.hasRevisited ? (
                                            <span className="text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded">
                                              Revisited ({summary.sessionsCount} visits)
                                            </span>
                                          ) : (
                                            <span className="text-gray-500">1 visit</span>
                                          )}
                                        </div>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-gray-400">
                                      {summary.location}
                                    </TableCell>
                                    <TableCell>
                                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-0">
                                        Active
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-red-400">
                                        <Trash2 className="w-4 h-4" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                              {sortedUsers.length > visibleUsersCount && (
                                <TableRow className="border-white/10">
                                  <TableCell colSpan={7} className="text-center py-3">
                                    <button
                                      type="button"
                                      onClick={() => setVisibleUsersCount(prev => prev + 50)}
                                      className="text-xs font-medium text-sky-400 hover:text-sky-300 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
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

            {activeTab === "community" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <Card className="bg-zinc-900/60 border-white/10 text-white">
                    <CardContent className="p-6 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400">
                        <MessageSquare className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Total Posts</p>
                        <h3 className="text-2xl font-bold text-white">1,234</h3>
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="bg-zinc-900/60 border-white/10 text-white">
                    <CardContent className="p-6 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-red-500/10 text-red-400">
                        <Flag className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Reported Content</p>
                        <h3 className="text-2xl font-bold text-white">15</h3>
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="bg-zinc-900/60 border-white/10 text-white">
                    <CardContent className="p-6 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
                        <Activity className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-400">Active Users</p>
                        <h3 className="text-2xl font-bold text-white">423</h3>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card className="bg-zinc-900/60 border-white/10 text-white">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-white">
                      <Flag className="w-5 h-5 text-red-400" />
                      Moderation Queue
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader className="bg-white/5">
                        <TableRow className="border-white/10 hover:bg-white/5">
                          <TableHead className="text-gray-300">Author</TableHead>
                          <TableHead className="text-gray-300">Content</TableHead>
                          <TableHead className="text-gray-300">Reason</TableHead>
                          <TableHead className="text-gray-300">Time</TableHead>
                          <TableHead className="text-right text-gray-300">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {[
                          { id: 1, author: "SpamBot9000", content: "Buy cheap crypto now!!!", reason: "Spam", time: "10m ago" },
                          { id: 2, author: "AngryUser", content: "This platform sucks...", reason: "Harassment", time: "1h ago" },
                        ].map((item) => (
                          <TableRow key={item.id} className="border-white/10 hover:bg-white/5">
                            <TableCell className="font-medium text-gray-200">{item.author}</TableCell>
                            <TableCell className="text-gray-400 max-w-xs truncate">{item.content}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="bg-red-500/10 text-red-400 border-0">
                                {item.reason}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-gray-400">{item.time}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button variant="ghost" size="sm" className="text-green-400 hover:bg-green-500/10">
                                  <CheckCircle2 className="w-4 h-4" />
                                </Button>
                                <Button variant="ghost" size="sm" className="text-red-400 hover:bg-red-500/10">
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                                <Button variant="ghost" size="sm" className="text-gray-400 hover:bg-white/10">
                                  <Ban className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === "blogs" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Create Blog Form */}
                  <div className="lg:col-span-2 space-y-6">
                    <Card className="bg-zinc-900/60 border-white/10 text-white">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-white">
                          <Plus className="w-5 h-5 text-sky-400" />
                          Create New Blog
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Blog Title</Label>
                          <Input 
                            placeholder="Enter blog title..." 
                            value={newBlog.title}
                            onChange={(e) => setNewBlog({...newBlog, title: e.target.value})}
                            className="bg-black/20 border-white/10 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Cover Image URL</Label>
                          <div className="flex gap-2">
                            <Input 
                              placeholder="https://..." 
                              value={newBlog.image}
                              onChange={(e) => setNewBlog({...newBlog, image: e.target.value})}
                              className="bg-black/20 border-white/10 text-white"
                            />
                            <button type="button" className="border border-white/10 hover:bg-white/5 text-gray-200 hover:text-white h-10 w-10 flex items-center justify-center rounded-lg transition-colors">
                              <ImageIcon className="w-4 h-4 text-gray-400" />
                            </button>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Category</Label>
                          <Select 
                            value={newBlog.category} 
                            onValueChange={(value) => setNewBlog({...newBlog, category: value})}
                          >
                            <SelectTrigger className="bg-black/20 border-white/10 text-white">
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
                          <Label className="text-gray-300">Content</Label>
                          <Textarea 
                            placeholder="Write your blog content here..." 
                            value={newBlog.content}
                            onChange={(e) => setNewBlog({...newBlog, content: e.target.value})}
                            className="bg-black/20 border-white/10 text-white min-h-[300px]"
                          />
                        </div>
                        <div className="flex justify-end">
                          <Button onClick={handlePublishBlog} className="bg-sky-600 hover:bg-sky-700">
                            Publish Blog
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Existing Blogs List */}
                  <div className="space-y-6">
                    <Card className="bg-zinc-900/60 border-white/10 text-white h-full">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-white">
                          <FileText className="w-5 h-5 text-emerald-400" />
                          Recent Blogs
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {blogs.map((blog) => (
                          <div key={blog.id} className="p-4 rounded-lg bg-black/20 border border-white/5 group hover:border-white/10 transition-all">
                            <div className="flex justify-between items-start mb-2">
                              <h4 className="font-medium text-gray-200 line-clamp-1">{blog.title}</h4>
                              <Badge variant="outline" className={`border-0 ${blog.status === 'Published' ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                                {blog.status}
                              </Badge>
                            </div>
                            <div className="flex justify-between items-center text-xs text-gray-500 mt-2">
                              <div className="flex gap-3">
                                <span>{new Date(blog.created_at).toLocaleDateString()}</span>
                                <span>{blog.views || 0} views</span>
                              </div>
                              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button variant="ghost" size="icon" className="h-6 w-6 hover:text-blue-400">
                                  <Edit className="w-3 h-3" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-6 w-6 hover:text-red-400" onClick={() => handleDeleteBlog(blog.id)}>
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
                 <Card className="bg-zinc-900/60 border-white/10 text-white">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-white">
                        <Code2 className="w-5 h-5 text-orange-400" />
                        Create Daily Challenge
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Challenge Title</Label>
                          <Input 
                            placeholder="e.g. Reverse Linked List" 
                            value={newChallenge.title}
                            onChange={(e) => setNewChallenge({...newChallenge, title: e.target.value})}
                            className="bg-black/20 border-white/10 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Difficulty</Label>
                          <Select 
                            value={newChallenge.difficulty} 
                            onValueChange={(value) => setNewChallenge({...newChallenge, difficulty: value})}
                          >
                            <SelectTrigger className="bg-black/20 border-white/10 text-white">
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
                        <Label className="text-gray-300">Problem Description (Markdown supported)</Label>
                        <Textarea 
                          placeholder="Describe the problem..." 
                          value={newChallenge.description}
                          onChange={(e) => setNewChallenge({...newChallenge, description: e.target.value})}
                          className="bg-black/20 border-white/10 text-white min-h-[150px]"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                           <Label className="text-gray-300">Test Cases (JSON format)</Label>
                           <Textarea 
                              value={newChallenge.testCases}
                              onChange={(e) => setNewChallenge({...newChallenge, testCases: e.target.value})}
                              className="bg-black/20 border-white/10 text-white font-mono text-xs min-h-[200px]"
                           />
                        </div>
                        <div className="space-y-2">
                           <Label className="text-gray-300">Starter Code (Template)</Label>
                           <Textarea 
                              value={newChallenge.starterCode}
                              onChange={(e) => setNewChallenge({...newChallenge, starterCode: e.target.value})}
                              className="bg-black/20 border-white/10 text-white font-mono text-xs min-h-[200px]"
                           />
                        </div>
                      </div>

                      <div className="flex justify-end pt-4 border-t border-white/10">
                        <Button 
                          onClick={handlePublishChallenge} 
                          className="bg-orange-600 hover:bg-orange-700 text-white"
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
                <div className="mb-8">
                  <h3 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-sky-400 to-blue-400">
                    System Control Center
                  </h3>
                  <p className="text-gray-400 mt-2">Manage global configurations and security policies.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                  {/* Platform Settings Card */}
                  <div>
                    <Card className="h-full bg-zinc-900/80 border-white/10 text-white hover:border-sky-500/30 transition-all duration-500 group overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-white">
                          <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 group-hover:text-sky-300 transition-colors">
                            <Settings className="w-6 h-6" />
                          </div>
                          Platform
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="space-y-3">
                          <Label htmlFor="siteName" className="text-gray-300 font-medium">Site Name</Label>
                          <Input 
                            id="siteName" 
                            value={settings.siteName} 
                            onChange={(e) => setSettings({...settings, siteName: e.target.value})}
                            className="bg-white/5 border-white/10 text-white focus:border-sky-500/50 focus:ring-sky-500/20 transition-all h-11"
                          />
                        </div>
                        
                        <div className="space-y-6">
                          <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors">
                            <div className="space-y-1">
                              <Label className="text-base text-gray-200 font-medium">Maintenance Mode</Label>
                              <p className="text-xs text-gray-500">Disable user access</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`text-xs font-medium ${settings.maintenanceMode ? 'text-sky-400' : 'text-gray-600'}`}>
                                {settings.maintenanceMode ? 'ON' : 'OFF'}
                              </span>
                              <Switch 
                                checked={settings.maintenanceMode}
                                onCheckedChange={(checked) => setSettings({...settings, maintenanceMode: checked})}
                                className="data-[state=checked]:bg-sky-600"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors">
                            <div className="space-y-1">
                              <Label className="text-base text-gray-200 font-medium">Registrations</Label>
                              <p className="text-xs text-gray-500">Allow new sign-ups</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`text-xs font-medium ${settings.allowRegistrations ? 'text-emerald-400' : 'text-gray-600'}`}>
                                {settings.allowRegistrations ? 'OPEN' : 'CLOSED'}
                              </span>
                              <Switch 
                                checked={settings.allowRegistrations}
                                onCheckedChange={(checked) => setSettings({...settings, allowRegistrations: checked})}
                                className="data-[state=checked]:bg-emerald-500"
                              />
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Security Policy Card */}
                  <div>
                    <Card className="h-full bg-zinc-900/80 border-white/10 text-white hover:border-emerald-500/30 transition-all duration-500 group overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-white">
                          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:text-emerald-300 transition-colors">
                            <Shield className="w-6 h-6" />
                          </div>
                          Security
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="space-y-6">
                          <div className="space-y-4">
                            <div className="flex justify-between items-end">
                              <Label className="text-gray-300 font-medium">Session Timeout</Label>
                              <div className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 text-xs font-mono border border-emerald-500/20">
                                {settings.sessionTimeout[0]} min
                              </div>
                            </div>
                            <Slider 
                              value={settings.sessionTimeout} 
                              onValueChange={(val) => setSettings({...settings, sessionTimeout: val})}
                              max={120} 
                              step={5}
                              className="py-2 [&>.relative>.absolute]:bg-emerald-500"
                            />
                            <div className="flex justify-between text-xs text-gray-600 font-mono">
                              <span>5m</span>
                              <span>120m</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors">
                          <div className="space-y-1">
                            <Label className="text-base text-gray-200 font-medium">Enforce 2FA</Label>
                            <p className="text-xs text-gray-500">Mandatory for admins</p>
                          </div>
                          <Switch 
                            checked={settings.enforce2FA}
                            onCheckedChange={(checked) => setSettings({...settings, enforce2FA: checked})}
                            className="data-[state=checked]:bg-emerald-500"
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Notifications Card */}
                  <div className="lg:col-span-2 xl:col-span-1">
                    <Card className="h-full bg-zinc-900/80 border-white/10 text-white hover:border-orange-500/30 transition-all duration-500 group overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-orange-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                      <CardHeader>
                        <CardTitle className="flex items-center gap-3 text-xl text-white">
                          <div className="p-2 rounded-lg bg-orange-500/10 text-orange-400 group-hover:text-orange-300 transition-colors">
                            <Bell className="w-6 h-6" />
                          </div>
                          Notifications
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-8 relative">
                        <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors">
                          <div className="space-y-1">
                            <Label className="text-base text-gray-200 font-medium">Email Alerts</Label>
                            <p className="text-xs text-gray-500">Daily system reports</p>
                          </div>
                          <Switch 
                            checked={settings.emailNotifications}
                            onCheckedChange={(checked) => setSettings({...settings, emailNotifications: checked})}
                            className="data-[state=checked]:bg-orange-500"
                          />
                        </div>

                        <div className="space-y-3">
                          <Label className="text-gray-300 font-medium">System Announcement</Label>
                          <Textarea 
                            placeholder="Broadcast message to all users..." 
                            value={settings.systemAnnouncements}
                            onChange={(e) => setSettings({...settings, systemAnnouncements: e.target.value})}
                            className="bg-white/5 border-white/10 text-white min-h-[120px] focus:border-orange-500/50 focus:ring-orange-500/20 transition-all resize-none"
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Floating Action Bar */}
                <div className="fixed bottom-8 right-8 left-8 md:left-80 z-40">
                  <div className="bg-zinc-900 border border-white/10 p-4 rounded-2xl shadow-2xl flex items-center justify-between max-w-4xl mx-auto">
                    <div className="flex items-center gap-3 text-sm text-gray-400 px-2">
                      <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                      All systems operational
                    </div>
                    <div className="flex gap-4">
                      <Button 
                        variant="ghost" 
                        className="text-gray-400 hover:text-white hover:bg-white/10"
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
                        className="bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white shadow-lg shadow-sky-500/25"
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
                <Card className="bg-zinc-900/60 border-white/10 text-white">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-white">
                      <MapPin className="w-5 h-5 text-sky-400" />
                      Manage Monitored Locations
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="flex gap-4">
                      <Input 
                        placeholder="E.g., Pune, Mumbai, London" 
                        value={newLocationName}
                        onChange={(e) => setNewLocationName(e.target.value)}
                        className="bg-black/50 border-white/10 text-white flex-1"
                      />
                      <Button onClick={handleAddLocation} className="bg-sky-600 hover:bg-sky-700 text-white">
                        <Plus className="w-4 h-4 mr-2" /> Add Location
                      </Button>
                    </div>

                    <div className="rounded-xl border border-white/10 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-white/5">
                          <TableRow className="border-white/10">
                            <TableHead className="text-gray-400">Location Name</TableHead>
                            <TableHead className="text-gray-400">Status</TableHead>
                            <TableHead className="text-gray-400">Added On</TableHead>
                            <TableHead className="text-right text-gray-400">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {isLoadingLocations ? (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-8 text-gray-500">Loading locations...</TableCell>
                            </TableRow>
                          ) : locations.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-8 text-gray-500">No locations tracked yet.</TableCell>
                            </TableRow>
                          ) : (
                            locations.map(loc => (
                              <TableRow key={loc.id} className="border-white/10 hover:bg-white/5">
                                <TableCell className="font-medium text-gray-200">{loc.location_name}</TableCell>
                                <TableCell>
                                  <Switch 
                                    checked={loc.is_active}
                                    onCheckedChange={() => handleToggleLocation(loc.id, loc.is_active)}
                                    className="data-[state=checked]:bg-emerald-500"
                                  />
                                </TableCell>
                                <TableCell className="text-gray-400">{formatDate(loc.created_at)}</TableCell>
                                <TableCell className="text-right">
                                  <Button variant="ghost" size="icon" onClick={() => handleDeleteLocation(loc.id)} className="text-red-400 hover:text-red-300 hover:bg-red-400/10">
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
                  {/* Clean 4-Column Summary Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3.5">
                      <p className="text-xs text-zinc-400">Total Feedback</p>
                      <p className="text-2xl font-semibold text-white mt-1 tabular-nums">{feedbackEntries.length}</p>
                      <p className="text-[11px] text-zinc-500 mt-1">Submitted responses</p>
                    </div>
                    <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3.5">
                      <p className="text-xs text-zinc-400">Average Rating</p>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <span className="text-2xl font-semibold text-white tabular-nums">{avgRating}</span>
                        <span className="text-xs text-zinc-500">/ 5</span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1">Post-interview score</p>
                    </div>
                    <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3.5">
                      <p className="text-xs text-zinc-400">Recommend Voke</p>
                      <p className="text-2xl font-semibold text-white mt-1 tabular-nums">{recommendPct}%</p>
                      <p className="text-[11px] text-zinc-500 mt-1">{positiveCount} of {recommendable.length} respondents</p>
                    </div>
                    <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3.5">
                      <p className="text-xs text-zinc-400">Bugs / Mic Issues</p>
                      <p className={`text-2xl font-semibold mt-1 tabular-nums ${bugCount > 0 ? "text-rose-400" : "text-white"}`}>
                        {bugCount}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1">Reported issues</p>
                    </div>
                  </div>

                  {/* Clean Detailed Feedback Feed */}
                  <div className="rounded-xl bg-zinc-900/50 border border-zinc-800 overflow-hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-zinc-800/90">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-sm font-semibold text-white">Post-Interview Candidate &amp; User Feedback</h3>
                        <span className="text-xs text-zinc-500 tabular-nums">({filteredFeedback.length})</span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="inline-flex items-center rounded-lg bg-zinc-950 border border-zinc-800 p-0.5">
                          {[
                            { id: "all", label: `All (${feedbackEntries.length})` },
                            { id: "college", label: `College & Drives (${collegeCount})` },
                            { id: "bugs", label: `Bugs / Issues (${bugCount})` },
                            { id: "low_rating", label: `≤ 3★ (${lowRatingCount})` },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setFeedbackFilter(tab.id as any)}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                                feedbackFilter === tab.id
                                  ? "bg-zinc-800 text-white"
                                  : "text-zinc-400 hover:text-zinc-200"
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
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 hover:bg-zinc-800 text-xs text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFeedback ? "animate-spin" : ""}`} />
                          Refresh
                        </button>
                      </div>
                    </div>

                    {isLoadingFeedback ? (
                      <div className="py-14 text-center text-zinc-400 text-sm">Loading feedback...</div>
                    ) : filteredFeedback.length === 0 ? (
                      <div className="py-12 px-6 text-center space-y-3">
                        <p className="text-sm text-zinc-400">
                          {feedbackEntries.length === 0
                            ? "No feedback responses found for this session."
                            : "No responses match your current filter."}
                        </p>
                        {feedbackEntries.length === 0 && (
                          <div className="space-y-3">
                            <button
                              type="button"
                              onClick={() => setShowFeedbackRlsHelp((prev) => !prev)}
                              className="text-xs text-zinc-500 hover:text-zinc-300 underline underline-offset-4 cursor-pointer"
                            >
                              {showFeedbackRlsHelp ? "Hide RLS instructions" : "Expecting older rows? Check Supabase RLS policy"}
                            </button>
                            {showFeedbackRlsHelp && (
                              <div className="max-w-xl mx-auto p-4 rounded-lg bg-zinc-950 border border-zinc-800 text-left text-xs text-zinc-300 space-y-2.5">
                                <p className="text-zinc-400 leading-relaxed">
                                  Historical <code className="px-1 py-0.5 rounded bg-zinc-900 text-zinc-200">user_feedback</code> rows require a <code className="px-1 py-0.5 rounded bg-zinc-900 text-zinc-200">SELECT</code> policy for your admin email{adminSessionEmail ? ` (${adminSessionEmail})` : ""}.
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
                                    className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer"
                                  >
                                    Copy SQL Policy
                                  </button>
                                  <a
                                    href="https://supabase.com/dashboard/project/qjytxvnszdfzvrlzcbzy/sql/new"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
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
                      <div className="divide-y divide-zinc-800/80">
                        {filteredFeedback.slice(0, visibleFeedbackCount).map((item) => {
                          const likedText = stripCollegePrefix(item.liked);
                          const hasCustomImprovement = !isDefaultImprovementText(item.improvements);
                          const improvementText = item.improvements?.trim() || "No specific improvements mentioned.";
                          const realBug = hasReportedIssue(item.bugs_faced);
                          const realMicIssue = hasReportedIssue(item.input_issues);
                          const ratingTone =
                            item.rating >= 4
                              ? "text-emerald-400 border-emerald-500/25"
                              : item.rating === 3
                                ? "text-amber-400 border-amber-500/25"
                                : "text-rose-400 border-rose-500/25";

                          return (
                            <div
                              key={item.id}
                              className="px-5 py-4 hover:bg-white/[0.02] transition-colors space-y-3"
                            >
                              {/* Row Header */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                                  <span className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-zinc-950 border ${ratingTone}`}>
                                    {item.rating}/5 ★
                                  </span>
                                  <span className="font-medium text-sm text-zinc-100 truncate">
                                    {item.studentName || item.studentEmail}
                                  </span>
                                  {item.studentEmail && item.studentEmail !== item.studentName && (
                                    <span className="text-xs text-zinc-500 truncate">{item.studentEmail}</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0 text-xs text-zinc-500">
                                  <span className="px-2 py-0.5 rounded-md bg-zinc-800/80 text-zinc-300 text-[11px]">
                                    {item.collegeLabel}
                                  </span>
                                  <span className="tabular-nums">
                                    {item.createdAt ? `${formatDate(item.createdAt)} · ${formatRelativeTime(item.createdAt)}` : "Recent"}
                                  </span>
                                </div>
                              </div>

                              {/* 2-Column Detailed Written Feedback (Neutral SaaS surface) */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/90 p-3 space-y-1">
                                  <p className="text-[11px] font-medium text-zinc-400">What They Liked</p>
                                  <p className="text-xs text-zinc-200 leading-relaxed">
                                    {likedText || "—"}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/90 p-3 space-y-1">
                                  <p className="text-[11px] font-medium text-zinc-400">Suggested Improvements</p>
                                  <p className={`text-xs leading-relaxed ${hasCustomImprovement ? "text-zinc-200" : "text-zinc-500"}`}>
                                    {improvementText}
                                  </p>
                                </div>
                              </div>

                              {/* Detailed Bugs & Input Issues */}
                              {realBug || realMicIssue ? (
                                <div className="rounded-lg bg-rose-950/20 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-200 space-y-1">
                                  {realBug && (
                                    <p>
                                      <span className="font-medium text-rose-400 mr-1.5">Bugs Faced:</span>
                                      {item.bugs_faced}
                                    </p>
                                  )}
                                  {realMicIssue && (
                                    <p>
                                      <span className="font-medium text-rose-400 mr-1.5">Input / Mic Issues:</span>
                                      {item.input_issues}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="text-xs text-zinc-500">
                                  Bugs Faced: {item.bugs_faced || "None"} · Input / Mic Issues: {item.input_issues || "None"}
                                </p>
                              )}

                              {/* 6-Column Detailed Assessment Breakdown Grid */}
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-2 pt-2 border-t border-zinc-800/60 text-xs">
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">Modes Practiced</span>
                                  <span className="text-zinc-300">
                                    {Array.isArray(item.modes_practiced) && item.modes_practiced.length > 0
                                      ? item.modes_practiced.join(", ")
                                      : "—"}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">Tech Performance</span>
                                  <span className="text-zinc-300">{item.technical_performance || "—"}</span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">Difficulty</span>
                                  <span className="text-zinc-300">{item.difficulty_level || "—"}</span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">AI Feedback Helpfulness</span>
                                  <span className="text-zinc-300">{item.feedback_helpfulness || "—"}</span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">Most Valuable Part</span>
                                  <span className="text-zinc-300">{item.valuable_feedback_part || "—"}</span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-zinc-500 block">Would Recommend</span>
                                  <span className="text-zinc-300">{item.recommended || "—"}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {filteredFeedback.length > visibleFeedbackCount && (
                          <div className="px-5 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => setVisibleFeedbackCount(prev => prev + 25)}
                              className="text-xs font-medium text-sky-400 hover:text-sky-300 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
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
      </main>
    </div>
  );
};

export default AdminDashboard;
