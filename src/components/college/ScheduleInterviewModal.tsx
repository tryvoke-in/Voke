import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  Calendar, Clock, Lightbulb, Sparkles, Users, Award, Briefcase, Bot, Video, Code, Layers, 
  CheckCircle2, Plus, Trash2, BookOpen, ShieldCheck, FileText, UploadCloud, Check, HelpCircle, 
  FileSpreadsheet, ArrowLeft, ArrowRight, Download, Code2, Filter, Mail, RefreshCw, Search, Pencil, ArrowUp, ArrowDown
} from "lucide-react";
import { College, CollegeStudent, CollegeCustomQuestion, CollegeScheduledDrive, collegeService } from "@/services/collegeService";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface ScheduleInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  college: College;
  students: CollegeStudent[];
  preSelectedStudentEmails?: string[];
  onDriveCreated: () => void | Promise<void>;
  existingDrive?: CollegeScheduledDrive;
}

const ALL_PRESET_QUESTIONS: CollegeCustomQuestion[] = [
  {
    id: "q1",
    question: "Explain the difference between process and thread, and how context switching works in modern operating systems.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Memory space isolation, virtual address space vs shared heap, PCB/TCB state save/restore overhead."
  },
  {
    id: "q2",
    question: "Explain the architecture and design of an LRU (Least Recently Used) Cache. How do hash maps and doubly linked lists combine to achieve O(1) get and put operations, and what happens during cache eviction?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Doubly linked list combined with hash map. Node movement to head on access, tail node eviction on capacity reach."
  },
  {
    id: "q3",
    question: "Explain Time and Space complexity of QuickSort vs MergeSort, and in which real-world scenarios you would pick one over the other.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "QuickSort O(N log N) avg / O(N^2) worst with O(log N) in-place space. MergeSort guaranteed O(N log N) with O(N) auxiliary space, stability."
  },
  {
    id: "q4",
    question: "Describe how database indexing (B+ Tree) optimizes SELECT queries and what trade-offs it introduces during INSERT/UPDATE operations.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "B+ Tree balanced tree search O(log N), range queries on leaf nodes, write amplification and index rebalancing overhead on updates."
  },
  {
    id: "q5",
    question: "Write an algorithm to detect a cycle in a linked list and return the starting node of the cycle.",
    type: "coding",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Floyd's Tortoise and Hare algorithm with slow and fast pointers. Reset slow to head upon collision to find entry node."
  },
  {
    id: "q6",
    question: "Explain React's Virtual DOM diffing algorithm, how reconciliation works, and why keys are essential in list rendering.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Tree diffing heuristics, O(N) comparison, key stability for identity tracking, avoiding full component remounts."
  },
  {
    id: "q7",
    question: "Implement an algorithm to find the maximum sum contiguous subarray (Kadane's Algorithm) and return the maximum sum.",
    type: "coding",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Kadane's algorithm maintaining maxSoFar and currentMax in O(N) time and O(1) space."
  },
  {
    id: "q8",
    question: "How do you secure a REST API against common vulnerabilities like CSRF, XSS, and SQL Injection?",
    type: "theoretical",
    difficulty: "Hard",
    expectedAnswerOrKeyPoints: "Parameterized queries/ORMs, HttpOnly SameSite cookies, anti-CSRF tokens, input sanitization, CSP headers."
  },
  {
    id: "q9",
    question: "Design a distributed rate limiter for an API gateway handling 100,000 requests per minute. Which algorithm would you use?",
    type: "theoretical",
    difficulty: "Hard",
    expectedAnswerOrKeyPoints: "Token Bucket or Sliding Window Log with Redis atomic INCR and EXPIRE or Lua scripts, distributed clock synchronization."
  },
  {
    id: "q10",
    question: "Implement a function to check if a binary tree is a valid Binary Search Tree (BST).",
    type: "coding",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Recursive boundary checking (minVal, maxVal) or inorder traversal checking for strictly increasing order."
  }
];

const AMBASSADOR_PRESET_QUESTIONS: CollegeCustomQuestion[] = [
  {
    id: "amb-q1",
    question: "First, what do you know about Tryvoke and what problem does it solve for students? (If you are unfamiliar, I will briefly explain and ask how you'd promote it.)",
    type: "theoretical",
    difficulty: "Easy",
    expectedAnswerOrKeyPoints: "Understands Tryvoke is an AI mock interview & campus placement readiness platform; able to grasp its value immediately and pivot into pitching it."
  },
  {
    id: "amb-q2",
    question: "How will you promote Tryvoke across your campus to get real student sign-ups and active interview practice — give specific, practical steps?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Concrete campus plan: class announcements, club partnerships, WhatsApp/Instagram peer campaigns, referral demos, and measurable adoption goals."
  },
  {
    id: "amb-q3",
    question: "Imagine a first-time student asks you: 'What is Tryvoke and how do I use it step by step?' Explain clearly as if pitching to them right now.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Clear, convincing step-by-step walkthrough: sign up, select role/company or drive link, practice live AI voice/video interview, and improve from instant feedback."
  },
  {
    id: "amb-q4",
    question: "If college students tell you they are too busy with assignments or exams to practice on Tryvoke, how will you persuade them to give it 10 minutes?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Empathy, framing 10-minute short mock interviews as higher-ROI placement prep before company drives, addressing skepticism persuasively."
  },
  {
    id: "amb-q5",
    question: "Walk us through how you would organize a 100+ student Tryvoke placement workshop or orientation on campus, including faculty/HOD approvals and digital outreach.",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "End-to-end execution: HOD/placement cell pitch, venue & schedule, WhatsApp/Instagram promotion, live demo session, tracking sign-ups."
  },
  {
    id: "amb-q6",
    question: "As a Campus Ambassador, how will you balance your semester exams and coursework with your weekly Tryvoke promotion targets?",
    type: "theoretical",
    difficulty: "Easy",
    expectedAnswerOrKeyPoints: "Structured calendar planning, batching social content ahead of exams, consistent weekly follow-through."
  }
];

const OPEN_ROLE_HIRING_PRESET_QUESTIONS: CollegeCustomQuestion[] = [
  {
    id: "role-q1",
    question: "First, introduce yourself briefly and tell me what draws you to this role and what you know about our organization.",
    type: "theoretical",
    difficulty: "Easy",
    expectedAnswerOrKeyPoints: "Clear introduction, genuine interest in the opening, and basic understanding of what the company/platform does."
  },
  {
    id: "role-q2",
    question: "Walk me through the core skills and hands-on tools you bring for this role — how do you apply them in a real project from start to finish?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Demonstrates practical ownership of core role skills, workflow clarity, and concrete execution steps rather than buzzwords."
  },
  {
    id: "role-q3",
    question: "Tell me about one real project, portfolio piece, or task you worked on recently — what problem did you solve and what measurable result or improvement did you achieve?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Clear problem statement, individual contribution, trade-offs made, and tangible outcome."
  },
  {
    id: "role-q4",
    question: "When working with a team, how do you review existing work, spot quality or usability gaps, and collaborate to refine things as requirements evolve?",
    type: "theoretical",
    difficulty: "Medium",
    expectedAnswerOrKeyPoints: "Constructive review mindset, structured prioritization, smooth collaboration, and openness to iteration."
  },
  {
    id: "role-q5",
    question: "How do you document your work, share decisions clearly with collaborators, and stay consistent with weekly deadlines?",
    type: "theoretical",
    difficulty: "Easy",
    expectedAnswerOrKeyPoints: "Organized handoff/documentation habits, proactive communication, and reliable time management."
  }
];

