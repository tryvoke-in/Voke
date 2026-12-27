import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import { AnimatePresence, motion } from "motion/react";
import {
  Captions,
  CaptionsOff,
  Check,
  Code2,
  Columns2,
  PhoneOff,
  PictureInPicture2,
  RotateCcw,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CallButton, CameraOff, Subtitles, VoiceBars } from "./CallParts";
import { InterviewerVoice, type InterviewerMood } from "./InterviewerVoice";

export interface CallSubtitle {
  speaker: string;
  text: string;
  isYou: boolean;
}

interface CallRoomProps {
  interviewerName: string;
  candidateName: string;
  mood: InterviewerMood;
  isConnecting: boolean;
  isCandidateSpeaking: boolean;
  subtitle: CallSubtitle;
  videoRef: React.RefObject<HTMLVideoElement>;
  isCameraOn: boolean;
  hasCameraPermission: boolean;
  onToggleCamera: () => void;
  onRequestCamera: () => void;
  onRepeat: () => void;
  canRepeat: boolean;
  onSendAnswer: () => void;
  /** Left out when this interview has no coding round. */
  onOpenEditor?: () => void;
  onEnd: () => void;
  isEnding: boolean;
  isFinished: boolean;
  /** The interviewer's notes on submitted code, as markdown. */
  feedback?: string | null;
  overlay?: React.ReactNode;
}

const STATUS: Record<InterviewerMood, string | undefined> = {
  speaking: "Speaking",
  listening: "Listening",
  // The bubble on the animation says it.
  thinking: undefined,
  idle: "Listening",
};

const NameTag: React.FC<{ name: string; status?: string; active: boolean; compact?: boolean }> = ({
  name,
  status,
  active,
  compact,
}) => (
  <div
    className={cn(
      "flex max-w-full items-center gap-2 rounded-lg bg-[#07100D]/70 font-medium text-white backdrop-blur-md",
      compact ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"
    )}
  >
    <VoiceBars active={active} className={active ? "text-[#6EE7B7]" : "text-white/50"} />
    <span className="truncate">{name}</span>
    {status && <span className="hidden shrink-0 border-l border-white/25 pl-2 font-normal text-white/75 sm:inline">{status}</span>}
  </div>
);

