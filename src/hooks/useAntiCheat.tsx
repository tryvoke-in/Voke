import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ShieldAlert, AlertTriangle, AlertOctagon, ExternalLink, ShieldCheck } from 'lucide-react';
import { clearPendingAuthRedirect } from '@/utils/authRedirect';

export type ViolationType = 'TAB_SWITCH' | 'COPY_PASTE' | 'INSPECT' | 'CAMERA_OFF';

export interface AntiCheatHookReturn {
  violationCount: number;
  isTerminated: boolean;
  /** Switched off with the developer widget in this browser. */
  isDisabled: boolean;
  AntiCheatOverlay: React.FC;
}

export interface AntiCheatOptions {
  onTerminate?: () => void;
  disabled?: boolean;
  isActive?: boolean;
  /** Also count leaving the window for another app, which does not hide the tab. */
  watchFocus?: boolean;
  /** Return false while the camera is off; each time it goes off is recorded once. */
  isCameraLive?: () => boolean;
}

interface AntiCheatOverlayContentProps {
  activeViolationType: ViolationType | null;
  isTerminated: boolean;
  violationCount: number;
  onDismiss: () => void;
}

const AntiCheatOverlayContent: React.FC<AntiCheatOverlayContentProps> = React.memo(({
  activeViolationType,
  isTerminated,
  violationCount,
  onDismiss,
}) => {
  if (!activeViolationType && !isTerminated) return null;

  if (isTerminated) {
    const handleReturnDashboard = () => {
      clearPendingAuthRedirect();
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      window.location.replace('/dashboard');
    };

    return (
      <div className="fixed inset-0 z-[99999] pointer-events-auto bg-zinc-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-rose-950/50 border-2 border-rose-500 rounded-3xl p-8 sm:p-10 max-w-lg shadow-[0_0_150px_-20px_rgba(244,63,94,0.6)] pointer-events-auto">
          <AlertOctagon className="w-20 h-20 text-rose-500 mx-auto mb-6 animate-pulse" />
          <h2 className="text-3xl sm:text-4xl font-black text-rose-500 mb-3 uppercase tracking-widest">
            Interview Terminated
          </h2>
          <div className="bg-rose-500/10 text-rose-200 p-5 rounded-2xl mb-8 mt-4 border border-rose-500/30 text-left space-y-2">
            <p className="text-sm font-semibold text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              Repeated Proctoring Violations (3 Strikes Exceeded)
            </p>
            <p className="text-xs text-rose-200/90 leading-relaxed">
              You switched tabs or apps, or navigated away from the interview screen 3 times. As per institutional integrity guidelines, your assessment session has been immediately disqualified and terminated.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReturnDashboard}
            className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold py-3.5 px-6 rounded-xl transition-all shadow-lg shadow-rose-600/30 cursor-pointer pointer-events-auto"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[99999] pointer-events-auto bg-zinc-950/90 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 text-center">
      <div className="bg-rose-950/40 border border-rose-500/50 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-[0_0_100px_-20px_rgba(244,63,94,0.3)]">
        <ShieldAlert className="w-16 h-16 text-rose-500 mx-auto mb-4" />
        <h2 className="text-2xl font-black text-rose-400 mb-1 uppercase tracking-wide">
          Proctoring Warning
        </h2>

        <div className="bg-rose-500/10 text-rose-200 p-4 rounded-xl mb-4 mt-4 border border-rose-500/20 text-center">
          <p className="text-sm font-medium flex flex-col items-center justify-center gap-2">
            <span className="flex items-center gap-1.5 text-rose-300">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              {activeViolationType === 'COPY_PASTE'
                ? 'Copying, pasting, or right-clicking is disabled.'
                : activeViolationType === 'INSPECT'
                ? 'Developer tools and inspecting elements are forbidden.'
                : activeViolationType === 'CAMERA_OFF'
                ? 'Your camera is off. Turn it on to continue.'
                : 'Leaving the interview screen is forbidden.'}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs font-bold font-mono border ${
              violationCount >= 2
                ? 'bg-rose-600 text-white border-rose-400'
                : 'bg-rose-950 text-rose-300 border-rose-500/40'
            }`}>
              {violationCount >= 2 ? '⚠️ FINAL WARNING (Strike 2 of 3)' : `Strike ${violationCount} of 3`}
            </span>
          </p>
        </div>

        <p className="text-zinc-400 text-xs mb-6 leading-relaxed">
          {violationCount >= 2
            ? 'Leaving the interview tab one more time will permanently terminate and disqualify your session!'
            : 'This proctoring incident has been recorded. Repeatedly leaving the interview screen ends the session.'}
        </p>

        <button
          type="button"
          onClick={onDismiss}
          className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-md shadow-rose-600/20 cursor-pointer text-sm"
        >
          I Understand, Return to Interview
        </button>
      </div>
    </div>
  );
});

export function useAntiCheat(options?: AntiCheatOptions): AntiCheatHookReturn {
  const [violationCount, setViolationCount] = useState(0);
  const [activeViolationType, setActiveViolationType] = useState<ViolationType | null>(null);
  const [isTerminated, setIsTerminated] = useState(false);

  // Keep options in a stable ref so event listeners don't churn on component re-renders
  const optionsRef = useRef<AntiCheatOptions | undefined>(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const isActive = options?.isActive !== false;

  const [isProctoringDisabled, setIsProctoringDisabled] = useState<boolean>(() => {
    return options?.disabled ?? (typeof window !== 'undefined' && localStorage.getItem('voke_dev_proctoring_disabled') === 'true');
  });

  useEffect(() => {
    if (options?.disabled !== undefined) {
      setIsProctoringDisabled(options.disabled);
    }
  }, [options?.disabled]);

  // Listen for changes from DevResetWidget
  useEffect(() => {
    const handleChange = () => {
      const disabled = localStorage.getItem('voke_dev_proctoring_disabled') === 'true';
      setIsProctoringDisabled(disabled);
      if (disabled) {
        setActiveViolationType(null);
        setIsTerminated(false);
      }
    };
    window.addEventListener('voke-dev-proctoring-change', handleChange);
    return () => window.removeEventListener('voke-dev-proctoring-change', handleChange);
  }, []);

  const lastViolationTimeRef = useRef<number>(0);
  const activeViolationTypeRef = useRef<ViolationType | null>(null);
  const hasNotifiedTerminateRef = useRef<boolean>(false);
  activeViolationTypeRef.current = activeViolationType;

  useEffect(() => {
    if (isTerminated && !hasNotifiedTerminateRef.current) {
      hasNotifiedTerminateRef.current = true;
      if (optionsRef.current?.onTerminate) {
        try {
          optionsRef.current.onTerminate();
        } catch (e) {
          console.error('[AntiCheat] onTerminate execution error:', e);
        }
      }
    } else if (!isTerminated) {
      hasNotifiedTerminateRef.current = false;
    }
  }, [isTerminated]);

  const handleViolation = useCallback((type: ViolationType, sourceDetail?: string) => {
    if (isProctoringDisabled || isTerminated || optionsRef.current?.isActive === false) {
      return false;
    }

    // Never stack or loop a second popup while the warning is already visible
    if (activeViolationTypeRef.current !== null) {
      return false;
    }

    const now = Date.now();
    // Cooldown of 3000ms so a single tab switch fires strictly once
    if (type === 'TAB_SWITCH' && now - lastViolationTimeRef.current < 3000) {
      return false;
    }
    if (type === 'TAB_SWITCH') lastViolationTimeRef.current = now;

    console.warn(`[AntiCheat] Violation detected: ${type} ${sourceDetail ? `(${sourceDetail})` : ''}`);

    setViolationCount(prev => {
      const newCount = prev + 1;

      // Auto-terminate on 3rd tab switch
      if (type === 'TAB_SWITCH' && newCount >= 3) {
        setIsTerminated(true);
      }

      return newCount;
    });

    activeViolationTypeRef.current = type;
    setActiveViolationType(type);
    return true;
  }, [isProctoringDisabled, isTerminated]);

  // Switching to another app or window leaves the tab "visible", so watch focus too.
  useEffect(() => {
    if (isProctoringDisabled || !isActive || !options?.watchFocus) return;
    // Not armed straight away: microphone and camera permission prompts take focus at the start.
    const armedAt = Date.now() + 5000;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const onBlur = () => {
      clearTimeout(pending);
      if (Date.now() < armedAt) return;
      // A moment's grace, so a passing notification or a click into the address bar is not a strike.
      pending = setTimeout(() => {
        if (!document.hasFocus()) handleViolation('TAB_SWITCH', 'window lost focus');
      }, 1500);
    };
    const onFocus = () => clearTimeout(pending);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(pending);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [handleViolation, isProctoringDisabled, isActive, options?.watchFocus]);

  // The camera has to stay on. Two misses in a row, so a camera that is still starting is not counted.
  const cameraMissesRef = useRef(0);
  const cameraReportedRef = useRef(false);
  useEffect(() => {
    if (isProctoringDisabled || !isActive) return;
    cameraMissesRef.current = 0;
    const timer = setInterval(() => {
      const live = optionsRef.current?.isCameraLive?.() ?? true;
      if (live) {
        cameraMissesRef.current = 0;
        cameraReportedRef.current = false;
      } else if (++cameraMissesRef.current >= 2 && !cameraReportedRef.current) {
        cameraReportedRef.current = handleViolation('CAMERA_OFF') === true;
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [handleViolation, isProctoringDisabled, isActive]);

  const dismissWarning = useCallback(() => {
    setActiveViolationType(null);
  }, []);

  // Auto-dismiss warning popup after 3 seconds if user doesn't click "I Understand"
  useEffect(() => {
    if (!activeViolationType || isTerminated) return;
    const timer = setTimeout(() => {
      setActiveViolationType(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [activeViolationType, isTerminated]);

  useEffect(() => {
    if (isProctoringDisabled || !isActive) {
      return;
    }

    console.log('[AntiCheat] Proctoring listeners attached. System active.');

    // 1. Detect Tab Switching via Page Visibility API (no window.blur so widgets/focus shifts don't loop)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleViolation('TAB_SWITCH', 'document.visibilityState hidden');
      }
    };

    // 2. Prevent Context Menu (Right Click)
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      handleViolation('COPY_PASTE', 'right-click context menu');
    };

    // 3. Prevent Copy/Cut/Paste outside normal input fields
    const handleClipboard = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
      handleViolation('COPY_PASTE', e.type);
    };

    // 4. Block Inspect Element Shortcuts (F12, Ctrl+Shift+I/J/C, Ctrl+U, Ctrl+S)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        handleViolation('INSPECT', 'F12');
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C', 'i', 'j', 'c'].includes(e.key)) {
        e.preventDefault();
        handleViolation('INSPECT', 'Developer Tools shortcut');
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'U' || e.key === 'u')) {
        e.preventDefault();
        handleViolation('INSPECT', 'View Source shortcut');
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        handleViolation('INSPECT', 'Save Page shortcut');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleClipboard, true);
    document.addEventListener('cut', handleClipboard, true);
    document.addEventListener('paste', handleClipboard, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleClipboard, true);
      document.removeEventListener('cut', handleClipboard, true);
      document.removeEventListener('paste', handleClipboard, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [handleViolation, isProctoringDisabled, isActive]);

  const AntiCheatOverlay = useCallback<React.FC>(() => (
    <AntiCheatOverlayContent
      activeViolationType={activeViolationType}
      isTerminated={isTerminated}
      violationCount={violationCount}
      onDismiss={dismissWarning}
    />
  ), [activeViolationType, isTerminated, violationCount, dismissWarning]);

  return { violationCount, isTerminated, isDisabled: isProctoringDisabled, AntiCheatOverlay };
}
