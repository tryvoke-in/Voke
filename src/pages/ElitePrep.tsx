import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  INTERVIEW_TYPES, ELITE_ROLES, TOP_COMPANIES, DIFFICULTY_LEVELS,
  InterviewTypeItem, RoleItem, CompanyItem, DifficultyItem, InterviewRoundDef, getInterviewRounds
} from '@/data/eliteInterviewData';
import { JobInterviewContext } from '@/types/jobInterview';
import {
  saveSelectedType, getSelectedType,
  saveSelectedRole, getSelectedRole,
  saveSelectedCompany, getSelectedCompany,
  saveSelectedDifficulty, getSelectedDifficulty,
  initializeCompanyRoleProgressAsync, getCompanyRoleProgress, CompanyRoleProgress,
  isDevUnlockAllActive, fetchCompanyRoleProgress, clearEliteSelections
} from '@/utils/eliteInterviewStorage';
import { EliteNotebookLMMindMap } from '@/components/elite/EliteNotebookLMMindMap';
import { EliteVoiceRoom } from '@/components/elite/EliteVoiceRoom';
import { EliteProjectDeepDive } from '@/components/elite/EliteProjectDeepDive';
import { EliteCodingAssessment } from '@/components/elite/EliteCodingAssessment';
import { EliteHRRound } from '@/components/elite/EliteHRRound';
import { useInterviewCredits } from '@/hooks/useInterviewCredits';
import { loadUserProfileContext, ProfileContext } from '@/utils/profileContext';
import { Crown, AlertTriangle, Activity, Wrench, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { usePrewarmInterviewChat } from '@/hooks/usePrewarmInterviewChat';

type ViewMode = 'notebook_mindmap' | 'in_interview';

const ElitePrep: React.FC = () => {
  usePrewarmInterviewChat();
  const navigate = useNavigate();
  const location = useLocation();
  const { credits, isPremium, loading: creditsLoading, consumeCredit } = useInterviewCredits('elite');

  // Job Interview Context (Passed when clicking 'Start Mock Interview' from Job Matches)
  const [jobContext, setJobContext] = useState<JobInterviewContext | null>(() => {
    if (location.state?.jobInterviewContext) {
      return location.state.jobInterviewContext as JobInterviewContext;
    }
    const stored = sessionStorage.getItem('voke_job_interview_context');
    if (stored) {
      try {
        return JSON.parse(stored) as JobInterviewContext;
      } catch (e) {
        return null;
      }
    }
    return null;
  });

  // Beta / Under Development Notice Modal State (Shows every time user enters Elite Prep)
  const [showBetaNotice, setShowBetaNotice] = useState<boolean>(() => {
    return !location.state?.jobInterviewContext && !sessionStorage.getItem('voke_job_interview_context');
  });

  const handleAcknowledgeBeta = () => {
    setShowBetaNotice(false);
  };

  // View mode
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    return (location.state?.jobInterviewContext || sessionStorage.getItem('voke_job_interview_context'))
      ? 'in_interview'
      : 'notebook_mindmap';
  });

  // Selections (Start fresh with null so only Step 1 is open)
  const [selectedType, setSelectedType] = useState<InterviewTypeItem | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<CompanyItem | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleItem | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyItem | null>(null);
  const [activeRound, setActiveRound] = useState<InterviewRoundDef | null>(null);

  const [rounds, setRounds] = useState<InterviewRoundDef[]>([]);
  const [progress, setProgress] = useState<CompanyRoleProgress | null>(null);

  // Profile Context
  const [profileContext, setProfileContext] = useState<ProfileContext | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [userId, setUserId] = useState<string | null>(null);

  // Final Recommendation Engine State
  const [showFinalVerdictModal, setShowFinalVerdictModal] = useState(false);

  const setupRoundsHub = async (
    typeItem: InterviewTypeItem,
    company: CompanyItem,
    role: RoleItem,
    difficulty?: DifficultyItem | null,
    uidOverride?: string | null
  ) => {
    const generatedRounds = getInterviewRounds(typeItem.id, company.id, role.id, difficulty?.id);
    setRounds(generatedRounds);
    const activeUid = uidOverride ?? userId ?? 'guest_user';
    const prog = await initializeCompanyRoleProgressAsync(activeUid, typeItem.id, company.id, role.id, generatedRounds);
    setProgress(prog);
  };

  // Rescue GitHub OAuth token from URL hash to fix GoTrue clock skew dropping session
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('provider_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const providerToken = hashParams.get('provider_token');
      if (providerToken) {
        localStorage.setItem('voke_github_oauth_token', providerToken);
      }
    }
  }, []);

  // Initialize Profile and User on Mount (without auto-opening downstream steps)
  useEffect(() => {
    const initProfileAndUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          setUserId(user.id);
        } else {
          setUserId('guest_user');
        }

        const ctx = await loadUserProfileContext();
        setProfileContext(ctx);
      } catch (err) {
        console.warn('[ElitePrep] Profile load fallback:', err);
        setUserId('guest_user');
      } finally {
        setLoadingProfile(false);
      }
    };
    initProfileAndUser();
  }, []);

  // Auto-initialize Job Interview Mode when jobContext is present
  useEffect(() => {
    if (!jobContext) return;

    setShowBetaNotice(false);

    const safeCompanyId = 'job_co_' + (jobContext.companyName || 'company').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const safeRoleId = 'job_ro_' + (jobContext.jobTitle || 'role').toLowerCase().replace(/[^a-z0-9]/g, '_');

    const customCompany: CompanyItem = {
      id: safeCompanyId,
      name: jobContext.companyName,
      logo: `https://logo.clearbit.com/${jobContext.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
      tier: 'Enterprise',
      domain: `${jobContext.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
      hq: 'Company HQ',
      description: `Target company for ${jobContext.jobTitle}`,
    };

    const customRole: RoleItem = {
      id: safeRoleId,
      title: jobContext.jobTitle,
      category: 'Target Job Opening',
      description: jobContext.jobDescription?.slice(0, 300) || `Interview for ${jobContext.jobTitle} at ${jobContext.companyName}`,
      iconName: 'Briefcase',
      skills: jobContext.skillsRequired || [],
      level: 'Job Match',
    };

    const customType: InterviewTypeItem = {
      id: 'job-aligned',
      title: 'Target Job Interview',
      subtitle: `${jobContext.jobTitle} • ${jobContext.companyName}`,
      active: true,
      iconName: 'Briefcase',
      description: `Mock interview tailored to ${jobContext.companyName}'s job description, resume verification, GitHub code interrogation, and candidate skill gap assessment.`,
    };

    const skillGapLabels = (jobContext.skillGaps || [])
      .map((g: any) => (typeof g === 'string' ? g : g.skill))
      .filter(Boolean)
      .slice(0, 4)
      .join(', ');

    const customRound: InterviewRoundDef = {
      roundId: `${safeCompanyId}_${safeRoleId}_r1`,
      roundNumber: 1,
      title: `Mock Interview: ${jobContext.jobTitle}`,
      subtitle: `10 Questions (15 Mins) • Resume, GitHub & Skill Gaps for ${jobContext.companyName}`,
      questionCount: 10,
      durationMins: 15,
      focusAreas: [
        'Resume Verification & Experience',
        'GitHub Project Deep Dive',
        skillGapLabels ? `Skill Gaps: ${skillGapLabels}` : 'Technical Problem Solving',
        'Role-Specific Architecture & Scenarios',
      ],
      description: `Role interview for ${jobContext.jobTitle} at ${jobContext.companyName} targeting resume, GitHub, and skill gaps.`,
    };

    const defaultDiff = DIFFICULTY_LEVELS.find(d => d.id === 'medium') || DIFFICULTY_LEVELS[1];

    setSelectedType(customType);
    setSelectedCompany(customCompany);
    setSelectedRole(customRole);
    setSelectedDifficulty(defaultDiff);
    setActiveRound(customRound);
    setRounds([customRound]);
    setViewMode('in_interview');
  }, [jobContext]);

  // Listen for Dev Tool progress/unlock changes
  useEffect(() => {
    const handleDevChange = async () => {
      if (selectedType && selectedCompany && selectedRole) {
        const activeUid = userId || 'guest_user';
        const updated = await fetchCompanyRoleProgress(activeUid, selectedType.id, selectedCompany.id, selectedRole.id);
        if (updated) setProgress(updated);
      }
    };
    window.addEventListener('voke-dev-unlock-change', handleDevChange);

    return () => {
      window.removeEventListener('voke-dev-unlock-change', handleDevChange);
    };
  }, [userId, selectedType?.id, selectedCompany?.id, selectedRole?.id]);

  // Clicking Step 1 Track: Toggle off or switch track (collapsing downstream choices)
  const handleSelectType = (typeItem: InterviewTypeItem) => {
    if (selectedType?.id === typeItem.id) {
      clearEliteSelections();
      setSelectedType(null);
      setSelectedCompany(null);
      setSelectedRole(null);
      setSelectedDifficulty(null);
      setRounds([]);
      setProgress(null);
      return;
    }
    // Coming from a company page, that company is already chosen. Only the first five are shown in Step 2.
    const wanted = String(location.state?.companyName || '').trim().toLowerCase();
    const company = (wanted && TOP_COMPANIES.slice(0, 5).find((c) => c.name.toLowerCase() === wanted)) || null;
    setSelectedType(typeItem);
    saveSelectedType(typeItem.id);
    saveSelectedCompany(company?.id ?? null);
    saveSelectedRole(null);
    saveSelectedDifficulty(null);
    setSelectedCompany(company);
    setSelectedRole(null);
    setSelectedDifficulty(null);
    setRounds([]);
    setProgress(null);
  };

  // Clicking Step 2 Company: Toggle off or switch company (collapsing role/difficulty/pipeline choices)
  const handleSelectCompany = (company: CompanyItem) => {
    if (selectedCompany?.id === company.id) {
      saveSelectedCompany(null);
      saveSelectedRole(null);
      saveSelectedDifficulty(null);
      setSelectedCompany(null);
      setSelectedRole(null);
      setSelectedDifficulty(null);
      setRounds([]);
      setProgress(null);
      return;
    }
    setSelectedCompany(company);
    saveSelectedCompany(company.id);
    saveSelectedRole(null);
    saveSelectedDifficulty(null);
    setSelectedRole(null);
    setSelectedDifficulty(null);
    setRounds([]);
    setProgress(null);
  };

  // Clicking Step 3 Role: Toggle off (collapses difficulty/pipeline) or switch role (unfolds difficulty)
  const handleSelectRole = (role: RoleItem) => {
    if (selectedRole?.id === role.id) {
      saveSelectedRole(null);
      saveSelectedDifficulty(null);
      setSelectedRole(null);
      setSelectedDifficulty(null);
      setRounds([]);
      setProgress(null);
      return;
    }
    setSelectedRole(role);
    saveSelectedRole(role.id);
    saveSelectedDifficulty(null);
    setSelectedDifficulty(null);
    setRounds([]);
    setProgress(null);
  };

  // Clicking Step 4 Difficulty: Toggle off (collapses pipeline) or switch difficulty (unfolds pipeline)
  const handleSelectDifficulty = (difficulty: DifficultyItem) => {
    if (selectedDifficulty?.id === difficulty.id) {
      saveSelectedDifficulty(null);
      setSelectedDifficulty(null);
      setRounds([]);
      setProgress(null);
      return;
    }
    setSelectedDifficulty(difficulty);
    saveSelectedDifficulty(difficulty.id);
    if (selectedType && selectedCompany && selectedRole) {
      setupRoundsHub(selectedType, selectedCompany, selectedRole, difficulty);
    }
  };

  const handleResetSelection = () => {
    clearEliteSelections();
    setSelectedType(null);
    setSelectedCompany(null);
    setSelectedRole(null);
    setSelectedDifficulty(null);
    setRounds([]);
    setProgress(null);
  };

  const handleStartRound = async (round: InterviewRoundDef) => {
    const isDevUnlocked = isDevUnlockAllActive();
    if (!isDevUnlocked && selectedType && selectedCompany && selectedRole) {
      const targetRoundState = progress?.rounds.find(r => r.roundNumber === round.roundNumber);
      if (round.roundNumber > 1 && targetRoundState?.status === 'locked') {
        toast.error(`🔒 Round ${round.roundNumber} is locked! You must pass Round ${round.roundNumber - 1} first.`);
        return;
      }
    }
    setActiveRound(round);
    if (credits > 0 || isPremium) {
      await consumeCredit();
    }
    setViewMode('in_interview');
  };

  const handleCompleteRound = async (verdict: 'PASSED' | 'FAILED') => {
    if (selectedType && selectedCompany && selectedRole) {
      const activeUid = userId || 'guest_user';
      const updatedProg = await initializeCompanyRoleProgressAsync(
        activeUid, selectedType.id, selectedCompany.id, selectedRole.id, rounds
      );
      if (updatedProg) setProgress(updatedProg);
      
      // Trigger Final Recommendation Engine if Round 4 is completed
      if (activeRound?.roundNumber === 4) {
        setShowFinalVerdictModal(true);
      }
    }
    setViewMode('notebook_mindmap');
  };

  const calculateFinalRecommendation = () => {
    if (!progress || progress.rounds.length < 4) return null;

    const scores = progress.rounds.map(r => r.score || 0);
    // Hard Rejection Logic: Fails if any round score is below 65 (assuming 65 is minimum pass)
    const hasFailedRound = progress.rounds.some(r => r.status === 'failed');

    if (hasFailedRound) {
      return { score: 0, decision: 'Reject', color: 'text-red-500', bg: 'bg-red-500/10' };
    }

    // Weighted Scores
    // R1: 20%, R2: 35%, R3: 35%, R4: 10%
    const finalScore = Math.round(
      (scores[0] * 0.20) +
      (scores[1] * 0.35) +
      (scores[2] * 0.35) +
      (scores[3] * 0.10)
    );

    if (finalScore >= 85) return { score: finalScore, decision: 'Strong Hire', color: 'text-green-400', bg: 'bg-green-500/10' };
    if (finalScore >= 75) return { score: finalScore, decision: 'Hire', color: 'text-teal-400', bg: 'bg-teal-500/10' };
    if (finalScore >= 65) return { score: finalScore, decision: 'Hold / Review', color: 'text-amber-400', bg: 'bg-amber-500/10' };
    return { score: finalScore, decision: 'Reject', color: 'text-red-500', bg: 'bg-red-500/10' };
  };

  const finalVerdict = calculateFinalRecommendation();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080B11] text-slate-900 dark:text-white flex flex-col font-sans overflow-hidden relative transition-colors duration-200">
      {/* EARLY ACCESS & FEATURES UNDER DEVELOPMENT POPUP MODAL */}
      {showBetaNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white dark:bg-[#0d0e17] border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-2xl text-center space-y-4 overflow-hidden">
            {/* Ambient Background Glow */}
            <div className="absolute -top-12 -left-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

            {/* Icon Header */}
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 dark:text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
              <AlertTriangle className="w-6 h-6 text-amber-500 dark:text-amber-400" />
            </div>

            {/* Title & Description */}
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Features Still Under Development
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed max-w-xs mx-auto">
                Elite Prep is currently under active development. Dynamic question paths, repository analysis, and company benchmarks are continuously being calibrated.
              </p>
            </div>

            {/* Feature Chips */}
            <div className="grid grid-cols-2 gap-2 text-left pt-1">
              <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300">Live Interview Engine</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-center gap-2">
                <Wrench className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300">Active Calibration</span>
              </div>
            </div>

            {/* Acknowledge Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleAcknowledgeBeta}
                className="w-full py-2.5 rounded-xl bg-[#0F6B38] hover:bg-[#0B572D] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-extrabold text-xs tracking-wide shadow-lg shadow-[#0F6B38]/25 dark:shadow-emerald-600/25 transition-all cursor-pointer transform hover:scale-[1.01] active:scale-[0.99]"
              >
                Acknowledge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINAL RECOMMENDATION ENGINE MODAL */}
      {showFinalVerdictModal && finalVerdict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/90 backdrop-blur-xl animate-in fade-in duration-500">
          <div className="relative w-full max-w-lg bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-3xl p-8 shadow-2xl text-center overflow-hidden">
            <div className="absolute -top-32 -left-32 w-64 h-64 bg-sky-600/10 dark:bg-sky-600/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-32 -right-32 w-64 h-64 bg-amber-600/10 dark:bg-amber-600/20 rounded-full blur-3xl pointer-events-none" />
            
            <div className="relative z-10 space-y-6">
              <div className="mx-auto w-20 h-20 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/10 flex items-center justify-center shadow-xl">
                <Crown className={`w-10 h-10 ${finalVerdict.color}`} />
              </div>
              
              <div className="space-y-2">
                <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase">Final Recommendation</h2>
                <p className="text-sm text-slate-600 dark:text-zinc-400">Based on your performance across all 4 interview rounds.</p>
              </div>

              <div className={`p-6 rounded-2xl border border-slate-200/60 dark:border-white/5 ${finalVerdict.bg} backdrop-blur-sm space-y-2`}>
                <div className={`text-5xl font-black ${finalVerdict.color}`}>{finalVerdict.score}%</div>
                <div className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-widest">{finalVerdict.decision}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-left">
                <div className="p-3 bg-slate-100/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-white/5 flex justify-between items-center">
                  <span className="text-xs text-slate-600 dark:text-zinc-400">R1: Resume</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{progress?.rounds[0]?.score || 0}%</span>
                </div>
                <div className="p-3 bg-slate-100/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-white/5 flex justify-between items-center">
                  <span className="text-xs text-slate-600 dark:text-zinc-400">R2: Project</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{progress?.rounds[1]?.score || 0}%</span>
                </div>
                <div className="p-3 bg-slate-100/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-white/5 flex justify-between items-center">
                  <span className="text-xs text-slate-600 dark:text-zinc-400">R3: Coding</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{progress?.rounds[2]?.score || 0}%</span>
                </div>
                <div className="p-3 bg-slate-100/70 dark:bg-zinc-900/50 rounded-xl border border-slate-200/80 dark:border-white/5 flex justify-between items-center">
                  <span className="text-xs text-slate-600 dark:text-zinc-400">R4: HR</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{progress?.rounds[3]?.score || 0}%</span>
                </div>
              </div>

              <button
                onClick={() => setShowFinalVerdictModal(false)}
                className="w-full py-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-black font-extrabold text-sm tracking-wide shadow-xl shadow-slate-900/10 dark:shadow-white/10 hover:bg-slate-800 dark:hover:bg-zinc-200 transition-all active:scale-[0.98]"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main View */}
      <main className="flex-1 min-h-0 relative">
        {viewMode === 'notebook_mindmap' && (
          <EliteNotebookLMMindMap
            selectedType={selectedType}
            selectedCompany={selectedCompany}
            selectedRole={selectedRole}
            selectedDifficulty={selectedDifficulty}
            rounds={rounds}
            progress={progress}
            onSelectType={handleSelectType}
            onSelectCompany={handleSelectCompany}
            onSelectRole={handleSelectRole}
            onSelectDifficulty={handleSelectDifficulty}
            onStartRound={handleStartRound}
            onResetSelection={handleResetSelection}
            onNavigateDashboard={() => navigate('/dashboard')}
          />
        )}

        {viewMode === 'in_interview' && selectedType && selectedCompany && selectedRole && activeRound && (activeRound.roundNumber === 1) && (
          <EliteVoiceRoom
            interviewType={selectedType}
            company={selectedCompany}
            role={selectedRole}
            round={activeRound}
            difficulty={selectedDifficulty}
            candidateProfileContext={profileContext?.context}
            githubRepos={profileContext?.githubRepos}
            isLoadingRepos={loadingProfile}
            userId={userId || 'guest_user'}
            jobInterviewContext={jobContext || undefined}
            onCompleteRound={(verdict) => {
              handleCompleteRound(verdict);
              if (jobContext) {
                sessionStorage.removeItem('voke_job_interview_context');
              }
            }}
            onExit={() => {
              if (jobContext) {
                sessionStorage.removeItem('voke_job_interview_context');
                navigate('/job-recommendations');
              } else {
                setViewMode('notebook_mindmap');
              }
            }}
          />
        )}

        {viewMode === 'in_interview' && selectedType && selectedCompany && selectedRole && activeRound && activeRound.roundNumber === 2 && (
          <EliteProjectDeepDive
            interviewType={selectedType}
            company={selectedCompany}
            role={selectedRole}
            round={activeRound}
            difficulty={selectedDifficulty}
            candidateProfileContext={profileContext?.context}
            githubRepos={profileContext?.githubRepos}
            isLoadingRepos={loadingProfile}
            userId={userId || 'guest_user'}
            onCompleteRound={handleCompleteRound}
            onExit={() => setViewMode('notebook_mindmap')}
          />
        )}

        {viewMode === 'in_interview' && selectedType && selectedCompany && selectedRole && activeRound && activeRound.roundNumber === 3 && (
          <EliteCodingAssessment
            interviewType={selectedType}
            company={selectedCompany}
            role={selectedRole}
            round={activeRound}
            difficulty={selectedDifficulty}
            candidateProfileContext={profileContext?.context}
            userId={userId || 'guest_user'}
            onCompleteRound={handleCompleteRound}
            onExit={() => setViewMode('notebook_mindmap')}
          />
        )}

        {viewMode === 'in_interview' && selectedType && selectedCompany && selectedRole && activeRound && activeRound.roundNumber === 4 && (
          <EliteHRRound
            interviewType={selectedType}
            company={selectedCompany}
            role={selectedRole}
            round={activeRound}
            difficulty={selectedDifficulty}
            candidateProfileContext={profileContext?.context}
            userId={userId || 'guest_user'}
            onCompleteRound={handleCompleteRound}
            onExit={() => setViewMode('notebook_mindmap')}
          />
        )}
      </main>
    </div>
  );
};

export default ElitePrep;
