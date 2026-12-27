/** What each kind of interview is scored on. Keep the ids in step with src/services/interviewService.ts. */
export const FORMATS: Record<string, string[]> = {
  technical: ["Technical knowledge", "Problem solving", "Communication"],
  management: ["Business understanding", "Leadership", "Decision making", "Communication"],
  marketing: ["Customer understanding", "Persuasion", "Ideas", "Communication"],
  finance: ["Finance knowledge", "Number skills", "Judgement", "Communication"],
  hr: ["Self-awareness", "Teamwork", "Attitude to work", "Communication"],
  design: ["Design thinking", "Portfolio explanation", "User understanding", "Communication"],
};
