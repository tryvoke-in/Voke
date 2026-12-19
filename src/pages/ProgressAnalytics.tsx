import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ArrowLeft, ArrowRight, TrendingUp, Award, Target, MessageSquare, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { KIND_LABELS, SKILLS, summarize, type ProgressKind, type ProgressSession } from "@/lib/interviewProgress";
import { fetchInterviewProgress } from "@/services/interviewProgressService";

const HISTORY_PAGE = 10;

export default function ProgressAnalytics() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [sessions, setSessions] = useState<ProgressSession[]>([]);
  const [kind, setKind] = useState<ProgressKind | "All">("All");
  const [shown, setShown] = useState(HISTORY_PAGE);

  const loadSessions = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      setSessions(await fetchInterviewProgress(session.user.id));
    } catch (error) {
      console.error("Error loading progress:", error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kinds = useMemo(() => [...new Set(sessions.map((s) => s.kind))], [sessions]);
  const visible = useMemo(() => (kind === "All" ? sessions : sessions.filter((s) => s.kind === kind)), [sessions, kind]);
  const summary = useMemo(() => summarize(visible), [visible]);
  const history = useMemo(() => [...visible].reverse(), [visible]);
  const chartData = visible
    .filter((s) => s.score !== null)
    .map((s, index) => ({
      index: index + 1,
      date: format(new Date(s.date), "MMM d"),
      score: s.score,
      type: KIND_LABELS[s.kind],
    }));
  const focus = SKILLS.find((s) => s.key === summary.weakest);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  const stats = [
    { label: "Interviews", value: summary.total, icon: MessageSquare },
    { label: "Average Score", value: summary.averageScore ?? "–", icon: Target },
    { label: "Best Score", value: summary.bestScore ?? "–", icon: Award },
    {
      label: "Improvement",
      value: summary.improvement === null ? "–" : `${summary.improvement > 0 ? "+" : ""}${summary.improvement}`,
      icon: TrendingUp,
      color:
        !summary.improvement ? "" : summary.improvement > 0 ? "text-green-600" : "text-red-600",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center gap-2 sm:gap-4">
          <Button variant="ghost" onClick={() => navigate("/dashboard")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Dashboard
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Progress Analytics</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {failed ? (
          <Card className="p-12 text-center">
            <AlertCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h2 className="text-2xl font-bold mb-2">Couldn't load your progress</h2>
            <p className="text-muted-foreground mb-6">Your interviews are safe. Please try again in a moment.</p>
            <Button onClick={loadSessions}>Try again</Button>
          </Card>
        ) : sessions.length === 0 ? (
          <Card className="p-12 text-center">
            <TrendingUp className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h2 className="text-2xl font-bold mb-2">No interviews yet</h2>
            <p className="text-muted-foreground mb-6">Finish any mock interview and your scores will show up here.</p>
            <Button onClick={() => navigate("/interview/new")}>Start an interview</Button>
          </Card>
        ) : (
          <div className="space-y-6">
            {kinds.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by interview type">
                {(["All", ...kinds] as const).map((k) => (
                  <Button
                    key={k}
                    size="sm"
                    variant={kind === k ? "default" : "outline"}
                    aria-pressed={kind === k}
                    onClick={() => {
                      setKind(k);
                      setShown(HISTORY_PAGE);
                    }}
                  >
                    {k === "All" ? "All interviews" : KIND_LABELS[k]}
                  </Button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {stats.map(({ label, value, icon: Icon, color }) => (
                <Card key={label} className="p-4 sm:p-6">
                  <div className="flex items-center gap-2 mb-2 text-muted-foreground">
                    <Icon className="h-4 w-4 shrink-0 text-primary" />
                    <h2 className="text-sm font-semibold">{label}</h2>
                  </div>
                  <p className={`text-3xl font-bold ${color || ""}`}>{value}</p>
                </Card>
              ))}
            </div>

            <Card className="p-4 sm:p-6">
              <h2 className="text-xl font-bold mb-6">Score Trend</h2>
              {chartData.length < 2 ? (
                <p className="text-muted-foreground">
                  {chartData.length === 1
                    ? "One scored interview so far. Finish another to see your trend."
                    : "None of these interviews have a score yet."}
                </p>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={chartData} margin={{ left: -20, right: 12, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="index"
                      tickFormatter={(i) => chartData[i - 1]?.date ?? ""}
                      tick={{ fontSize: 12 }}
                      minTickGap={24}
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--background))", border: "1px solid hsl(var(--border))" }}
                      labelFormatter={(i) => `${chartData[i - 1]?.type}, ${chartData[i - 1]?.date}`}
                    />
                    <Line dataKey="score" name="Score" type="monotone" stroke="hsl(var(--primary))" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </Card>

            <div className={`grid gap-6 ${focus ? "lg:grid-cols-3" : ""}`}>
              <Card className="p-4 sm:p-6 lg:col-span-2">
                <h2 className="text-xl font-bold mb-6">Average by Skill</h2>
                <div className="space-y-5">
                  {SKILLS.map(({ key, label }) => {
                    const value = summary.skills[key];
                    return (
                      <div key={key}>
                        <div className="flex justify-between mb-2">
                          <span className="text-muted-foreground">{label}</span>
                          <span className={value === null ? "text-sm text-muted-foreground" : "font-bold"}>
                            {value ?? "Not measured yet"}
                          </span>
                        </div>
                        <div className="bg-muted rounded-full h-2.5">
                          <div className="bg-primary h-2.5 rounded-full" style={{ width: `${value ?? 0}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              {focus && (
                <Card className="p-4 sm:p-6 flex flex-col">
                  <h2 className="text-xl font-bold mb-2">Work on this next</h2>
                  <p className="text-muted-foreground mb-6">
                    <span className="font-semibold text-foreground">{focus.label}</span> is your lowest skill, averaging{" "}
                    {summary.skills[focus.key]} out of 100.
                  </p>
                  <Button className="mt-auto" onClick={() => navigate(focus.practice.path)}>
                    {focus.practice.label}
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Card>
              )}
            </div>

            <Card className="p-4 sm:p-6">
              <h2 className="text-xl font-bold mb-4">Interview History</h2>
              <ul className="divide-y divide-border">
                {history.slice(0, shown).map((s) => (
                  <li key={`${s.kind}-${s.id}`} className="py-3 flex items-center gap-3 sm:gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{s.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {s.title !== KIND_LABELS[s.kind] && `${KIND_LABELS[s.kind]} · `}
                        {format(new Date(s.date), "d MMM yyyy")}
                        {s.durationSeconds ? ` · ${Math.max(1, Math.round(s.durationSeconds / 60))} min` : ""}
                      </p>
                    </div>
                    <span className={s.score === null ? "text-sm text-muted-foreground" : "font-bold text-lg"}>
                      {s.score ?? "Not scored"}
                    </span>
                    {s.resultPath && (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`View results for ${s.title}`}
                        onClick={() => navigate(s.resultPath!)}
                      >
                        View
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {history.length > shown && (
                <Button variant="ghost" className="w-full mt-3" onClick={() => setShown((n) => n + HISTORY_PAGE)}>
                  Show more
                </Button>
              )}
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
