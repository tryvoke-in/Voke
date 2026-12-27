import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Calendar, Clock, Gauge, Lightbulb, Users, Award, Briefcase, CheckCircle2, Plus, Trash2, BookOpen, FileText, FileSpreadsheet, Download, Code2, Search, Pencil, ArrowUp, ArrowDown
} from "lucide-react";
import { College, CollegeStudent, CollegeCustomQuestion, CollegeScheduledDrive, InterviewLevel, collegeService } from "@/services/collegeService";
import { extractResumeText } from "@/utils/pdfParser";
import { toast } from "sonner";
import * as XLSX from "xlsx";

import { HumanInterviewForm } from "@/components/college/HumanInterviewForm";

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

const LEVELS: { id: InterviewLevel; name: string; about: string }[] = [
  { id: "easy", name: "Easy", about: "Basics, one thing at a time" },
  { id: "medium", name: "Medium", about: "Applying skills and explaining choices" },
  { id: "hard", name: "Hard", about: "Tough situations, like a senior interviewer would ask" },
];

const EMPTY_EMAILS: string[] = [];
const MIN_JD_CHARS = 80;
const MAX_JD_CHARS = 6000;

const TRACKS = [
  {
    id: "technical", title: "Technical", tag: "Coding + theory", Icon: Code2,
    icon: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    chosen: "border-emerald-600 bg-emerald-500/10 dark:border-emerald-400", check: "text-emerald-600 dark:text-emerald-400",
  },
  {
    id: "business", title: "Business (BBA)", tag: "AI asks the questions", Icon: Lightbulb,
    icon: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
    chosen: "border-amber-500 bg-amber-500/10 dark:border-amber-400", check: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "role_hiring", title: "Role hiring", tag: "Anyone with the link", Icon: Briefcase,
    icon: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    chosen: "border-sky-600 bg-sky-500/10 dark:border-sky-400", check: "text-sky-600 dark:text-sky-400",
  },
  {
    id: "job", title: "Job description", tag: "AI asks from your JD", Icon: FileText,
    icon: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    chosen: "border-violet-500 bg-violet-500/10 dark:border-violet-400", check: "text-violet-600 dark:text-violet-400",
  },
  // No longer offered. Shown only while editing an ambassador interview made earlier.
  {
    id: "ambassador", title: "Ambassador", tag: "Anyone with the link", Icon: Users,
    icon: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    chosen: "border-violet-500 bg-violet-500/10 dark:border-violet-400", check: "text-violet-600 dark:text-violet-400",
  },
] as const;

