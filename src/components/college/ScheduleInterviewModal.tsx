import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  Calendar, Clock, Lightbulb, Sparkles, Users, Award, Briefcase, Bot, Video, Code, Layers, 
  CheckCircle2, Plus, Trash2, BookOpen, ShieldCheck, FileText, UploadCloud, Check, HelpCircle, 
  ChevronDown, ChevronUp, FileSpreadsheet, Download, Code2, Filter, Mail, RefreshCw, Search, Pencil, ArrowUp, ArrowDown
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
        theoreticalQuestionCount: isSequentialProTrack || isBusinessTrack ? finalQuestions.length : Number(theoreticalQuota),
        codingQuestionCount: isSequentialProTrack || isBusinessTrack ? 0 : Number(codingQuota),
        questionCountLimit: isSequentialProTrack || isBusinessTrack ? finalQuestions.length : Number(theoreticalQuota) + Number(codingQuota),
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
            description: `Direct Link generated with ${finalQuestions.length} bank questions. Each student gets ${theoreticalQuota} Theoretical + ${codingQuota} Coding questions in fixed sequence.`,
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

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="college-portal max-w-4xl w-[95vw] max-h-[92vh] overflow-y-auto bg-card border-border text-foreground shadow-2xl p-0 rounded-2xl">
        <div className="min-w-0 p-6 border-b border-border">
          <div className="flex items-center gap-2 mb-1.5">
            <Badge className="bg-muted text-voke-700 dark:text-voke-300 border-border text-xs px-2.5 py-0.5 font-semibold">
              <Sparkles className="w-3 h-3 mr-1" />
              {college.shortName || "College"} Placement Assessment Builder
            </Badge>
          </div>
          <DialogTitle className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
            {existingDrive ? "Update Institutional Placement Drive" : "Schedule Institutional Placement Drive"}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs mt-1">
            {isBusinessTrack ? "Set the interview length, choose students and schedule the interview for " : "Configure passing criteria, upload questions from Excel (.xlsx / .csv), and dispatch to candidates for "}<strong className="text-foreground">{college.name}</strong>.
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="min-w-0 p-6 space-y-6">
          {/* Section 0: Drive Track Selection */}
          <div className="space-y-3 bg-muted/40 dark:bg-muted/20 p-4 rounded-xl border border-border/70">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Interview Track & Engine
              </Label>
              <Badge variant="outline" className={`text-[10px] ${
                driveTrack === 'ambassador'
                  ? 'border-purple-500/40 text-purple-700 dark:text-purple-300 bg-purple-500/10'
                  : driveTrack === 'role_hiring'
                    ? 'border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10'
                    : 'border-voke-500/40 text-voke-700 dark:text-voke-300 bg-voke-500/10'
              }`}>
                {isBusinessTrack ? "Conversational Voice • AI writes the questions" : isSequentialProTrack ? "College Conversational Voice Studio (Open Link • No DSA Coding)" : "College Conversational + Coding Studio"}
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleTrackChange("technical")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  driveTrack === "technical"
                    ? "border-voke-500 bg-voke-500/10 dark:bg-voke-500/20 text-foreground"
                    : "border-border bg-card/50 hover:bg-card text-muted-foreground"
                }`}
              >
                <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-voke-600 dark:text-voke-400" />
                  Technical Placement Drive
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  SDE-1, CSE, Coding & Theoretical questions with adaptive AI voice & proctoring.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTrackChange("business")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isBusinessTrack
                    ? "border-voke-500 bg-voke-500/10 dark:bg-voke-500/20 text-foreground"
                    : "border-border bg-card/50 hover:bg-card text-muted-foreground"
                }`}
              >
                <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-voke-600 dark:text-voke-400" />
                  Business Thinking (BBA)
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Guesstimates, business cases and behavioural questions. No correct answers; the AI scores how students think.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTrackChange("role_hiring")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  driveTrack === "role_hiring"
                    ? "border-amber-500 bg-amber-500/10 dark:bg-amber-500/20 text-foreground"
                    : "border-border bg-card/50 hover:bg-card text-muted-foreground"
                }`}
              >
                <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Open Role Hiring (Link-Based)
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Open link hiring for any role or campaign (Unstop / Internships / Jobs) in the College Voice Studio.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTrackChange("ambassador")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  driveTrack === "ambassador"
                    ? "border-purple-500 bg-purple-500/10 dark:bg-purple-500/20 text-foreground"
                    : "border-border bg-card/50 hover:bg-card text-muted-foreground"
                }`}
              >
                <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  Campus Ambassador Drive
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Conversational College Voice AI without coding. Evaluates leadership, outreach & persuasion.
                </div>
              </button>
            </div>
          </div>

          {/* Section 1: Drive Title & Target Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-muted/40 dark:bg-muted/20 p-4 rounded-xl border border-border/70">
            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Drive / Assessment Title
              </Label>
              <Input
                id="title"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Campus Placement Mock Drive 2025"
                className="bg-card border-border text-foreground placeholder:text-muted-foreground focus:border-voke-500 text-sm h-10"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="targetRole" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Target Role / Designation
              </Label>
              <Input
                id="targetRole"
                value={targetRole}
                onChange={e => setTargetRole(e.target.value)}
                placeholder={driveTrack === "role_hiring" ? "e.g. UI/UX Intern, React Developer, Content Lead, Marketing Intern" : "e.g. Software Development Engineer (SDE-1) or Campus Ambassador"}
                className="bg-card border-border text-foreground placeholder:text-muted-foreground focus:border-voke-500 text-sm h-10"
                required
              />
            </div>
          </div>

          {isBusinessTrack && (
            <div className="p-4 rounded-xl bg-card border border-border space-y-3 shadow-sm">
              <div>
                <h4 className="text-sm font-bold text-foreground">Questions are created by the AI</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Each student gets different open-ended questions, with follow-ups based on what they say. Students get a small hint when stuck, and feedback at the end.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="businessFocus" className="text-xs font-semibold text-foreground">
                  Anything the AI should focus on? (optional)
                </Label>
                <Textarea
                  id="businessFocus"
                  value={instructions}
                  onChange={e => setInstructions(e.target.value)}
                  maxLength={800}
                  placeholder="e.g. Second-year students who have just finished marketing. Use retail and food examples."
                  className="bg-background border-border text-foreground text-xs min-h-[70px]"
                />
              </div>
            </div>
          )}

          {/* Section 2: Question Selection & Excel Upload Box */}
          {!isBusinessTrack && (
          <div className="p-4 rounded-xl bg-card border border-border space-y-3.5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center text-voke-600 dark:text-voke-300">
                  <BookOpen className="w-4 h-4" />
                </div>
                <button 
                  type="button"
                  onClick={() => setIsQuestionsExpanded(!isQuestionsExpanded)}
                  className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Question Bank & Excel Upload
                  </h4>
                  <Badge className="bg-muted text-voke-700 dark:text-voke-300 border-border text-[10px] tabular-nums font-medium">
                    {selectedQuestionsCount} Selected ({selectedTheoreticalCount} Theory, {selectedCodingCount} Coding)
                  </Badge>
                  {isQuestionsExpanded ? (
                    <ChevronUp className="w-4 h-4 text-muted-foreground ml-1" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground ml-1" />
                  )}
                </button>
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Hidden Excel File Input */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleExcelUpload}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />

                {/* Upload Excel Button */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs h-7 px-2.5 border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/30 font-medium shadow-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600 dark:text-emerald-400" />
                  Upload Excel
                </Button>

                {/* Download Template Button */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadTemplate}
                  title="Download sample Excel template with Theoretical and Coding columns"
                  className="text-xs h-7 px-2 border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  <Download className="w-3.5 h-3.5 mr-1 text-muted-foreground" />
                  Template
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setIsBulkMode(!isBulkMode);
                    setIsAddingCustomQuestion(false);
                  }}
                  className={`text-xs h-7 px-2.5 border-border bg-card text-foreground hover:bg-muted ${isBulkMode ? "border-voke-500 bg-muted text-voke-600 dark:text-voke-300" : ""}`}
                >
                  <UploadCloud className="w-3 h-3 mr-1 text-voke-600 dark:text-voke-400" />
                  Bulk Text
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (isAddingCustomQuestion && editingQuestionId) {
                      setEditingQuestionId(null);
                      setNewQuestionText("");
                      setNewQuestionExpected("");
                    } else {
                      setEditingQuestionId(null);
                      setNewQuestionText("");
                      setNewQuestionExpected("");
                      setIsAddingCustomQuestion(!isAddingCustomQuestion);
                    }
                    setIsBulkMode(false);
                  }}
                  className={`text-xs h-7 px-2.5 border-border bg-card text-foreground hover:bg-muted ${isAddingCustomQuestion ? "border-voke-500 bg-muted text-voke-600 dark:text-voke-300" : ""}`}
                >
                  <Plus className="w-3 h-3 mr-1 text-voke-600 dark:text-voke-400" />
                  Add Question
                </Button>
              </div>
            </div>

            {isQuestionsExpanded && (
              <div className="space-y-3.5 animate-in fade-in slide-in-from-top-1 duration-200">
                {/* Filter Tabs & Select All Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-muted/30 p-2 rounded-lg border border-border/50 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground text-[11px] font-medium mr-1 flex items-center">
                      <Filter className="w-3 h-3 mr-1" /> Type:
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuestionTypeFilter("all")}
                      className={`px-2.5 py-1 rounded-md transition-colors text-xs font-medium ${
                        questionTypeFilter === "all"
                          ? "bg-foreground text-background font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      All ({availableQuestions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionTypeFilter("theoretical")}
                      className={`px-2.5 py-1 rounded-md transition-colors text-xs font-medium flex items-center gap-1 ${
                        questionTypeFilter === "theoretical"
                          ? "bg-emerald-600 text-white font-semibold"
                          : "text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                      }`}
                    >
                      <BookOpen className="w-3 h-3" />
                      Theoretical ({totalTheoretical})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionTypeFilter("coding")}
                      className={`px-2.5 py-1 rounded-md transition-colors text-xs font-medium flex items-center gap-1 ${
                        questionTypeFilter === "coding"
                          ? "bg-indigo-600 text-white font-semibold"
                          : "text-muted-foreground hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      Coding ({totalCoding})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSelectAllQuestions}
                    className="text-xs text-voke-600 dark:text-voke-400 hover:underline font-medium px-1 text-right"
                  >
                    {filteredQuestions.every(q => selectedQuestionIds.includes(q.id)) ? "Deselect Filtered" : "Select All Filtered"}
                  </button>
                </div>

                {/* Bulk Paste Form */}
                {isBulkMode && (
                  <div className="p-3.5 bg-muted/40 dark:bg-muted/20 rounded-xl border border-border space-y-2.5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-foreground">
                        Paste Questions (One per line or JSON array)
                      </Label>
                      <span className="text-[11px] text-muted-foreground">Automatic Coding vs Theory detection</span>
                    </div>
                    <Textarea
                      value={bulkQuestionsInput}
                      onChange={e => setBulkQuestionsInput(e.target.value)}
                      placeholder={`1. Explain the difference between process and thread in OS.\n2. Write a function to check if a binary tree is symmetric.\n3. How would you design a distributed database with master-replica architecture?`}
                      className="bg-card border-border text-foreground text-xs min-h-[110px] tabular-nums focus:border-voke-500"
                    />
                    <div className="flex justify-end gap-2 pt-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsBulkMode(false)}
                        className="text-xs h-7 text-muted-foreground"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleParseBulkQuestions}
                        className="bg-primary hover:bg-primary/90 text-white text-xs h-7 px-3 shadow-xs"
                      >
                        <Check className="w-3 h-3 mr-1" /> Import Questions
                      </Button>
                    </div>
                  </div>
                )}

                {/* Inline Add Single Question Form with Coding / Theoretical Selector */}
                {isAddingCustomQuestion && !isBulkMode && (
                  <div className="p-4 bg-muted/40 dark:bg-muted/20 rounded-xl border border-voke-500/40 space-y-3 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        {editingQuestionId ? (
                          <Pencil className="w-3.5 h-3.5 text-voke-500" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-voke-500" />
                        )}
                        {editingQuestionId ? "Edit Question" : "Add Custom Question"}
                      </Label>
                      <span className="text-[11px] text-muted-foreground">
                        {editingQuestionId ? "Modify prompt, difficulty & rubric" : "Select question type & rubric"}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <Input
                        placeholder="Type question prompt (e.g. Write an algorithm to solve 2-Sum / Explain CAP theorem)..."
                        value={newQuestionText}
                        onChange={e => setNewQuestionText(e.target.value)}
                        className="bg-card border-border text-foreground text-xs h-9 focus:border-voke-500"
                      />
                      <Input
                        placeholder="Optional: Expected Key Points / Answer Rubric for AI Evaluation..."
                        value={newQuestionExpected}
                        onChange={e => setNewQuestionExpected(e.target.value)}
                        className="bg-card border-border text-foreground text-xs h-8 focus:border-voke-500 placeholder:text-muted-foreground/60"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        {/* Type Selector */}
                        <div className="flex items-center gap-1 bg-card p-0.5 rounded-lg border border-border">
                          <button
                            type="button"
                            onClick={() => setNewQuestionType("theoretical")}
                            className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1 transition-all ${
                              newQuestionType === "theoretical"
                                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/40"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <BookOpen className="w-3 h-3" />
                            {isSequentialProTrack ? "Role / Conversational" : "Theoretical"}
                          </button>
                          {!isSequentialProTrack && (
                            <button
                              type="button"
                              onClick={() => setNewQuestionType("coding")}
                              className={`px-2.5 py-1 rounded-md text-xs flex items-center gap-1 transition-all ${
                                newQuestionType === "coding"
                                  ? "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-500/40"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <Code2 className="w-3 h-3" />
                              Coding
                            </button>
                          )}
                        </div>

                        {/* Difficulty Selector */}
                        <Select value={newQuestionDifficulty} onValueChange={(v: any) => setNewQuestionDifficulty(v)}>
                          <SelectTrigger className="bg-card border-border text-foreground h-8 text-xs w-28">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-popover border-border text-foreground text-xs">
                            <SelectItem value="Easy">Easy</SelectItem>
                            <SelectItem value="Medium">Medium</SelectItem>
                            <SelectItem value="Hard">Hard</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setIsAddingCustomQuestion(false);
                            setEditingQuestionId(null);
                            setNewQuestionText("");
                            setNewQuestionExpected("");
                          }}
                          className="text-xs h-8 text-muted-foreground"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleAddCustomQuestion}
                          className="bg-primary hover:bg-primary/90 text-white text-xs h-8 px-4 shrink-0 shadow-xs font-semibold"
                        >
                          {editingQuestionId ? "Update Question" : "Save & Select Question"}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Questions Checklist */}
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {filteredQuestions.length === 0 ? (
                    <div className="p-6 text-center text-muted-foreground text-xs border border-dashed border-border rounded-xl">
                      No questions found matching the selected filter. Click "Upload Excel" or "+ Add Question" to create questions.
                    </div>
                  ) : (
                    filteredQuestions.map((q, idx) => {
                      const isSelected = selectedQuestionIds.includes(q.id);
                      const isCoding = q.type === "coding";
                      const activeSequenceNumber = isSelected
                        ? availableQuestions.filter(aq => selectedQuestionIds.includes(aq.id)).findIndex(aq => aq.id === q.id) + 1
                        : null;

                      return (
                        <div
                          key={q.id || idx}
                          onClick={() => toggleQuestionSelection(q.id)}
                          className={`p-3 rounded-xl border text-xs flex items-start gap-3 cursor-pointer transition-all ${
                            isSelected
                              ? "bg-card border-voke-500/50 shadow-xs ring-1 ring-voke-500/20"
                              : "bg-muted/20 border-border/70 hover:bg-muted/40 text-muted-foreground"
                          }`}
                        >
                          <div onClick={e => e.stopPropagation()} className="mt-0.5 shrink-0 flex items-center gap-1.5">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleQuestionSelection(q.id)}
                              className="data-[state=checked]:bg-voke-600 data-[state=checked]:border-voke-600"
                            />
                            {activeSequenceNumber !== null && (
                              <span className="text-[10px] tabular-nums font-bold px-1.5 py-0.5 rounded bg-voke-500/15 text-voke-600 dark:text-voke-400 border border-voke-500/30">
                                #{activeSequenceNumber}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Type Badge */}
                              <Badge className={`text-[9px] px-1.5 py-0 font-semibold uppercase flex items-center gap-1 ${
                                isCoding
                                  ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30"
                                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                              }`}>
                                {isCoding ? <Code2 className="w-2.5 h-2.5 mr-0.5" /> : <BookOpen className="w-2.5 h-2.5 mr-0.5" />}
                                {isCoding ? "Coding" : (isSequentialProTrack ? "Conversational" : "Theoretical")}
                              </Badge>

                              {/* Difficulty Badge */}
                              <Badge className={`text-[9px] px-1.5 py-0 font-semibold uppercase ${
                                q.difficulty === "Hard"
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                  : q.difficulty === "Easy"
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                              }`}>
                                {q.difficulty || "Medium"}
                              </Badge>

                              <span className={`font-medium leading-relaxed ${isSelected ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
                                {q.question}
                              </span>
                            </div>

                            {q.expectedAnswerOrKeyPoints && (
                              <p className="text-[10px] text-muted-foreground/80 truncate pl-0.5">
                                <span className="font-semibold text-muted-foreground">Rubric:</span> {q.expectedAnswerOrKeyPoints}
                              </p>
                            )}
                          </div>

                          {/* Reorder / Edit / Remove Question Controls */}
                          <div className="flex items-center gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={idx === 0}
                              onClick={(e) => handleMoveQuestion(q.id, "up", e)}
                              className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30"
                              title="Move Up in Sequence"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={idx === filteredQuestions.length - 1}
                              onClick={(e) => handleMoveQuestion(q.id, "down", e)}
                              className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30"
                              title="Move Down in Sequence"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={(e) => handleStartEditQuestion(q, e)}
                              className="h-7 w-7 text-muted-foreground hover:text-voke-500 hover:bg-voke-500/10"
                              title="Edit Question"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={(e) => handleDeleteQuestion(q.id, e)}
                              className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                              title="Delete Question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Section 2.5: Question Delivery Mode (Sequential for Open Link / Ambassador, Randomized Quota for Technical) */}
          {isBusinessTrack ? null : isSequentialProTrack ? (
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-voke-500/5 to-transparent border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start sm:items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">
                    Fixed Sequential Order (No Randomization)
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Every candidate is asked all {selectedQuestionsCount} selected question{selectedQuestionsCount !== 1 ? "s" : ""} strictly in your exact #1 → #2 → #3 sequence above. Use Up/Down in the Question Bank to reorder.
                  </p>
                </div>
              </div>

              <Badge className="bg-emerald-600 text-white text-xs px-2.5 py-1 tabular-nums font-semibold self-start sm:self-auto shrink-0">
                {selectedQuestionsCount} Sequential Question{selectedQuestionsCount !== 1 ? "s" : ""}
              </Badge>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-gradient-to-r from-voke-500/5 via-indigo-500/5 to-transparent border border-border space-y-3.5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-voke-500/15 flex items-center justify-center text-voke-600 dark:text-voke-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                      Randomized Question Quota per Student (Anti-Cheating)
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Each student gets a randomized subset drawn from your master {selectedQuestionsCount}-question bank.
                    </p>
                  </div>
                </div>

                <Badge className="bg-voke-600 text-white text-xs px-2.5 py-1 tabular-nums font-semibold self-start sm:self-auto">
                  {Number(theoreticalQuota) + Number(codingQuota)} Questions / Candidate
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5 bg-card p-3.5 rounded-xl border border-emerald-500/30">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-foreground font-semibold flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Theoretical Questions per Student
                    </Label>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 tabular-nums font-medium">
                      ({selectedTheoreticalCount} available in pool)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      max={selectedTheoreticalCount || 200}
                      value={theoreticalQuota}
                      onChange={e => setTheoreticalQuota(Math.max(0, Number(e.target.value)))}
                      className="bg-background border-border text-foreground font-bold h-9 text-xs"
                      required
                    />
                    <span className="text-xs text-muted-foreground shrink-0 font-medium">questions</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    AI randomly draws {theoreticalQuota} theoretical questions for each candidate to test conceptual depth.
                  </p>
                </div>

                <div className="space-y-1.5 bg-card p-3.5 rounded-xl border border-indigo-500/30">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-foreground font-semibold flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Coding Questions per Student
                    </Label>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 tabular-nums font-medium">
                      ({selectedCodingCount} available in pool)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      max={selectedCodingCount || 100}
                      value={codingQuota}
                      onChange={e => setCodingQuota(Math.max(0, Number(e.target.value)))}
                      className="bg-background border-border text-foreground font-bold h-9 text-xs"
                      required
                    />
                    <span className="text-xs text-muted-foreground shrink-0 font-medium">questions</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    AI randomly draws {codingQuota} live coding challenge{codingQuota !== 1 ? "s" : ""} opening the code editor.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Passing Criteria & Benchmark */}
          <div className="p-4 rounded-xl bg-card border border-border space-y-3 shadow-xs">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                  Passing Criteria & Selection Threshold
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Students achieving this benchmark will be automatically marked as <strong>SELECTED</strong>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="space-y-1">
                <Label className="text-xs text-foreground font-semibold">Minimum Passing Score (%)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="50"
                    max="100"
                    value={passingScore}
                    onChange={e => setPassingScore(Number(e.target.value))}
                    className="bg-card border-border text-foreground font-bold h-9 text-xs"
                    required
                  />
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">%</span>
                </div>
              </div>

              <div className="md:col-span-2 space-y-1">
                <Label className="text-xs text-foreground/80 font-medium">Passing Criteria Description</Label>
                <Input
                  value={passingCriteriaDescription}
                  onChange={e => setPassingCriteriaDescription(e.target.value)}
                  placeholder="e.g. Candidate must score >= 75% across custom questions to qualify."
                  className="bg-card border-border text-foreground text-xs h-9"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Target Candidates & Scheduling Dates */}
          <div className="space-y-4 bg-muted/40 dark:bg-muted/20 p-4 rounded-xl border border-border/60">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                <span>Target Candidates</span>
                <span className="text-voke-600 dark:text-voke-400 font-normal lowercase">({targetEmailsCount} candidate{targetEmailsCount !== 1 ? "s" : ""} targeted)</span>
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "selected_emails", label: "Select Students", desc: "Pick individual students" },
                  { id: "all", label: "All Students", desc: `All ${students.length} registered` },
                  { id: "branch", label: "By Branch", desc: "Filtered department" },
                  { id: "paste_emails", label: "Google Form", desc: "Paste emails/CSV" }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (opt.id === "all") {
                        setAudienceType("all");
                        setSelectedEmails(students.map(s => s.email));
                      } else if (opt.id === "selected_emails") {
                        setAudienceType("selected_emails");
                      } else {
                        setAudienceType(opt.id as any);
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      audienceType === opt.id
                        ? "bg-voke-500/15 border-voke-500 text-foreground shadow-xs ring-1 ring-voke-500/20"
                        : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    <div className="font-semibold text-xs text-foreground flex items-center justify-between">
                      <span>{opt.label}</span>
                      {opt.id === "selected_emails" && selectedEmails.length > 0 && audienceType === "selected_emails" && (
                        <span className="text-[10px] bg-voke-600 text-white rounded-full px-1.5 py-0.2 tabular-nums">
                          {selectedEmails.length}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {/* By Branch Filter Option */}
              {audienceType === "branch" && (
                <div className="mt-3 p-3.5 rounded-xl border border-border bg-card space-y-2 shadow-xs animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-voke-500" />
                      Filter Candidates by Department / Branch
                    </Label>
                    <Badge className="bg-voke-500/10 text-voke-600 dark:text-voke-400 border-voke-500/20 text-[10px] tabular-nums">
                      {targetEmailsCount} candidate{targetEmailsCount !== 1 ? "s" : ""} targeted
                    </Badge>
                  </div>
                  <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                    <SelectTrigger className="bg-background border-border text-foreground text-xs h-9">
                      <SelectValue placeholder="Select Department / Branch" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover border-border text-foreground text-xs">
                      <SelectItem value="All Branches">All Branches ({students.length} students)</SelectItem>
                      {Array.from(new Set(students.map(s => s.branch).filter(Boolean))).map(branch => (
                        <SelectItem key={branch} value={branch}>
                          {branch} ({students.filter(s => s.branch === branch).length} students)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Paste Google Form Emails Option */}
              {audienceType === "paste_emails" && (
                <div className="mt-3 p-3.5 rounded-xl border border-border bg-card space-y-2 shadow-xs animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-voke-500" />
                      Paste Candidate Emails (Google Form responses / Excel column)
                    </Label>
                    <Badge className="bg-voke-500/10 text-voke-600 dark:text-voke-400 border-voke-500/20 text-[10px] tabular-nums">
                      {getPastedEmailList().length} valid emails detected
                    </Badge>
                  </div>
                  <Textarea
                    value={customPastedEmails}
                    onChange={e => setCustomPastedEmails(e.target.value)}
                    placeholder="Paste emails separated by commas, spaces, or one per line:&#10;john.doe@college.edu&#10;sarah.smith@college.edu&#10;alex.kumar@gmail.com"
                    className="bg-background border-border text-foreground text-xs min-h-[90px] tabular-nums focus:border-voke-500"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Students don't need an existing Voke account yet. When they sign up or log in using this email, their scheduled interview will automatically appear on their dashboard.
                  </p>
                </div>
              )}

              {/* Student Checklist from College Roster (Shown for Select Students and All Students) */}
              {(audienceType === "selected_emails" || audienceType === "all") && (
                <div className="mt-3 p-3 rounded-xl border border-border bg-card space-y-2.5 shadow-xs animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">
                        {audienceType === "all" ? "All Registered Candidates" : "Select Individual Candidates"}
                      </span>
                      <Badge variant="outline" className="text-[11px] tabular-nums border-voke-500/30 bg-voke-500/10 text-voke-600 dark:text-voke-400">
                        {selectedEmails.length} of {students.length} selected
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleSelectAllEmails}
                        className="h-7 px-2.5 text-[11px] font-medium border-border hover:bg-muted cursor-pointer"
                      >
                        Select All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleDeselectAllEmails}
                        className="h-7 px-2.5 text-[11px] font-medium border-border hover:bg-muted cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        Deselect All
                      </Button>
                    </div>
                  </div>

                  {/* Quick Search Filter */}
                  {students.length > 0 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder="Search students by name, email, branch..."
                        value={studentSearchQuery}
                        onChange={e => setStudentSearchQuery(e.target.value)}
                        className="pl-8 pr-7 h-8 text-xs bg-background border-border text-foreground focus:border-voke-500"
                      />
                      {studentSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setStudentSearchQuery("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground hover:text-foreground font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  )}

                  {/* Interactive Checklist */}
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1 divide-y divide-border/20">
                    {students.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted-foreground space-y-1">
                        <Users className="w-6 h-6 mx-auto text-muted-foreground/60 mb-1" />
                        <p className="font-medium text-foreground">No students registered in college roster yet.</p>
                        <p className="text-[11px]">Enroll students in the Roster tab or switch to "Google Form" to paste candidate emails.</p>
                      </div>
                    ) : filteredRosterStudents.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted-foreground">
                        <p>No students match "{studentSearchQuery}".</p>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={() => setStudentSearchQuery("")}
                          className="text-xs text-voke-600 dark:text-voke-400 p-0 h-auto mt-1"
                        >
                          Clear filter
                        </Button>
                      </div>
                    ) : (
                      filteredRosterStudents.map(s => {
                        const isChecked = selectedEmails.includes(s.email);
                        const initials = (s.fullName || "Student")
                          .split(" ")
                          .map(n => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase();

                        return (
                          <div
                            key={s.id || s.email}
                            onClick={() => toggleEmail(s.email)}
                            className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer text-xs transition-all border ${
                              isChecked
                                ? "bg-voke-500/10 border-voke-500/30 text-foreground shadow-2xs"
                                : "bg-background/60 hover:bg-muted/70 border-transparent text-muted-foreground"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                              <Checkbox
                                checked={isChecked}
                                onCheckedChange={() => toggleEmail(s.email)}
                                className="data-[state=checked]:bg-voke-600 data-[state=checked]:border-voke-600"
                              />
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                isChecked
                                  ? "bg-voke-600 text-white"
                                  : "bg-muted text-muted-foreground border border-border"
                              }`}>
                                {initials}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-foreground text-xs truncate">
                                    {s.fullName}
                                  </span>
                                  {s.branch && (
                                    <Badge variant="outline" className="text-[9px] py-0 px-1 border-border/80 text-muted-foreground">
                                      {s.branch}
                                    </Badge>
                                  )}
                                  {s.batch && (
                                    <Badge variant="outline" className="text-[9px] py-0 px-1 border-border/80 text-muted-foreground">
                                      {s.batch}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-muted-foreground text-[11px] truncate tabular-nums mt-0.5">
                                  {s.email}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-medium shrink-0 ${
                                  s.averageScore >= 75
                                    ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                                    : s.averageScore > 0
                                    ? "border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10"
                                    : "border-border text-muted-foreground bg-background/50"
                                }`}
                              >
                                {s.averageScore > 0 ? `${s.averageScore}% Avg` : "New Candidate"}
                              </Badge>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {selectedEmails.length === 0 && students.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>No candidates selected. Check at least one student above to dispatch this assessment.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dates & Duration */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-foreground/80 font-medium">Start Date</Label>
                <Input
                  type="date"
                  value={scheduledDate}
                  onChange={e => setScheduledDate(e.target.value)}
                  className="bg-card border-border text-foreground h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-foreground/80 font-medium">Deadline</Label>
                <Input
                  type="date"
                  value={deadlineDate}
                  onChange={e => setDeadlineDate(e.target.value)}
                  className="bg-card border-border text-foreground h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-foreground/80 font-medium">{isBusinessTrack ? "Length (minutes)" : "Duration"}</Label>
                {isBusinessTrack ? (
                  <Input
                    type="number"
                    min={10}
                    max={90}
                    value={durationMinutes || ""}
                    onChange={e => setDurationMinutes(Number(e.target.value))}
                    aria-label="Interview length in minutes"
                    className="bg-card border-border text-foreground h-9 text-xs"
                    required
                  />
                ) : (
                <Select value={String(durationMinutes)} onValueChange={v => setDurationMinutes(Number(v))}>
                  <SelectTrigger className="bg-card border-border text-foreground h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border text-foreground text-xs">
                    <SelectItem value="15">15 minutes</SelectItem>
                    <SelectItem value="20">20 minutes</SelectItem>
                    <SelectItem value="30">30 minutes</SelectItem>
                    <SelectItem value="45">45 minutes</SelectItem>
                    <SelectItem value="60">60 minutes</SelectItem>
                    <SelectItem value="90">90 minutes</SelectItem>
                  </SelectContent>
                </Select>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-border flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="border-border text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                (!isSequentialProTrack && targetEmailsCount === 0) ||
                (!isBusinessTrack && selectedQuestionsCount === 0 &&
                  !(isBulkMode && bulkQuestionsInput.trim().length > 5) &&
                  !(isAddingCustomQuestion && newQuestionText.trim().length > 0))
              }
              className="bg-primary hover:bg-primary/90 text-white font-semibold px-6 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                existingDrive ? "Updating Drive..." : "Scheduling Drive..."
              ) : driveTrack === 'ambassador' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  {existingDrive ? "Update" : "Create"} Ambassador Drive (Link-Based — Open to All)
                </>
              ) : driveTrack === 'role_hiring' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  {existingDrive ? "Update" : "Create"} Role Hiring Drive (Link-Based — Open to All)
                </>
              ) : isBusinessTrack && targetEmailsCount > 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  {existingDrive ? "Update Interview" : `Schedule for ${targetEmailsCount} Student${targetEmailsCount !== 1 ? "s" : ""}`}
                </>
              ) : targetEmailsCount === 0 ? (
                "Select at least 1 student"
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  {existingDrive ? "Update" : "Dispatch"} Assessment ({selectedQuestionsCount} Question{selectedQuestionsCount !== 1 ? "s" : ""}: {selectedTheoreticalCount} Theory, {selectedCodingCount} Code) {existingDrive ? "" : `to ${targetEmailsCount} Student${targetEmailsCount !== 1 ? "s" : ""}`}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
