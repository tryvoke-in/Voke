import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AdminStat } from "@/components/admin/AdminStat";
import { AdminShell, useAdminPalette, adminTabPath } from "@/components/admin/AdminShell";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Users, LayoutDashboard, Settings, FileText, Code2, LogOut, 
  MessageSquare, ArrowLeft, Mail, Calendar, Shield, Activity,
  Trophy, Terminal, Clock, CheckCircle2, Ban, Lock, Edit, Trash2, Search, Bell, Globe
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ADMIN_EMAIL, isAdminEmail } from "@/config/admin";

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

const AdminUserDetails = () => {
  const [userActivities, setUserActivities] = useState<any[]>([]);
  const { userId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  useAdminPalette();
  const [isMessageDialogOpen, setIsMessageDialogOpen] = useState(false);
  const [notificationForm, setNotificationForm] = useState({ title: "", message: "" });
  const [sending, setSending] = useState(false);

  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserLoading, setCurrentUserLoading] = useState(true);

  useEffect(() => {
    checkAdminRole();
    fetchUserDetails();
  }, [userId]);

  const checkAdminRole = async () => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        
        if (isAdminEmail(user.email)) {
            setIsAdmin(true);
        }
    } catch (error) {
        console.error("Error checking admin role:", error);
    } finally {
        setCurrentUserLoading(false);
    }
  };

  // Two single-column queries: one OR query over both columns times out on the live database.
  // If they still fail, read through the admin function and filter here.
  const fetchActivities = async (id: string, email: string | null): Promise<any[]> => {
    const by = (column: "user_id" | "user_email", value: string) =>
      supabase.from('user_activities').select('*').eq(column, value).limit(1000);

    const results = await Promise.all([by('user_id', id), ...(email ? [by('user_email', email)] : [])]);
    if (results.every((r) => !r.error)) {
      return [...new Map(results.flatMap((r) => r.data || []).map((row) => [row.id, row])).values()];
    }

    const { data, error } = await supabase.functions.invoke('admin-interview-stats', {
      body: { action: 'fetch_analytics' },
    });
    if (error) {
      console.error("Error fetching user activity:", error);
      toast.error("Couldn't load this user's page history");
      return [];
    }
    return (data?.activities || []).filter(
      (row: any) => row.user_id === id || (email && row.user_email?.toLowerCase() === email.toLowerCase()),
    );
  };

  const fetchUserDetails = async () => {
    if (!userId) return;
    setLoading(true);
    
    try {
      // Fetch user profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      
      if (profileError) throw profileError;

      // Page history. A failure here must not hide the user.
      const activityData = await fetchActivities(userId, profile.email);

      // Fetch actual mock interviews from all 3 session tables to backfill timeline
      const { data: aiInterviews } = await supabase
        .from('interview_sessions')
        .select('id, role, created_at, status, overall_score, interview_type, total_duration_seconds')
        .eq('user_id', userId);

      const { data: videoInterviews } = await supabase
        .from('video_interview_sessions')
        .select('id, question, created_at, status, overall_score, duration_seconds')
        .eq('user_id', userId);

      const { data: peerInterviews } = await supabase
        .from('peer_interview_sessions')
        .select('id, topic, created_at, status, duration_minutes')
        .or(`host_user_id.eq.${userId},guest_user_id.eq.${userId}`);

      const mergedActivities: any[] = [...(activityData || [])];

      aiInterviews?.forEach(item => {
        mergedActivities.push({
          id: `ai-session-${item.id}`,
          event_type: "interview_complete",
          created_at: item.created_at || new Date().toISOString(),
          page_path: "/interview",
          action_details: {
            role: item.role,
            status: item.status,
            score: item.overall_score,
            interview_type: item.interview_type,
            duration_seconds: item.total_duration_seconds,
            type: "AI Interview"
          },
          session_id: item.id
        });
      });

      videoInterviews?.forEach(item => {
        mergedActivities.push({
          id: `video-session-${item.id}`,
          event_type: "video_interview",
          created_at: item.created_at || new Date().toISOString(),
          page_path: "/video-interview",
          action_details: {
            question: item.question,
            status: item.status,
            score: item.overall_score,
            duration_seconds: item.duration_seconds,
            type: "Video Interview"
          },
          session_id: item.id
        });
      });

      peerInterviews?.forEach(item => {
        mergedActivities.push({
          id: `peer-session-${item.id}`,
          event_type: "peer_interview",
          created_at: item.created_at || new Date().toISOString(),
          page_path: "/peer-interviews",
          action_details: {
            topic: item.topic,
            status: item.status,
            duration_minutes: item.duration_minutes,
            type: "Peer Interview"
          },
          session_id: item.id
        });
      });

      // Sort activities newest first
      mergedActivities.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setUserActivities(mergedActivities);

      // Compute total active duration spent on pages
      let totalDurationSeconds = 0;
      mergedActivities.forEach(a => {
        if (a.event_type === "page_leave" && a.action_details) {
          const details = a.action_details as any;
          if (details.duration_seconds) {
            totalDurationSeconds += details.duration_seconds;
          }
        }
      });

      // Fetch AI interviews count
      const { count: aiCount, error: aiCountError } = await supabase
        .from('interview_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      if (aiCountError) throw aiCountError;

      // Fetch video interviews count
      const { count: videoCount, error: videoCountError } = await supabase
        .from('video_interview_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      if (videoCountError) throw videoCountError;

      // Fetch peer interviews count
      const { count: peerCount, error: peerCountError } = await supabase
        .from('peer_interview_sessions')
        .select('*', { count: 'exact', head: true })
        .or(`host_user_id.eq.${userId},guest_user_id.eq.${userId}`);

      if (peerCountError) throw peerCountError;

      const totalInterviews = (aiCount || 0) + (videoCount || 0) + (peerCount || 0);

      if (profile) {
        setUser({
          id: profile.id,
          full_name: profile.full_name || "Unknown User",
          email: profile.email || "No email",
          role: "User",
          status: "Active",
          joined_at: profile.created_at,
          last_active: profile.updated_at,
          avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile.email || userId}`,
          bio: "No bio available",
          location: "Unknown",
          github: profile.github_url || "Not linked",
          website: profile.linkedin_url || "Not linked",
          stats: {
             problems_solved: totalInterviews,
             total_duration_seconds: totalDurationSeconds
          }
        });
      }
    } catch (error: any) {
      console.error("Error fetching user details:", error);
      toast.error("Failed to fetch user details");
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (action: string) => {
    if (action === 'Message') {
      setIsMessageDialogOpen(true);
    } else {
      toast.info(`${action} action triggered for user ${userId}`);
    }
  };

  const sendNotification = async () => {
    if (!notificationForm.title || !notificationForm.message) {
      toast.error("Please fill in both title and message");
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('admin-send-notification', {
        body: {
          user_id: userId,
          title: notificationForm.title,
          message: notificationForm.message,
        }
      });

      if (error) throw error;
      
      toast.success("Notification sent successfully");
      setIsMessageDialogOpen(false);
      setNotificationForm({ title: "", message: "" });
    } catch (error) {
      console.error("Error sending notification:", error);
      toast.error("Failed to send notification");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary/30"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <AdminShell active="users" onSelect={(tab) => navigate(adminTabPath(tab))} onLogout={async () => { await supabase.auth.signOut(); navigate("/"); }} title="User details">
        <p className="text-sm text-muted-foreground">We couldn't find this user.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate(adminTabPath("users"))}>Back to users</Button>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      active="users"
      onSelect={(tab) => navigate(adminTabPath(tab))}
      onLogout={async () => {
        await supabase.auth.signOut();
        navigate("/");
      }}
      title={
        <span className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Back to users" onClick={() => navigate(adminTabPath("users"))}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          User details
        </span>
      }
    >
        <div className="space-y-6">
            {/* User Profile Card */}
            <div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {/* Left Column: Identify */}
                    <Card className="lg:col-span-1 bg-muted/50 border-border  h-full">
                        <CardContent className="p-8 flex flex-col items-center text-center">
                             <div className="relative mb-6">
                                <Avatar className="h-24 w-24">
                                    <AvatarImage src={user.avatar_url} />
                                    <AvatarFallback className="text-3xl bg-primary text-primary-foreground">{user.full_name[0]}</AvatarFallback>
                                </Avatar>
                             </div>
                             <h2 className="text-2xl font-bold text-foreground mb-1">{user.full_name}</h2>
                             <p className="text-muted-foreground mb-6 flex items-center gap-2">
                                <Mail className="w-4 h-4" /> {user.email}
                             </p>
                             
                             <div className="w-full mb-8">
                                <div className="p-3 rounded-lg bg-muted/50 border border-border">
                                    <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Joined</p>
                                    <p className="font-semibold text-foreground">{new Date(user.joined_at).toLocaleDateString()}</p>
                                </div>
                             </div>

                             <div className="w-full space-y-3">
                                <Button 
                                    className="w-full bg-primary hover:bg-primary" 
                                    onClick={() => handleAction('Message')}
                                    disabled={!isAdmin && !currentUserLoading}
                                >
                                    <MessageSquare className="w-4 h-4 mr-2" /> 
                                    {isAdmin ? "Send Notification" : "Admin Only"}
                                </Button>
                             </div>
                        </CardContent>
                    </Card>

                    {/* Right Column: Stats & Activity */}
                    <div className="lg:col-span-2 space-y-5">
                        <div className="grid grid-cols-2 gap-4">
                            <AdminStat label="Interviews" value={user.stats?.problems_solved || 0} icon={Terminal} tone="green" />
                            <AdminStat label="Time on Voke" value={formatDuration(user.stats?.total_duration_seconds || 0)} icon={Clock} tone="blue" />
                        </div>

                        {/* Page Visit Breakdown */}
                        <Card className="bg-muted/50 border-border  ">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                                    <Clock className="w-5 h-5 text-muted-foreground" />
                                    Time on each page
                                </CardTitle>
                                <CardDescription className="text-muted-foreground text-xs">
                                    Longest first
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4">
                                    {(() => {
                                        const pageBreakdown: Record<string, { path: string; totalSeconds: number; visitCount: number }> = {};
                                        
                                        userActivities.forEach(a => {
                                            if (a.event_type === "page_view") {
                                                const path = a.page_path;
                                                if (!pageBreakdown[path]) {
                                                    pageBreakdown[path] = { path, totalSeconds: 0, visitCount: 0 };
                                                }
                                                pageBreakdown[path].visitCount += 1;
                                            } else if (a.event_type === "page_leave") {
                                                const path = a.page_path;
                                                if (!pageBreakdown[path]) {
                                                    pageBreakdown[path] = { path, totalSeconds: 0, visitCount: 0 };
                                                }
                                                const details = a.action_details as any;
                                                if (details?.duration_seconds) {
                                                    pageBreakdown[path].totalSeconds += details.duration_seconds;
                                                }
                                            }
                                        });

                                        const sortedPages = Object.values(pageBreakdown)
                                            .sort((a, b) => b.totalSeconds - a.totalSeconds);

                                        if (sortedPages.length === 0) {
                                            return <p className="text-sm text-muted-foreground py-4 text-center">No page visits recorded yet</p>;
                                        }

                                        const maxDuration = Math.max(...sortedPages.map(p => p.totalSeconds), 1);

                                        return (
                                            <div className="space-y-4">
                                                {sortedPages.map((page, index) => (
                                                    <div key={index} className="space-y-2">
                                                        <div className="flex justify-between text-sm items-center">
                                                            <span className="font-mono text-foreground/80 truncate max-w-[65%] text-xs" title={page.path}>
                                                                {page.path}
                                                            </span>
                                                            <div className="text-right text-xs">
                                                                <span className="font-bold text-muted-foreground mr-2">
                                                                    {formatDuration(page.totalSeconds)}
                                                                </span>
                                                                <span className="text-muted-foreground">
                                                                    ({page.visitCount} visits)
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="w-full bg-muted/50 h-2 rounded-full overflow-hidden">
                                                            <div 
                                                                className="bg-primary h-full rounded-full transition-all duration-500" 
                                                                style={{ width: `${(page.totalSeconds / maxDuration) * 100}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </CardContent>
                        </Card>

                        {/* Interviews */}
                        <Card className="bg-muted/50 border-border  ">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                                    <Terminal className="w-5 h-5 text-muted-foreground" />
                                    Interviews
                                </CardTitle>
                                <CardDescription className="text-muted-foreground text-xs">
                                    Newest first
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {(() => {
                                    const interviewEvents = userActivities.filter(a => {
                                        if (a.event_type !== "interview_complete" && a.event_type !== "video_interview" && a.event_type !== "peer_interview") {
                                            return false;
                                        }
                                        const details = a.action_details as any;
                                        // Only show completed/given interviews, filter out future scheduled peer/standard sessions
                                        if (details?.status === "scheduled") {
                                            return false;
                                        }
                                        return true;
                                    });

                                    if (interviewEvents.length === 0) {
                                        return (
                                            <div className="text-center py-8 text-muted-foreground text-sm">
                                                No completed interviews recorded for this user yet.
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="space-y-4">
                                            {interviewEvents.map((session) => {
                                                const details = session.action_details as any;
                                                
                                                let interviewTypeLabel = "AI Interview";
                                                let subtitle = "";
                                                let scoreText = "N/A";
                                                let badgeColor = "bg-muted text-muted-foreground";
                                                let durationText = "";

                                                if (session.event_type === "interview_complete") {
                                                    const isVoice = details?.interview_type === "voice";
                                                    interviewTypeLabel = isVoice ? "AI Voice Interview" : "AI Text Interview";
                                                    subtitle = `Role: ${details?.role || "General"}`;
                                                    scoreText = details?.score ? `${details.score}%` : "No Score";
                                                    badgeColor = isVoice ? "bg-muted text-muted-foreground" : "bg-muted text-muted-foreground";
                                                    
                                                    const secs = details?.duration_seconds || 0;
                                                    if (secs > 0) {
                                                        durationText = `Duration: ${formatDuration(secs)}`;
                                                    }
                                                } else if (session.event_type === "video_interview") {
                                                    interviewTypeLabel = "Video Interview";
                                                    subtitle = `Question: "${details?.question || ""}"`;
                                                    scoreText = details?.score ? `${details.score}%` : "No Score";
                                                    badgeColor = "bg-amber-500/10 text-amber-700 dark:text-amber-400";

                                                    const secs = details?.duration_seconds || 0;
                                                    if (secs > 0) {
                                                        durationText = `Duration: ${formatDuration(secs)}`;
                                                    }
                                                } else if (session.event_type === "peer_interview") {
                                                    interviewTypeLabel = "Peer Interview";
                                                    subtitle = `Topic: ${details?.topic || "General Practice"}`;
                                                    scoreText = details?.status || "Completed";
                                                    badgeColor = "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";

                                                    const mins = details?.duration_minutes || 0;
                                                    if (mins > 0) {
                                                        durationText = `Duration: ${mins}m`;
                                                    }
                                                }

                                                const timeStr = new Date(session.created_at).toLocaleString('en-GB', {
                                                    day: '2-digit',
                                                    month: '2-digit',
                                                    year: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                });

                                                return (
                                                    <div 
                                                        key={session.id} 
                                                        className="flex items-center justify-between p-4 rounded-lg bg-muted/50 border border-border hover:bg-muted transition-all duration-200"
                                                    >
                                                        <div className="space-y-1 text-left max-w-[70%]">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <Badge className={`${badgeColor} border-0 capitalize font-semibold text-xs`}>
                                                                    {interviewTypeLabel}
                                                                </Badge>
                                                                <span className="text-muted-foreground text-[10px] font-mono">{timeStr}</span>
                                                                {durationText && (
                                                                    <span className="text-muted-foreground text-[10px] font-semibold bg-muted px-2 py-0.5 rounded-full">
                                                                        {durationText}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <h4 className="text-sm font-semibold text-foreground truncate">{subtitle}</h4>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-xs text-muted-foreground uppercase font-bold">Score</p>
                                                            <p className="text-lg font-semibold text-primary">{scoreText}</p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })()}
                            </CardContent>
                        </Card>

                    </div>
                </div>
            </div>
        </div>

        {/* Send Message Dialog */}
        <Dialog open={isMessageDialogOpen} onOpenChange={setIsMessageDialogOpen}>
          <DialogContent className="bg-background border-border text-foreground sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Send Notification</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Send a direct notification to {user?.full_name}. This will appear in their dashboard.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  placeholder="Notification Title"
                  className="bg-muted/50 border-border"
                  value={notificationForm.title}
                  onChange={(e) => setNotificationForm({ ...notificationForm, title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="message">Message</Label>
                <Textarea
                  id="message"
                  placeholder="Type your message here..."
                  className="bg-muted/50 border-border"
                  rows={4}
                  value={notificationForm.message}
                  onChange={(e) => setNotificationForm({ ...notificationForm, message: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsMessageDialogOpen(false)} className="border-border hover:bg-muted text-foreground/80">
                Cancel
              </Button>
              <Button onClick={sendNotification} disabled={sending} className="bg-primary hover:bg-primary text-primary-foreground">
                {sending ? "Sending..." : "Send Notification"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </AdminShell>
  );
};

export default AdminUserDetails;
