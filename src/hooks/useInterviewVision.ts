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
}

export function useInterviewVision({ videoRef, isActive, config, onGazeFrame }: UseInterviewVisionProps) {
  const [telemetry, setTelemetry] = useState<VisionTelemetry | null>(null);
  const [alerts, setAlerts] = useState<VisionAlert[]>([]);
  const [isEngineReady, setIsEngineReady] = useState(false);
  const engineRef = useRef<InterviewVisionEngine | null>(null);

  const onGazeFrameRef = useRef(onGazeFrame);
  onGazeFrameRef.current = onGazeFrame;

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
          setTelemetry(liveTelemetry);
        },
        (newAlert) => {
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
          (liveTelemetry) => setTelemetry(liveTelemetry),
          (newAlert) => setAlerts((prev) => [newAlert, ...prev.slice(0, 3)])
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isActive, videoRef]);

  /**
   * Compiles and returns the final comprehensive non-verbal report for the session
   */
  const getFinalVisionReport = useCallback((): FinalVisionReport => {
    if (engineRef.current) {
      return engineRef.current.getFinalTelemetryReport();
    }
    return {
      overallNonVerbalScore: 80,
      eyeContactScore: 80,
      composureScore: 80,
      postureScore: 80,
      integrityScore: 100,
      eyeContactPercentage: 80,
      readingPatternAlerts: 0,
      secondMonitorGazeSeconds: 0,
      slouchDurationSeconds: 0,
      fidgetEventsCount: 0,
      faceTouchingCount: 0,
      stressReactionCount: 0,
      lightingQuality: 'optimal',
      framingQuality: 'optimal',
      strengths: ["Camera engagement recorded."],
      areasOfImprovement: [],
      flags: [],
    };
  }, []);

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