const EMPTY_EMAILS: string[] = [];

type Step = "type" | "details" | "questions" | "students";

const STEP_LABELS: Record<Step, string> = { type: "Type", details: "Details", questions: "Questions", students: "Students" };
const STEP_HEADINGS: Record<Step, string> = { type: "Interview type", details: "Details", questions: "Questions", students: "Students" };

const TRACKS = [
  { id: "technical", title: "Technical", tag: "Coding + theory", Icon: Code2, chip: "from-violet-500 to-indigo-600", text: "text-indigo-600 dark:text-indigo-300", card: "border-indigo-200 from-indigo-50 to-violet-100/70 dark:border-indigo-500/30 dark:from-indigo-500/10 dark:to-violet-500/10" },
  { id: "business", title: "Business (BBA)", tag: "AI questions", Icon: Lightbulb, chip: "from-amber-400 to-orange-500", text: "text-orange-600 dark:text-orange-300", card: "border-orange-200 from-amber-50 to-orange-100/70 dark:border-orange-500/30 dark:from-amber-500/10 dark:to-orange-500/10" },
  { id: "role_hiring", title: "Role hiring", tag: "Open link", Icon: Briefcase, chip: "from-sky-400 to-blue-600", text: "text-blue-600 dark:text-blue-300", card: "border-sky-200 from-sky-50 to-blue-100/70 dark:border-sky-500/30 dark:from-sky-500/10 dark:to-blue-500/10" },
  { id: "ambassador", title: "Ambassador", tag: "Open link", Icon: Users, chip: "from-pink-500 to-rose-500", text: "text-rose-600 dark:text-rose-300", card: "border-rose-200 from-pink-50 to-rose-100/70 dark:border-rose-500/30 dark:from-pink-500/10 dark:to-rose-500/10" },
] as const;

