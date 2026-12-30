import { ArrowRight, GraduationCap, Mic, RefreshCw, Star, Users } from "lucide-react";
import { ApiKeysCard } from "@/components/admin/ApiKeysCard";
import { TractionChartWidget } from "@/components/admin/TractionChartWidget";
import { VoiceUsageCard } from "@/components/admin/VoiceUsageCard";
import { useApiHealth } from "@/hooks/useApiHealth";
import { getISTDateKey, PlatformModuleBreakdown } from "@/services/adminInterviewStatsService";

interface AdminOverviewProps {
  users: any[];
  waitlist: any[];
  activities: any[];
  collegeCount: number;
  feedback: any[];
  totalSessions: number;
  interviewDailyCounts: Record<string, number>;
  firstInterviewDate: string | null;
  breakdown: PlatformModuleBreakdown | null;
  isSyncing: boolean;
  onSync: () => void;
  onSelect: (tab: string) => void;
  onOpenUser: (id: string) => void;
}

const number = (n: number) => n.toLocaleString("en-IN");
const shortDate = (value: string) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

const todayKey = () => getISTDateKey(new Date());
const weekStartKey = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return getISTDateKey(d);
};
const countSince = (dates: string[], from: string) => dates.filter((d) => d && getISTDateKey(d) >= from).length;

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

const MODULE_COLORS = ["bg-voke-500", "bg-blue-500", "bg-amber-500", "bg-purple-500", "bg-rose-400"];