const AVATAR_TONES = [
  "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  "bg-amber-500/20 text-amber-800 dark:text-amber-200",
  "bg-violet-500/15 text-violet-800 dark:text-violet-200",
  "bg-rose-500/15 text-rose-800 dark:text-rose-200",
];
const toneFor = (email: string) => AVATAR_TONES[[...email].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATAR_TONES.length];
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const shortDate = (iso: string) => iso ? new Date(`${iso}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "Not set";

export const ScheduleInterviewModal = ({
  isOpen,
  onClose,
  college,
  students,
  preSelectedStudentEmails = EMPTY_EMAILS,
  onDriveCreated,
  existingDrive
}: ScheduleInterviewModalProps) => {
  const [human, setHuman] = useState(false);
  useEffect(() => { if (!isOpen) setHuman(false); }, [isOpen]);
  const [driveTrack, setDriveTrack] = useState<"technical" | "business" | "role_hiring" | "job" | "ambassador">(() => {
    if (existingDrive) {
      if (existingDrive.interviewType === "business_thinking") return "business";
      if (existingDrive.interviewType === "job_description") return "job";
      if (existingDrive.interviewType === "campus_ambassador" || existingDrive.targetRole?.toLowerCase().includes("ambassador")) {
        return "ambassador";
      }
      if ((existingDrive.interviewType as string) === "role_hiring") {
        return "role_hiring";
      }
    }
    return "technical";
  });
  /** The AI writes the questions itself, so these tracks have no question bank. */
  const isJobTrack = driveTrack === "job";
  const isAiTrack = driveTrack === "business" || isJobTrack;
  const isSequentialProTrack = driveTrack === "ambassador" || driveTrack === "role_hiring";
  const [title, setTitle] = useState(`Campus Placement Mock Drive ${new Date().getFullYear()}`);
  const [targetRole, setTargetRole] = useState("Software Development Engineer (SDE-1)");
  const [interviewType, setInterviewType] = useState<"technical_ai" | "video_interview" | "dsa_coding" | "system_design" | "behavioral_hr" | "campus_ambassador" | "role_hiring" | "business_thinking" | "job_description">("technical_ai");

  const handleTrackChange = (track: "technical" | "business" | "role_hiring" | "job" | "ambassador") => {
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
    } else if (track === "job") {
      setTitle("Job Interview");
      setTargetRole("");
      setInterviewType("job_description");
      setDurationMinutes(20);
      setPassingScore(60);
      setPassingCriteriaDescription("Scored against the job description: role knowledge, problem solving, relevant experience and understanding of the job.");
      setInstructions("");
      setIsBulkMode(false);
      setIsAddingCustomQuestion(false);
    } else if (track === "ambassador") {
      setTitle(`Campus Ambassador Hiring Drive ${new Date().getFullYear()}`);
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
      setTitle(`Campus Placement Mock Drive ${new Date().getFullYear()}`);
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
  const [difficulty, setDifficulty] = useState<InterviewLevel>("medium");
  const [jobDescription, setJobDescription] = useState("");
  const [isReadingJd, setIsReadingJd] = useState(false);
  const handleJdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsReadingJd(true);
    try {
      const text = (await extractResumeText(file, "Reading the job description...")).trim();
      setJobDescription(text.slice(0, MAX_JD_CHARS));
      if (text.length > MAX_JD_CHARS) toast.info("That file is long, so only the first part was added. Please check it.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read that PDF. Please paste the text instead.");
    } finally {
      setIsReadingJd(false);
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
    setIsQuestionsExpanded(true);

    if (existingDrive) {
      const isExistingJob = existingDrive.interviewType === "job_description";
      const isExistingAmbassador = !isExistingJob && (
        existingDrive.interviewType === "campus_ambassador" ||
        existingDrive.targetRole?.toLowerCase().includes("ambassador"));
      const isExistingRoleHiring = (existingDrive.interviewType as string) === "role_hiring";
      const isExistingBusiness = existingDrive.interviewType === "business_thinking";
      const isExistingSequential = isExistingAmbassador || isExistingRoleHiring;

      setTitle(existingDrive.title);
      if (existingDrive.targetRole) setTargetRole(existingDrive.targetRole);
      if (existingDrive.interviewType) setInterviewType(existingDrive.interviewType);
      setJobDescription(existingDrive.jobDescription || "");
      setDifficulty(existingDrive.difficulty || "medium");
      setDriveTrack(isExistingBusiness ? "business" : isExistingJob ? "job" : isExistingAmbassador ? "ambassador" : isExistingRoleHiring ? "role_hiring" : "technical");
      if (existingDrive.scheduledDate) setScheduledDate(existingDrive.scheduledDate.split("T")[0]);
      if (existingDrive.deadlineDate) setDeadlineDate(existingDrive.deadlineDate.split("T")[0]);
      if (existingDrive.durationMinutes) setDurationMinutes(existingDrive.durationMinutes);
      if (existingDrive.passingScore) setPassingScore(existingDrive.passingScore);
      if (existingDrive.instructions || isExistingBusiness || isExistingJob) setInstructions(existingDrive.instructions || "");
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

    const finalQuestions = isAiTrack ? [] : effectiveAvailable.filter(q => effectiveSelectedIds.includes(q.id));
    if (isAiTrack && !(durationMinutes >= 10 && durationMinutes <= 90)) {
      toast.error("Please set an interview length between 10 and 90 minutes.");
      return;
    }
    if (finalQuestions.length === 0 && !isAiTrack) {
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
        customQuestionsOnly: !isAiTrack,
        theoreticalQuestionCount: isSequentialProTrack || isAiTrack ? finalQuestions.length : theoryEach,
        codingQuestionCount: isSequentialProTrack || isAiTrack ? 0 : codingEach,
        questionCountLimit: isSequentialProTrack || isAiTrack ? finalQuestions.length : theoryEach + codingEach,
        instructions: instructions.trim(),
        difficulty: isAiTrack ? difficulty : undefined,
        jobDescription: isJobTrack ? jobDescription.trim() : undefined,
        targetCompanies: isAiTrack ? [] : companies,
        status: "active" as const
      };

      let resultDrive;
      if (existingDrive) {
        resultDrive = await collegeService.updateCollegeDriveAsync(existingDrive.id, driveData);
        toast.success(isAiTrack ? "Interview updated and saved." : `Drive updated & saved with ${finalQuestions.length} question${finalQuestions.length === 1 ? "" : "s"}!`);
      } else {
        resultDrive = await collegeService.scheduleCollegeDriveAsync({
          ...driveData,
          candidatesCount: finalEmails.length,
          completedCount: 0,
          avgScore: 0
        });
        if (isAiTrack) {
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

  const chosenTrack = TRACKS.find(t => t.id === driveTrack)!;
  const theoryEach = Math.min(Number(theoreticalQuota), selectedTheoreticalCount);
  const codingEach = Math.min(Number(codingQuota), selectedCodingCount);
  const pickedCount = selectedTheoreticalCount + selectedCodingCount;

  /** The first thing that stops this interview from being saved, and the field to fix. */
  const findProblem = (): { message: string; field: string } | null => {
    if (!title.trim()) return { message: "Give the interview a name.", field: "schedule-title" };
    if (!targetRole.trim()) return { message: "Enter the role students are interviewing for.", field: "schedule-role" };
    if (isJobTrack && jobDescription.trim().length < MIN_JD_CHARS) return { message: jobDescription.trim() ? "Add a little more to the job description, such as the skills and duties." : "Paste the job description.", field: "schedule-jd" };
    if (scheduledDate && deadlineDate && deadlineDate < scheduledDate) return { message: "The last day must be on or after the first day.", field: "schedule-to" };
    if (isAiTrack && !(durationMinutes >= 10 && durationMinutes <= 90)) return { message: "Set an interview length between 10 and 90 minutes.", field: "schedule-minutes" };
    if (!(passingScore >= 50 && passingScore <= 100)) return { message: "Set a pass mark between 50 and 100.", field: "schedule-pass" };
    if (!isAiTrack && pickedCount === 0 && !bulkQuestionsInput.trim() && !newQuestionText.trim()) return { message: "Tick at least one question.", field: "schedule-questions" };
    if (!isSequentialProTrack && targetEmailsCount === 0) return { message: "Choose at least one student.", field: "schedule-students" };
    return null;
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = findProblem();
    if (!problem) {
      void handleSubmit(e);
      return;
    }
    toast.error(problem.message);
    if (problem.field === "schedule-questions") setIsQuestionsExpanded(true);
    const target = document.getElementById(problem.field);
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.focus({ preventScroll: true });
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

  const panel = "rounded-2xl border border-border bg-card p-5 shadow-sm";
  const heading = "text-sm font-bold text-foreground";
  const label = "mb-1.5 block text-xs font-medium text-muted-foreground";
  const field = "h-10 rounded-lg border-border bg-background text-sm text-foreground";
  const chip = (active: boolean, height = "h-9") =>
    `${height} rounded-lg border px-3 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      active ? "border-voke-600 bg-voke-600 text-white" : "border-border bg-background text-foreground hover:border-voke-600/50 hover:bg-voke-500/10"
    }`;
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
    }`;

  /** A short list of common values, plus whatever this drive already uses. */
  const choices = (common: number[], current: number) => Array.from(new Set([...common, current])).filter(Boolean).sort((a, b) => a - b);

  const stepper = (name: string, value: number, max: number, set: (n: number) => void) => (
    <div className="flex items-center gap-1.5">
      <span className="mr-1 text-xs font-semibold text-foreground">{name}</span>
      <button type="button" aria-label={`Fewer ${name} questions`} disabled={value <= 0} onClick={() => set(value - 1)} className="h-7 w-7 rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40">−</button>
      <span className="w-6 text-center text-sm font-bold tabular-nums text-foreground">{value}</span>
      <button type="button" aria-label={`More ${name} questions`} disabled={value >= max} onClick={() => set(value + 1)} className="h-7 w-7 rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40">+</button>
    </div>
  );

  const branches = Array.from(new Set(students.map(s => s.branch).filter(Boolean)));
  const targetEmails = computedTargetEmails();
  const nameByEmail = new Map(students.map(s => [s.email, s.fullName]));

  const questionSummary = isJobTrack ? "From your JD"
    : isAiTrack ? "Asked by the AI"
    : isSequentialProTrack ? `${pickedCount}, in order`
    : [theoryEach && `${theoryEach} theory`, codingEach && `${codingEach} coding`].filter(Boolean).join(" + ") || "None yet";
  const submitLabel = isSubmitting ? "Saving..."
    : existingDrive ? "Save changes"
    : isSequentialProTrack ? "Create interview link"
    : targetEmailsCount === 0 ? "Schedule interview"
    : `Schedule for ${targetEmailsCount} student${targetEmailsCount === 1 ? "" : "s"}`;

  const summaryRows = [
    { Icon: Calendar, name: "Open", value: `${shortDate(scheduledDate)} – ${shortDate(deadlineDate)}` },
    { Icon: Clock, name: "Length", value: `${durationMinutes} min` },
    { Icon: BookOpen, name: "Questions", value: questionSummary },
    ...(isAiTrack ? [{ Icon: Gauge, name: "Level", value: LEVELS.find(l => l.id === difficulty)!.name }] : []),
    { Icon: Award, name: "Pass mark", value: `${passingScore}%` },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="college-portal flex flex-col gap-0 left-0 top-0 translate-x-0 translate-y-0 w-screen max-w-none h-[100dvh] sm:rounded-none rounded-none border-0 p-0 bg-background text-foreground !animate-none [&>button]:right-5 [&>button]:top-6">
        <header className="flex h-16 shrink-0 items-center gap-3 pl-4 pr-12 sm:pl-5">
          <span className="flex shrink-0 items-center">
            <img src="/images/voke_logo.png" alt="" className="h-11 w-11 object-contain" />
            <span className="-ml-1 text-base font-bold tracking-tight">Voke</span>
          </span>
          <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
          <DialogTitle className="truncate text-sm font-semibold tracking-normal text-muted-foreground">{existingDrive ? "Edit interview" : "Schedule an interview"}</DialogTitle>
          <DialogDescription className="sr-only">{college.name}</DialogDescription>
        </header>

        {!existingDrive && (
          <div className="flex shrink-0 justify-center gap-2 px-4 pb-2" role="group" aria-label="Who takes the interview">
            <Button type="button" size="sm" variant={human ? "outline" : "default"} onClick={() => setHuman(false)}>AI interviewer</Button>
            <Button type="button" size="sm" variant={human ? "default" : "outline"} onClick={() => setHuman(true)}>Real interviewer</Button>
          </div>
        )}

        {human && !existingDrive ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-4xl"><HumanInterviewForm onCreated={onClose} /></div>
          </div>
        ) : (
        <form
          noValidate
          onSubmit={handleFormSubmit}
          // Enter in a text box must never send invitations by accident.
          onKeyDown={e => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-2 sm:px-8 lg:pt-8">
            <div className="mx-auto grid max-w-[78.5rem] items-start gap-5 lg:gap-x-[52px] xl:gap-x-[84px] lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0 space-y-4">
                <div role="group" aria-label="Interview type" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {TRACKS.filter(t => t.id !== (existingDrive && driveTrack === "ambassador" ? "job" : "ambassador")).map(({ id, title: name, tag, Icon, icon, chosen, check }) => {
                    const active = driveTrack === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => { if (!active) handleTrackChange(id); }}
                        className={`relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active ? chosen : "border-border bg-card hover:border-foreground/25"
                        }`}
                      >
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${icon}`}><Icon className="h-5 w-5" /></span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold leading-tight text-foreground">{name}</span>
                          <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground">{tag}</span>
                        </span>
                        {active && <CheckCircle2 className={`absolute -right-2 -top-2 h-5 w-5 rounded-full bg-card ${check}`} />}
                      </button>
                    );
                  })}
                </div>

                {isJobTrack && (
                  <section className={panel} aria-label="Job description">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <label htmlFor="schedule-jd" className={heading}>Job description</label>
                        <p className="mt-0.5 text-xs text-muted-foreground">The AI asks questions from this, and compares each resume with it</p>
                      </div>
                      <label className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted ${isReadingJd ? "pointer-events-none opacity-60" : ""}`}>
                        <FileText className="h-4 w-4" />{isReadingJd ? "Reading..." : "Upload PDF"}
                        <input type="file" accept="application/pdf" className="sr-only" disabled={isReadingJd} onChange={handleJdFile} />
                      </label>
                    </div>
                    <Textarea
                      id="schedule-jd" value={jobDescription} maxLength={MAX_JD_CHARS} onChange={e => setJobDescription(e.target.value)}
                      placeholder="Paste the job description: what the person will do, and the skills they need"
                      className="mt-4 min-h-[170px] rounded-lg bg-background text-sm leading-relaxed"
                    />
                    {jobDescription.length > MAX_JD_CHARS * 0.8 && (
                      <p className="mt-1.5 text-right text-xs tabular-nums text-muted-foreground">{jobDescription.length} of {MAX_JD_CHARS} characters</p>
                    )}
                  </section>
                )}

                <section className={`${panel} grid gap-4 sm:grid-cols-2`} aria-label="Details">
                  <div>
                    <label htmlFor="schedule-title" className={label}>Interview name</label>
                    <Input id="schedule-title" value={title} onChange={e => setTitle(e.target.value)} className={field} />
                  </div>
                  <div>
                    <label htmlFor="schedule-role" className={label}>Role</label>
                    <Input id="schedule-role" placeholder="e.g. Marketing Intern" value={targetRole} onChange={e => setTargetRole(e.target.value)} className={field} />
                  </div>
                  <div>
                    <label htmlFor="schedule-from" className={label}>First day</label>
                    <Input id="schedule-from" type="date" value={scheduledDate} onChange={e => setScheduledDate(e.target.value)} className={field} />
                  </div>
                  <div>
                    <label htmlFor="schedule-to" className={label}>Last day</label>
                    <Input id="schedule-to" type="date" min={scheduledDate} value={deadlineDate} onChange={e => setDeadlineDate(e.target.value)} className={field} />
                  </div>
                  <div role="group" aria-label="Length in minutes" id="schedule-minutes" tabIndex={-1} className="outline-none">
                    <span className={label}>Minutes</span>
                    <div className="flex flex-wrap gap-1.5">
                      {choices([15, 20, 30, 45, 60], durationMinutes).map(n => (
                        <button key={n} type="button" aria-pressed={durationMinutes === n} onClick={() => setDurationMinutes(n)} className={chip(durationMinutes === n)}>{n}</button>
                      ))}
                    </div>
                  </div>
                  <div role="group" aria-label="Pass mark" id="schedule-pass" tabIndex={-1} className="outline-none">
                    <span className={label}>Pass mark</span>
                    <div className="flex flex-wrap gap-1.5">
                      {choices([50, 60, 70, 75, 80], passingScore).map(n => (
                        <button key={n} type="button" aria-pressed={passingScore === n} onClick={() => setPassingScore(n)} className={chip(passingScore === n)}>{n}%</button>
                      ))}
                    </div>
                  </div>
                  {isAiTrack && (
                    <div role="group" aria-label="Question level">
                      <span className={label}>Question level</span>
                      <div className="flex flex-wrap gap-1.5">
                        {LEVELS.map(({ id, name, about }) => (
                          <button key={id} type="button" aria-pressed={difficulty === id} title={about} onClick={() => setDifficulty(id)} className={chip(difficulty === id, "h-10")}>{name}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {isAiTrack && (
                    <div>
                      <label htmlFor="schedule-focus" className={label}>What should the AI focus on? (optional)</label>
                      <Input id="schedule-focus" placeholder={isJobTrack ? "e.g. customer handling" : "e.g. retail examples"} value={instructions} maxLength={800} onChange={e => setInstructions(e.target.value)} className={field} />
                    </div>
                  )}
                </section>

                <section className={panel} id="schedule-students" tabIndex={-1} aria-label="Students">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className={heading}>
                      Students
                      {isSequentialProTrack && <span className="ml-2 text-xs font-normal text-muted-foreground">Optional, anyone with the link can join</span>}
                    </h3>
                    <div className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-1">
                      {([["selected_emails", "Pick"], ["all", "Everyone"], ["branch", "By branch"], ["paste_emails", "Paste emails"]] as const).map(([id, name]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={audienceType === id}
                          onClick={() => {
                            setAudienceType(id);
                            if (id === "all") setSelectedEmails(students.map(s => s.email));
                          }}
                          className={tab(audienceType === id)}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {audienceType === "all" && (
                    <p className="mt-4 rounded-xl bg-voke-500/10 px-4 py-3 text-sm text-foreground">
                      {students.length === 0 ? "No students on your roster yet." : `All ${students.length} students on your roster are invited.`}
                    </p>
                  )}

                  {audienceType === "branch" && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {["All Branches", ...branches].map(branch => (
                        <button key={branch} type="button" aria-pressed={selectedBranch === branch} onClick={() => setSelectedBranch(branch)} className={chip(selectedBranch === branch)}>{branch}</button>
                      ))}
                    </div>
                  )}

                  {audienceType === "paste_emails" && (
                    <div className="mt-4">
                      <Textarea aria-label="Student emails" value={customPastedEmails} onChange={e => setCustomPastedEmails(e.target.value)} placeholder="name@college.edu, one per line" className="min-h-[110px] rounded-lg bg-background text-sm" />
                      <p className="mt-1.5 text-right text-xs font-medium text-muted-foreground">{targetEmailsCount} found</p>
                    </div>
                  )}

                  {audienceType === "selected_emails" && (
                    <div className="mt-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input aria-label="Search students" placeholder="Search name, email or branch" value={studentSearchQuery} onChange={e => setStudentSearchQuery(e.target.value)} className={`${field} !pl-9`} />
                        </div>
                        <Button type="button" variant="ghost" size="sm" onClick={handleSelectAllEmails}>Select all</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={handleDeselectAllEmails}>Clear</Button>
                      </div>
                      <ul className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
                        {filteredRosterStudents.map(s => {
                          const checked = selectedEmails.includes(s.email);
                          return (
                            <li key={s.email} className="min-w-0">
                              <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${checked ? "border-voke-600/50 bg-voke-500/10" : "border-border hover:bg-muted/50"}`}>
                                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${toneFor(s.email)}`}>{initialsOf(s.fullName)}</span>
                                <span className="min-w-0 flex-1 leading-tight">
                                  <span className="block truncate text-[13px] font-semibold text-foreground">{s.fullName}</span>
                                  <span className="block truncate text-[11px] text-muted-foreground">{s.email}</span>
                                </span>
                                <Checkbox checked={checked} onCheckedChange={() => toggleEmail(s.email)} aria-label={s.fullName} />
                              </label>
                            </li>
                          );
                        })}
                        {filteredRosterStudents.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground sm:col-span-2">No students found</li>}
                      </ul>
                    </div>
                  )}
                </section>

                {!isAiTrack && (
                  <section className={panel} id="schedule-questions" tabIndex={-1} aria-label="Questions">
                    <input type="file" ref={fileInputRef} onChange={handleExcelUpload} accept=".xlsx, .xls, .csv" className="hidden" />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className={heading}>Questions</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {isSequentialProTrack ? `${pickedCount} questions, asked in this order` : `${pickedCount} in the bank, picked at random for each student`}
                        </p>
                      </div>
                      <Button type="button" variant="outline" size="sm" aria-expanded={isQuestionsExpanded} onClick={() => setIsQuestionsExpanded(open => !open)} className="rounded-lg bg-background">
                        {isQuestionsExpanded ? "Hide" : "Show"}
                      </Button>
                    </div>

                    {!isSequentialProTrack && (
                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-muted/50 px-4 py-3">
                        <span className="text-xs font-medium text-muted-foreground">Each student gets</span>
                        {stepper("Theory", theoryEach, selectedTheoreticalCount, setTheoreticalQuota)}
                        {stepper("Coding", codingEach, selectedCodingCount, setCodingQuota)}
                      </div>
                    )}

                    {isQuestionsExpanded && (
                      <div className="mt-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {isSequentialProTrack ? <span /> : (
                            <div className="flex gap-0.5 rounded-lg bg-muted p-1">
                              {([["all", "All", availableQuestions.length], ["theoretical", "Theory", totalTheoretical], ["coding", "Coding", totalCoding]] as const).map(([id, name, count]) => (
                                <button key={id} type="button" aria-pressed={questionTypeFilter === id} onClick={() => setQuestionTypeFilter(id)} className={tab(questionTypeFilter === id)}>
                                  {name} <span className="opacity-60">{count}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-1">
                            <Button type="button" variant="ghost" size="sm" onClick={openAdd}><Plus className="mr-1 h-4 w-4" />Add</Button>
                            <Button type="button" variant="ghost" size="sm" onClick={() => { closeEditor(); setIsBulkMode(open => !open); }}><FileText className="mr-1 h-4 w-4" />Paste</Button>
                            <Button type="button" variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}><FileSpreadsheet className="mr-1 h-4 w-4" />Upload Excel</Button>
                            <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={handleDownloadTemplate} aria-label="Download Excel template" title="Download Excel template"><Download className="h-4 w-4" /></Button>
                          </div>
                        </div>

                        {isBulkMode && (
                          <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                            <Textarea aria-label="Questions to import" value={bulkQuestionsInput} onChange={e => setBulkQuestionsInput(e.target.value)} placeholder="One question per line" className="min-h-[100px] bg-background text-sm" />
                            <div className="flex justify-end gap-2">
                              <Button type="button" variant="ghost" size="sm" onClick={() => setIsBulkMode(false)}>Cancel</Button>
                              <Button type="button" size="sm" onClick={handleParseBulkQuestions}>Import</Button>
                            </div>
                          </div>
                        )}

                        {isAddingCustomQuestion && !isBulkMode && (
                          <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                            <Input autoFocus aria-label="Question" placeholder="Question" value={newQuestionText} onChange={e => setNewQuestionText(e.target.value)} className={field} />
                            <Input aria-label="Expected answer (optional)" placeholder="Expected answer (optional)" value={newQuestionExpected} onChange={e => setNewQuestionExpected(e.target.value)} className={field} />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex gap-1.5">
                                {!isSequentialProTrack && (["theoretical", "coding"] as const).map(t => (
                                  <button key={t} type="button" aria-pressed={newQuestionType === t} onClick={() => setNewQuestionType(t)} className={chip(newQuestionType === t)}>{t === "coding" ? "Coding" : "Theory"}</button>
                                ))}
                                <Select value={newQuestionDifficulty} onValueChange={(v: "Easy" | "Medium" | "Hard") => setNewQuestionDifficulty(v)}>
                                  <SelectTrigger aria-label="Difficulty" className="h-9 w-28 rounded-lg bg-background text-[13px]"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Easy">Easy</SelectItem>
                                    <SelectItem value="Medium">Medium</SelectItem>
                                    <SelectItem value="Hard">Hard</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex gap-2">
                                <Button type="button" variant="ghost" size="sm" onClick={closeEditor}>Cancel</Button>
                                <Button type="button" size="sm" onClick={handleAddCustomQuestion}>{editingQuestionId ? "Update" : "Add question"}</Button>
                              </div>
                            </div>
                          </div>
                        )}

                        <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border bg-background px-3">
                          {filteredQuestions.map((q, idx) => (
                            <li key={q.id} className="group flex items-center gap-3 py-2">
                              <Checkbox checked={selectedQuestionIds.includes(q.id)} onCheckedChange={() => toggleQuestionSelection(q.id)} aria-label={q.question} />
                              {!isSequentialProTrack && (
                                <span className={`w-16 shrink-0 rounded-md text-center px-2 py-0.5 text-[11px] font-semibold ${isTheory(q) ? "bg-sky-500/15 text-sky-800 dark:text-sky-200" : "bg-violet-500/15 text-violet-800 dark:text-violet-200"}`}>{isTheory(q) ? "Theory" : "Coding"}</span>
                              )}
                              <button type="button" title={q.question} onClick={() => toggleQuestionSelection(q.id)} className={`min-w-0 flex-1 truncate text-left text-[13px] ${selectedQuestionIds.includes(q.id) ? "text-foreground" : "text-muted-foreground"}`}>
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
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* A little shorter than the visible area, so the summary sits just above the middle. */}
              <div className="hidden lg:sticky lg:top-0 lg:flex lg:min-h-[calc(100dvh-11rem)]">
                <aside aria-label="Summary" className="my-auto w-full overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                  <div className="relative isolate overflow-hidden bg-primary p-6 text-primary-foreground">
                    <chosenTrack.Icon aria-hidden="true" strokeWidth={1.5} className={`pointer-events-none absolute -z-10 rotate-12 opacity-[0.14] ${driveTrack === "technical" ? "-right-1.5 -top-1.5 h-[4.5rem] w-[4.5rem]" : "-right-4 -top-4 h-24 w-24"}`} />
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                      <chosenTrack.Icon className="h-3.5 w-3.5" />{chosenTrack.title}
                    </span>
                    <p className="mt-3 break-words text-xl font-bold leading-snug">{title.trim() || "Untitled interview"}</p>
                    <p className="mt-1 break-words text-sm opacity-80">{targetRole.trim() || "No role yet"}</p>
                  </div>
                  <dl className="divide-y divide-border/60 px-6">
                    {summaryRows.map(({ Icon, name, value }) => (
                      <div key={name} className="flex items-center gap-2.5 py-3.5 text-sm">
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <dt className="text-muted-foreground">{name}</dt>
                        <dd className="ml-auto text-right font-semibold text-foreground">{value}</dd>
                      </div>
                    ))}
                    <div className="flex items-center gap-2.5 py-3.5 text-sm">
                      <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <dt className="text-muted-foreground">Students</dt>
                      <dd className="ml-auto flex items-center font-semibold text-foreground">
                        {targetEmails.slice(0, 4).map(email => (
                          <span key={email} title={nameByEmail.get(email) || email} className="-ml-1.5 rounded-full bg-card p-0.5">
                            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ${toneFor(email)}`}>{initialsOf(nameByEmail.get(email) || email)}</span>
                          </span>
                        ))}
                        <span className="ml-2 tabular-nums">{targetEmailsCount}</span>
                      </dd>
                    </div>
                  </dl>
                  <div className="p-6 pt-3">
                    <Button type="submit" disabled={isSubmitting} className="h-12 w-full rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground hover:bg-primary/90">{submitLabel}</Button>
                  </div>
                </aside>
              </div>
            </div>
          </div>

          <div className="shrink-0 border-t border-border bg-card p-4 lg:hidden">
            <Button type="submit" disabled={isSubmitting} className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90">{submitLabel}</Button>
          </div>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