/** The interview as a video call: the interviewer's voice fills the stage and you sit in the corner. */
export const CallRoom: React.FC<CallRoomProps> = ({
  interviewerName,
  candidateName,
  mood,
  isConnecting,
  isCandidateSpeaking,
  subtitle,
  videoRef,
  isCameraOn,
  hasCameraPermission,
  onToggleCamera,
  onRequestCamera,
  onRepeat,
  canRepeat,
  onSendAnswer,
  onOpenEditor,
  onEnd,
  isEnding,
  isFinished,
  feedback,
  overlay,
}) => {
  const [isSplit, setIsSplit] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [closedFeedback, setClosedFeedback] = useState<string | null>(null);
  const showVideo = hasCameraPermission && isCameraOn;
  const isInterviewerSpeaking = mood === "speaking";
  const tile = "absolute overflow-hidden transition-[width,height,top,right,border-radius] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]";

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 sm:px-5 sm:pb-4">
      <div className="relative min-h-[340px] flex-1">
        {/* Interviewer */}
        <div
          className={cn(
            tile,
            "left-0 top-0 rounded-3xl",
            isSplit ? "h-[calc(50%-6px)] w-full md:h-full md:w-[calc(50%-6px)]" : "h-full w-full"
          )}
        >
          <InterviewerVoice
            mood={isConnecting ? "idle" : mood}
            words={isInterviewerSpeaking ? subtitle.text : ""}
            isCandidateSpeaking={isCandidateSpeaking}
          />
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 rounded-[inherit] ring-[3px] ring-inset ring-[#6EE7B7] transition-opacity duration-300",
              isInterviewerSpeaking && isSplit ? "opacity-100" : "opacity-0"
            )}
          />
          <div className="absolute left-3 top-3 max-w-[60%] sm:left-4 sm:top-4">
            <NameTag name={interviewerName} status={isConnecting ? "Joining" : STATUS[mood]} active={isInterviewerSpeaking} />
          </div>
        </div>

        {/* You */}
        <div
          className={cn(
            tile,
            "bg-[#1C2B26]",
            isSplit
              ? "right-0 top-[calc(50%+6px)] h-[calc(50%-6px)] w-full rounded-3xl md:top-0 md:h-full md:w-[calc(50%-6px)]"
              : "right-3 top-3 h-36 w-28 rounded-2xl shadow-[0_12px_32px_rgba(4,14,10,0.5)] sm:right-4 sm:top-4 sm:h-[10.5rem] sm:w-60 lg:h-[12.5rem] lg:w-72"
          )}
        >
          {/* Stays mounted while the camera is off, so the picture comes straight back. */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn("h-full w-full -scale-x-100 object-cover", !showVideo && "invisible")}
          />
          {!showVideo && (
            <CameraOff name={candidateName} compact={!isSplit}>
              <button
                type="button"
                onClick={hasCameraPermission ? onToggleCamera : onRequestCamera}
                className="h-10 cursor-pointer rounded-xl bg-white px-5 text-sm font-semibold text-[#12241D] outline-none hover:bg-white/90 focus-visible:ring-4 focus-visible:ring-white/40"
              >
                Turn on camera
              </button>
            </CameraOff>
          )}
          {showVideo && isSplit && overlay}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 rounded-[inherit] ring-[3px] ring-inset transition-[box-shadow] duration-300",
              isCandidateSpeaking ? "ring-[#6EE7B7]" : isSplit ? "ring-transparent" : "ring-white/25"
            )}
          />
          <div className={cn("absolute max-w-[calc(100%-1rem)]", isSplit ? "left-3 top-3 sm:left-4 sm:top-4" : "bottom-2 left-2")}>
            <NameTag name={isSplit ? candidateName : "You"} active={isCandidateSpeaking} compact={!isSplit} />
          </div>
        </div>

        {/* Joining */}
        <AnimatePresence>
          {isConnecting && (
            <motion.div
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="absolute inset-0 flex items-center justify-center rounded-3xl bg-[#07100D]/65 backdrop-blur-md"
            >
              <p className="flex items-center gap-3 text-lg font-medium text-white">
                <VoiceBars active className="h-5 text-[#6EE7B7]" />
                Your interviewer is joining
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Subtitles, finish notice and coding feedback share the lower edge */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-3 sm:bottom-6">
          {feedback && feedback !== closedFeedback && (
            <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-card p-4 shadow-xl">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">Feedback on your code</h3>
                <button
                  type="button"
                  aria-label="Close feedback"
                  onClick={() => setClosedFeedback(feedback)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 max-h-32 overflow-y-auto text-sm leading-relaxed text-muted-foreground"><ReactMarkdown>{feedback}</ReactMarkdown></div>
            </div>
          )}
          {showSubtitles && !isConnecting && <Subtitles {...subtitle} className="w-full max-w-2xl" />}
          {isFinished && (
            <p className="rounded-xl bg-[#0F6B38] px-4 py-2 text-center text-sm font-medium text-white shadow-lg">
              That was the last question. End the interview to get your report.
            </p>
          )}
        </div>
      </div>

      {/* Call controls */}
      <div className="flex flex-wrap items-start justify-center gap-x-0 gap-y-3 pt-3 sm:gap-x-2 sm:pt-4">
        <CallButton
          icon={isCameraOn ? Video : VideoOff}
          label="Camera"
          tone={isCameraOn ? "default" : "off"}
          aria-pressed={isCameraOn}
          onClick={hasCameraPermission ? onToggleCamera : onRequestCamera}
        />
        <CallButton
          icon={showSubtitles ? Captions : CaptionsOff}
          label="Subtitles"
          tone={showSubtitles ? "default" : "off"}
          aria-pressed={showSubtitles}
          onClick={() => setShowSubtitles((v) => !v)}
        />
        <CallButton icon={RotateCcw} label="Repeat" title="Hear the last question again" disabled={!canRepeat} onClick={onRepeat} />
        <CallButton
          icon={isSplit ? PictureInPicture2 : Columns2}
          label={isSplit ? "Corner" : "Split"}
          title={isSplit ? "Move yourself to the corner" : "Show both of you side by side"}
          onClick={() => setIsSplit((v) => !v)}
        />
        {onOpenEditor && <CallButton icon={Code2} label="Code" title="Open the code editor" disabled={isConnecting} onClick={onOpenEditor} />}
        <button
          type="button"
          onClick={onSendAnswer}
          disabled={isConnecting || mood === "speaking" || mood === "thinking"}
          title="Your answer also sends itself when you stop talking"
          className="order-first flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0F6B38] px-6 text-sm font-semibold text-white outline-none transition-[background-color,opacity] hover:bg-[#0B572D] focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-emerald-400 sm:order-none sm:mx-3 sm:h-12 sm:w-auto"
        >
          <Check className="h-[18px] w-[18px]" strokeWidth={2.5} />
          I've finished answering
        </button>
        <CallButton
          icon={PhoneOff}
          label={isEnding ? "Ending" : "End interview"}
          shortLabel={isEnding ? undefined : "End"}
          tone="danger"
          data-testid="end-interview-btn"
          title="Finish and submit your interview"
          disabled={isEnding || isConnecting}
          onClick={onEnd}
          className={cn(isFinished && "[&>span:first-child]:ring-4 [&>span:first-child]:ring-[#D93A2F]/35")}
        />
      </div>
    </div>
  );
};
