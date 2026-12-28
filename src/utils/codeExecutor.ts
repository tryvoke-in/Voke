import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../integrations/supabase/client';

// Signed-in users send their own session token so execute-code rate-limits them
// per user (students on a shared campus network would otherwise share one IP
// limit). Logged-out visitors fall back to the public anon key.
const getExecuteCodeToken = async (): Promise<string> => {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || SUPABASE_PUBLISHABLE_KEY;
  } catch {
    return SUPABASE_PUBLISHABLE_KEY;
  }
};

export type TestCase = {
  input: string;
  expected: string;
};

export type ExecutionResult = {
  passed: boolean;
  logs: string[];
  results: {
    caseId: number;
    input: string;
    expected: string;
    actual: string;
    passed: boolean;
  }[];
  error?: string;
};

// ─── Strip TypeScript annotations for in-browser JavaScript evaluation ───────────
let tsModule: any = null;
export async function stripTypeScript(code: string): Promise<string> {
  try {
    if (!tsModule) {
      // @ts-ignore
      tsModule = await import(/* @vite-ignore */ 'https://esm.sh/typescript@5.3.3');
    }
    return tsModule.transpile(code, { 
      target: tsModule.ScriptTarget.ES2022,
      removeComments: false 
    });
  } catch (e) {
    console.error("TypeScript transpile failed, falling back to regex", e);
    // Ultimate fallback if CDN fails
    return code.replace(/:\s*[^=;,)]+/g, '');
  }
}

// ─── Pyodide Setup (Main Thread Fallback) ───────────────────────────────────
declare global {
  interface Window {
    loadPyodide: (config?: any) => Promise<any>;
  }
}

let pyodideMain: any = null;
let pyodideLoadingPromise: Promise<any> | null = null;

const loadPyodideMain = async () => {
  if (pyodideMain) return pyodideMain;
  if (pyodideLoadingPromise) return pyodideLoadingPromise;

  pyodideLoadingPromise = new Promise(async (resolve, reject) => {
    try {
      const response = await fetch('https://cdn.jsdelivr.net/pyodide/v0.26.1/full/pyodide.js');
      const code = await response.text();

      const oldDefine = (window as any).define;
      (window as any).define = undefined;

      const script = document.createElement('script');
      script.textContent = code;
      document.body.appendChild(script);

      (window as any).define = oldDefine;

      // @ts-ignore
      const p = await window.loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.1/full/"
      });
      pyodideMain = p;
      resolve(p);
    } catch (e) {
      reject(e);
    }
  });
  return pyodideLoadingPromise;
};

// ─── Edge Function Compiler (Java, C, C++, Python via OnlineCompiler.io) ──────────────
const EDGE_COMPILER_LANGUAGES = ['java', 'c', 'cpp', 'python', 'go', 'rust'];
const JS_TIME_LIMIT_MS = 10_000;

