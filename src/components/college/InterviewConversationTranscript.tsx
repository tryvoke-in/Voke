import React, { useEffect, useMemo, useState } from "react";
import { Bot, Check, Copy, Loader2, MessageSquare, Search, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CandidateQuestionAnswer,
  InterviewTranscriptEntry,
  buildTranscriptFromAnswers,
  collegeService,
  normalizeTranscriptEntries,
} from "@/services/collegeService";
import { toast } from "sonner";

interface InterviewConversationTranscriptProps {
  transcript?: any[];
  fallbackSessionTranscript?: any[];
  answers?: CandidateQuestionAnswer[];
  videoUrl?: string;
  studentEmail?: string;
  driveId?: string;
  candidateName?: string;
  completedAt?: string;
  title?: string;
}

const formatEntryTime = (ts?: string): string | null => {
  if (!ts) return null;
  const parsed = new Date(ts);
  if (isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

export const InterviewConversationTranscript: React.FC<InterviewConversationTranscriptProps> = ({
  transcript,
  fallbackSessionTranscript,
  answers,
  videoUrl,
  studentEmail,
  driveId,
  candidateName,
  completedAt,
  title = "Interview Conversation Transcript",
}) => {
  const initialDirect = useMemo(() => normalizeTranscriptEntries(transcript), [transcript]);
  const initialFallbackSess = useMemo(
    () => normalizeTranscriptEntries(fallbackSessionTranscript),
    [fallbackSessionTranscript]
  );
  const initialAnswersTx = useMemo(
    () => buildTranscriptFromAnswers(answers, completedAt),
    [answers, completedAt]
  );

  const [entries, setEntries] = useState<InterviewTranscriptEntry[]>(() => {
    if (initialDirect.length > 0) return initialDirect;
    if (initialFallbackSess.length > 0) return initialFallbackSess;
    if (initialAnswersTx.length > 0) return initialAnswersTx;
    return [];
  });
  const [source, setSource] = useState<"recorded_transcript" | "interview_session" | "qa_breakdown" | "none">(() => {
    if (initialDirect.length > 0) return "recorded_transcript";
    if (initialFallbackSess.length > 0) return "interview_session";
    if (initialAnswersTx.length > 0) return "qa_breakdown";
    return "none";
  });
  const [loading, setLoading] = useState(
    () => initialDirect.length === 0 && initialFallbackSess.length === 0
  );
  const [copied, setCopied] = useState(false);
  const [filterText, setFilterText] = useState("");

  useEffect(() => {
    let cancelled = false;

    const resolveTranscript = async () => {
      if (initialDirect.length > 0) {
        setEntries(initialDirect);
        setSource("recorded_transcript");
        setLoading(false);
        return;
      }

      if (initialFallbackSess.length > 0) {
        setEntries(initialFallbackSess);
        setSource("interview_session");
        setLoading(false);
        return;
      }

      // Attempt recovery from Supabase interview_sessions / interview_messages / RPC before settling on Q&A or empty
      setLoading(true);
      try {
        const res = await collegeService.getCandidateTranscriptAsync({
          transcript,
          fallbackSessionTranscript,
          answers,
          videoUrl,
          studentEmail,
          driveId,
          completedAt,
        });
        if (!cancelled) {
          setEntries(res.entries);
          setSource(res.source);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    resolveTranscript();
    return () => {
      cancelled = true;
    };
  }, [transcript, fallbackSessionTranscript, answers, videoUrl, studentEmail, driveId, completedAt, initialDirect, initialFallbackSess]);

  const cleanCandidateLabel = candidateName?.trim() || studentEmail?.split("@")[0] || "Candidate";

  const visibleEntries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.text.toLowerCase().includes(q));
  }, [entries, filterText]);

  const handleCopyTranscript = async () => {
    if (entries.length === 0) return;
    const formatted = entries
      .map((entry) => {
        const speaker = entry.role === "assistant" ? "AI Interviewer" : cleanCandidateLabel;
        const timeStr = formatEntryTime(entry.timestamp);
        return `[${speaker}${timeStr ? ` • ${timeStr}` : ""}]: ${entry.text}`;
      })
      .join("\n\n");

    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      toast.success("Interview conversation transcript copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy transcript.");
    }
  };

  const sourceBadgeLabel =
    source === "recorded_transcript"
      ? "Recorded Dialogue"
      : source === "interview_session"
        ? "Synced Session Dialogue"
        : source === "qa_breakdown"
          ? "Q&A Conversation"
          : null;

  return (
    <div className="p-4 rounded-xl bg-muted/40 dark:bg-muted/20 border border-border space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-voke-500 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
            {title}
          </span>
          {entries.length > 0 && (
            <Badge
              variant="outline"
              className="text-[10px] tabular-nums bg-background/80 border-border text-muted-foreground"
            >
              {entries.length} {entries.length === 1 ? "turn" : "turns"}
            </Badge>
          )}
          {sourceBadgeLabel && (
            <Badge className="text-[10px] bg-voke-500/10 text-voke-600 dark:text-voke-400 border-voke-500/20">
              {sourceBadgeLabel}
            </Badge>
          )}
        </div>

        {entries.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopyTranscript}
            className="h-7 px-2.5 text-[11px] border-border bg-card hover:bg-muted gap-1"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copy Transcript
              </>
            )}
          </Button>
        )}
      </div>

      {entries.length > 6 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search conversation messages..."
            className="w-full h-7.5 pl-8 pr-3 rounded-lg bg-background border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-voke-500"
          />
        </div>
      )}

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin text-voke-500" />
          <span>Loading AI &amp; candidate conversation record...</span>
        </div>
      ) : visibleEntries.length > 0 ? (
        <div className="max-h-80 overflow-y-auto print:max-h-none print:overflow-visible pr-1 space-y-2.5">
          {visibleEntries.map((entry, idx) => {
            const isCandidate = entry.role === "user";
            const timeLabel = formatEntryTime(entry.timestamp);

            return (
              <div
                key={entry.id || idx}
                className={`flex gap-2.5 ${isCandidate ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center border mt-0.5 ${
                    isCandidate
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                      : "bg-voke-500/15 border-voke-500/30 text-voke-600 dark:text-voke-400"
                  }`}
                >
                  {isCandidate ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>

                <div
                  className={`flex-1 max-w-[85%] rounded-xl px-3.5 py-2.5 border text-xs leading-relaxed ${
                    isCandidate
                      ? "bg-emerald-500/10 dark:bg-emerald-950/25 border-emerald-500/20 text-foreground ml-auto"
                      : "bg-card border-border/80 text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isCandidate
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-voke-700 dark:text-voke-400"
                      }`}
                    >
                      {isCandidate ? cleanCandidateLabel : "AI Interviewer"}
                    </span>
                    {timeLabel && (
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-foreground/90">
                    {entry.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      ) : entries.length > 0 && filterText.trim() ? (
        <p className="text-xs text-muted-foreground text-center py-4 italic">
          No messages matched "{filterText.trim()}".
        </p>
      ) : (
        <div className="p-3 rounded-lg bg-background/60 border border-border/60 text-xs text-muted-foreground">
          No saved conversation transcript was found in the database for this earlier attempt. All new college, ambassador, and scheduled drive interviews automatically record the full AI &amp; candidate conversation here.
        </div>
      )}
    </div>
  );
};
