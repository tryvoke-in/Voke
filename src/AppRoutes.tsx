import React, { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useParams, useSearchParams } from "react-router-dom";
import Index from "./pages/Index";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { VokeLoader } from "./components/ui/VokeLoader";

const CollegeAssessmentRoute: React.FC = () => {
  const { driveId } = useParams();
  const [searchParams] = useSearchParams();
  const id = driveId || searchParams.get("driveId") || "";
  const role = searchParams.get("role") || "";
  const type = searchParams.get("type") || "";
  const engine = searchParams.get("engine") || "";
  const mode = searchParams.get("mode") || "";

  // Check if this drive is explicitly for Campus Ambassador, Open Role Hiring, or Pro Voice engine
  let isAmbassador =
    role.toLowerCase().includes("ambassador") ||
    type.toLowerCase().includes("ambassador");

  let isRoleHiring =
    type.toLowerCase() === "role_hiring" ||
    type.toLowerCase() === "hiring";

  let isProEngine =
    isAmbassador ||
    isRoleHiring ||
    engine.toLowerCase() === "pro" ||
    mode.toLowerCase() === "pro";

  // Check stored drive metadata if available in localStorage/cache
  if (id && (!isProEngine || (!isAmbassador && !isRoleHiring))) {
    try {
      const stored =
        localStorage.getItem("voke_college_drives") ||
        localStorage.getItem("voke_college_scheduled_drives");
      if (stored) {
        const drives = JSON.parse(stored);
        const matched = drives.find((d: any) => d.id === id);
        if (matched) {
          if (
            matched.interviewType === "campus_ambassador" ||
            matched.targetRole?.toLowerCase().includes("ambassador") ||
            matched.title?.toLowerCase().includes("ambassador")
          ) {
            isAmbassador = true;
            isProEngine = true;
          } else if (matched.interviewType === "role_hiring") {
            isRoleHiring = true;
            isProEngine = true;
          }
        }
      }
    } catch {
      // fallback
    }
  }

  if (isProEngine) {
    const resolvedType = isRoleHiring && !isAmbassador ? "role_hiring" : "ambassador";
    const resolvedRole = role || (isRoleHiring ? "Open Role" : "Campus Ambassador");
    const query = [
      id ? `driveId=${id}` : "",
      `role=${encodeURIComponent(resolvedRole)}`,
      `type=${resolvedType}`,
      "engine=pro"
    ].filter(Boolean).join("&");

    return <Navigate to={`/voice-assistant?${query}`} replace />;
  }

  // STANDARD COLLEGE DRIVES STAY 100% ON THE DEDICATED COLLEGE ASSESSMENT MODULE
  return <CollegeAssessmentSession />;
};

// Lazy load non-critical marketing & heavy dynamic pages for optimal Core Web Vitals (LCP, INP, CLS)
const Auth = lazy(() => import("./pages/Auth"));
const CollegeAuth = lazy(() => import("./pages/CollegeAuth"));
const CollegeAdminDashboard = lazy(() => import("./pages/CollegeAdminDashboard"));
const CollegeAdminProfile = lazy(() => import("./pages/CollegeAdminProfile"));
const CollegeDriveDetails = lazy(() => import("./pages/CollegeDriveDetails"));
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
const VideoPracticeHistory = lazy(() => import("./pages/VideoPracticeHistory"));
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
const ElitePrep = lazy(() => import("./pages/ElitePrep"));
const CareerPlanView = lazy(() => import("./pages/CareerPlanView"));
const ResumeBuilder = lazy(() => import("./pages/ResumeBuilder"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Waitlist = lazy(() => import("./pages/Waitlist"));

const PageFallback: React.FC = () => (
  <VokeLoader message="Loading page..." />
);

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
        <Route path="/help" element={<Help />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/about" element={<About />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/companies" element={<Companies />} />
        <Route path="/companies/:slug" element={<CompanyDetail />} />
        <Route path="/pricing" element={<Pricing />} />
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
        
        <Route path="/video-practice/history" element={<ProtectedRoute><VideoPracticeHistory /></ProtectedRoute>} />
        <Route path="/progress-analytics" element={<ProtectedRoute><ProgressAnalytics /></ProtectedRoute>} />
        <Route path="/adaptive-interview" element={<ProtectedRoute><AdaptiveInterview /></ProtectedRoute>} />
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
