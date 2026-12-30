import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer 
} from 'recharts';

import { getISTDateKey } from "@/services/adminInterviewStatsService";

interface TractionChartWidgetProps {
  users?: any[];
  waitlist?: any[];
  totalSessions?: number;
  activities?: any[];
  interviewDailyCounts?: Record<string, number>;
  firstInterviewDate?: string | null;
}

export const TractionChartWidget: React.FC<TractionChartWidgetProps> = ({
  users = [],
  waitlist = [],
  totalSessions = 0,
  activities = [],
  interviewDailyCounts = {},
  firstInterviewDate = null
}) => {

  // Compute All-Time cumulative growth timeline starting from earliest user or very first Voke interview
  const chartDataResult = useMemo(() => {
    const now = new Date();
    
    // Sort records chronologically
    const sortedUsers = [...users].sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());
    const sortedWaitlist = [...waitlist].sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());
    const sortedActivities = [...activities].sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());

    // Determine timeline start date (include very first interview date from DB)
    const earliestUser = sortedUsers[0]?.created_at ? new Date(sortedUsers[0].created_at) : null;
    const earliestWaitlist = sortedWaitlist[0]?.created_at ? new Date(sortedWaitlist[0].created_at) : null;
    const earliestInterview = firstInterviewDate ? new Date(firstInterviewDate) : null;
    const candidates = [earliestUser, earliestWaitlist, earliestInterview].filter((d): d is Date => !!d && !isNaN(d.getTime()));
    
    let startDate = candidates.length > 0
      ? new Date(Math.min(...candidates.map(d => d.getTime())))
      : new Date(now.getFullYear(), now.getMonth() - 5, 1);
    // Ensure at least 3 months window so the graph looks smooth
    if (now.getTime() - startDate.getTime() < 90 * 24 * 60 * 60 * 1000) {
      startDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    }

    startDate.setHours(0, 0, 0, 0);

    const startKey = getISTDateKey(startDate);
    const dailyEntries = Object.entries(interviewDailyCounts);
    const hasRealDailyCounts = dailyEntries.length > 0;

    // Helper: sum real daily counts in [fromKey, toKey] inclusive
    const sumRealInterviewsInRange = (fromKey: string, toKey: string) =>
      dailyEntries.reduce((sum, [k, v]) => (k >= fromKey && k <= toKey ? sum + v : sum), 0);

    // Calculate baseline totals prior to startDate
    let runningUsers = sortedUsers.filter(u => u.created_at && new Date(u.created_at) < startDate).length;
    let runningWaitlist = sortedWaitlist.filter(w => w.created_at && new Date(w.created_at) < startDate).length;
    
    const sessionActivities = sortedActivities.filter(a => 
      a.event_type?.includes('session') || a.event_type?.includes('interview') || a.page_url?.includes('interview')
    );
    let runningInterviews = hasRealDailyCounts
      ? dailyEntries.reduce((sum, [k, v]) => (k < startKey ? sum + v : sum), 0)
      : 0;

    const points: any[] = [];
    const totalMonths = (now.getFullYear() - startDate.getFullYear()) * 12 + (now.getMonth() - startDate.getMonth());

    if (totalMonths <= 3) {
      const curr = new Date(startDate);
      while (curr <= now) {
        const nextDate = new Date(curr);
        nextDate.setDate(nextDate.getDate() + 6);
        const clampedEnd = nextDate > now ? now : nextDate;

        const newUsers = sortedUsers.filter(u => {
          if (!u.created_at) return false;
          const d = new Date(u.created_at);
          return d >= curr && d <= clampedEnd;
        }).length;

        const newWaitlist = sortedWaitlist.filter(w => {
          if (!w.created_at) return false;
          const d = new Date(w.created_at);
          return d >= curr && d <= clampedEnd;
        }).length;

        const rangeFromKey = getISTDateKey(curr);
        const rangeToKey = getISTDateKey(clampedEnd);
        const newInterviews = hasRealDailyCounts
          ? sumRealInterviewsInRange(rangeFromKey, rangeToKey)
          : sessionActivities.filter(a => {
              if (!a.created_at) return false;
              const d = new Date(a.created_at);
              return d >= curr && d <= clampedEnd;
            }).length;

        runningUsers += newUsers;
        runningWaitlist += newWaitlist;
        runningInterviews += newInterviews;

        points.push({
          label: curr.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          fullDate: curr.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          users: runningUsers,
          waitlist: runningWaitlist,
          interviews: runningInterviews
        });

        curr.setDate(curr.getDate() + 7);
      }
    } else {
      // Monthly points
      const curr = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      while (curr <= now) {
        const monthEnd = new Date(curr.getFullYear(), curr.getMonth() + 1, 0, 23, 59, 59);
        const clampedEnd = monthEnd > now ? now : monthEnd;

        const newUsers = sortedUsers.filter(u => {
          if (!u.created_at) return false;
          const d = new Date(u.created_at);
          return d >= curr && d <= clampedEnd;
        }).length;

        const newWaitlist = sortedWaitlist.filter(w => {
          if (!w.created_at) return false;
          const d = new Date(w.created_at);
          return d >= curr && d <= clampedEnd;
        }).length;

        const rangeFromKey = getISTDateKey(curr);
        const rangeToKey = getISTDateKey(clampedEnd);
        const newInterviews = hasRealDailyCounts
          ? sumRealInterviewsInRange(rangeFromKey, rangeToKey)
          : sessionActivities.filter(a => {
              if (!a.created_at) return false;
              const d = new Date(a.created_at);
              return d >= curr && d <= clampedEnd;
            }).length;

        runningUsers += newUsers;
        runningWaitlist += newWaitlist;
        runningInterviews += newInterviews;

        points.push({
          label: curr.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
          fullDate: curr.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          users: runningUsers,
          waitlist: runningWaitlist,
          interviews: runningInterviews
        });

        curr.setMonth(curr.getMonth() + 1);
      }
    }

    // Ensure final point matches exact DB totals (never dummy 112)
    if (points.length > 0) {
      points[points.length - 1].users = users.length || points[points.length - 1].users;
      points[points.length - 1].waitlist = waitlist.length || points[points.length - 1].waitlist;
      points[points.length - 1].interviews = totalSessions;
    }

    return {
      points,
      totalUsers: users.length || 0,
      totalWaitlist: waitlist.length || 0,
      totalInterviews: totalSessions
    };
  }, [users, waitlist, totalSessions, activities, interviewDailyCounts, firstInterviewDate]);

  // Custom sleek Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-card border border-border rounded-lg p-3.5   min-w-[180px]">
          <p className="text-xs font-semibold text-foreground/80 mb-2 border-b border-border pb-1">
            {data.fullDate || label}
          </p>
          <div className="space-y-1.5 text-xs text-muted-foreground">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-600" />Students</span>
              <span className="font-bold text-foreground">{data.users}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0F6B38]" />Interviews</span>
              <span className="font-bold text-foreground">{data.interviews}</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className="bg-card border-border text-foreground  h-full overflow-hidden rounded-xl">
      <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base font-bold text-foreground">
            Growth
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Running totals since launch
          </p>
        </div>

        <div className="flex items-center gap-5 text-sm text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" />Students</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#0F6B38]" />Interviews</span>
        </div>
      </CardHeader>

      <CardContent className="pt-6 pb-4">
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartDataResult.points} margin={{ top: 15, right: 15, left: -15, bottom: 0 }}>
              <defs>
                <linearGradient id="colorUsersGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.14}/>
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02}/>
                </linearGradient>
                <linearGradient id="colorInterviewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F6B38" stopOpacity={0.18}/>
                  <stop offset="95%" stopColor="#0F6B38" stopOpacity={0.01}/>
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis 
                dataKey="label" 
                stroke="#9ca3af" 
                fontSize={12} 
                tickLine={false} 
                axisLine={{ stroke: 'hsl(var(--border))' }} 
              />
              <YAxis 
                stroke="#9ca3af" 
                fontSize={12} 
                tickLine={false} 
                axisLine={false} 
              />
              <Tooltip content={<CustomTooltip />} />
              
              <Area 
                type="monotone" 
                dataKey="users" 
                name="Total Users" 
                stroke="#2563eb" 
                strokeWidth={2.5} 
                fillOpacity={1} 
                fill="url(#colorUsersGrad)" 
                activeDot={{ r: 6, stroke: '#2563eb', strokeWidth: 2, fill: '#ffffff' }}
              />
              <Area 
                type="monotone" 
                dataKey="interviews" 
                name="Interviews Conducted" 
                stroke="#0F6B38" 
                strokeWidth={2.5} 
                fillOpacity={1} 
                fill="url(#colorInterviewsGrad)"
                activeDot={{ r: 5, stroke: '#0F6B38', strokeWidth: 2, fill: '#ffffff' }} 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
};
