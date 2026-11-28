import React, { useEffect, useState } from 'react';
import { VisionTelemetry, VisionAlert } from '@/types/vision';
import { Badge } from '@/components/ui/badge';
import { Eye, ShieldAlert, Sparkles, UserCheck, AlertTriangle, Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface VisionTelemetryHUDProps {
  telemetry: VisionTelemetry | null;
  alerts: VisionAlert[];
  variant?: 'minimal' | 'full';
}

export const VisionTelemetryHUD: React.FC<VisionTelemetryHUDProps> = ({
  telemetry,
  alerts,
  variant = 'minimal'
}) => {
  const [showHud, setShowHud] = useState<boolean>(() => {
    return typeof window !== 'undefined' && localStorage.getItem('voke_dev_show_vision_hud') === 'true';
  });

  useEffect(() => {
    const syncVisibility = () => {
      setShowHud(localStorage.getItem('voke_dev_show_vision_hud') === 'true');
    };
    window.addEventListener('voke-dev-vision-hud-change', syncVisibility);
    window.addEventListener('storage', syncVisibility);
    return () => {
      window.removeEventListener('voke-dev-vision-hud-change', syncVisibility);
      window.removeEventListener('storage', syncVisibility);
    };
  }, []);

  if (!showHud || !telemetry) return null;

  const isCameraFocus = telemetry.currentGaze === 'camera';
  const isSecondMonitor = telemetry.currentGaze === 'second_monitor';
  const isReading = telemetry.isReadingDetected;

  return (
    <div className="absolute inset-0 pointer-events-none p-3 flex flex-col justify-between z-20">
      {/* Top Bar: Subtle Live Telemetry Badges */}
      <div className="flex items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Eye Contact Badge */}
          <Badge
            className={`text-[10px] font-mono px-2 py-0.5 backdrop-blur-md border transition-all ${
              isCameraFocus
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : isSecondMonitor || isReading
                ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                : "bg-amber-500/20 text-amber-300 border-amber-500/40"
            }`}
          >
            <Eye className="w-3 h-3 mr-1" />
            {isCameraFocus ? "Eye Contact: Lens" : isSecondMonitor ? "2nd Screen Gaze" : isReading ? "Reading Detected" : "Screen Gaze"} ({telemetry.eyeContactPercent}%)
          </Badge>

          {/* Posture Badge */}
          {telemetry.currentPosture !== 'upright' && (
            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] font-mono">
              <UserCheck className="w-3 h-3 mr-1" />
              {telemetry.currentPosture === 'slouching' ? 'Slouching' : 'Fidgeting'}
            </Badge>
          )}

          {/* Lighting Badge if not optimal */}
          {telemetry.lightingStatus === 'backlit' && (
            <Badge className="bg-rose-500/20 text-rose-300 border-rose-500/40 text-[10px] font-mono">
              <Sun className="w-3 h-3 mr-1" /> Backlit Shadow
            </Badge>
          )}
        </div>

        {/* AI Confidence / Composure Score */}
        <Badge className="bg-black/60 text-blue-300 border border-blue-500/30 text-[10px] font-mono flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5 text-blue-400" />
          Composure: {telemetry.composureScore}%
        </Badge>
      </div>

      {/* Floating Alert Notifications (Bottom Left of Video) */}
      <div className="space-y-1.5 max-w-xs pointer-events-auto">
        <AnimatePresence>
          {alerts.map((alert) => (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className={`p-2 rounded-xl backdrop-blur-md border text-xs shadow-lg flex items-start gap-2 ${
                alert.severity === 'high'
                  ? "bg-rose-950/80 border-rose-500/60 text-rose-200"
                  : "bg-amber-950/80 border-amber-500/60 text-amber-200"
              }`}
            >
              <AlertTriangle className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${
                alert.severity === 'high' ? "text-rose-400" : "text-amber-400"
              }`} />
              <div className="space-y-0.5">
                <p className="font-semibold text-[11px] leading-tight">
                  {alert.type === 'READING_DETECTED' ? 'Anti-Cheating Notice' : 'Posture Coach'}
                </p>
                <p className="text-[10px] text-white/80 leading-normal">{alert.message}</p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