export const AdminOverview = ({
  users, waitlist, activities, collegeCount, feedback, totalSessions, interviewDailyCounts,
  firstInterviewDate, breakdown, isSyncing, onSync, onSelect, onOpenUser,
}: AdminOverviewProps) => {
  const api = useApiHealth();
  // Anything a person has to fix, plus limits that will clear by themselves
  const badKeys = (api.health?.keys || []).filter((k) => !["ok", "unknown"].includes(k.status)).length;
  const signupDates = users.map((u) => u.created_at);
  const today = todayKey();
  const week = weekStartKey();
  const signupsWeek = countSince(signupDates, week);
  const interviewsWeek = Object.entries(interviewDailyCounts).reduce((sum, [day, n]) => (day >= week ? sum + n : sum), 0);
  const feedbackToday = countSince(feedback.map((f) => f.createdAt), today);
  const rating = feedback.length
    ? (feedback.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedback.length).toFixed(1)
    : null;
  const signupsToday = countSince(signupDates, today);
  const interviewsToday = interviewDailyCounts[today] || 0;
  const lastWeek = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * 864e5);
    const key = getISTDateKey(date);
    return { key, name: date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }), count: interviewDailyCounts[key] || 0 };
  });
  const weekMax = Math.max(...lastWeek.map((d) => d.count), 1);
  const totals = [
    { label: "Students", value: users.length, note: `${number(signupsWeek)} joined this week`, icon: Users, tab: "users" },
    { label: "Interviews", value: totalSessions, note: `${number(interviewsWeek)} this week`, icon: Mic, tab: "analytics" },
    { label: "Feedback", value: feedback.length, note: rating ? `Rated ${rating} out of 5` : "No ratings yet", icon: Star, tab: "feedback" },
    { label: "Partner colleges", value: collegeCount, note: "View and manage", icon: GraduationCap, tab: "colleges" },
  ];

  const modules = breakdown
    ? [
        { label: "AI interview", value: breakdown.aiTextAndPro },
        { label: "College drives", value: breakdown.college },
        { label: "Elite prep", value: breakdown.elite },
        { label: "Video", value: breakdown.video },
        { label: "Peer", value: breakdown.peer },
      ].sort((a, b) => b.value - a.value)
    : [];
  const moduleMax = Math.max(...modules.map((m) => m.value), 1);

  const newest = [...users].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 6);

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#003B2D] via-[#054533] to-[#0A5A42] text-white">
        <div className="grid gap-8 px-6 pb-7 pt-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end">
          <div>
            <p className="text-sm font-medium text-white/75">{greeting()}</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {number(signupsWeek)} new {signupsWeek === 1 ? "student" : "students"} this week
            </h2>
            <p className="mt-2 text-sm text-white/85">
              {signupsToday || interviewsToday || feedbackToday
                ? `So far today: ${number(signupsToday)} joined, ${number(interviewsToday)} ${interviewsToday === 1 ? "interview" : "interviews"}, ${number(feedbackToday)} feedback.`
                : "Nothing new yet today."}
            </p>
            <a href="#api-keys" className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span className={`h-2 w-2 rounded-full ${!api.health ? "bg-white/50" : badKeys ? "bg-amber-400" : "bg-emerald-400"}`} />
              {!api.health
                ? api.error ? "API keys not checked" : "Checking API keys…"
                : badKeys ? `${badKeys} API ${badKeys === 1 ? "key needs" : "keys need"} a look` : "All API keys working"}
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          <div>
            <div className="flex items-baseline justify-between text-sm">
              <p className="font-medium text-white/85">Interviews, last 7 days</p>
              <p className="font-bold tabular-nums">{number(interviewsWeek)}</p>
            </div>
            <ol className="mt-3 flex h-28 gap-2">
              {lastWeek.map((d) => (
                <li key={d.key} className="flex flex-1 flex-col items-center gap-1.5" aria-label={`${d.name}: ${d.count} interviews`}>
                  <span className="flex w-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-xs font-semibold tabular-nums">{d.count}</span>
                    <span className={`w-full rounded-md ${d.key === today ? "bg-emerald-300" : "bg-white/30"}`} style={{ height: `${Math.max((d.count / weekMax) * 70, 4)}%` }} />
                  </span>
                  <span className="text-xs text-white/75">{d.key === today ? "Today" : d.name}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-white/15 lg:grid-cols-4">
          {totals.map((t) => (
            <button key={t.label} type="button" onClick={() => onSelect(t.tab)} className="bg-[#04382B] px-6 py-5 text-left transition-colors hover:bg-[#064936] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white sm:px-8">
              <span className="flex items-center gap-2 text-sm font-medium text-white/80">
                <t.icon className="h-4 w-4" />
                {t.label}
              </span>
              <span className="mt-2 block text-3xl font-bold leading-none tracking-tight tabular-nums">{number(t.value)}</span>
              <span className="mt-2 block text-xs text-white/75">{t.note}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TractionChartWidget
            users={users}
            waitlist={waitlist}
            totalSessions={totalSessions}
            activities={activities}
            interviewDailyCounts={interviewDailyCounts}
            firstInterviewDate={firstInterviewDate}
          />
        </div>

        <section className="admin-card p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Where students practise</h2>
              <p className="text-xs text-muted-foreground">
                {firstInterviewDate ? `Interviews since ${shortDate(firstInterviewDate)} ${new Date(firstInterviewDate).getFullYear()}` : "All interviews"}
              </p>
            </div>
            <button type="button" onClick={onSync} disabled={isSyncing} title="Recount all interviews" aria-label="Recount all interviews" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
            </button>
          </div>
          <ul className="mt-6 space-y-5">
            {modules.map((m, i) => (
              <li key={m.label}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium">{m.label}</span>
                  <span className="tabular-nums text-muted-foreground">{number(m.value)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${MODULE_COLORS[i]}`} style={{ width: `${(m.value / moduleMax) * 100}%` }} />
                </div>
              </li>
            ))}
            {!modules.length && <li className="text-sm text-muted-foreground">Counting interviews…</li>}
          </ul>
        </section>
      </div>

      <VoiceUsageCard health={api.health} />
      <ApiKeysCard {...api} />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="admin-card p-6">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-bold">Newest students</h2>
            <button type="button" onClick={() => onSelect("users")} className="text-sm font-semibold text-primary hover:underline">View all</button>
          </div>
          <ul className="divide-y divide-border">
            {newest.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => onOpenUser(u.id)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-muted/60">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-voke-100 text-sm font-semibold uppercase text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {(u.full_name || u.email || "?")[0]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{u.full_name || "No name"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{shortDate(u.created_at)}</span>
                </button>
              </li>
            ))}
            {!newest.length && <li className="py-6 text-center text-sm text-muted-foreground">No students yet</li>}
          </ul>
        </section>

        <section className="admin-card p-6">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-base font-bold">Latest feedback</h2>
            <button type="button" onClick={() => onSelect("feedback")} className="text-sm font-semibold text-primary hover:underline">View all</button>
          </div>
          <ul className="divide-y divide-border">
            {feedback.slice(0, 4).map((f) => (
              <li key={f.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-semibold">{f.studentName}</span>
                  <span className="flex shrink-0 gap-0.5" aria-label={`${f.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={n <= f.rating ? "h-3.5 w-3.5 fill-amber-500 text-amber-500" : "h-3.5 w-3.5 text-border"} />
                    ))}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  {f.improvements || f.liked || f.bugs_faced || "Rating only"}
                </p>
              </li>
            ))}
            {!feedback.length && <li className="py-6 text-center text-sm text-muted-foreground">No feedback yet</li>}
          </ul>
        </section>
      </div>
    </div>
  );
};