export const ScheduleInterviewModal = ({
  isOpen,
  onClose,
  college,
  students,
  preSelectedStudentEmails = EMPTY_EMAILS,
  onDriveCreated,
  existingDrive
}: ScheduleInterviewModalProps) => {
  const [driveTrack, setDriveTrack] = useState<"technical" | "business" | "role_hiring" | "ambassador">(() => {
    if (existingDrive) {
      if (existingDrive.interviewType === "business_thinking") return "business";
      if (existingDrive.interviewType === "campus_ambassador" || existingDrive.targetRole?.toLowerCase().includes("ambassador")) {
        return "ambassador";
      }
      if ((existingDrive.interviewType as string) === "role_hiring") {
        return "role_hiring";
      }
    }
    return "technical";
  });
  /** The AI writes the questions itself, so this track has no question bank. */
  const isBusinessTrack = driveTrack === "business";
  const isSequentialProTrack = driveTrack === "ambassador" || driveTrack === "role_hiring";
  const [title, setTitle] = useState("Campus Placement Mock Drive 2025");
  const [targetRole, setTargetRole] = useState("Software Development Engineer (SDE-1)");
  const [interviewType, setInterviewType] = useState<"technical_ai" | "video_interview" | "dsa_coding" | "system_design" | "behavioral_hr" | "campus_ambassador" | "role_hiring" | "business_thinking">("technical_ai");

  const handleTrackChange = (track: "technical" | "business" | "role_hiring" | "ambassador") => {
    setDriveTrack(track);
    if (track === "business") {
      setTitle("BBA Business Thinking Interview");
      setTargetRole("BBA Student");
      setInterviewType("business_thinking");
      setDurationMinutes(20);
      setPassingScore(60);
      setPassingCriteriaDescription("Scored on how the student thinks: structure, assumptions, reasoning, business sense and adaptability.");
      setInstructions("");
      setIsBulkMode(false);
      setIsAddingCustomQuestion(false);
    } else if (track === "ambassador") {
      setTitle("Campus Ambassador Hiring Drive 2025");
      setTargetRole("Campus Ambassador");
      setInterviewType("campus_ambassador");
      setDurationMinutes(15);
      setPassingScore(70);
      setPassingCriteriaDescription("Candidate must achieve >= 70% in campus leadership, persuasion, communication, and event execution.");
      setInstructions("Evaluate student influence, leadership, communication skills, event management, and campus outreach capability.");
      setAvailableQuestions(AMBASSADOR_PRESET_QUESTIONS);
      setSelectedQuestionIds(AMBASSADOR_PRESET_QUESTIONS.map(q => q.id));
      setNewQuestionType("theoretical");
      setTheoreticalQuota(AMBASSADOR_PRESET_QUESTIONS.length);
      setCodingQuota(0);
    } else if (track === "role_hiring") {
      setTitle("Open Role Hiring Drive");
      setTargetRole("");
      setInterviewType("role_hiring");
      setDurationMinutes(20);
      setPassingScore(70);
      setPassingCriteriaDescription("Candidate must achieve >= 70% across core role fundamentals, practical problem solving, collaboration, and communication.");
      setInstructions("Evaluate candidate's hands-on skills for this opening, real project/portfolio ownership, problem-solving clarity, and team communication.");
      setAvailableQuestions(OPEN_ROLE_HIRING_PRESET_QUESTIONS);
      setSelectedQuestionIds(OPEN_ROLE_HIRING_PRESET_QUESTIONS.map(q => q.id));
      setNewQuestionType("theoretical");
      setTheoreticalQuota(OPEN_ROLE_HIRING_PRESET_QUESTIONS.length);
      setCodingQuota(0);
    } else {
      setTitle("Campus Placement Mock Drive 2025");
      setTargetRole("Software Development Engineer (SDE-1)");
      setInterviewType("technical_ai");
      setDurationMinutes(45);
      setPassingScore(75);
      setPassingCriteriaDescription("Candidate must achieve >= 75% overall score on the custom question set to qualify for the placement shortlist.");
      setInstructions("Focus on DSA, DP, Code Quality, and Clear Articulation.");
      setAvailableQuestions(ALL_PRESET_QUESTIONS);
      setSelectedQuestionIds(ALL_PRESET_QUESTIONS.map(q => q.id));
      setTheoreticalQuota(8);
      setCodingQuota(1);
    }
  };
  const [audienceType, setAudienceType] = useState<"all" | "branch" | "selected_emails" | "paste_emails">(
    "selected_emails"
  );
  const [selectedEmails, setSelectedEmails] = useState<string[]>(
    preSelectedStudentEmails.length > 0 ? preSelectedStudentEmails : students.map(s => s.email)
  );
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [customPastedEmails, setCustomPastedEmails] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("Batch 2025");
  const [selectedBranch, setSelectedBranch] = useState("All Branches");
  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  });
  const [deadlineDate, setDeadlineDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split("T")[0];
  });
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [passingScore, setPassingScore] = useState(75);
  const [passingCriteriaDescription, setPassingCriteriaDescription] = useState(
    "Candidate must achieve >= 75% overall score on the custom question set to qualify for the placement shortlist."
  );
  const [instructions, setInstructions] = useState(
    "Focus on DSA, DP, Code Quality, and Clear Articulation."
  );
  const [targetCompaniesInput] = useState("Google, Amazon, Microsoft, Uber");
  
  // Question Selection & Management State
  const [availableQuestions, setAvailableQuestions] = useState<CollegeCustomQuestion[]>(ALL_PRESET_QUESTIONS);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10"]);
  const [questionTypeFilter, setQuestionTypeFilter] = useState<"all" | "theoretical" | "coding">("all");
  
  // Randomized Per-Candidate Sampling Quota State
  const [theoreticalQuota, setTheoreticalQuota] = useState(8);
  const [codingQuota, setCodingQuota] = useState(1);

  // New / Edit Question Form State
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionType, setNewQuestionType] = useState<"theoretical" | "coding">("theoretical");
  const [newQuestionDifficulty, setNewQuestionDifficulty] = useState<"Easy" | "Medium" | "Hard">("Medium");
  const [newQuestionExpected, setNewQuestionExpected] = useState("");
  
  const [isAddingCustomQuestion, setIsAddingCustomQuestion] = useState(false);
  const [isQuestionsExpanded, setIsQuestionsExpanded] = useState(true);
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [bulkQuestionsInput, setBulkQuestionsInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [step, setStep] = useState<Step>("type");
  /** Furthest step reached, so earlier answers can be revisited freely. */
  const [reached, setReached] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initializedOpenKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      initializedOpenKeyRef.current = null;
      return;
    }

    const openKey = `${existingDrive?.id || 'new'}__${preSelectedStudentEmails.join(',')}`;
    if (initializedOpenKeyRef.current === openKey) {
      return;
    }
    initializedOpenKeyRef.current = openKey;
    // An existing drive already has a type, so editing starts at its details with every step open.
    setStep(existingDrive ? "details" : "type");
    setReached(existingDrive ? 3 : 0);

    if (existingDrive) {
      const isExistingAmbassador =
        existingDrive.interviewType === "campus_ambassador" ||
        existingDrive.targetRole?.toLowerCase().includes("ambassador");
      const isExistingRoleHiring = (existingDrive.interviewType as string) === "role_hiring";
      const isExistingBusiness = existingDrive.interviewType === "business_thinking";
      const isExistingSequential = isExistingAmbassador || isExistingRoleHiring;

      setTitle(existingDrive.title);
      if (existingDrive.targetRole) setTargetRole(existingDrive.targetRole);
      if (existingDrive.interviewType) setInterviewType(existingDrive.interviewType);
      setDriveTrack(isExistingBusiness ? "business" : isExistingAmbassador ? "ambassador" : isExistingRoleHiring ? "role_hiring" : "technical");
      if (existingDrive.scheduledDate) setScheduledDate(existingDrive.scheduledDate.split("T")[0]);
      if (existingDrive.deadlineDate) setDeadlineDate(existingDrive.deadlineDate.split("T")[0]);
      if (existingDrive.durationMinutes) setDurationMinutes(existingDrive.durationMinutes);
      if (existingDrive.passingScore) setPassingScore(existingDrive.passingScore);
      if (existingDrive.instructions || isExistingBusiness) setInstructions(existingDrive.instructions || "");
      const basePool = isExistingAmbassador
        ? AMBASSADOR_PRESET_QUESTIONS
        : isExistingRoleHiring
          ? OPEN_ROLE_HIRING_PRESET_QUESTIONS
          : ALL_PRESET_QUESTIONS;
      if (isExistingSequential) {
        setTheoreticalQuota(existingDrive.customQuestions?.length || basePool.length);
        setCodingQuota(0);
      } else {
        if (typeof existingDrive.theoreticalQuestionCount === "number") setTheoreticalQuota(existingDrive.theoreticalQuestionCount);
        if (typeof existingDrive.codingQuestionCount === "number") setCodingQuota(existingDrive.codingQuestionCount);
      }
      
      if (existingDrive.customQuestions && existingDrive.customQuestions.length > 0) {
        const remainingPresets = basePool.filter(pq => !existingDrive.customQuestions!.some(dq => dq.id === pq.id));
        setAvailableQuestions([...existingDrive.customQuestions, ...remainingPresets]);
        setSelectedQuestionIds(existingDrive.customQuestions.map(q => q.id));
      } else {
        setAvailableQuestions(basePool);
        setSelectedQuestionIds(basePool.map(q => q.id));
      }
      
      if (existingDrive.targetAudience) {
        setAudienceType(existingDrive.targetAudience as any);
      }
      if (existingDrive.targetBranch) {
        setSelectedBranch(existingDrive.targetBranch);
      }
      if (existingDrive.targetEmails && existingDrive.targetEmails.length > 0) {
        setSelectedEmails(existingDrive.targetEmails);
      }
    } else {
      // New Drive: sync pre-selected student(s) or default to roster selection
      setEditingQuestionId(null);
      setIsAddingCustomQuestion(false);
      setIsBulkMode(false);
      if (preSelectedStudentEmails && preSelectedStudentEmails.length > 0) {
        setAudienceType("selected_emails");
        setSelectedEmails(preSelectedStudentEmails);
      } else {
        setAudienceType("selected_emails");
        setSelectedEmails(students.map(s => s.email));
      }
      setStudentSearchQuery("");
    }
  }, [isOpen, existingDrive, preSelectedStudentEmails, students]);

  // Excel Template Download
  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        "Question": "Explain the difference between process and thread in operating systems.",
        "Type": "Theoretical",
        "Difficulty": "Medium",
        "Expected Answer / Key Points": "Memory isolation, virtual address space vs shared heap, PCB/TCB context switch overhead."
      },
      {
        "Question": "Write a function to reverse a singly linked list in-place.",
        "Type": "Coding",
        "Difficulty": "Easy",
        "Expected Answer / Key Points": "Iterative approach with prev, curr, next pointers in O(N) time and O(1) space."
      },
      {
        "Question": "What are ACID properties in relational database management systems?",
        "Type": "Theoretical",
        "Difficulty": "Easy",
        "Expected Answer / Key Points": "Atomicity, Consistency, Isolation, Durability with rollback mechanisms."
      },
      {
        "Question": "Design and implement an LRU Cache with O(1) get and put operations.",
        "Type": "Coding",
        "Difficulty": "Hard",
        "Expected Answer / Key Points": "Doubly linked list with head/tail dummy nodes combined with a Hash Map."
      },
      {
        "Question": "Explain how HTTPS handshake and SSL/TLS encryption work.",
        "Type": "Theoretical",
        "Difficulty": "Medium",
        "Expected Answer / Key Points": "Asymmetric encryption for session key exchange, symmetric encryption for data transfer, certificate authorities."
      },
      {
        "Question": "Given an array of integers, find two numbers such that they add up to a specific target.",
        "Type": "Coding",
        "Difficulty": "Easy",
        "Expected Answer / Key Points": "Hash map storing complement and indices in single pass O(N) time."
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws["!cols"] = [
      { wch: 65 }, // Question
      { wch: 16 }, // Type
      { wch: 16 }, // Difficulty
      { wch: 65 }  // Expected Answer
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Placement Questions");
    XLSX.writeFile(wb, "voke_placement_questions_template.xlsx");
    toast.success("Excel template downloaded with sample Theoretical & Coding questions!");
  };

  // Excel / CSV File Upload Handler
  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data: any[] = XLSX.utils.sheet_to_json(ws);

        if (!data || data.length === 0) {
          toast.error("The uploaded Excel sheet is empty or unreadable.");
          return;
        }

        const parsedQuestions: CollegeCustomQuestion[] = [];

        data.forEach((row, idx) => {
          // Detect Question text
          const qText = row["Question"] || row["question"] || row["Title"] || row["title"] || row["Prompt"] || row["prompt"] || row["Problem"] || row["problem"] || Object.values(row)[0];
          if (!qText || String(qText).trim().length < 3) return;

          // Detect Type: Coding vs Theoretical
          const rawType = String(row["Type"] || row["type"] || row["Category"] || row["category"] || row["Question Type"] || row["Kind"] || "").toLowerCase();
          let qType: "coding" | "theoretical" = "theoretical";
          if (rawType.includes("code") || rawType.includes("coding") || rawType.includes("dsa") || rawType.includes("program") || rawType.includes("algorithm") || rawType.includes("problem")) {
            qType = "coding";
          } else {
            qType = "theoretical";
          }

          // Detect Difficulty
          const rawDiff = String(row["Difficulty"] || row["difficulty"] || row["Level"] || row["level"] || "").toLowerCase();
          let diff: "Easy" | "Medium" | "Hard" = "Medium";
          if (rawDiff.includes("hard")) diff = "Hard";
          else if (rawDiff.includes("easy")) diff = "Easy";

          // Detect Expected Answer / Key Points
          const expected = String(row["Expected Answer / Key Points"] || row["Expected Answer"] || row["Key Points"] || row["KeyPoints"] || row["Answer"] || row["Rubric"] || row["expected"] || "").trim();

          parsedQuestions.push({
            id: `cq-excel-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
            question: String(qText).trim(),
            type: qType,
            difficulty: diff,
            expectedAnswerOrKeyPoints: expected
          });
        });

        if (parsedQuestions.length === 0) {
          toast.error("Could not find valid questions. Ensure the sheet has a 'Question' column.");
          return;
        }

        const theoreticalCount = parsedQuestions.filter(q => q.type === "theoretical").length;
        const codingCount = parsedQuestions.filter(q => q.type === "coding").length;

        setAvailableQuestions(prev => [...parsedQuestions, ...prev]);
        setSelectedQuestionIds(prev => [...parsedQuestions.map(q => q.id), ...prev]);
        setIsQuestionsExpanded(true);

        toast.success(`Imported & Selected ${parsedQuestions.length} Questions from Excel!`, {
          description: `${theoreticalCount} Theoretical, ${codingCount} Coding questions loaded.`
        });
      } catch (err: any) {
        console.error("Excel parse error:", err);
        toast.error("Failed to parse Excel file: " + (err.message || "Invalid format"));
      } finally {
        if (e.target) e.target.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  const toggleQuestionSelection = (id: string) => {
    setSelectedQuestionIds(prev => 
      prev.includes(id) ? prev.filter(qId => qId !== id) : [...prev, id]
    );
  };

  const handleSelectAllQuestions = () => {
    const currentFiltered = filteredQuestions.map(q => q.id);
    const allFilteredSelected = currentFiltered.every(id => selectedQuestionIds.includes(id));

    if (allFilteredSelected) {
      setSelectedQuestionIds(prev => prev.filter(id => !currentFiltered.includes(id)));
    } else {
      setSelectedQuestionIds(prev => Array.from(new Set([...prev, ...currentFiltered])));
    }
  };

  const appendInForwardCustomOrder = (prev: CollegeCustomQuestion[], additions: CollegeCustomQuestion[]) => {
    const customPrefix: CollegeCustomQuestion[] = [];
    const rest: CollegeCustomQuestion[] = [];
    for (const item of prev) {
      if (rest.length === 0 && item.id.startsWith("cq-")) {
        customPrefix.push(item);
      } else {
        rest.push(item);
      }
    }
    return [...customPrefix, ...additions, ...rest];
  };

  const handleAddCustomQuestion = () => {
    if (!newQuestionText.trim()) {
      toast.error("Please enter a question prompt.");
      return;
    }

    const effectiveType = driveTrack === "ambassador" ? "theoretical" : newQuestionType;

    if (editingQuestionId) {
      setAvailableQuestions(prev =>
        prev.map(q =>
          q.id === editingQuestionId
            ? {
                ...q,
                question: newQuestionText.trim(),
                type: effectiveType,
                difficulty: newQuestionDifficulty,
                expectedAnswerOrKeyPoints: newQuestionExpected.trim()
              }
            : q
        )
      );
      setSelectedQuestionIds(prev => (prev.includes(editingQuestionId) ? prev : [editingQuestionId, ...prev]));
      setEditingQuestionId(null);
      setNewQuestionText("");
      setNewQuestionExpected("");
      setIsAddingCustomQuestion(false);
      toast.success("Question updated!");
      return;
    }

    const newQ: CollegeCustomQuestion = {
      id: `cq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      question: newQuestionText.trim(),
      type: effectiveType,
      difficulty: newQuestionDifficulty,
      expectedAnswerOrKeyPoints: newQuestionExpected.trim()
    };

    setAvailableQuestions(prev => appendInForwardCustomOrder(prev, [newQ]));
    setSelectedQuestionIds(prev => [...prev, newQ.id]);
    setNewQuestionText("");
    setNewQuestionExpected("");
    setIsAddingCustomQuestion(false);
    toast.success(`Custom ${effectiveType === "coding" ? "Coding" : "Question"} Added & Selected!`);
  };

  const handleStartEditQuestion = (q: CollegeCustomQuestion, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingQuestionId(q.id);
    setNewQuestionText(q.question);
    setNewQuestionType(isSequentialProTrack ? "theoretical" : (q.type === "coding" ? "coding" : "theoretical"));
    setNewQuestionDifficulty((q.difficulty as "Easy" | "Medium" | "Hard") || "Medium");
    setNewQuestionExpected(q.expectedAnswerOrKeyPoints || "");
    setIsBulkMode(false);
    setIsAddingCustomQuestion(true);
  };

  const handleDeleteQuestion = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAvailableQuestions(prev => prev.filter(q => q.id !== id));
    setSelectedQuestionIds(prev => prev.filter(qId => qId !== id));
    if (editingQuestionId === id) {
      setEditingQuestionId(null);
      setIsAddingCustomQuestion(false);
      setNewQuestionText("");
      setNewQuestionExpected("");
    }
    toast.success("Question removed from list.");
  };

  const handleMoveQuestion = (id: string, direction: "up" | "down", e: React.MouseEvent) => {
    e.stopPropagation();
    const visibleIdx = filteredQuestions.findIndex(q => q.id === id);
    const targetVisibleIdx = direction === "up" ? visibleIdx - 1 : visibleIdx + 1;
    if (visibleIdx < 0 || targetVisibleIdx < 0 || targetVisibleIdx >= filteredQuestions.length) return;

    const targetId = filteredQuestions[targetVisibleIdx].id;
    setAvailableQuestions(prev => {
      const next = [...prev];
      const idxA = next.findIndex(q => q.id === id);
      const idxB = next.findIndex(q => q.id === targetId);
      if (idxA < 0 || idxB < 0) return prev;
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return next;
    });
  };

  const parseQuestionsInput = (rawText: string, sequentialOnly: boolean): CollegeCustomQuestion[] => {
    const trimmed = rawText.trim();
    if (!trimmed) return [];

    try {
      if (trimmed.startsWith("[")) {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((item, idx) => ({
            id: `cq-${Date.now()}-${idx}`,
            question: typeof item === "string" ? item : item.question || item.title || "Custom Question",
            type: !sequentialOnly && (item.type === "coding" || item.category === "coding") ? "coding" : "theoretical",
            difficulty: item.difficulty || "Medium",
            expectedAnswerOrKeyPoints: item.expectedAnswerOrKeyPoints || item.expected || ""
          }));
        }
      }
    } catch {
      // Fall through to text lines
    }

    const lines = trimmed
      .split("\n")
      .map(l => l.replace(/^\d+[\.\)\-]\s*/, "").trim())
      .filter(l => l.length > 5);

    return lines.map((q, idx) => {
      const isCoding = !sequentialOnly && (q.toLowerCase().includes("code") || q.toLowerCase().includes("algorithm") || q.toLowerCase().includes("implement") || q.toLowerCase().includes("function"));
      return {
        id: `cq-${Date.now()}-${idx}`,
        question: q,
        type: isCoding ? "coding" : "theoretical",
        difficulty: "Medium",
        expectedAnswerOrKeyPoints: ""
      };
    });
  };

  const handleParseBulkQuestions = () => {
    if (!bulkQuestionsInput.trim()) {
      toast.error("Please paste questions (one per line).");
      return;
    }

    const imported = parseQuestionsInput(bulkQuestionsInput, isSequentialProTrack);
    if (imported.length === 0) {
      toast.error("Could not find valid questions. Please ensure each question is on a new line.");
      return;
    }

    setAvailableQuestions(prev => appendInForwardCustomOrder(prev, imported));
    setSelectedQuestionIds(prev => [...prev, ...imported.map(q => q.id)]);
    setBulkQuestionsInput("");
    setIsBulkMode(false);
    toast.success(`Imported & selected ${imported.length} questions successfully!`);
  };

  const toggleEmail = (email: string) => {
    if (audienceType === "all") {
      setAudienceType("selected_emails");
      setSelectedEmails(students.map(s => s.email).filter(e => e !== email));
      return;
    }
    setSelectedEmails(prev => 
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleSelectAllEmails = () => {
    setAudienceType("selected_emails");
    setSelectedEmails(students.map(s => s.email));
  };

  const handleDeselectAllEmails = () => {
    setAudienceType("selected_emails");
    setSelectedEmails([]);
  };

  const filteredRosterStudents = students.filter(s => {
    const q = studentSearchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.branch && s.branch.toLowerCase().includes(q)) ||
      (s.batch && s.batch.toLowerCase().includes(q)) ||
      (s.targetRole && s.targetRole.toLowerCase().includes(q))
    );
  });

  const getPastedEmailList = (): string[] => {
    if (!customPastedEmails.trim()) return [];
    const tokens = customPastedEmails
      .split(/[\n,; \t]+/)
      .map(e => e.trim().toLowerCase())
      .filter(e => e.includes("@") && e.includes("."));
    return Array.from(new Set(tokens));
  };

  const computedTargetEmails = () => {
    if (audienceType === "all") {
      return students.map(s => s.email);
    }
    if (audienceType === "branch") {
      return students
        .filter(s => (selectedBranch === "All Branches" || s.branch === selectedBranch))
        .map(s => s.email);
    }
    if (audienceType === "paste_emails") {
      return getPastedEmailList();
    }
    return selectedEmails;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Please enter a drive title.");
      return;
    }

    const finalEmails = computedTargetEmails();
    if (finalEmails.length === 0 && !isSequentialProTrack) {
      toast.error("Please select or paste at least one candidate email for this interview drive.");
      return;
    }

    // Auto-commit any pending unsaved inline/bulk question edits before saving drive
    let effectiveAvailable = [...availableQuestions];
    let effectiveSelectedIds = [...selectedQuestionIds];

    if (isBulkMode && bulkQuestionsInput.trim()) {
      const autoImported = parseQuestionsInput(bulkQuestionsInput, isSequentialProTrack);
      if (autoImported.length > 0) {
        effectiveAvailable = appendInForwardCustomOrder(effectiveAvailable, autoImported);
        effectiveSelectedIds = [...effectiveSelectedIds, ...autoImported.map(q => q.id)];
        setAvailableQuestions(effectiveAvailable);
        setSelectedQuestionIds(effectiveSelectedIds);
        setBulkQuestionsInput("");
        setIsBulkMode(false);
      }
    }

    if (isAddingCustomQuestion && newQuestionText.trim()) {
      const effectiveType = driveTrack === "ambassador" ? "theoretical" : newQuestionType;
      if (editingQuestionId) {
        effectiveAvailable = effectiveAvailable.map(q =>
          q.id === editingQuestionId
            ? {
                ...q,
                question: newQuestionText.trim(),
                type: effectiveType,
                difficulty: newQuestionDifficulty,
                expectedAnswerOrKeyPoints: newQuestionExpected.trim()
              }
            : q
        );
        if (!effectiveSelectedIds.includes(editingQuestionId)) {
          effectiveSelectedIds = [editingQuestionId, ...effectiveSelectedIds];
        }
        setEditingQuestionId(null);
      } else {
        const pendingQ: CollegeCustomQuestion = {
          id: `cq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          question: newQuestionText.trim(),
          type: effectiveType,
          difficulty: newQuestionDifficulty,
          expectedAnswerOrKeyPoints: newQuestionExpected.trim()
        };
        effectiveAvailable = appendInForwardCustomOrder(effectiveAvailable, [pendingQ]);
        effectiveSelectedIds = [...effectiveSelectedIds, pendingQ.id];
      }
      setAvailableQuestions(effectiveAvailable);
      setSelectedQuestionIds(effectiveSelectedIds);
      setNewQuestionText("");
      setNewQuestionExpected("");
      setIsAddingCustomQuestion(false);
    }

    const finalQuestions = isBusinessTrack ? [] : effectiveAvailable.filter(q => effectiveSelectedIds.includes(q.id));
    if (isBusinessTrack && !(durationMinutes >= 10 && durationMinutes <= 90)) {
      toast.error("Please set an interview length between 10 and 90 minutes.");
      return;
    }
    if (finalQuestions.length === 0 && !isBusinessTrack) {
      toast.error("Please select at least one question for the assessment.");
      return;
    }

    const theoryEach = Math.min(Number(theoreticalQuota), finalQuestions.filter(q => q.type !== "coding").length);
    const codingEach = Math.min(Number(codingQuota), finalQuestions.filter(q => q.type === "coding").length);

    setIsSubmitting(true);

    try {
      const companies = targetCompaniesInput
        .split(",")
        .map(c => c.trim())
        .filter(Boolean);

      const driveData = {
        collegeId: college.id,
        collegeName: college.name,
        title: title.trim(),
        targetRole: targetRole.trim(),
        interviewType,
        targetAudience: audienceType === "paste_emails" ? "selected_emails" as const : audienceType,
        targetBatch: selectedBatch,
        targetBranch: selectedBranch,
        targetEmails: finalEmails,
        scheduledDate,
        deadlineDate,
        durationMinutes: Number(durationMinutes),
        passingScore: Number(passingScore),
        passingCriteriaDescription: passingCriteriaDescription.trim(),
        customQuestions: finalQuestions,
        customQuestionsOnly: !isBusinessTrack,
        theoreticalQuestionCount: isSequentialProTrack || isBusinessTrack ? finalQuestions.length : theoryEach,
        codingQuestionCount: isSequentialProTrack || isBusinessTrack ? 0 : codingEach,
        questionCountLimit: isSequentialProTrack || isBusinessTrack ? finalQuestions.length : theoryEach + codingEach,
        instructions: instructions.trim(),
        targetCompanies: isBusinessTrack ? [] : companies,
        status: "active" as const
      };

      let resultDrive;
      if (existingDrive) {
        resultDrive = await collegeService.updateCollegeDriveAsync(existingDrive.id, driveData);
        toast.success(isBusinessTrack ? "Interview updated and saved." : `Drive updated & saved with ${finalQuestions.length} question${finalQuestions.length === 1 ? "" : "s"}!`);
      } else {
        resultDrive = await collegeService.scheduleCollegeDriveAsync({
          ...driveData,
          candidatesCount: finalEmails.length,
          completedCount: 0,
          avgScore: 0
        });
        if (isBusinessTrack) {
          toast.success(`Interview scheduled for ${finalEmails.length} student${finalEmails.length === 1 ? "" : "s"}.`, {
            description: "It appears on their Voke dashboard. You can also share the link with them.",
            action: {
              label: "Copy Link",
              onClick: () => {
                if (resultDrive?.interviewUrl) {
                  navigator.clipboard.writeText(resultDrive.interviewUrl);
                  toast.info("Interview link copied to clipboard!");
                }
              }
            }
          });
        } else if (isSequentialProTrack) {
          toast.success(`${title.trim()} created! Share the link with candidates.`, {
            description: `Open link-based Pro interview — anyone with the link can join directly.`,
            action: {
              label: "Copy Link",
              onClick: () => {
                if (resultDrive?.interviewUrl) {
                  navigator.clipboard.writeText(resultDrive.interviewUrl);
                  toast.info("Interview link copied to clipboard!");
                }
              }
            }
          });
        } else {
          toast.success(`Mock Interview Drive scheduled! Dispatched to ${finalEmails.length} candidate(s).`, {
            description: `Direct Link generated with ${finalQuestions.length} bank questions. Each student gets ${theoryEach} Theoretical + ${codingEach} Coding questions in fixed sequence.`,
            action: {
              label: "Copy Link",
              onClick: () => {
                if (resultDrive?.interviewUrl) {
                  navigator.clipboard.writeText(resultDrive.interviewUrl);
                  toast.info("Interview link copied to clipboard!");
                }
              }
            }
          });
        }
      }

      await Promise.resolve(onDriveCreated());
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to save drive changes to server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredQuestions = availableQuestions.filter(q => {
    if (questionTypeFilter === "all") return true;
    if (questionTypeFilter === "coding") return q.type === "coding";
    if (questionTypeFilter === "theoretical") return q.type === "theoretical" || !q.type || q.type === "technical" || q.type === "system_design" || q.type === "behavioral";
    return true;
  });

  const totalTheoretical = availableQuestions.filter(q => q.type === "theoretical" || !q.type || q.type === "technical" || q.type === "system_design" || q.type === "behavioral").length;
  const totalCoding = availableQuestions.filter(q => q.type === "coding").length;
  const targetEmailsCount = computedTargetEmails().length;
  const selectedQuestionsCount = selectedQuestionIds.length;
  const selectedTheoreticalCount = availableQuestions.filter(q => selectedQuestionIds.includes(q.id) && (q.type === "theoretical" || !q.type || q.type === "technical" || q.type === "system_design" || q.type === "behavioral")).length;
  const selectedCodingCount = availableQuestions.filter(q => selectedQuestionIds.includes(q.id) && q.type === "coding").length;

  const steps: Step[] = isBusinessTrack ? ["type", "details", "students"] : ["type", "details", "questions", "students"];
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLastStep = stepIndex === steps.length - 1;

  const stepProblem = (which: Step): string | null => {
    if (which === "details") {
      if (!title.trim()) return "Give the interview a name.";
      if (!targetRole.trim()) return "Enter the role students are interviewing for.";
      if (isBusinessTrack && !(durationMinutes >= 10 && durationMinutes <= 90)) return "Set an interview length between 10 and 90 minutes.";
      if (!(passingScore >= 50 && passingScore <= 100)) return "Set a pass mark between 50 and 100.";
      if (scheduledDate && deadlineDate && deadlineDate < scheduledDate) return "The last day must be on or after the first day.";
    }
    if (which === "questions" && selectedQuestionsCount === 0 && !bulkQuestionsInput.trim() && !newQuestionText.trim()) {
      return "Tick at least one question.";
    }
    return null;
  };

  const goTo = (index: number) => {
    setStep(steps[index]);
    setReached(r => Math.max(r, index));
    bodyRef.current?.scrollTo({ top: 0 });
  };

  /** Enter and the main button move forward; only the last step saves. */
  const handleStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const checking = isLastStep ? steps : [steps[stepIndex]];
    for (const which of checking) {
      const problem = stepProblem(which);
      if (problem) {
        toast.error(problem);
        goTo(steps.indexOf(which));
        return;
      }
    }
    if (!isLastStep) goTo(stepIndex + 1);
    else void handleSubmit(e);
  };

  const isTheory = (q: CollegeCustomQuestion) => q.type !== "coding";
  const openAdd = () => {
    setEditingQuestionId(null);
    setNewQuestionText("");
    setNewQuestionExpected("");
    setIsBulkMode(false);
    setIsAddingCustomQuestion(open => !open);
  };
  const closeEditor = () => {
    setIsAddingCustomQuestion(false);
    setEditingQuestionId(null);
    setNewQuestionText("");
    setNewQuestionExpected("");
  };

  const pill = (active: boolean) =>
    `h-8 rounded-full border px-3.5 text-xs font-semibold transition-all ${
      active
        ? "border-transparent bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-indigo-500/30"
        : "border-indigo-100 bg-indigo-50/70 text-indigo-700 hover:border-indigo-300 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-200"
    }`;
  const panel = "rounded-2xl border border-indigo-100 bg-card p-5 shadow-sm shadow-indigo-500/5 dark:border-indigo-500/20";
  const field = "h-10 rounded-lg border-indigo-100 bg-background text-sm text-foreground focus-visible:ring-indigo-500 dark:border-indigo-500/20";
  const caption = "text-[11px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-300";
  const tick = "border-indigo-300 data-[state=checked]:border-indigo-600 data-[state=checked]:bg-indigo-600 data-[state=checked]:text-white";

  /** A short list of common values, plus whatever this drive already uses. */
  const choices = (common: number[], current: number) => Array.from(new Set([...common, current])).filter(Boolean).sort((a, b) => a - b);

  const stepper = (label: string, value: number, max: number, set: (n: number) => void) => {
    const shown = Math.min(value, max);
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        <button type="button" aria-label={`Fewer ${label} questions`} onClick={() => set(Math.max(0, shown - 1))} className="h-8 w-8 rounded-full bg-muted text-foreground hover:bg-muted/70">−</button>
        <span className="w-6 text-center text-base font-bold tabular-nums text-foreground">{shown}</span>
        <button type="button" aria-label={`More ${label} questions`} onClick={() => set(Math.min(max, shown + 1))} className="h-8 w-8 rounded-full bg-muted text-foreground hover:bg-muted/70">+</button>
      </div>
    );
  };

  const branches = Array.from(new Set(students.map(s => s.branch).filter(Boolean)));

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="college-portal flex flex-col md:flex-row overflow-hidden gap-0 left-0 top-0 translate-x-0 translate-y-0 w-screen max-w-none h-[100dvh] sm:rounded-none rounded-none border-0 p-0 bg-background bg-gradient-to-br from-indigo-50 via-violet-50/60 to-sky-50 dark:from-background dark:via-background dark:to-background text-foreground [&>button]:text-white md:[&>button]:text-foreground data-[state=open]:animate-none data-[state=closed]:animate-none">
        <aside className="relative shrink-0 overflow-hidden bg-gradient-to-b from-violet-600 via-indigo-600 to-blue-600 px-5 py-4 text-white md:w-60 md:px-6 md:py-8">
          <span aria-hidden className="pointer-events-none absolute -bottom-16 -left-12 h-52 w-52 rounded-full bg-white/10" />
          <span aria-hidden className="pointer-events-none absolute bottom-24 -right-14 h-36 w-36 rounded-full bg-fuchsia-400/20" />
          <p className="text-base font-bold leading-tight">{existingDrive ? "Edit interview" : "New interview"}</p>
          <p className="mt-0.5 truncate pr-8 text-xs text-white/70 md:pr-0">{college.name}</p>
          <nav aria-label={`Step ${stepIndex + 1} of ${steps.length}`} className="relative mt-3 flex gap-1 md:mt-8 md:flex-col">
            {steps.map((s, i) => (
              <button
                key={s}
                type="button"
                disabled={i > reached}
                onClick={() => goTo(i)}
                aria-current={i === stepIndex ? "step" : undefined}
                className={`flex flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition-colors md:flex-none ${
                  i === stepIndex ? "bg-white/20 text-white" : "text-white/65 enabled:hover:bg-white/10"
                }`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  i === stepIndex ? "bg-white text-indigo-700" : i < stepIndex ? "bg-emerald-400 text-emerald-950" : "bg-white/15"
                }`}>
                  {i < stepIndex ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className={i === stepIndex ? "" : "hidden sm:inline"}>{STEP_LABELS[s]}</span>
              </button>
            ))}
          </nav>
        </aside>
        <DialogTitle className="sr-only">{existingDrive ? "Edit interview" : "New interview"}</DialogTitle>
        <DialogDescription className="sr-only">{college.name}</DialogDescription>

        <form noValidate onSubmit={handleStepSubmit} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 sm:px-10 py-8">
            <div className="mx-auto w-full max-w-2xl min-w-0 shrink-0 space-y-4">
              <h2 className="w-fit bg-gradient-to-r from-violet-600 to-blue-600 bg-clip-text text-xl font-bold tracking-tight text-transparent dark:from-violet-300 dark:to-blue-300">{STEP_HEADINGS[steps[stepIndex]]}</h2>

              {step === "type" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {TRACKS.map(({ id, title: name, tag, Icon, card, chip, text }) => {
                    const chosen = driveTrack === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => {
                          if (!chosen) handleTrackChange(id);
                          setStep("details");
                          setReached(r => Math.max(r, 1));
                        }}
                        className={`group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border bg-gradient-to-br p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg ${card} ${
                          chosen ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-background" : ""
                        }`}
                      >
                        <span aria-hidden className={`pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-gradient-to-br opacity-15 transition-transform group-hover:scale-125 ${chip}`} />
                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${chip}`}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold leading-tight text-foreground">{name}</span>
                          <span className={`mt-0.5 block text-xs font-medium ${text}`}>{tag}</span>
                        </span>
                        <ArrowRight className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 ${text}`} />
                      </button>
                    );
                  })}
                </div>
              )}

              {step === "details" && (
                <div className={`${panel} space-y-5`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input id="title" aria-label="Interview name" placeholder="Interview name" value={title} onChange={e => setTitle(e.target.value)} className={field} />
                    <Input id="targetRole" aria-label="Role" placeholder="Role" value={targetRole} onChange={e => setTargetRole(e.target.value)} className={field} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-2">
                      <span className={caption}>From</span>
                      <Input type="date" value={scheduledDate} onChange={e => setScheduledDate(e.target.value)} className={field} />
                    </label>
                    <label className="space-y-2">
                      <span className={caption}>To</span>
                      <Input type="date" value={deadlineDate} onChange={e => setDeadlineDate(e.target.value)} className={field} />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <span className={caption}>Minutes</span>
                    <div className="flex flex-wrap gap-2">
                      {choices([15, 20, 30, 45, 60], durationMinutes).map(n => (
                        <button key={n} type="button" aria-pressed={durationMinutes === n} onClick={() => setDurationMinutes(n)} className={pill(durationMinutes === n)}>{n}</button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <span className={caption}>Pass mark</span>
                    <div className="flex flex-wrap gap-2">
                      {choices([50, 60, 70, 75, 80], passingScore).map(n => (
                        <button key={n} type="button" aria-pressed={passingScore === n} onClick={() => setPassingScore(n)} className={pill(passingScore === n)}>{n}%</button>
                      ))}
                    </div>
                  </div>
                  {isBusinessTrack && (
                    <Input
                      aria-label="What the AI should focus on (optional)"
                      placeholder="AI focus (optional), e.g. retail examples"
                      value={instructions}
                      maxLength={800}
                      onChange={e => setInstructions(e.target.value)}
                      className={field}
                    />
                  )}
                </div>
              )}

              {!isBusinessTrack && (
                <div className={step === "questions" ? `${panel} space-y-4` : "hidden"}>
                  <input type="file" ref={fileInputRef} onChange={handleExcelUpload} accept=".xlsx, .xls, .csv" className="hidden" />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-2">
                      {([["all", "All", availableQuestions.length], ["theoretical", "Theory", totalTheoretical], ["coding", "Coding", totalCoding]] as const).map(([id, label, count]) => (
                        <button key={id} type="button" onClick={() => setQuestionTypeFilter(id)} className={pill(questionTypeFilter === id)}>
                          {label} <span className="opacity-70">{count}</span>
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={openAdd}><Plus className="mr-1 h-4 w-4" />Add</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => { closeEditor(); setIsBulkMode(open => !open); }}><FileText className="mr-1 h-4 w-4" />Paste</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}><FileSpreadsheet className="mr-1 h-4 w-4" />Excel</Button>
                      <Button type="button" variant="ghost" size="icon" onClick={handleDownloadTemplate} aria-label="Download Excel template" title="Excel template"><Download className="h-4 w-4" /></Button>
                    </div>
                  </div>

                  {isBulkMode && (
                    <div className="space-y-2 rounded-2xl bg-muted/40 p-3">
                      <Textarea value={bulkQuestionsInput} onChange={e => setBulkQuestionsInput(e.target.value)} placeholder="One question per line" className="min-h-[100px] bg-background text-sm" />
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setIsBulkMode(false)}>Cancel</Button>
                        <Button type="button" size="sm" onClick={handleParseBulkQuestions}>Import</Button>
                      </div>
                    </div>
                  )}

                  {isAddingCustomQuestion && !isBulkMode && (
                    <div className="space-y-2 rounded-2xl bg-muted/40 p-3">
                      <Input placeholder="Question" value={newQuestionText} onChange={e => setNewQuestionText(e.target.value)} className="h-10 bg-background text-sm" />
                      <Input placeholder="Expected answer (optional)" value={newQuestionExpected} onChange={e => setNewQuestionExpected(e.target.value)} className="h-10 bg-background text-sm" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-2">
                          {!isSequentialProTrack && (["theoretical", "coding"] as const).map(t => (
                            <button key={t} type="button" onClick={() => setNewQuestionType(t)} className={pill(newQuestionType === t)}>{t === "coding" ? "Coding" : "Theory"}</button>
                          ))}
                          <Select value={newQuestionDifficulty} onValueChange={(v: "Easy" | "Medium" | "Hard") => setNewQuestionDifficulty(v)}>
                            <SelectTrigger className="h-10 w-28 rounded-full bg-background text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Easy">Easy</SelectItem>
                              <SelectItem value="Medium">Medium</SelectItem>
                              <SelectItem value="Hard">Hard</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex gap-2">
                          <Button type="button" variant="ghost" size="sm" onClick={closeEditor}>Cancel</Button>
                          <Button type="button" size="sm" onClick={handleAddCustomQuestion}>{editingQuestionId ? "Update" : "Add"}</Button>
                        </div>
                      </div>
                    </div>
                  )}

                  <ul className="max-h-[42vh] divide-y divide-indigo-50 overflow-y-auto dark:divide-indigo-500/10">
                    {filteredQuestions.map((q, idx) => (
                      <li key={q.id} className="group flex items-center gap-3 py-2.5">
                        <Checkbox className={tick} checked={selectedQuestionIds.includes(q.id)} onCheckedChange={() => toggleQuestionSelection(q.id)} aria-label={q.question} />
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${isTheory(q) ? "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" : "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"}`} title={isTheory(q) ? "Theory" : "Coding"}>
                          {isTheory(q) ? <BookOpen className="h-4 w-4" /> : <Code2 className="h-4 w-4" />}
                        </span>
                        <button type="button" title={q.question} onClick={() => toggleQuestionSelection(q.id)} className={`min-w-0 flex-1 truncate text-left text-sm ${selectedQuestionIds.includes(q.id) ? "text-foreground" : "text-muted-foreground"}`}>
                          {q.question}
                        </button>
                        <span className="flex shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={idx === 0} onClick={e => handleMoveQuestion(q.id, "up", e)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={idx === filteredQuestions.length - 1} onClick={e => handleMoveQuestion(q.id, "down", e)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={e => handleStartEditQuestion(q, e)} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={e => handleDeleteQuestion(q.id, e)} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></Button>
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
                    <span className={caption}>{isSequentialProTrack ? "Asked in this order" : "Each student gets"}</span>
                    {isSequentialProTrack ? (
                      <span className="text-sm font-bold text-foreground">{selectedQuestionsCount} questions</span>
                    ) : (
                      <div className="flex flex-wrap gap-6">
                        {stepper("Theory", Number(theoreticalQuota), selectedTheoreticalCount, setTheoreticalQuota)}
                        {stepper("Coding", Number(codingQuota), selectedCodingCount, setCodingQuota)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === "students" && (
                <div className={`${panel} space-y-4`}>
                  <div className="flex flex-wrap justify-center gap-2">
                    {([["selected_emails", "Choose"], ["all", "Everyone"], ["branch", "By branch"], ["paste_emails", "Paste emails"]] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={audienceType === id}
                        onClick={() => {
                          setAudienceType(id);
                          if (id === "all") setSelectedEmails(students.map(s => s.email));
                        }}
                        className={pill(audienceType === id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {isSequentialProTrack && <p className="text-center text-sm text-muted-foreground">Optional. Anyone with the link can join.</p>}

                  {audienceType === "branch" && (
                    <div className="flex flex-wrap justify-center gap-2">
                      {["All Branches", ...branches].map(branch => (
                        <button key={branch} type="button" onClick={() => setSelectedBranch(branch)} className={pill(selectedBranch === branch)}>{branch}</button>
                      ))}
                    </div>
                  )}

                  {audienceType === "paste_emails" && (
                    <>
                      <Textarea value={customPastedEmails} onChange={e => setCustomPastedEmails(e.target.value)} placeholder="name@college.edu, one per line" className="min-h-[140px] rounded-xl bg-background text-sm" />
                      <p className="text-right text-xs font-semibold text-muted-foreground">{getPastedEmailList().length} found</p>
                    </>
                  )}

                  {(audienceType === "selected_emails" || audienceType === "all") && (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input aria-label="Search students" placeholder="Search" value={studentSearchQuery} onChange={e => setStudentSearchQuery(e.target.value)} className={`${field} pl-9`} />
                        </div>
                        <Button type="button" variant="ghost" size="sm" onClick={handleSelectAllEmails}>All</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={handleDeselectAllEmails}>None</Button>
                      </div>
                      <ul className="max-h-[38vh] space-y-1 overflow-y-auto">
                        {filteredRosterStudents.map(s => {
                          const checked = selectedEmails.includes(s.email);
                          return (
                            <li key={s.email}>
                              <label className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 ${checked ? "bg-indigo-50 dark:bg-indigo-500/10" : "hover:bg-muted/50"}`}>
                                <Checkbox className={tick} checked={checked} onCheckedChange={() => toggleEmail(s.email)} />
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-[11px] font-bold text-white">{s.fullName.slice(0, 1).toUpperCase()}</span>
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{s.fullName}</span>
                                <span className="truncate text-xs text-muted-foreground">{s.email}</span>
                              </label>
                            </li>
                          );
                        })}
                        {filteredRosterStudents.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">No students found</li>}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {step !== "type" && (
            <DialogFooter className="shrink-0 px-5 sm:px-10 pb-5 pt-3">
              <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
                <Button type="button" variant="ghost" onClick={() => goTo(stepIndex - 1)} className="h-10 rounded-full px-4 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800 dark:text-indigo-200 dark:hover:bg-indigo-500/15">
                  <ArrowLeft className="mr-2 h-4 w-4" />Back
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || (isLastStep && !isSequentialProTrack && targetEmailsCount === 0)}
                  className="h-10 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 px-7 text-sm font-semibold text-white shadow-md shadow-indigo-500/30 hover:brightness-110 disabled:opacity-50"
                >
                  {!isLastStep ? "Continue"
                    : isSubmitting ? "Saving..."
                    : existingDrive ? "Save"
                    : isSequentialProTrack ? "Create link"
                    : `Schedule · ${targetEmailsCount}`}
                </Button>
              </div>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
};
