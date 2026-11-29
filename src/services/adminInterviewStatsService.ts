import { supabase } from "@/integrations/supabase/client";

export interface PlatformModuleBreakdown {
  aiTextAndPro: number;
  video: number;
  peer: number;
  college: number;
  elite: number;
}

export interface PlatformInterviewStatsResult {
  totalInterviews: number;
  todayCount: number;
  baselineBeforeToday: number;
  lockedDateKey: string;
  firstInterviewDate: string | null;
  dailyCounts: Record<string, number>;
  moduleBreakdown: PlatformModuleBreakdown;
  avgAiScore: string;
  mode: "initial_backfill" | "incremental";
  source: "edge" | "client_rollup";
  lastSyncedAt: string;
}

const ROLLUP_VERSION = 2;
const ROLLUP_WAITLIST_EMAIL = "platform_interview_daily_rollup@stats.voke.internal";

interface StoredRollupSnapshot {
  version: number;
  lockedDateKey: string;
  baselineBeforeToday: number;
  firstInterviewDate: string | null;
  dailyCounts: Record<string, number>;
  moduleBreakdownBeforeToday: PlatformModuleBreakdown;
  totalInterviews: number;
  avgAiScore: string | null;
  lastSyncedAt: string;
}

export function getISTDateKey(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return getISTDateKey(new Date());
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function getStartOfISTDayIso(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00+05:30`).toISOString();
}

function emptyBreakdown(): PlatformModuleBreakdown {
  return { aiTextAndPro: 0, video: 0, peer: 0, college: 0, elite: 0 };
}

async function fetchAllClientRows(
  queryFactory: (from: number, to: number) => any,
  pageSize = 1000
): Promise<any[]> {
  const all: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await queryFactory(from, from + pageSize - 1);
    if (error || !Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

function aggregateClientWindow(params: {
  interviewRows: any[];
  videoRows: any[];
  peerRows: any[];
  eliteRows: any[];
  collegeResultRows: any[];
  minTimestampMs?: number;
}) {
  const { interviewRows, videoRows, peerRows, eliteRows, collegeResultRows, minTimestampMs = 0 } = params;
  const dayCounts: Record<string, number> = {};
  const breakdown = emptyBreakdown();
  let earliestIso: string | null = null;

  const trackDate = (iso?: string | null) => {
    if (!iso) return null;
    const ms = new Date(iso).getTime();
    if (isNaN(ms) || ms < minTimestampMs) return null;
    if (!earliestIso || ms < new Date(earliestIso).getTime()) {
      earliestIso = new Date(ms).toISOString();
    }
    const key = getISTDateKey(new Date(ms));
    dayCounts[key] = (dayCounts[key] || 0) + 1;
    return { ms, key };
  };

  const collegeSessionTimestamps: number[] = [];

  for (const row of interviewRows) {
    const tracked = trackDate(row.created_at);
    if (!tracked) continue;
    const iType = String(row.interview_type || "").toLowerCase();
    if (iType === "elite_interview") {
      breakdown.elite += 1;
    } else if (iType === "college_assessment") {
      breakdown.college += 1;
      collegeSessionTimestamps.push(tracked.ms);
    } else {
      breakdown.aiTextAndPro += 1;
    }
  }

  for (const row of videoRows) {
    const tracked = trackDate(row.created_at);
    if (!tracked) continue;
    breakdown.video += 1;
  }

  for (const row of peerRows) {
    const tracked = trackDate(row.scheduled_at || row.created_at);
    if (!tracked) continue;
    breakdown.peer += 1;
  }

  for (const row of eliteRows) {
    const rounds = row?.progress_data?.rounds;
    if (!Array.isArray(rounds)) continue;
    for (const r of rounds) {
      const isCodingRound = r?.roundNumber === 3 || String(r?.roundId || "").includes("coding");
      const attempted = (r?.attempts || 0) > 0 || r?.status === "passed" || r?.status === "failed" || !!r?.completedAt;
      if (!isCodingRound || !attempted) continue;
      const dt = r?.completedAt || row?.updated_at || row?.created_at;
      if (!trackDate(dt)) continue;
      breakdown.elite += 1;
    }
  }

  for (const row of collegeResultRows) {
    let completedAt: string | undefined;
    try {
      const parsed = row.phone_number ? JSON.parse(row.phone_number) : null;
      completedAt = parsed?.completedAt;
    } catch { }
    const dt = completedAt || row.created_at;
    const ms = dt ? new Date(dt).getTime() : NaN;
    if (isNaN(ms) || ms < minTimestampMs) continue;

    if (collegeSessionTimestamps.some((t) => Math.abs(t - ms) < 180_000)) continue;
    if (!trackDate(dt)) continue;
    breakdown.college += 1;
  }

  return { dayCounts, breakdown, earliestIso };
}

/**
 * Fetches actual platform-wide conducted interviews count across all modules
 * (AI Text, Pro Voice, Video, Peer, College Assessments/Drives, Elite Prep/Repo/Coding),
 * maintaining a persistent daily incremental rollup in Supabase so repeat opens
 * only query new records since the last saved date.
 */
export async function fetchPlatformInterviewStats(
  options: { forceRecount?: boolean } = {}
): Promise<PlatformInterviewStatsResult> {
  const { forceRecount = false } = options;

  // 1. Primary path: Admin Edge Function with SERVICE_ROLE_KEY (bypasses per-user RLS across all modules)
  try {
    const { data, error } = await supabase.functions.invoke("admin-interview-stats", {
      body: { forceRecount },
    });

    if (!error && data && typeof data.totalInterviews === "number") {
      return {
        totalInterviews: data.totalInterviews,
        todayCount: data.todayCount || 0,
        baselineBeforeToday: data.baselineBeforeToday || 0,
        lockedDateKey: data.lockedDateKey || getISTDateKey(new Date()),
        firstInterviewDate: data.firstInterviewDate || null,
        dailyCounts: data.dailyCounts || {},
        moduleBreakdown: data.moduleBreakdown || emptyBreakdown(),
        avgAiScore: data.avgAiScore || "0.0%",
        mode: data.mode || "incremental",
        source: "edge",
        lastSyncedAt: data.lastSyncedAt || new Date().toISOString(),
      };
    }
  } catch (edgeErr) {
    console.warn("[AdminStats] Edge function unavailable, falling back to incremental client rollup:", edgeErr);
  }

  // 2. Fallback path: Incremental daily rollup via Supabase tables & waitlist stats mirror
  const todayKey = getISTDateKey(new Date());
  let savedSnapshot: StoredRollupSnapshot | null = null;

  if (!forceRecount) {
    try {
      const { data: wlRow } = await supabase
        .from("waitlist")
        .select("phone_number")
        .eq("email", ROLLUP_WAITLIST_EMAIL)
        .eq("status", "platform_daily_stats")
        .maybeSingle();

      if (wlRow?.phone_number) {
        const parsed = JSON.parse(wlRow.phone_number);
        if (parsed?.version === ROLLUP_VERSION && parsed?.lockedDateKey) {
          savedSnapshot = parsed as StoredRollupSnapshot;
        }
      }
    } catch { }
  }

  let mode: "initial_backfill" | "incremental" = "initial_backfill";
  let dailyCounts: Record<string, number> = {};
  let baselineBeforeToday = 0;
  let firstInterviewDate: string | null = null;
  let baselineBreakdown = emptyBreakdown();
  let totalBreakdown = emptyBreakdown();

  if (savedSnapshot && savedSnapshot.lockedDateKey) {
    mode = "incremental";
    const deltaStartIso = getStartOfISTDayIso(savedSnapshot.lockedDateKey);
    const deltaStartMs = new Date(deltaStartIso).getTime();

    const [interviewRows, videoRows, peerRows, eliteRows, collegeResultRows] = await Promise.all([
      fetchAllClientRows((f, t) => supabase.from("interview_sessions").select("created_at, interview_type").gte("created_at", deltaStartIso).range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("video_interview_sessions").select("created_at").gte("created_at", deltaStartIso).range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("peer_interview_sessions").select("created_at, scheduled_at").gte("created_at", deltaStartIso).range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("elite_prep_progress").select("created_at, updated_at, progress_data").gte("updated_at", deltaStartIso).range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("waitlist").select("created_at, phone_number").eq("status", "college_candidate_result").gte("created_at", deltaStartIso).range(f, t)),
    ]);

    const delta = aggregateClientWindow({
      interviewRows,
      videoRows,
      peerRows,
      eliteRows,
      collegeResultRows,
      minTimestampMs: deltaStartMs,
    });

    dailyCounts = { ...savedSnapshot.dailyCounts };
    for (const k of Object.keys(dailyCounts)) {
      if (k >= savedSnapshot.lockedDateKey) delete dailyCounts[k];
    }
    for (const [k, v] of Object.entries(delta.dayCounts)) {
      dailyCounts[k] = v;
    }

    let newlyLocked = 0;
    for (const [k, v] of Object.entries(delta.dayCounts)) {
      if (k < todayKey) newlyLocked += v;
    }

    baselineBeforeToday = savedSnapshot.baselineBeforeToday + newlyLocked;
    firstInterviewDate = savedSnapshot.firstInterviewDate || delta.earliestIso;

    const todayStartMs = new Date(getStartOfISTDayIso(todayKey)).getTime();
    const todayOnly = aggregateClientWindow({
      interviewRows,
      videoRows,
      peerRows,
      eliteRows,
      collegeResultRows,
      minTimestampMs: todayStartMs,
    });

    const pastBreakdown: PlatformModuleBreakdown = {
      aiTextAndPro: Math.max(0, delta.breakdown.aiTextAndPro - todayOnly.breakdown.aiTextAndPro),
      video: Math.max(0, delta.breakdown.video - todayOnly.breakdown.video),
      peer: Math.max(0, delta.breakdown.peer - todayOnly.breakdown.peer),
      college: Math.max(0, delta.breakdown.college - todayOnly.breakdown.college),
      elite: Math.max(0, delta.breakdown.elite - todayOnly.breakdown.elite),
    };

    const prevMb = savedSnapshot.moduleBreakdownBeforeToday || emptyBreakdown();
    baselineBreakdown = {
      aiTextAndPro: prevMb.aiTextAndPro + pastBreakdown.aiTextAndPro,
      video: prevMb.video + pastBreakdown.video,
      peer: prevMb.peer + pastBreakdown.peer,
      college: prevMb.college + pastBreakdown.college,
      elite: prevMb.elite + pastBreakdown.elite,
    };

    totalBreakdown = {
      aiTextAndPro: baselineBreakdown.aiTextAndPro + todayOnly.breakdown.aiTextAndPro,
      video: baselineBreakdown.video + todayOnly.breakdown.video,
      peer: baselineBreakdown.peer + todayOnly.breakdown.peer,
      college: baselineBreakdown.college + todayOnly.breakdown.college,
      elite: baselineBreakdown.elite + todayOnly.breakdown.elite,
    };
  } else {
    mode = "initial_backfill";
    const [interviewRows, videoRows, peerRows, eliteRows, collegeResultRows] = await Promise.all([
      fetchAllClientRows((f, t) => supabase.from("interview_sessions").select("created_at, interview_type").range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("video_interview_sessions").select("created_at").range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("peer_interview_sessions").select("created_at, scheduled_at").range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("elite_prep_progress").select("created_at, updated_at, progress_data").range(f, t)),
      fetchAllClientRows((f, t) => supabase.from("waitlist").select("created_at, phone_number").eq("status", "college_candidate_result").range(f, t)),
    ]);

    const full = aggregateClientWindow({
      interviewRows,
      videoRows,
      peerRows,
      eliteRows,
      collegeResultRows,
    });

    dailyCounts = full.dayCounts;
    firstInterviewDate = full.earliestIso;
    totalBreakdown = full.breakdown;

    baselineBeforeToday = Object.entries(dailyCounts)
      .filter(([d]) => d < todayKey)
      .reduce((acc, [, c]) => acc + c, 0);

    const todayStartMs = new Date(getStartOfISTDayIso(todayKey)).getTime();
    const todayOnly = aggregateClientWindow({
      interviewRows,
      videoRows,
      peerRows,
      eliteRows,
      collegeResultRows,
      minTimestampMs: todayStartMs,
    });

    baselineBreakdown = {
      aiTextAndPro: Math.max(0, totalBreakdown.aiTextAndPro - todayOnly.breakdown.aiTextAndPro),
      video: Math.max(0, totalBreakdown.video - todayOnly.breakdown.video),
      peer: Math.max(0, totalBreakdown.peer - todayOnly.breakdown.peer),
      college: Math.max(0, totalBreakdown.college - todayOnly.breakdown.college),
      elite: Math.max(0, totalBreakdown.elite - todayOnly.breakdown.elite),
    };
  }

  const todayCount = dailyCounts[todayKey] || 0;
  const totalInterviews = baselineBeforeToday + todayCount;

  // Dynamic avg score from interview_sessions + video_interview_sessions
  const [{ data: aiScored }, { data: vidScored }] = await Promise.all([
    supabase.from("interview_sessions").select("overall_score").not("overall_score", "is", null).gt("overall_score", 0),
    supabase.from("video_interview_sessions").select("overall_score").not("overall_score", "is", null).gt("overall_score", 0),
  ]);
  const allScores = [
    ...(aiScored || []).map((r) => Number(r.overall_score)),
    ...(vidScored || []).map((r) => Number(r.overall_score)),
  ].filter((n) => !isNaN(n) && n > 0);
  const avgAiScore = allScores.length > 0
    ? `${(allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(1)}%`
    : "0.0%";

  const nowIso = new Date().toISOString();
  const newSnapshot: StoredRollupSnapshot = {
    version: ROLLUP_VERSION,
    lockedDateKey: todayKey,
    baselineBeforeToday,
    firstInterviewDate,
    dailyCounts,
    moduleBreakdownBeforeToday: baselineBreakdown,
    totalInterviews,
    avgAiScore,
    lastSyncedAt: nowIso,
  };

  try {
    await supabase.from("waitlist").upsert({
      email: ROLLUP_WAITLIST_EMAIL,
      college_name: "Voke Platform Stats",
      phone_number: JSON.stringify(newSnapshot),
      status: "platform_daily_stats",
    }, { onConflict: "email" });
  } catch { }

  return {
    totalInterviews,
    todayCount,
    baselineBeforeToday,
    lockedDateKey: todayKey,
    firstInterviewDate,
    dailyCounts,
    moduleBreakdown: totalBreakdown,
    avgAiScore,
    mode,
    source: "client_rollup",
    lastSyncedAt: nowIso,
  };
}
