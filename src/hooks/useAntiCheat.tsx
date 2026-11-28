import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ShieldAlert, AlertTriangle, AlertOctagon, ExternalLink, ShieldCheck } from 'lucide-react';

export interface AntiCheatHookReturn {
  violationCount: number;
  isTerminated: boolean;
  AntiCheatOverlay: React.FC;
}

export interface AntiCheatOptions {
  onTerminate?: () => void;
  disabled?: boolean;
  isActive?: boolean;
}

export function useAntiCheat(options?: AntiCheatOptions): AntiCheatHookReturn {
  const [violationCount, setViolationCount] = useState(0);
  const [activeViolationType, setActiveViolationType] = useState<'TAB_SWITCH' | 'COPY_PASTE' | 'INSPECT' | null>(null);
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

  const handleViolation = useCallback((type: 'TAB_SWITCH' | 'COPY_PASTE' | 'INSPECT', sourceDetail?: string) => {
    if (isProctoringDisabled || isTerminated || optionsRef.current?.isActive === false) {
      return;
    }

    const now = Date.now();
    // Debounce duplicate triggers within 1200ms (e.g. blur + visibilitychange on tab switch)
    if (type === 'TAB_SWITCH' && now - lastViolationTimeRef.current < 1200) {
      return;
    }
    lastViolationTimeRef.current = now;

    console.warn(`[AntiCheat] Violation detected: ${type} ${sourceDetail ? `(${sourceDetail})` : ''}`);

    setViolationCount(prev => {
      const newCount = prev + 1;
      
      // Auto-terminate on 3rd tab switch or window blur
      if (type === 'TAB_SWITCH' && newCount >= 3) {
        setIsTerminated(true);
        if (optionsRef.current?.onTerminate) {
          try {
            optionsRef.current.onTerminate();
          } catch (e) {
            console.error('[AntiCheat] onTerminate execution error:', e);
          }
        }
      }
      
      return newCount;
    });
    
    setActiveViolationType(type);
  }, [isProctoringDisabled, isTerminated]);

  const dismissWarning = useCallback(() => {
    setActiveViolationType(null);
  }, []);

  useEffect(() => {
    if (isProctoringDisabled || !isActive) {
      return;
    }

    console.log('[AntiCheat] Proctoring listeners attached. System active.');

    // 1. Detect Tab Switching via Page Visibility API
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleViolation('TAB_SWITCH', 'document.visibilityState hidden');
      }
    };

    // 2. Detect Window Blurring (Dual Monitors, Alt-Tab to ChatGPT, Clicking External Apps)
    let blurTimeout: any = null;
    const handleWindowBlur = () => {
      clearTimeout(blurTimeout);
      // Wait 100ms to filter out internal browser transient focus shifts (e.g. select dropdowns)
      blurTimeout = setTimeout(() => {
        if (!document.hasFocus() || document.visibilityState === 'hidden') {
          handleViolation('TAB_SWITCH', 'window.blur - lost focus to another app/monitor');
        }
      }, 100);
    };

    const handleWindowFocus = () => {
      clearTimeout(blurTimeout);
    };

    // 3. Prevent Context Menu (Right Click)
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      handleViolation('COPY_PASTE', 'right-click context menu');
    };

    // 4. Prevent Copy/Cut/Paste from External Sources
    const handleClipboard = (e: ClipboardEvent) => {
      // In proctored mode, block copy/cut/paste attempts to prevent pasting AI answers or copying prompts
      e.preventDefault();
      handleViolation('COPY_PASTE', e.type);
    };

    // 5. Block Inspect Element Shortcuts (F12, Ctrl+Shift+I/J/C, Ctrl+U, Ctrl+S)
    const handleKeyDown = (e: KeyboardEvent) => {
      // F12
      if (e.key === 'F12' || e.keyCode === 123) {
        e.preventDefault();
        handleViolation('INSPECT', 'F12');
      }
      // Ctrl+Shift+I/J/C or Cmd+Option+I/J/C
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C', 'i', 'j', 'c'].includes(e.key)) {
        e.preventDefault();
        handleViolation('INSPECT', 'Developer Tools shortcut');
      }
      // Ctrl+U or Cmd+U (View Source)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'U' || e.key === 'u')) {
        e.preventDefault();
        handleViolation('INSPECT', 'View Source shortcut');
      }
      // Ctrl+S or Cmd+S (Save Page)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        handleViolation('INSPECT', 'Save Page shortcut');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange, true);
    window.addEventListener('blur', handleWindowBlur, true);
    window.addEventListener('focus', handleWindowFocus, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleClipboard, true);
    document.addEventListener('cut', handleClipboard, true);
    document.addEventListener('paste', handleClipboard, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      clearTimeout(blurTimeout);
      document.removeEventListener('visibilitychange', handleVisibilityChange, true);
      window.removeEventListener('blur', handleWindowBlur, true);
      window.removeEventListener('focus', handleWindowFocus, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleClipboard, true);
      document.removeEventListener('cut', handleClipboard, true);
      document.removeEventListener('paste', handleClipboard, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [handleViolation, isProctoringDisabled, isActive]);

  const AntiCheatOverlay: React.FC = () => {
    if (!activeViolationType && !isTerminated) return null;

    if (isTerminated) {
      return (
        <div className="fixed inset-0 z-[99999] bg-zinc-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center animate-in fade-in zoom-in duration-300">
          <div className="bg-rose-950/50 border-2 border-rose-500 rounded-3xl p-8 sm:p-10 max-w-lg shadow-[0_0_150px_-20px_rgba(244,63,94,0.6)]">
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
                You switched browser tabs, navigated away from the interview screen, or lost window focus 3 times. As per institutional integrity guidelines, your assessment session has been immediately disqualified and terminated.
              </p>
            </div>
            <button 
              onClick={() => window.location.href = '/dashboard'}
              className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold py-3.5 px-6 rounded-xl transition-all shadow-lg shadow-rose-600/30 cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-[99999] bg-zinc-950/90 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 text-center animate-in fade-in zoom-in duration-300">
        <div className="bg-rose-950/40 border border-rose-500/50 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-[0_0_100px_-20px_rgba(244,63,94,0.3)]">
          <ShieldAlert className="w-16 h-16 text-rose-500 mx-auto mb-4 animate-pulse" />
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
                  : 'Tab switching and window blurring are forbidden.'}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                violationCount >= 2 
                  ? 'bg-rose-600 text-white border-rose-400 animate-bounce' 
                  : 'bg-rose-950 text-rose-300 border-rose-500/40'
              }`}>
                {violationCount >= 2 ? '⚠️ FINAL WARNING (Strike 2 of 3)' : `Strike ${violationCount} of 3`}
              </span>
            </p>
          </div>

          <p className="text-zinc-400 text-xs mb-6 leading-relaxed">
            {violationCount >= 2
              ? 'Leaving or unfocusing the interview window one more time will permanently terminate and disqualify your session!'
              : 'This proctoring incident has been recorded. Tab switching, dual-monitor browsing, or window loss will result in disqualification.'}
          </p>

          <button 
            onClick={dismissWarning}
            className="w-full bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-md shadow-rose-600/20 cursor-pointer text-sm"
          >
            I Understand, Return to Interview
          </button>
        </div>
      </div>
    );
  };

  return { violationCount, isTerminated, AntiCheatOverlay };
}
