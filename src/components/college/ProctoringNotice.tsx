import { Camera, Maximize, ShieldCheck, TriangleAlert } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MAX_WARNINGS } from "@/types/proctoring";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Warnings from an earlier, unfinished attempt. */
  warnings: number;
  /** Runs inside the click, which browsers require before they allow full screen. */
  onAccept: () => void;
}

const RULES = [
  { Icon: Maximize, title: "Stay in full screen", text: "Leaving it, switching tabs or windows, minimising, reloading or taking a screenshot gives you a warning." },
  { Icon: TriangleAlert, title: `${MAX_WARNINGS} warnings end the interview`, text: "We then review what happened." },
  { Icon: Camera, title: "Keep your camera on", text: "We record your video and track where you look, so keep your eyes on the screen." },
];

/** The rules a student must accept before a proctored interview starts. */
export function ProctoringNotice({ open, onOpenChange, warnings, onAccept }: Props) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md gap-0 overflow-y-auto rounded-2xl bg-card p-6 !animate-none sm:rounded-2xl sm:p-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F6B38]/10 text-[#0F6B38] dark:text-emerald-400">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <AlertDialogTitle className="mt-4 text-xl font-bold">This interview is proctored</AlertDialogTitle>
        <AlertDialogDescription className="mt-1 text-sm">Please read this before you start.</AlertDialogDescription>
        <ul className="mt-5 space-y-4">
          {RULES.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#0F6B38] dark:text-emerald-400" />
              <div className="text-sm leading-relaxed">
                <p className="font-semibold text-foreground">{title}</p>
                <p className="text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>
        {warnings > 0 && (
          <p className="mt-5 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-700 dark:text-rose-400">
            You already have {warnings} of {MAX_WARNINGS} warnings.
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
          <AlertDialogCancel className="mt-0 h-11 rounded-xl sm:flex-1">Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={onAccept} className="h-11 rounded-xl bg-[#0F6B38] font-semibold text-white hover:bg-[#0B572D] sm:flex-[2]">
            I understand, start
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
