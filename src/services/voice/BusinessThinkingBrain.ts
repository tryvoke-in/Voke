import { supabase } from "@/integrations/supabase/client";
import { IVoiceBrain } from "./VoiceBrainInterface";

/** Asked only if the interviewer cannot be reached, so the student is never left waiting. */
const OFFLINE_PROMPTS = [
  "Take me through that a little more. Which part are you least sure about?",
  "What would change in your answer if your main assumption was wrong?",
  "Is there another way you could approach this?",
  "What would you check first before relying on that answer?",
];

const TURN_TIMEOUT_MS = 25_000;

/** Interviewer for Business Thinking drives. Prompts and pacing live in the business-interview function. */
export class BusinessThinkingBrain implements IVoiceBrain {
  readonly managesRepeats = true;
  private offlineCount = 0;

  constructor(
    private driveId: string,
    private studentName: string,
    private getElapsedSeconds: () => number,
    private getResume: () => string = () => ""
  ) {}

  async generateNextQuestion(fullMessages: { role: "user" | "assistant" | "system"; content: string }[]) {
    try {
      const request = supabase.functions.invoke("business-interview", {
        body: {
          action: "turn",
          driveId: this.driveId,
          studentName: this.studentName,
          resume: this.getResume().slice(0, 4000),
          elapsedSeconds: Math.round(this.getElapsedSeconds()),
          messages: fullMessages.filter((m) => m.role !== "system"),
        },
      });
      const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), TURN_TIMEOUT_MS));
      const { data, error } = await Promise.race([request, timeout]);
      if (error || !data?.text) throw error || new Error("empty reply");
      return { text: String(data.text) };
    } catch (err) {
      console.warn("[BusinessThinkingBrain] Interviewer unavailable:", err);
      return { text: OFFLINE_PROMPTS[this.offlineCount++ % OFFLINE_PROMPTS.length] };
    }
  }
}
