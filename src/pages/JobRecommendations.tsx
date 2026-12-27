import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, RefreshCw, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { CreatingPlanLoader } from "@/components/ui/CreatingPlanLoader";
import { Navbar } from "@/components/Navbar";
import { RoadmapCustomizeModal } from "@/components/career/RoadmapCustomizeModal";
import { JobDetails } from "@/components/jobs/JobDetails";
import { JobRow } from "@/components/jobs/JobRow";
import { decode, type JobRecommendation } from "@/components/jobs/jobText";
import { matchJob, type JobMatch } from "@/lib/jobMatch";
import { cn } from "@/lib/utils";
import { createAndPersistCareerPlan, CreatePlanOptions } from "@/services/careerPlanService";
import { JobInterviewContext } from "@/types/jobInterview";

const PAGE_SIZE = 25;
const NO_MATCH: JobMatch = { level: "none", rank: 0, matchesRole: false, have: [], missing: [] };
const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-emerald-400";
const SELECT = "h-12 w-auto gap-1 rounded-xl border-border bg-card px-3 text-[13px] font-medium sm:gap-2 sm:px-4 sm:text-sm focus:ring-2 focus:ring-[#0F6B38] focus:ring-offset-0";

type Tab = "all" | "strong" | "saved";

/** Matches the lg breakpoint, where the details sit beside the list. */
function useIsWide() {
  const query = "(min-width: 1024px)";
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return wide;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function JobRecommendations() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [recommendations, setRecommendations] = useState<JobRecommendation[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [resumeAnalysis, setResumeAnalysis] = useState<any>(null);

  const isWide = useIsWide();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [roadmapModalOpen, setRoadmapModalOpen] = useState(false);
  const [selectedRecForRoadmap, setSelectedRecForRoadmap] = useState<JobRecommendation | null>(null);

  // Filters & State
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("all");
  const [filterLevel, setFilterLevel] = useState("all");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sortBy, setSortBy] = useState("match");
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate("/auth"); return; }

      const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (p) setProfile(p);

      const { data: ra } = await supabase
        .from("resume_analyses")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (ra && ra.length > 0) {
        setResumeAnalysis(ra[0]);
      }

      const { data: recs, error } = await supabase
        .from("job_recommendations")
        .select("*, job_postings (*)")
        .eq("user_id", user.id)
        .order("match_score", { ascending: false });

      if (error) throw error;

      const items = (recs as any) || [];
      setRecommendations(items);

      if (items.length < 100) {
        generateRecommendations(user.id, false);
      }
    } catch (e) {
      console.error(e);
      toast({ title: "Error", description: "Failed to load job recommendations", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const generateRecommendations = async (overrideUserId?: string, forceRefresh: boolean = false) => {
    setGenerating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const targetUid = overrideUserId || user?.id;
      if (!targetUid) return;

      // Fetching replaces every row, so remember which jobs were saved and put that back afterwards.
      const { data: saved, error: savedError } = await supabase
        .from("job_recommendations")
        .select("job_posting_id")
        .eq("user_id", targetUid)
        .eq("status", "saved");
      if (savedError) throw savedError;

      const { data, error } = await supabase.functions.invoke("generate-job-recommendations", {
        body: { userId: targetUid, forceRefresh },
      });
      if (error) throw error;
      if (data?.crashError) {
        console.error("EDGE FUNCTION CRASH DETAILS:", data.crashError, data.details);
        throw new Error("Backend crashed: " + data.crashError);
      }

      if (saved?.length) {
        const { error: restoreError } = await supabase
          .from("job_recommendations")
          .update({ status: "saved" })
          .eq("user_id", targetUid)
          .in("job_posting_id", saved.map((r) => r.job_posting_id));
        if (restoreError) console.error("Could not restore saved jobs:", restoreError);
      }

      if (forceRefresh) toast({ title: "Jobs updated", description: `${data?.count || 0} jobs to look through.` });

      const { data: freshRecs } = await supabase
        .from("job_recommendations")
        .select("*, job_postings (*)")
        .eq("user_id", targetUid)
        .order("match_score", { ascending: false });

      if (freshRecs) {
        setRecommendations(freshRecs as any);
      }
    } catch (e: any) {
      console.error("Scouting error:", e);
      toast({ title: "Could not update jobs", description: e.message || "Please try again in a moment.", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const updateStatus = async (recId: string, status: string) => {
    try {
      const { error } = await supabase.from("job_recommendations").update({ status }).eq("id", recId);
      if (error) throw error;
      setRecommendations((p) => p.map((r) => (r.id === recId ? { ...r, status } : r)));
      toast({ title: status === "saved" ? "Job saved" : "Removed from saved" });
    } catch (e) {
      console.error("Could not update the job:", e);
      toast({ title: "Could not update this job", description: "Please try again.", variant: "destructive" });
    }
  };

  const openRoadmapModal = (rec: JobRecommendation) => {
    setSelectedRecForRoadmap(rec);
    setRoadmapModalOpen(true);
  };

  const handleStartJobMockInterview = (rec: JobRecommendation) => {
    const job = rec.job_postings;
    const jobTitle = job?.title || "Software Engineer";
    const companyName = job?.company || "Target Company";
    const jobDescription = job?.description || "";
    const skillsRequired = job?.skills_required || [];

    // Without resume skills to compare against, no gaps can be claimed.
    const missing = mySkills.length > 0 ? (matches.get(rec.id)?.missing ?? []) : [];
    const finalSkillGaps = rec.skill_gaps?.length ? rec.skill_gaps : missing.slice(0, 4);

    const jobInterviewContext: JobInterviewContext = {
      jobTitle,
      companyName,
      jobDescription,
      skillsRequired,
      skillGaps: finalSkillGaps,
      matchRationale: rec.match_reasons,
      recommendationId: rec.id,
    };

    // Store in sessionStorage for resilience across refreshes
    sessionStorage.setItem("voke_job_interview_context", JSON.stringify(jobInterviewContext));

    toast({
      title: "Opening Elite Mock Interview",
      description: `Targeting ${jobTitle} at ${companyName}...`,
    });

    navigate("/elite-prep", {
      state: {
        jobInterviewContext,
      },
    });
  };

  const handleGenerateRoadmap = async (options: CreatePlanOptions) => {
    if (!selectedRecForRoadmap) return;
    setRoadmapModalOpen(false);
    await createCareerPlan(selectedRecForRoadmap, options);
  };

  const createCareerPlan = async (rec: JobRecommendation, options: CreatePlanOptions = {}) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({ title: "Sign in Required", description: "Please log in to generate your career roadmap", variant: "destructive" });
        return;
      }

      setCreatingPlan(true);
      const targetRole = rec.job_postings?.title || (Array.isArray(rec.job_postings) ? (rec.job_postings as any)[0]?.title : null) || "Software Engineer";
      const durationWeeks = options.durationWeeks || 4;

      let planId: string | null = null;

      // 1. Attempt edge function invocation first
      try {
        const { data, error } = await supabase.functions.invoke("create-career-plan", {
          body: {
            userId: user.id,
            targetRole,
            jobRecommendationId: rec.id,
            durationWeeks,
            experienceLevel: options.experienceLevel,
            weeklyHours: options.weeklyHours,
          },
        });

        if (error) {
          console.warn("Edge function create-career-plan returned error:", error);
          throw error;
        }

        if (data?.plan?.id) {
          planId = data.plan.id;
        }
      } catch (invokeErr) {
        console.warn("Edge function unavailable or returned non-2xx status, activating resilient client generator:", invokeErr);
      }

      // 2. If edge function failed or did not return a plan, fall back to direct resilient generation
      if (!planId) {
        const localPlan = await createAndPersistCareerPlan(user.id, targetRole, rec, options);
        if (localPlan?.id) {
          planId = localPlan.id;
        }
      }

      if (planId) {
        toast({
          title: "Roadmap Created",
          description: `Personalized ${durationWeeks}-Week prep roadmap for ${targetRole} is ready.`,
        });
        navigate(`/career-plan/${planId}`);
      } else {
        throw new Error("Unable to save career roadmap to your profile.");
      }
    } catch (e: any) {
      console.error("Career plan creation failed:", e);
      toast({
        title: "Error",
        description: e.message || "Failed to create career plan",
        variant: "destructive"
      });
      setCreatingPlan(false);
    }
  };

  const targetRole: string = profile?.target_role || resumeAnalysis?.analysis_result?.target_role || "";
  const mySkills = useMemo<string[]>(() => {
    const skills = resumeAnalysis?.analysis_result?.skills;
    return Array.isArray(skills) ? skills.filter((s): s is string => typeof s === "string") : [];
  }, [resumeAnalysis]);

  const matches = useMemo(
    () =>
      new Map(
        recommendations.map((r) => [
          r.id,
          matchJob(decode(r.job_postings?.title), (r.job_postings?.skills_required || []).map(decode).filter(Boolean), targetRole, mySkills),
        ])
      ),
    [recommendations, targetRole, mySkills]
  );
  const matchOf = (rec: JobRecommendation) => matches.get(rec.id) ?? NO_MATCH;

  const active = useMemo(() => recommendations.filter((r) => r.status !== "rejected" && r.job_postings), [recommendations]);
  const remoteCount = active.filter((r) => r.job_postings.remote_ok).length;
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "all", label: "All jobs", count: active.length },
    { id: "strong", label: "Strong matches", count: active.filter((r) => matches.get(r.id)?.level === "strong").length },
    { id: "saved", label: "Saved", count: active.filter((r) => r.status === "saved").length },
  ];

  const filteredRecs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const posted = (r: JobRecommendation) => new Date(r.job_postings.posted_date || 0).getTime();
    return active
      .filter((r) => {
        const job = r.job_postings;
        if (activeTab === "strong" && matches.get(r.id)?.level !== "strong") return false;
        if (activeTab === "saved" && r.status !== "saved") return false;
        if (remoteOnly && !job.remote_ok) return false;
        if (filterLevel !== "all" && job.experience_level !== filterLevel) return false;
        return !q || [job.title, job.company, ...(job.skills_required || [])].some((t) => decode(t).toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sortBy === "company") return (a.job_postings.company || "").localeCompare(b.job_postings.company || "");
        const byMatch = sortBy === "match" ? (matches.get(b.id)?.rank ?? 0) - (matches.get(a.id)?.rank ?? 0) : 0;
        return byMatch || posted(b) - posted(a);
      });
  }, [active, matches, activeTab, search, remoteOnly, filterLevel, sortBy]);

  useEffect(() => setVisible(PAGE_SIZE), [activeTab, search, remoteOnly, filterLevel, sortBy]);

  const hasActiveFilters = !!search || remoteOnly || filterLevel !== "all" || activeTab !== "all";
  const clearAllFilters = () => {
    setSearch("");
    setRemoteOnly(false);
    setFilterLevel("all");
    setActiveTab("all");
  };

  // On wide screens a job is always open; on small ones it opens when tapped.
  const selected = filteredRecs.find((r) => r.id === selectedId) ?? (isWide ? filteredRecs[0] : active.find((r) => r.id === selectedId));

  const details = selected && (
    <JobDetails
      rec={selected}
      match={matchOf(selected)}
      targetRole={targetRole}
      knowsSkills={mySkills.length > 0}
      onToggleSave={() => updateStatus(selected.id, selected.status === "saved" ? "new" : "saved")}
      onPractise={() => handleStartJobMockInterview(selected)}
      onRoadmap={() => openRoadmapModal(selected)}
    />
  );

  return (
    <div className="min-h-screen bg-background font-sans">
      {creatingPlan && <CreatingPlanLoader />}
      <Navbar />

      <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-24 sm:px-6">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">Job matches</h1>
            <p className="mt-2 text-pretty text-base text-muted-foreground">
              {targetRole ? <>Ranked for <span className="font-medium text-foreground">{targetRole}</span>. </> : "Set a target role to rank these for you. "}
              <Link to="/profile" className={cn("whitespace-nowrap rounded font-medium text-foreground underline underline-offset-4 hover:no-underline", FOCUS)}>
                {targetRole ? "Change role" : "Set role"}
              </Link>
            </p>
          </div>
          <button
            type="button"
            onClick={() => generateRecommendations(undefined, true)}
            disabled={generating || loading}
            aria-label="Refresh jobs"
            className={cn(
              "flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-wait disabled:opacity-60 sm:px-4",
              FOCUS
            )}
          >
            <RefreshCw className={cn("h-4 w-4", generating && "animate-spin")} />
            <span className="hidden sm:inline">{generating ? "Refreshing" : "Refresh jobs"}</span>
          </button>
        </header>

        <div className="mt-7 flex flex-wrap gap-2 sm:gap-2.5">
          <div className="relative min-w-0 flex-[1_1_100%] md:flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              aria-label="Search jobs"
              placeholder="Search by title, company or skill"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-11 text-base text-foreground outline-none transition-shadow placeholder:text-muted-foreground focus:ring-2 focus:ring-[#0F6B38] dark:focus:ring-emerald-400 sm:text-[15px]"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className={cn("absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground", FOCUS)}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Select value={filterLevel} onValueChange={setFilterLevel}>
            <SelectTrigger aria-label="Experience level" className={cn(SELECT, "flex-auto md:flex-none")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any level</SelectItem>
              <SelectItem value="entry">Entry level</SelectItem>
              <SelectItem value="mid">Mid level</SelectItem>
              <SelectItem value="senior">Senior</SelectItem>
            </SelectContent>
          </Select>
          {/* Only useful when some jobs are not remote */}
          {(remoteOnly || (remoteCount > 0 && remoteCount < active.length)) && (
            <Select value={remoteOnly ? "remote" : "any"} onValueChange={(v) => setRemoteOnly(v === "remote")}>
              <SelectTrigger aria-label="Location" className={cn(SELECT, "flex-auto md:flex-none")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Anywhere</SelectItem>
                <SelectItem value="remote">Remote only</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger aria-label="Sort jobs" className={cn(SELECT, "flex-auto md:flex-none")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="match">Best match</SelectItem>
              <SelectItem value="newest">Newest</SelectItem>
              <SelectItem value="company">Company A to Z</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mt-5 flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "-mb-px cursor-pointer whitespace-nowrap border-b-2 pb-3 pt-1 text-sm font-semibold outline-none transition-colors focus-visible:text-[#0F6B38] dark:focus-visible:text-emerald-400",
                activeTab === tab.id
                  ? "border-[#0F6B38] text-foreground dark:border-emerald-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
              {!loading && <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{tab.count}</span>}
            </button>
          ))}
        </div>

        {loading ? (
          <div role="status" aria-label="Loading jobs" className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
            <Skeleton className="hidden h-[34rem] rounded-3xl lg:block" />
          </div>
        ) : filteredRecs.length === 0 ? (
          <div className="mx-auto max-w-md py-20 text-center">
            {generating && <Loader2 className="mx-auto mb-4 h-7 w-7 animate-spin text-[#0F6B38] dark:text-emerald-400" />}
            <h2 className="text-xl font-semibold text-foreground">
              {generating ? "Finding jobs for you" : activeTab === "saved" && !search ? "No saved jobs yet" : "No jobs found"}
            </h2>
            <p className="mt-2 text-pretty text-base text-muted-foreground">
              {generating
                ? "This can take a minute."
                : activeTab === "saved" && !search
                  ? "Use the bookmark on any job to keep it here."
                  : hasActiveFilters
                    ? "Try a different search or clear the filters."
                    : "Refresh to look for new openings."}
            </p>
            {!generating && (
              <button
                type="button"
                onClick={hasActiveFilters ? clearAllFilters : () => generateRecommendations(undefined, true)}
                className={cn("mt-6 h-11 cursor-pointer rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0B572D]", FOCUS)}
              >
                {hasActiveFilters ? "Show all jobs" : "Refresh jobs"}
              </button>
            )}
          </div>
        ) : (
          <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <div>
              <ul className="space-y-1">
                {filteredRecs.slice(0, visible).map((rec) => (
                  <li key={rec.id}>
                    <JobRow
                      rec={rec}
                      match={matchOf(rec)}
                      isSelected={isWide && rec.id === selected?.id}
                      onSelect={() => {
                        setSelectedId(rec.id);
                        if (!isWide) setSheetOpen(true);
                      }}
                    />
                  </li>
                ))}
              </ul>
              {filteredRecs.length > visible && (
                <button
                  type="button"
                  onClick={() => setVisible((n) => n + PAGE_SIZE)}
                  className={cn("mt-4 h-11 w-full cursor-pointer rounded-xl border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted", FOCUS)}
                >
                  Show more jobs
                </button>
              )}
            </div>
            {isWide && (
              // A new key starts each job at the top of its details.
              <div key={selected?.id} className="sticky top-24 max-h-[calc(100dvh-7.5rem)] overflow-y-auto rounded-3xl border border-border bg-card">
                {details}
              </div>
            )}
          </div>
        )}
      </main>

      <Sheet open={sheetOpen && !isWide && !!selected} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border-border bg-card p-0">
          <SheetTitle className="sr-only">{decode(selected?.job_postings?.title)}</SheetTitle>
          <SheetDescription className="sr-only">Job details</SheetDescription>
          {details}
        </SheetContent>
      </Sheet>

      {selectedRecForRoadmap && (
        <RoadmapCustomizeModal
          isOpen={roadmapModalOpen}
          onClose={() => setRoadmapModalOpen(false)}
          targetRole={decode(selectedRecForRoadmap.job_postings?.title) || "Software Engineer"}
          companyName={decode(selectedRecForRoadmap.job_postings?.company)}
          skillGaps={selectedRecForRoadmap.skill_gaps}
          skillsRequired={selectedRecForRoadmap.job_postings?.skills_required}
          onGenerate={handleGenerateRoadmap}
          isLoading={creatingPlan}
        />
      )}
    </div>
  );
}
