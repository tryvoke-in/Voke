import React from 'react';
import { FinalVisionReport } from '@/types/vision';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Eye, ShieldCheck, ShieldAlert, UserCheck, 
  Smile, Activity, AlertCircle, CheckCircle2 
} from 'lucide-react';

interface NonVerbalScorecardProps {
  report?: FinalVisionReport | null;
}

export const NonVerbalScorecard: React.FC<NonVerbalScorecardProps> = ({ report }) => {
  if (!report) return null;

  const isHighIntegrity = (report.readingPatternAlerts || 0) === 0 && (report.secondMonitorGazeSeconds || 0) < 5;

  return (
    <Card className="bg-card dark:bg-[#0f0f1c] border-border text-card-foreground shadow-sm dark:shadow-2xl overflow-hidden">
      <CardHeader className="p-6 sm:p-8 sm:pb-6 border-b border-border/60">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-mono text-[10px] uppercase">
                AI Vision Intelligence
              </Badge>
              {!isHighIntegrity && (
                <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 text-[10px] flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> Focus Alerts Flagged
                </Badge>
              )}
            </div>
            <CardTitle className="text-lg font-bold text-foreground flex items-center gap-2 pt-1">
              Non-Verbal & Executive Presence Scorecard
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed text-muted-foreground">
              Evaluated in real-time via client-side eye tracking, micro-expression analysis, and body language telemetry.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 sm:p-8 space-y-6">
        {/* Metric Tiles Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Tile 1: Eye Contact */}
          <div className="p-5 rounded-xl bg-background dark:bg-muted/30 border border-border dark:border-border/50 space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase font-semibold flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-700 dark:text-blue-400" /> Eye Contact
              </span>
              <span className="text-xl font-mono font-bold text-foreground">{report.eyeContactPercentage}%</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {report.eyeContactPercentage >= 75 ? "Direct camera focus" : "Frequent screen looking"}
            </p>
          </div>

          {/* Tile 2: Integrity & Notes Reading */}
          <div className="p-5 rounded-xl bg-background dark:bg-muted/30 border border-border dark:border-border/50 space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> Integrity
              </span>
              <span className={`text-xl font-mono font-bold ${report.integrityScore >= 80 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                {report.integrityScore}%
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {report.readingPatternAlerts === 0 ? "0 reading alerts" : `${report.readingPatternAlerts} reading pattern alerts`}
            </p>
          </div>

          {/* Tile 3: Composure under Pressure */}
          <div className="p-5 rounded-xl bg-background dark:bg-muted/30 border border-border dark:border-border/50 space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-700 dark:text-indigo-400" /> Composure
              </span>
              <span className="text-xl font-mono font-bold text-foreground">{report.composureScore}%</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {report.stressReactionCount === 0 ? "Calm & composed" : `${report.stressReactionCount} stress micro-reactions`}
            </p>
          </div>

          {/* Tile 4: Posture & Presence */}
          <div className="p-5 rounded-xl bg-background dark:bg-muted/30 border border-border dark:border-border/50 space-y-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase font-semibold flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> Posture
              </span>
              <span className="text-xl font-mono font-bold text-foreground">{report.postureScore}%</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {report.fidgetEventsCount === 0 ? "Upright & steady" : `${report.fidgetEventsCount} fidget movements`}
            </p>
          </div>
        </div>

        {/* Strengths & Areas of Improvement */}
        <div className="space-y-4 text-sm">
          <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-600/40 dark:border-emerald-500/20 space-y-3">
            <span className="text-xs uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> Visual Strengths
            </span>
            <ul className="space-y-2 leading-relaxed text-foreground dark:text-gray-300">
              {report.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-700 dark:text-emerald-400">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-600/40 dark:border-amber-500/20 space-y-3">
            <span className="text-xs uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
              <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400" /> Non-Verbal Coaching Tips
            </span>
            <ul className="space-y-2 leading-relaxed text-foreground dark:text-gray-300">
              {report.areasOfImprovement.length > 0 ? (
                report.areasOfImprovement.map((a, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-amber-700 dark:text-amber-400">•</span>
                    <span>{a}</span>
                  </li>
                ))
              ) : (
                <li className="text-muted-foreground italic">No major body language flags detected. Good executive composure.</li>
              )}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
