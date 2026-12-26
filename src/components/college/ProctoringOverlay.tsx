import { useState } from "react";
import { AlertTriangle, CameraOff, CheckCircle2, Loader2, Maximize, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EVENT_LABELS, MAX_WARNINGS, type ProctoringEvent, type WarningType } from "@/types/proctoring";

const WHAT_HAPPENED: Record<WarningType, string> = {
  TAB_SWITCH: "You switched tabs or minimised the interview.",
  WINDOW_SWITCH: "You switched to another window or app.",
  FULLSCREEN_EXIT: "You left full screen.",
  SCREENSHOT: "You pressed the screenshot keys.",
  DEVTOOLS: "You tried to open the browser's developer tools.",
};

interface Props {
  warnings: number;
  openWarning: WarningType | null;
  needsFullscreen: boolean;
  onReturn: () => void;
  /** The camera stopped during the interview. */
  needsCamera: boolean;
  /** Returns false when there is still no usable camera. */
  onEnableCamera: () => Promise<boolean>;
  /** Set once the third warning has ended the interview. */
  ended: null | {
    events: ProctoringEvent[];
    isSaved: boolean;
    status: string;
    onRetry: (() => void) | null;
    onExit: () => void;
  };
}

/** Covers the interview for a warning, when full screen is needed, and after the third warning. */
export function ProctoringOverlay({ warnings, openWarning, needsFullscreen, onReturn, needsCamera, onEnableCamera, ended }: Props) {
  const [cameraFailed, setCameraFailed] = useState(false);
  if (!ended && !openWarning && !needsFullscreen && !needsCamera) return null;
  const isLastChance = warnings >= MAX_WARNINGS - 1;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="proctoring-title"
      // Enter sends the student's answer elsewhere on this page; here it must press the button.
      onKeyDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[99999] flex items-center justify-center overflow-y-auto bg-background p-4 text-foreground"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl sm:p-8">
        {ended ? (
          <>
            <AlertTriangle className="h-9 w-9 text-rose-600 dark:text-rose-400" />
            <h2 id="proctoring-title" className="mt-4 text-2xl font-bold">You have been disqualified</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              You got {MAX_WARNINGS} warnings, so your interview is over.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              <strong>This is not final.</strong> We will review what happened before anything is decided.
            </p>
            <ol className="mt-4 divide-y divide-border rounded-xl border border-border text-sm">
              {ended.events.filter((e) => e.warning).map((e) => (
                <li key={e.warning} className="flex justify-between gap-3 px-4 py-2.5">
                  <span>{e.warning}. {EVENT_LABELS[e.type]}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground" role="status">
              {ended.isSaved
                ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                : !ended.onRetry && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />}
              {ended.status}
            </p>
            {ended.onRetry && (
              <Button onClick={ended.onRetry} variant="outline" className="mt-4 h-11 w-full rounded-xl">
                <RefreshCw className="mr-2 h-4 w-4" /> Try again
              </Button>
            )}
            <Button onClick={ended.onExit} disabled={!ended.isSaved} className="mt-4 h-11 w-full rounded-xl">
              Return to dashboard
            </Button>
          </>
        ) : openWarning ? (
          <>
            <AlertTriangle className="h-9 w-9 text-amber-600 dark:text-amber-400" />
            <h2 id="proctoring-title" className="mt-4 text-2xl font-bold">Warning {warnings} of {MAX_WARNINGS}</h2>
            <p className="mt-2 text-sm leading-relaxed">{WHAT_HAPPENED[openWarning]} This has been recorded.</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {isLastChance
                ? "If it happens once more, your interview will end and you will be disqualified."
                : `Stay in full screen on this page. At ${MAX_WARNINGS} warnings, your interview ends.`}
            </p>
            <Button autoFocus onClick={onReturn} className="mt-6 h-11 w-full rounded-xl">Return to interview</Button>
          </>
        ) : needsCamera ? (
          <>
            <CameraOff className="h-9 w-9 text-amber-600 dark:text-amber-400" />
            <h2 id="proctoring-title" className="mt-4 text-2xl font-bold">Your camera is off</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              This interview needs a working camera. Turn it back on to continue. The timer is still running.
            </p>
            {cameraFailed && (
              <p role="alert" className="mt-2 text-sm font-medium text-rose-700 dark:text-rose-400">
                We still can't reach your camera. Check that it is connected and allowed in your browser.
              </p>
            )}
            <Button autoFocus onClick={async () => setCameraFailed(!(await onEnableCamera()))} className="mt-6 h-11 w-full rounded-xl">
              Turn camera on
            </Button>
          </>
        ) : (
          <>
            <Maximize className="h-9 w-9 text-primary" />
            <h2 id="proctoring-title" className="mt-4 text-2xl font-bold">Full screen needed</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">This interview runs in full screen.</p>
            <Button autoFocus onClick={onReturn} className="mt-6 h-11 w-full rounded-xl">Go to full screen</Button>
          </>
        )}
      </div>
    </div>
  );
}
