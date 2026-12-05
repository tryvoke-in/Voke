import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADMIN_EMAILS = [
  "sharma.priyanshu3434@gmail.com",
  "nikhilbhor201@gmail.com",
  "ompawar396@gmail.com",
  "srivastavsrijal@gmail.com",
];

const ROLLUP_VERSION = 2;
const ROLLUP_WAITLIST_EMAIL = "platform_interview_daily_rollup@stats.voke.internal";

interface ModuleBreakdown {
  aiTextAndPro: number;
  video: number;
  peer: number;
  college: number;
  elite: number;
}

interface StoredRollupSnapshot {
  version: number;
  lockedDateKey: string; // YYYY-MM-DD in Asia/Kolkata — all days strictly BEFORE this key are locked in baselineBeforeToday
  baselineBeforeToday: number;
  firstInterviewDate: string | null;
  dailyCounts: Record<string, number>;
  moduleBreakdownBeforeToday: ModuleBreakdown;
  totalInterviews: number;
  avgAiScore: string | null;
  lastSyncedAt: string;
}

function getISTDateKey(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return getISTDateKey(new Date());
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function getStartOfISTDayIso(dateKey: string): string {
  // Asia/Kolkata is fixed UTC+05:30 with no DST
  return new Date(`${dateKey}T00:00:00+05:30`).toISOString();
}

function emptyBreakdown(): ModuleBreakdown {
  return { aiTextAndPro: 0, video: 0, peer: 0, college: 0, elite: 0 };
}

async function fetchAllPaginated(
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

function countEventsInWindow(params: {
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

  // Collect college_assessment timestamps from interview_sessions to prevent double-counting authenticated college Pro calls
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
    const dt = row.scheduled_at || row.created_at;
    const tracked = trackDate(dt);
    if (!tracked) continue;
    breakdown.peer += 1;
  }

  // Elite Coding / Round 3 progress (Rounds 1, 2, 4 already insert into interview_sessions as elite_interview)
  for (const row of eliteRows) {
    const rounds = row?.progress_data?.rounds;
    if (!Array.isArray(rounds)) continue;
    for (const r of rounds) {
      const isCodingRound = r?.roundNumber === 3 || String(r?.roundId || "").includes("coding");
      const attempted = (r?.attempts || 0) > 0 || r?.status === "passed" || r?.status === "failed" || !!r?.completedAt;
      if (!isCodingRound || !attempted) continue;
      const dt = r?.completedAt || row?.updated_at || row?.created_at;
      const tracked = trackDate(dt);
      if (!tracked) continue;
      breakdown.elite += 1;
    }
  }

  // College Assessment & guest Campus Ambassador / Role Hiring results stored in waitlist
  for (const row of collegeResultRows) {
    let completedAt: string | undefined;
    try {
      const parsed = row.phone_number ? JSON.parse(row.phone_number) : null;
      completedAt = parsed?.completedAt;
    } catch { }
    const dt = completedAt || row.created_at;
    const ms = dt ? new Date(dt).getTime() : NaN;
    if (isNaN(ms) || ms < minTimestampMs) continue;

    const alreadyInInterviewSessions = collegeSessionTimestamps.some((t) => Math.abs(t - ms) < 180_000);
    if (alreadyInInterviewSessions) continue;

    if (!trackDate(dt)) continue;
    breakdown.college += 1;
  }

  const count = Object.values(dayCounts).reduce((a, b) => a + b, 0);
  return { dayCounts, breakdown, earliestIso, count };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !user || !user.email || !ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let forceRecount = false;
    let action = "interview_stats";
    try {
      const body = await req.json();
      forceRecount = Boolean(body?.forceRecount);
      if (typeof body?.action === "string") {
        action = body.action;
      }
    } catch { }

    if (action === "fetch_analytics") {
      const allActivities: any[] = [];
      const pageSize = 1000;
      let from = 0;
      for (let page = 0; page < 20; page++) {
        const { data, error } = await supabaseAdmin
          .from("user_activities")
          .select("id, user_id, user_email, session_id, event_type, page_path, action_details, user_agent, created_at")
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error || !Array.isArray(data) || data.length === 0) break;
        allActivities.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      return new Response(
        JSON.stringify({ activities: allActivities }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const todayKey = getISTDateKey(new Date());

    // 1. Load saved daily incremental rollup snapshot (from platform_interview_stats or waitlist mirror)
    let savedSnapshot: StoredRollupSnapshot | null = null;
    if (!forceRecount) {
      try {
        const { data: statsRow } = await supabaseAdmin
          .from("platform_interview_stats")
          .select("*")
          .eq("id", "global")
          .maybeSingle();

        if (statsRow && statsRow.locked_before_date) {
          savedSnapshot = {
            version: ROLLUP_VERSION,
            lockedDateKey: String(statsRow.locked_before_date).slice(0, 10),
            baselineBeforeToday: Number(statsRow.baseline_count || 0),
            firstInterviewDate: statsRow.first_interview_at || null,
            dailyCounts: (statsRow.daily_counts as Record<string, number>) || {},
            moduleBreakdownBeforeToday: (statsRow.module_breakdown as ModuleBreakdown) || emptyBreakdown(),
            totalInterviews: Number(statsRow.total_interviews || 0),
            avgAiScore: statsRow.avg_ai_score !== null && statsRow.avg_ai_score !== undefined ? `${Number(statsRow.avg_ai_score).toFixed(1)}%` : null,
            lastSyncedAt: statsRow.updated_at || new Date().toISOString(),
          };
        }
      } catch { }

      if (!savedSnapshot) {
        try {
          const { data: wlRow } = await supabaseAdmin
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
    }

    // 2. Decide full one-time backfill vs fast incremental delta query
    let mode: "initial_backfill" | "incremental" = "initial_backfill";
    let finalDailyCounts: Record<string, number> = {};
    let baselineBeforeToday = 0;
    let firstInterviewDate: string | null = null;
    let totalBreakdown = emptyBreakdown();
    let baselineBreakdown = emptyBreakdown();

    if (savedSnapshot && savedSnapshot.lockedDateKey) {
      mode = "incremental";
      const deltaStartIso = getStartOfISTDayIso(savedSnapshot.lockedDateKey);
      const deltaStartMs = new Date(deltaStartIso).getTime();

      const [interviewRows, videoRows, peerRows, eliteRows, collegeResultRows] = await Promise.all([
        fetchAllPaginated((f, t) => supabaseAdmin.from("interview_sessions").select("created_at, interview_type").gte("created_at", deltaStartIso).range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("video_interview_sessions").select("created_at").gte("created_at", deltaStartIso).range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("peer_interview_sessions").select("created_at, scheduled_at").gte("created_at", deltaStartIso).range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("elite_prep_progress").select("created_at, updated_at, progress_data").gte("updated_at", deltaStartIso).range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("waitlist").select("created_at, phone_number").eq("status", "college_candidate_result").gte("created_at", deltaStartIso).range(f, t)),
      ]);

      const delta = countEventsInWindow({
        interviewRows,
        videoRows,
        peerRows,
        eliteRows,
        collegeResultRows,
        minTimestampMs: deltaStartMs,
      });

      // Keep locked days strictly before savedSnapshot.lockedDateKey, replace/add days >= savedSnapshot.lockedDateKey
      finalDailyCounts = { ...savedSnapshot.dailyCounts };
      for (const k of Object.keys(finalDailyCounts)) {
        if (k >= savedSnapshot.lockedDateKey) {
          delete finalDailyCounts[k];
        }
      }
      for (const [k, v] of Object.entries(delta.dayCounts)) {
        finalDailyCounts[k] = v;
      }

      // Compute newly completed days (savedSnapshot.lockedDateKey <= d < todayKey) to advance baseline
      let newlyLockedCount = 0;
      for (const [k, v] of Object.entries(delta.dayCounts)) {
        if (k < todayKey) {
          newlyLockedCount += v;
        }
      }

      baselineBeforeToday = savedSnapshot.baselineBeforeToday + newlyLockedCount;
      firstInterviewDate = savedSnapshot.firstInterviewDate || delta.earliestIso;

      const todayStartMs = new Date(getStartOfISTDayIso(todayKey)).getTime();
      const todayOnly = countEventsInWindow({
        interviewRows,
        videoRows,
        peerRows,
        eliteRows,
        collegeResultRows,
        minTimestampMs: todayStartMs,
      });

      const pastBreakdown: ModuleBreakdown = {
        aiTextAndPro: Math.max(0, delta.breakdown.aiTextAndPro - todayOnly.breakdown.aiTextAndPro),
        video: Math.max(0, delta.breakdown.video - todayOnly.breakdown.video),
        peer: Math.max(0, delta.breakdown.peer - todayOnly.breakdown.peer),
        college: Math.max(0, delta.breakdown.college - todayOnly.breakdown.college),
        elite: Math.max(0, delta.breakdown.elite - todayOnly.breakdown.elite),
      };

      const savedMb = savedSnapshot.moduleBreakdownBeforeToday || emptyBreakdown();
      baselineBreakdown = {
        aiTextAndPro: savedMb.aiTextAndPro + pastBreakdown.aiTextAndPro,
        video: savedMb.video + pastBreakdown.video,
        peer: savedMb.peer + pastBreakdown.peer,
        college: savedMb.college + pastBreakdown.college,
        elite: savedMb.elite + pastBreakdown.elite,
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
        fetchAllPaginated((f, t) => supabaseAdmin.from("interview_sessions").select("created_at, interview_type").range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("video_interview_sessions").select("created_at").range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("peer_interview_sessions").select("created_at, scheduled_at").range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("elite_prep_progress").select("created_at, updated_at, progress_data").range(f, t)),
        fetchAllPaginated((f, t) => supabaseAdmin.from("waitlist").select("created_at, phone_number").eq("status", "college_candidate_result").range(f, t)),
      ]);

      const full = countEventsInWindow({
        interviewRows,
        videoRows,
        peerRows,
        eliteRows,
        collegeResultRows,
      });

      finalDailyCounts = full.dayCounts;
      firstInterviewDate = full.earliestIso;
      totalBreakdown = full.breakdown;

      baselineBeforeToday = Object.entries(finalDailyCounts)
        .filter(([day]) => day < todayKey)
        .reduce((sum, [, c]) => sum + c, 0);

      const pastOnly = countEventsInWindow({
        interviewRows: interviewRows.filter(r => getISTDateKey(r.created_at) < todayKey),
        videoRows: videoRows.filter(r => getISTDateKey(r.created_at) < todayKey),
        peerRows: peerRows.filter(r => getISTDateKey(r.scheduled_at || r.created_at) < todayKey),
        eliteRows,
        collegeResultRows: collegeResultRows.filter(r => getISTDateKey(r.created_at) < todayKey),
      });
      // Adjust elite pastOnly accurately using day counts from past days
      const todayStartMs = new Date(getStartOfISTDayIso(todayKey)).getTime();
      const todayOnly = countEventsInWindow({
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

    const todayCount = finalDailyCounts[todayKey] || 0;
    const totalInterviews = baselineBeforeToday + todayCount;

    // 3. Real average AI score across all scored AI & Video sessions
    const [{ data: aiScored }, { data: vidScored }] = await Promise.all([
      supabaseAdmin.from("interview_sessions").select("overall_score").not("overall_score", "is", null).gt("overall_score", 0),
      supabaseAdmin.from("video_interview_sessions").select("overall_score").not("overall_score", "is", null).gt("overall_score", 0),
    ]);
    const allScores = [
      ...(aiScored || []).map((r: any) => Number(r.overall_score)),
      ...(vidScored || []).map((r: any) => Number(r.overall_score)),
    ].filter((n) => !isNaN(n) && n > 0);
    const avgScoreNum = allScores.length > 0 ? allScores.reduce((a, b) => a + b, 0) / allScores.length : null;
    const avgAiScore = avgScoreNum !== null ? `${avgScoreNum.toFixed(1)}%` : "0.0%";

    const nowIso = new Date().toISOString();
    const newSnapshot: StoredRollupSnapshot = {
      version: ROLLUP_VERSION,
      lockedDateKey: todayKey,
      baselineBeforeToday,
      firstInterviewDate,
      dailyCounts: finalDailyCounts,
      moduleBreakdownBeforeToday: baselineBreakdown,
      totalInterviews,
      avgAiScore,
      lastSyncedAt: nowIso,
    };

    // 4. Persist snapshot so next open / tomorrow adds only new interviews without recounting whole DB
    try {
      await supabaseAdmin.from("platform_interview_stats").upsert({
        id: "global",
        total_interviews: totalInterviews,
        baseline_count: baselineBeforeToday,
        locked_before_date: todayKey,
        first_interview_at: firstInterviewDate,
        daily_counts: finalDailyCounts,
        module_breakdown: baselineBreakdown,
        avg_ai_score: avgScoreNum,
        updated_at: nowIso,
      }, { onConflict: "id" });
    } catch { }

    try {
      await supabaseAdmin.from("waitlist").upsert({
        email: ROLLUP_WAITLIST_EMAIL,
        college_name: "Voke Platform Stats",
        phone_number: JSON.stringify(newSnapshot),
        status: "platform_daily_stats",
      }, { onConflict: "email" });
    } catch { }

    return new Response(
      JSON.stringify({
        totalInterviews,
        todayCount,
        baselineBeforeToday,
        lockedDateKey: todayKey,
        firstInterviewDate,
        dailyCounts: finalDailyCounts,
        moduleBreakdown: totalBreakdown,
        avgAiScore,
        mode,
        lastSyncedAt: nowIso,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
