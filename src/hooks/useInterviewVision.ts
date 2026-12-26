/**
 * useInterviewVision
 * Universal Plug-and-Play Hook for Non-Verbal & Vision AI Intelligence.
 * Usable across Pro Interview, Elite Prep, College Assessment, and Peer Interview.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { InterviewVisionEngine } from '@/services/vision/InterviewVisionEngine';
import type { GazeFrame } from '@/services/proctoring/GazeMonitor';
import { VisionConfig, VisionTelemetry, VisionAlert, FinalVisionReport } from '@/types/vision';

interface UseInterviewVisionProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  config?: VisionConfig;
  /** Receives the raw head and eye direction of every analysed frame. */
  onGazeFrame?: (frame: GazeFrame) => void;
  /** Looking down at the keyboard is normal while writing code. */
  isCoding?: boolean;
}

// The live readings are only drawn on the developer display; everyone else is spared the redraws.
const isHudOn = () => localStorage.getItem('voke_dev_show_vision_hud') === 'true';

export function useInterviewVision({ videoRef, isActive, config, onGazeFrame, isCoding = false }: UseInterviewVisionProps) {
  const [telemetry, setTelemetry] = useState<VisionTelemetry | null>(null);
  const [alerts, setAlerts] = useState<VisionAlert[]>([]);
  const [isEngineReady, setIsEngineReady] = useState(false);
  const engineRef = useRef<InterviewVisionEngine | null>(null);

  const onGazeFrameRef = useRef(onGazeFrame);
  onGazeFrameRef.current = onGazeFrame;

  useEffect(() => {
    if (engineRef.current) engineRef.current.isCoding = isCoding;
  }, [isCoding]);

  // Initialize Vision Engine once
  useEffect(() => {
    let isCancelled = false;
    const engine = new InterviewVisionEngine(config);
    engine.onGazeFrame = (frame) => onGazeFrameRef.current?.(frame);
    engineRef.current = engine;

    engine.initialize()
      .then(() => {
        if (!isCancelled) {
          setIsEngineReady(true);
        }
      })
      .catch((err) => {
        console.warn('[useInterviewVision] Engine init failed (graceful degradation):', err);
      });

    return () => {
      isCancelled = true;
      engine.stop();
    };
  }, []);

  // Manage start / stop lifecycle based on camera state
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !isEngineReady) return;

    const videoEl = videoRef.current;
    if (isActive && videoEl) {
      engine.start(
        videoEl,
        (liveTelemetry) => {
          if (isHudOn()) setTelemetry(liveTelemetry);
        },
        (newAlert) => {
          if (!isHudOn()) return;
          setAlerts((prev) => [newAlert, ...prev.slice(0, 3)]);
          // Auto dismiss alert after 6 seconds
          setTimeout(() => {
            setAlerts((curr) => curr.filter((a) => a.id !== newAlert.id));
          }, 6000);
        }
      );
    } else {
      engine.stop();
    }

    return () => {
      engine.stop();
    };
  }, [isActive, isEngineReady, videoRef]);

  // Tab visibility pause to save CPU
  useEffect(() => {
    const handleVisibilityChange = () => {
      const engine = engineRef.current;
      if (!engine) return;

      if (document.hidden) {
        engine.stop();
      } else if (isActive && videoRef.current) {
        engine.start(
          videoRef.current,
          (liveTelemetry) => { if (isHudOn()) setTelemetry(liveTelemetry); },
          (newAlert) => { if (isHudOn()) setAlerts((prev) => [newAlert, ...prev.slice(0, 3)]); }
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isActive, videoRef]);

  /** Null when the camera could not be measured for long enough. A score is never made up. */
  const getFinalVisionReport = useCallback(
    (): FinalVisionReport | null => engineRef.current?.getFinalTelemetryReport() ?? null,
    []
  );

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  return {
    telemetry,
    alerts,
    isEngineReady,
    getFinalVisionReport,
    dismissAlert,
  };
}
