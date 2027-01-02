import React, { lazy, Suspense, useEffect, useState } from "react";
import { Routes, Route, Navigate, useParams, useSearchParams } from "react-router-dom";
import Index from "./pages/Index";
import { ProtectedRoute } from "./components/ProtectedRoute";
import CollegeInterviewBooking from "./pages/CollegeInterviewBooking";
import CollegeInterviewRoom from "./pages/CollegeInterviewRoom";
import CollegeInterviewerPanel from "./pages/CollegeInterviewerPanel";
import { VokeLoader } from "./components/ui/VokeLoader";
import { Button } from "./components/ui/button";
import { reloadStuckPage } from "./lib/staleAssets";

const CollegeAssessmentRoute: React.FC = () => {
  // All college placement, open-role hiring, and campus ambassador drives run inside the dedicated College Assessment module
  return <CollegeAssessmentSession />;
};

// Lazy load non-critical marketing & heavy dynamic pages for optimal Core Web Vitals (LCP, INP, CLS)
const Auth = lazy(() => import("./pages/Auth"));
const CollegeAuth = lazy(() => import("./pages/CollegeAuth"));
const CollegeAdminDashboard = lazy(() => import("./pages/CollegeAdminDashboard"));
const CollegeAdminProfile = lazy(() => import("./pages/CollegeAdminProfile"));
const CollegeDriveDetails = lazy(() => import("./pages/CollegeDriveDetails"));
const AmbassadorAuth = lazy(() => import("./pages/AmbassadorAuth"));
const AmbassadorDashboard = lazy(() => import("./pages/AmbassadorDashboard"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminUserDetails = lazy(() => import("./pages/AdminUserDetails"));
const InterviewNew = lazy(() => import("./pages/InterviewNew"));
const InterviewResults = lazy(() => import("./pages/InterviewResults"));
const InterviewSession = lazy(() => import("./pages/InterviewSession"));
const VoiceAssistant = lazy(() => import("./pages/VoiceAssistant"));
const VideoInterviewResults = lazy(() => import("./pages/VideoInterviewResults"));
const TimedVideoInterviewResults = lazy(() => import("./pages/TimedVideoInterviewResults"));
const VoiceInterviewResults = lazy(() => import("./pages/VoiceInterviewResults"));
const MultiQuestionResults = lazy(() => import("./pages/MultiQuestionResults"));
const ProgressAnalytics = lazy(() => import("./pages/ProgressAnalytics"));
const AdaptiveInterview = lazy(() => import("./pages/AdaptiveInterview"));
const CollegeAssessmentSession = lazy(() => import("./pages/CollegeAssessmentSession"));
const PeerInterviews = lazy(() => import("./pages/PeerInterviews"));
const CreatePeerSession = lazy(() => import("./pages/CreatePeerSession"));
const PeerSessionRoom = lazy(() => import("./pages/PeerSessionRoom"));
const RatePeerSession = lazy(() => import("./pages/RatePeerSession"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const CurriculumGapDashboard = lazy(() => import("./pages/CurriculumGapDashboard"));
const SkillIndiaHub = lazy(() => import("./pages/SkillIndiaHub"));
const Community = lazy(() => import("./pages/Community"));
const Help = lazy(() => import("./pages/Help"));
const Privacy = lazy(() => import("./pages/Privacy"));
const About = lazy(() => import("./pages/About"));
const Terms = lazy(() => import("./pages/Terms"));
const Contact = lazy(() => import("./pages/Contact"));
const DailyChallenge = lazy(() => import("./pages/DailyChallenge"));
const DailyChallengeLanding = lazy(() => import("./pages/DailyChallengeLanding"));
const JobRecommendations = lazy(() => import("./pages/JobRecommendations"));
const QuestionPractice = lazy(() => import("./pages/QuestionPractice"));
const DSASheet = lazy(() => import("./pages/DSASheet"));
const Companies = lazy(() => import("./pages/Companies"));
const CompanyDetail = lazy(() => import("./pages/CompanyDetail"));
const Playground = lazy(() => import("./pages/Playground"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Hire = lazy(() => import("./pages/Hire"));
const HireSignup = lazy(() => import("./pages/HireSignup"));
const HireWorkspace = lazy(() => import("./pages/HireWorkspace"));
const HireLayout = lazy(() => import("./components/hire/dashboard/HireLayout"));
const HireApplicants = lazy(() => import("./pages/HireApplicants"));
const HireSettings = lazy(() => import("./pages/HireSettings"));
const HireHome = lazy(() => import("./pages/HireHome"));
const HireTeam = lazy(() => import("./pages/HireTeam"));
const HireCandidate = lazy(() => import("./pages/HireCandidate"));
const HireJoin = lazy(() => import("./pages/HireJoin"));
const Careers = lazy(() => import("./pages/Careers"));
const InterviewTime = lazy(() => import("./pages/InterviewTime"));
const OfferLetter = lazy(() => import("./pages/OfferLetter"));
const HireJobNew = lazy(() => import("./pages/HireJobNew"));
const HireJobDetail = lazy(() => import("./pages/HireJobDetail"));
const PublicJob = lazy(() => import("./pages/PublicJob"));
const ElitePrep = lazy(() => import("./pages/ElitePrep"));
const CareerPlanView = lazy(() => import("./pages/CareerPlanView"));
const ResumeBuilder = lazy(() => import("./pages/ResumeBuilder"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Waitlist = lazy(() => import("./pages/Waitlist"));

const STUCK_AFTER_MS = 8000;

const PageFallback: React.FC = () => {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!reloadStuckPage()) setStuck(true);
    }, STUCK_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!stuck) return <VokeLoader message="Loading page..." />;
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-5 bg-background p-4">
      <VokeLoader fullScreen={false} message="This is taking longer than usual. Please check your internet." />
      <Button onClick={() => window.location.reload()} className="rounded-xl bg-[#0F6B38] font-semibold text-white hover:bg-[#0B572D]">
        Reload
      </Button>
    </div>
  );
};

export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/waitlist" element={<Waitlist />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/college" element={<Navigate to="/college/auth" replace />} />
        <Route path="/college/auth" element={<CollegeAuth />} />
        <Route path="/college/dashboard" element={<CollegeAdminDashboard />} />
        <Route path="/college/profile" element={<CollegeAdminProfile />} />
        <Route path="/college/drive/:driveId" element={<CollegeDriveDetails />} />
        {/* Separate Campus Ambassador Portal */}
        <Route path="/ambassador" element={<Navigate to="/ambassador/auth" replace />} />
        <Route path="/ambassador/auth" element={<AmbassadorAuth />} />
        <Route path="/ambassador/dashboard" element={<AmbassadorDashboard />} />
        <Route path="/help" element={<Help />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/about" element={<About />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/companies" element={<Companies />} />
        <Route path="/companies/:slug" element={<CompanyDetail />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/hire" element={<Hire />} />
        <Route path="/hire/signup" element={<HireSignup />} />
        <Route path="/hire/workspace" element={<HireLayout />}>
          <Route index element={<HireWorkspace />} />
          <Route path="jobs/new" element={<HireJobNew />} />
          <Route path="jobs/:jobId" element={<HireJobDetail />} />
          <Route path="applicants" element={<HireApplicants />} />
          <Route path="settings" element={<HireSettings />} />
          <Route path="home" element={<HireHome />} />
          <Route path="team" element={<HireTeam />} />
          <Route path="candidates/:id" element={<HireCandidate />} />
        </Route>
        <Route path="/hire/join/:token" element={<HireJoin />} />
        {/* Links sent to candidates: no sign-in */}
        <Route path="/careers/:slug" element={<Careers />} />
        <Route path="/interview-time/:token" element={<InterviewTime />} />
        <Route path="/offer/:token" element={<OfferLetter />} />
        {/* Public apply page for a company opening: no sign-in */}
        <Route path="/jobs/:slug" element={<PublicJob />} />
        <Route path="/dsa-sheet" element={<DSASheet />} />
        <Route path="/question-practice" element={<QuestionPractice />} />
        <Route path="/daily-challenge" element={<DailyChallengeLanding />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/playground" element={<Playground />} />
        
        {/* Protected Routes */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/users/:userId" element={<ProtectedRoute><AdminUserDetails /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/curriculum-gap" element={<ProtectedRoute><CurriculumGapDashboard /></ProtectedRoute>} />
        <Route path="/community" element={<ProtectedRoute><Community /></ProtectedRoute>} />
        <Route path="/skill-india" element={<ProtectedRoute><SkillIndiaHub /></ProtectedRoute>} />
        
        <Route path="/interview/new" element={<ProtectedRoute><InterviewNew /></ProtectedRoute>} />
        <Route path="/interview/results/:id" element={<ProtectedRoute><InterviewResults /></ProtectedRoute>} />
        <Route path="/interview/:id" element={<ProtectedRoute><InterviewSession /></ProtectedRoute>} />
        
        <Route path="/video-interview" element={<ProtectedRoute><Navigate to="/voice-assistant" replace /></ProtectedRoute>} />
        <Route path="/video-interview/results/:id" element={<ProtectedRoute><VideoInterviewResults /></ProtectedRoute>} />
        <Route path="/timed-interview/results/:id" element={<ProtectedRoute><TimedVideoInterviewResults /></ProtectedRoute>} />
        <Route path="/voice-interview/results/:id" element={<VoiceInterviewResults />} />
        <Route path="/multi-question-results/:id" element={<ProtectedRoute><MultiQuestionResults /></ProtectedRoute>} />
        <Route path="/voice-assistant" element={<ProtectedRoute><VoiceAssistant /></ProtectedRoute>} />
        
        <Route path="/video-practice/history" element={<Navigate to="/progress-analytics" replace />} />
        <Route path="/progress-analytics" element={<ProtectedRoute><ProgressAnalytics /></ProtectedRoute>} />
        <Route path="/adaptive-interview" element={<ProtectedRoute><AdaptiveInterview /></ProtectedRoute>} />
        <Route path="/college/interview/:planId" element={<ProtectedRoute><CollegeInterviewBooking /></ProtectedRoute>} />
        <Route path="/college/interview-room/:slotId" element={<CollegeInterviewRoom />} />
        <Route path="/college/interviewer" element={<ProtectedRoute><CollegeInterviewerPanel /></ProtectedRoute>} />
        <Route path="/college/interviewer/:planId" element={<ProtectedRoute><CollegeInterviewerPanel /></ProtectedRoute>} />
        <Route path="/college/assessment/:driveId" element={<ProtectedRoute><CollegeAssessmentRoute /></ProtectedRoute>} />
        <Route path="/college/assessment" element={<ProtectedRoute><CollegeAssessmentRoute /></ProtectedRoute>} />
        
        <Route path="/peer-interviews" element={<ProtectedRoute><PeerInterviews /></ProtectedRoute>} />
        <Route path="/peer-interviews/create" element={<ProtectedRoute><CreatePeerSession /></ProtectedRoute>} />
        <Route path="/peer-interviews/room/:sessionId" element={<ProtectedRoute><PeerSessionRoom /></ProtectedRoute>} />
        <Route path="/peer-interviews/rate/:sessionId" element={<ProtectedRoute><RatePeerSession /></ProtectedRoute>} />
        
        <Route path="/daily-challenge/solve" element={<ProtectedRoute><DailyChallenge /></ProtectedRoute>} />
        <Route path="/job-recommendations" element={<ProtectedRoute><JobRecommendations /></ProtectedRoute>} />
        <Route path="/elite-prep" element={<ProtectedRoute><ElitePrep /></ProtectedRoute>} />
        <Route path="/career-plan/:planId" element={<ProtectedRoute><CareerPlanView /></ProtectedRoute>} />
        <Route path="/resume-builder" element={<ProtectedRoute><ResumeBuilder /></ProtectedRoute>} />
        
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
