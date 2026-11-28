import React from 'react';
import { FinalVisionReport } from '@/types/vision';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Eye, ShieldCheck, ShieldAlert, Sparkles, UserCheck, 
  Smile, Activity, AlertCircle, CheckCircle2 
} from 'lucide-react';

interface NonVerbalScorecardProps {
  report?: FinalVisionReport | null;
}

export const NonVerbalScorecard: React.FC<NonVerbalScorecardProps> = ({ report }) => {
  if (!report) return null;

  const isHighIntegrity = (report.readingPatternAlerts || 0) === 0 && (report.secondMonitorGazeSeconds || 0) < 5;

  return (
    <Card className="bg-[#0f0f1c] border-border text-white shadow-2xl overflow-hidden">
      <CardHeader className="p-5 pb-3 border-b border-border/60">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-mono text-[10px] uppercase">
                AI Vision Intelligence
              </Badge>
              {isHighIntegrity ? (
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" /> High Answer Integrity
                </Badge>
              ) : (
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3 text-amber-400" /> Focus Alerts Flagged
                </Badge>
              )}
            </div>
            <CardTitle className="text-base font-bold text-white flex items-center gap-2 pt-1">
              <Sparkles className="w-4 h-4 text-blue-400" />
              Non-Verbal & Executive Presence Scorecard
            </CardTitle>
            <CardDescription className="text-xs text-gray-400">
              Evaluated in real-time via client-side eye tracking, micro-expression analysis, and body language telemetry.
            </CardDescription>
          </div>

          <div className="text-right">
            <span className="text-[10px] uppercase text-gray-400 font-semibold block">Non-Verbal Score</span>
            <span className="text-2xl sm:text-3xl font-extrabold font-mono text-blue-400">
              {report.overallNonVerbalScore}%
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-5">
        {/* Metric Tiles Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Tile 1: Eye Contact */}
          <div className="p-3.5 rounded-xl bg-muted/30 border border-border/50 space-y-1">
            <div className="flex items-center justify-between text-gray-400">
              <span className="text-[10px] uppercase font-semibold flex items-center gap-1">
                <Eye className="w-3 h-3 text-blue-400" /> Eye Contact
              </span>
              <span className="text-xs font-mono font-bold text-white">{report.eyeContactPercentage}%</span>
            </div>
            <p className="text-[10px] text-gray-400 leading-tight">
              {report.eyeContactPercentage >= 75 ? "Direct camera focus" : "Frequent screen looking"}
            </p>
          </div>

          {/* Tile 2: Integrity & Notes Reading */}
          <div className="p-3.5 rounded-xl bg-muted/30 border border-border/50 space-y-1">
            <div className="flex items-center justify-between text-gray-400">
              <span className="text-[10px] uppercase font-semibold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400" /> Integrity
              </span>
              <span className={`text-xs font-mono font-bold ${report.integrityScore >= 80 ? "text-emerald-400" : "text-amber-400"}`}>
                {report.integrityScore}%
              </span>
            </div>
            <p className="text-[10px] text-gray-400 leading-tight">
              {report.readingPatternAlerts === 0 ? "0 reading alerts" : `${report.readingPatternAlerts} reading pattern alerts`}
            </p>
          </div>

          {/* Tile 3: Composure under Pressure */}
          <div className="p-3.5 rounded-xl bg-muted/30 border border-border/50 space-y-1">
            <div className="flex items-center justify-between text-gray-400">
              <span className="text-[10px] uppercase font-semibold flex items-center gap-1">
                <Activity className="w-3 h-3 text-indigo-400" /> Composure
              </span>
              <span className="text-xs font-mono font-bold text-white">{report.composureScore}%</span>
            </div>
            <p className="text-[10px] text-gray-400 leading-tight">
              {report.stressReactionCount === 0 ? "Calm & composed" : `${report.stressReactionCount} stress micro-reactions`}
            </p>
          </div>

          {/* Tile 4: Posture & Presence */}
          <div className="p-3.5 rounded-xl bg-muted/30 border border-border/50 space-y-1">
            <div className="flex items-center justify-between text-gray-400">
              <span className="text-[10px] uppercase font-semibold flex items-center gap-1">
                <UserCheck className="w-3 h-3 text-emerald-400" /> Posture
              </span>
              <span className="text-xs font-mono font-bold text-white">{report.postureScore}%</span>
            </div>
            <p className="text-[10px] text-gray-400 leading-tight">
              {report.fidgetEventsCount === 0 ? "Upright & steady" : `${report.fidgetEventsCount} fidget movements`}
            </p>
          </div>
        </div>

        {/* Strengths & Areas of Improvement */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Visual Strengths
            </span>
            <ul className="space-y-1 text-gray-300">
              {report.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-400">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/20 space-y-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-amber-400 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-amber-400" /> Non-Verbal Coaching Tips
            </span>
            <ul className="space-y-1 text-gray-300">
              {report.areasOfImprovement.length > 0 ? (
                report.areasOfImprovement.map((a, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-amber-400">•</span>
                    <span>{a}</span>
                  </li>
                ))
              ) : (
                <li className="text-gray-400 italic">No major body language flags detected. Good executive composure.</li>
              )}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
