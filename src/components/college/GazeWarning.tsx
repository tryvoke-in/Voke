import { TriangleAlert } from "lucide-react";
import type { GazeObservation } from "@/services/proctoring/GazeMonitor";

interface Props {
  /** What the student is doing, or null when they are looking at the screen. */
  type: GazeObservation | null;
  /** For the small video beside the code editor. */
  compact?: boolean;
}

/** A large warning over the student's own video. It never ends the interview. */
export function GazeWarning({ type, compact = false }: Props) {
  if (!type) return null;
  const title = type === "FACE_NOT_VISIBLE" ? "We can't see your face" : "Keep your eyes in the center";

  return (
    <div className={`pointer-events-none absolute inset-0 z-30 flex items-center justify-center ${compact ? "p-2" : "p-5"}`}>
      <div
        role="alert"
        className={`w-full border-red-600 bg-white text-center text-red-700 shadow-2xl ${
          compact ? "rounded-lg border-2 px-3 py-2" : "max-w-lg rounded-2xl border-4 px-6 py-5"
        }`}
      >
        <p className={`flex items-center justify-center gap-2 font-extrabold leading-tight ${compact ? "text-base" : "flex-col text-2xl sm:text-3xl"}`}>
          <TriangleAlert className={`shrink-0 fill-red-600 text-white ${compact ? "h-6 w-6" : "h-14 w-14"}`} aria-hidden="true" />
          {title}
        </p>
        <p className={`font-bold ${compact ? "mt-1 text-xs leading-snug" : "mt-3 text-base leading-relaxed"}`}>
          {compact
            ? "Keep looking at the camera. Your interview is not going to end. The team will review what happened."
            : "Don't worry, your interview is not going to end, and the team will review what happened. But you have to keep looking at the camera."}
        </p>
      </div>
    </div>
  );
}