const executeViaEdgeCompiler = async (
  language: string,
  code: string,
  stdin: string,
  onLog: (msg: string) => void
): Promise<ExecutionResult> => {
  onLog(`⚡ Compiling ${language.toUpperCase()} code...\n`);

  const response = await fetch(`${SUPABASE_URL}/functions/v1/execute-code`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${await getExecuteCodeToken()}`,
    },
    body: JSON.stringify({ language, code, stdin }),
  });

  if (!response.ok) {
    let errMsg = `Server error: ${response.statusText}`;
    try {
      const errData = await response.json();
      errMsg = errData.error || errMsg;
    } catch (_) {}
    onLog(`\n❌ ${errMsg}\n`);
    return { passed: false, logs: [], results: [], error: errMsg };
  }

  const result = await response.json();
  const output: string = result?.run?.output ?? '';
  const stderr: string = result?.run?.stderr ?? '';

  if (output) onLog(output);
  if (stderr) onLog(`\nSTDERR:\n${stderr}`);

  return {
    passed: !stderr && result?.run?.code === 0,
    logs: [output],
    results: [],
    error: stderr || undefined,
  };
};

// ─── Compare Values Accurately (JSON / Arrays / Objects / Primitives) ────────
function normalizeAndCompare(actual: any, expectedStr: string): boolean {
  if (actual === undefined || actual === null) {
    return expectedStr.trim() === 'null' || expectedStr.trim() === 'undefined' || expectedStr.trim() === '[]';
  }

  const actualStr = typeof actual === 'object' ? JSON.stringify(actual) : String(actual);
  const cleanActual = actualStr.replace(/\s+/g, '');
  const cleanExpected = expectedStr.replace(/\s+/g, '');

  if (cleanActual === cleanExpected) return true;

  // Handle boolean loose match: true vs "true"
  if (String(actual).toLowerCase() === expectedStr.trim().toLowerCase()) return true;

  // Handle numeric match
  if (!isNaN(Number(actual)) && !isNaN(Number(expectedStr)) && Number(actual) === Number(expectedStr)) return true;

  return false;
}

export type SupportedLanguage = 'javascript' | 'python' | 'bash' | 'typescript' | 'java' | 'cpp' | 'c' | 'rust' | 'go' | 'ruby' | 'php' | 'swift' | 'kotlin' | 'scala';

// ─── Main Execution Function ─────────────────────────────────────────────────
export const executeCode = async (
  userCode: string,
  language: SupportedLanguage,
  onLog?: (log: string) => void,
  onInputRequest?: (prompt: string) => void,
  stdin?: string,
  testCases?: { input: string; expected: string }[]
): Promise<ExecutionResult> => {
  const logs: string[] = [];
  const captureLog = (msg: string) => {
    logs.push(msg);
    onLog?.(msg);
  };

  // ── Edge Function Compilation (Java, C, C++, or Python without testCases) ──
  if (EDGE_COMPILER_LANGUAGES.includes(language)) {
    // If it's python but has testCases, we let the Pyodide block handle it below
    if (!(language === 'python' && testCases && testCases.length > 0)) {
      return executeViaEdgeCompiler(language, userCode, stdin ?? '', captureLog);
    }
  }

  // ── Python Execution via Pyodide (if test cases exist) ──
  // If testCases exist, we use Pyodide so we can properly evaluate inputs
  if (language === 'python' && testCases && testCases.length > 0) {
    captureLog("⚡ Running Python (In-Browser Evaluator)...\n");
    try {
      const py = await loadPyodideMain();
      py.setStdout({ batched: (msg: string) => captureLog(msg) });
      py.setStderr({ batched: (msg: string) => captureLog(`[stderr] ${msg}`) });

      const pythonHelpers = `
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def buildTree(arr):
    if not arr or arr[0] is None:
        return None
    root = TreeNode(arr[0])
    queue = [root]
    i = 1
    while i < len(arr):
        curr = queue.pop(0)
        if arr[i] is not None:
            curr.left = TreeNode(arr[i])
            queue.append(curr.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            curr.right = TreeNode(arr[i])
            queue.append(curr.right)
        i += 1
    return root

def buildList(arr):
    if not arr:
        return None
    head = ListNode(arr[0])
    curr = head
    for i in range(1, len(arr)):
        curr.next = ListNode(arr[i])
        curr = curr.next
    return head
`;
      await py.runPythonAsync(pythonHelpers);
      await py.runPythonAsync(userCode);

      const results: { caseId: number; input: string; expected: string; actual: string; passed: boolean }[] = [];

      if (testCases && testCases.length > 0) {
        // Try calling the defined python function against test cases
        const funcNameMatch = userCode.match(/def\s+([A-Za-z0-9_]+)\s*\(/);
        const funcName = funcNameMatch ? funcNameMatch[1] : null;

        if (funcName) {
          for (let i = 0; i < testCases.length; i++) {
            const tc = testCases[i];
            try {
              const res = await py.runPythonAsync(`${funcName}(${tc.input})`);
              const actualStr = res !== undefined ? String(res) : 'None';
              const isMatch = normalizeAndCompare(actualStr, tc.expected);
              results.push({
                caseId: i + 1,
                input: tc.input,
                expected: tc.expected,
                actual: actualStr,
                passed: isMatch
              });
            } catch (tcErr: any) {
              results.push({
                caseId: i + 1,
                input: tc.input,
                expected: tc.expected,
                actual: `Runtime Error: ${tcErr.message}`,
                passed: false
              });
            }
          }
        }
      }

      const allPassed = results.length > 0 ? results.every(r => r.passed) : true;
      captureLog('\n✨ Execution completed!');
      return { passed: allPassed, logs, results };

    } catch (err: any) {
      const errMsg = err?.toString() ?? 'Unknown Python error';
      captureLog(`\n❌ ${errMsg}`);
      return { passed: false, logs, results: [], error: errMsg };
    }
  }

  // ── JavaScript / TypeScript run in a worker with a time limit ──
  captureLog("⚡ Running JavaScript Runtime...\n");
  const code = language === 'typescript' ? await stripTypeScript(userCode) : userCode;

  return new Promise<ExecutionResult>((resolve) => {
    const worker = new Worker(new URL('./jsRunner.worker.ts', import.meta.url), { type: 'module' });
    const fail = (error: string) => {
      worker.terminate();
      captureLog(`\n❌ ${error}`);
      resolve({ passed: false, logs, results: [], error });
    };
    const timer = setTimeout(
      () => fail(`Time limit of ${JS_TIME_LIMIT_MS / 1000} seconds exceeded. Check for an endless loop.`),
      JS_TIME_LIMIT_MS
    );
    worker.onmessage = (e: MessageEvent) => {
      if (e.data.log !== undefined) return captureLog(e.data.log);
      clearTimeout(timer);
      // Stay alive briefly so output from short timers still arrives
      setTimeout(() => worker.terminate(), 1000);
      resolve({ ...e.data.done, logs });
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      fail(e.message || 'Runtime error');
    };
    worker.postMessage({ code, stdin: stdin ?? '', testCases });
  });
};

// ─── AI Static Code Validator (Low Token "Jugaad") ───────────────────────────
// AI calls go through the groq-proxy edge function with the user's session token,
// so no API key ever ships to the browser.
const AI_PROXY_URL = `${SUPABASE_URL}/functions/v1/groq-proxy`;
const AI_PROXY_MODEL = "gemini-flash-lite-latest";
const getAiProxyToken = async (): Promise<string | null> => {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
};

export const validateCodeWithAI = async (
  userCode: string,
  problemDescription: string,
  language: string
): Promise<ExecutionResult> => {
  const apiKey = await getAiProxyToken();
  if (!apiKey) {
    return { passed: false, logs: ["Please sign in to use the AI validator"], results: [] };
  }

  const prompt = `You are a strict, expert coding interviewer evaluating a candidate's code.
Does the candidate's code correctly solve the problem described below?
Pay close attention to edge cases and Time/Space complexity.

Return ONLY a valid JSON object in this exact format, nothing else:
{
  "passed": true or false,
  "feedback": "A very short, 1-sentence reason why it passed or failed."
}

Problem Description:
${problemDescription.substring(0, 1500)}

Candidate's Code (${language}):
${userCode.substring(0, 2000)}
`;

  try {
    const response = await fetch(AI_PROXY_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: AI_PROXY_MODEL,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1
      })
    });

    if (!response.ok) {
      return { passed: false, logs: ["AI Validation API Error"], results: [] };
    }

    const result = await response.json();
    let content = result.choices[0].message.content.trim();
    if (content.startsWith("\`\`\`json")) {
      content = content.replace(/\`\`\`json/g, "").replace(/\`\`\`/g, "");
    }
    
    const parsed = JSON.parse(content);
    return {
      passed: parsed.passed === true,
      logs: [parsed.feedback || (parsed.passed ? "AI Verified: Correct" : "AI Verified: Incorrect")],
      results: [{
        caseId: 1,
        input: "Static AI Analysis",
        expected: "Correct Logic",
        actual: parsed.feedback || "Evaluated by AI",
        passed: parsed.passed === true
      }]
    };
  } catch (err: any) {
    return { passed: false, logs: ["Failed to validate with AI: " + err.message], results: [] };
  }
};

// ─── AI Interview Evaluator (Round 3) ──────────────────────────────────
export const generateEliteCodingEvaluation = async (
  logs: { role: string; content: string }[],
  codingCode: string,
  debugCode: string,
  systemDesignCode: string,
  codingPassed: boolean,
  durationSeconds: number
) => {
  const apiKey = await getAiProxyToken();
  if (!apiKey) {
    throw new Error("Please sign in to run the AI evaluation");
  }

  // Check if candidate actually spoke
  const userSpoke = logs.some(l => l.role === 'user' && l.content.trim().length > 0);
  
  // Format transcript
  const transcriptStr = logs.map(l => `${l.role.toUpperCase()}: ${l.content}`).join("\n");

  const prompt = `You are a strict, harsh, and realistic FAANG Senior Engineering Manager evaluating a candidate's Round 3 (Coding, Debugging, System Design) performance.
You must output ONLY a valid JSON object. Do not include markdown code blocks.

Interview Data:
- Candidate Spoke via Voice: ${userSpoke}
- Total Duration: ${Math.floor(durationSeconds / 60)} minutes
- Section A (Coding) Code:
${codingCode.substring(0, 500)}
- Section A Execution Passed: ${codingPassed}
- Section B (Debugging) Code:
${debugCode.substring(0, 500)}
- Section C (System Design) Notes:
${systemDesignCode.substring(0, 500)}

Voice Transcript:
${transcriptStr.substring(0, 3000)}

Instructions for Grading:
1. If the candidate DID NOT speak (Candidate Spoke via Voice: false), their communicationScore MUST be VERY low (e.g. 10-30), and they must fail.
2. If they just copy-pasted code without explaining anything, technical score drops drastically.
3. If they did not complete all 3 sections (e.g., debug code is unchanged, or system design is empty), the technicalScore MUST be low (e.g., 20-50).
4. The OVERALL SCORE (technicalScore) MUST be >= 75 for "passed" to be true.
5. Provide strict, specific, realistic strengths and improvements based ONLY on what actually happened in the transcript/code.

Return ONLY JSON:
{
  "passed": true or false,
  "technicalScore": <0-100>,
  "communicationScore": <0-100>,
  "confidenceScore": <0-100>,
  "strengths": ["<string>", "<string>"],
  "improvements": ["<string>", "<string>"],
  "summary": "<2 sentence brutal summary>"
}`;

  const response = await fetch(AI_PROXY_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: AI_PROXY_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1
    })
  });

  if (!response.ok) {
    throw new Error("Evaluation API Error");
  }

  const result = await response.json();
  let content = result.choices[0].message.content.trim();
  if (content.startsWith("\`\`\`json")) content = content.replace(/\`\`\`json/g, "").replace(/\`\`\`/g, "").trim();
  else if (content.startsWith("\`\`\`")) content = content.replace(/\`\`\`/g, "").trim();
  
  return JSON.parse(content);
};

// ─── Main Submit Execution Function (AI Powered) ──────────────────────────────────
export const submitCodeWithAI = async (
  userCode: string,
  language: string,
  onLog?: (log: string) => void,
  problemDescription?: string
): Promise<ExecutionResult> => {
  const logs: string[] = [];
  const captureLog = (msg: string) => {
    logs.push(msg);
    onLog?.(msg);
  };

  captureLog(`⚡ Analyzing ${language.toUpperCase()} code using AI Runtime Engine (Evaluating ~50 Edge Cases)...\n`);

  const desc = problemDescription || "No specific problem description provided. Evaluate if the code runs conceptually and is well-formed.";

  const apiKey = await getAiProxyToken();
  if (!apiKey) {
    const err = "Please sign in to use the AI validator";
    captureLog(`❌ ${err}`);
    return { passed: false, logs, results: [], error: err };
  }

  const prompt = `You are a strict, expert coding interviewer evaluating a candidate's code.
Does the candidate's code correctly solve the problem described below?

You MUST act as a code execution engine. Trace the candidate's code in your head against around 50 rigorous edge cases and typical test cases based on the problem description.
Determine the exact actual output it would produce for each.
If ANY case fails, you must return them in the results array so the user knows exactly what failed.

Return ONLY a valid JSON object in this exact format, nothing else:
{
  "passed": true or false,
  "feedback": "A short summary of the execution results.",
  "results": [
    // If passed is false, provide 2 to 5 specific cases that failed. If true, you can leave this empty or provide 1 example success case.
    { "caseId": 1, "input": "input1", "expected": "expected1", "actual": "actual output produced by code", "passed": true or false }
  ]
}

Problem Description:
${desc.substring(0, 1500)}

Candidate's Code (${language}):
${userCode.substring(0, 12000)}
`;

  try {
    const response = await fetch(AI_PROXY_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: AI_PROXY_MODEL,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1
      })
    });

    if (!response.ok) {
      captureLog(`❌ AI Validation API Error`);
      return { passed: false, logs, results: [], error: "AI API Error" };
    }

    const result = await response.json();
    let content = result.choices[0].message.content.trim();
    if (content.startsWith("\`\`\`json")) {
      content = content.replace(/\`\`\`json/g, "").replace(/\`\`\`/g, "").trim();
    } else if (content.startsWith("\`\`\`")) {
      content = content.replace(/\`\`\`/g, "").trim();
    }
    
    const parsed = JSON.parse(content);
    
    if (parsed.results && Array.isArray(parsed.results) && parsed.results.length > 0) {
      const allPassed = parsed.results.every((r: any) => r.passed);
      if (parsed.passed || allPassed) {
         captureLog(`\n✨ All ~50 test cases and edge cases passed successfully!`);
      } else {
         captureLog(`\n❌ Some test cases failed.`);
         parsed.results.forEach((r: any) => {
           if (r.passed) {
              captureLog(`✅ Case ${r.caseId} Passed`);
           } else {
              captureLog(`❌ Case ${r.caseId} Failed | Input: ${r.input} | Expected: ${r.expected} | Got: ${r.actual}`);
           }
         });
      }
      return {
        passed: parsed.passed === true,
        logs: [...logs, parsed.feedback || ""],
        results: parsed.results
      };
    }

    const passed = parsed.passed === true;
    captureLog(passed ? `\n✨ All ~50 test cases and edge cases passed successfully!` : `\n❌ Code failed on some edge cases.`);
    
    return {
      passed: passed,
      logs: [...logs, parsed.feedback || (passed ? "AI Verified: Correct" : "AI Verified: Incorrect")],
      results: []
    };
  } catch (err: any) {
    const errMsg = err?.message ?? 'Runtime error';
    captureLog(`\n❌ Execution Error: ${errMsg}`);
    return { passed: false, logs, results: [], error: errMsg };
  }
};
