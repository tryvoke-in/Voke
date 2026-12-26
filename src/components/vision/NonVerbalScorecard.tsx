import React from 'react';
import { FinalVisionReport } from '@/types/vision';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Eye, UserCheck, Move, AlertCircle, CheckCircle2 } from 'lucide-react';

interface NonVerbalScorecardProps {
  report?: FinalVisionReport | null;
}

const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
const duration = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  return seconds < 60 ? `${seconds} seconds` : `${minutes} minute${minutes === 1 ? '' : 's'}`;
};

/** Body language, measured from the student's camera. It never changes the interview score. */
export const NonVerbalScorecard: React.FC<NonVerbalScorecardProps> = ({ report }) => {
  if (!report) return null;

  if (report.version !== 2) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Body language</CardTitle>
          <CardDescription className="leading-relaxed">
            This interview used an older body language check that was not accurate enough, so its scores are not shown.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const badPosture = report.slouchDurationSeconds + (report.headTiltSeconds ?? 0);
  const tiles = [
    {
      icon: Eye, label: 'Eye contact', value: `${report.eyeContactPercentage}%`,
      note: report.lookAwayCount
        ? `of the time facing the screen. Looked away ${times(report.lookAwayCount)}, for up to ${report.longestLookAwaySeconds} seconds.`
        : 'of the time facing the screen. No long looks away.',
    },
    {
      icon: UserCheck, label: 'Posture', value: `${report.postureScore}`,
      note: badPosture ? `out of 100. Sat low or tilted for ${duration(badPosture)}.` : 'out of 100. Kept the same position throughout.',
    },
    {
      icon: Move, label: 'Steadiness', value: `${report.steadinessScore}`,
      note: report.fidgetEventsCount ? `out of 100. Moved around a lot ${times(report.fidgetEventsCount)}.` : 'out of 100. Sat still, without rocking or shifting.',
    },
  ];
  const lists = [
    { title: 'What went well', items: report.strengths, icon: CheckCircle2, color: 'text-emerald-700 dark:text-emerald-400' },
    { title: 'Work on next', items: report.areasOfImprovement, icon: AlertCircle, color: 'text-amber-700 dark:text-amber-400' },
  ].filter((list) => list.items.length > 0);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle className="text-lg">Body language</CardTitle>
            <CardDescription className="leading-relaxed">
              Measured from {duration(report.measuredSeconds ?? 0)} of video and compared with the student's own usual
              position. It does not change the interview score.
            </CardDescription>
          </div>
          <p className="shrink-0 text-2xl font-bold tabular-nums">
            {report.overallNonVerbalScore}<span className="text-sm font-medium text-muted-foreground">/100</span>
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {tiles.map(({ icon: Icon, label, value, note }) => (
            <div key={label} className="rounded-xl border border-border bg-muted/30 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Icon className="h-4 w-4" />{label}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{note}</p>
            </div>
          ))}
        </div>
        {lists.map(({ title, items, icon: Icon, color }) => (
          <div key={title}>
            <h4 className={`flex items-center gap-2 text-sm font-semibold ${color}`}><Icon className="h-4 w-4" />{title}</h4>
            <ul className="mt-2 list-disc space-y-1.5 pl-6 text-sm leading-relaxed">
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ))}
        <p className="text-xs leading-relaxed text-muted-foreground">
          The camera sees only the head, so posture means head height and tilt. Feelings such as confidence or stress are not guessed.
        </p>
      </CardContent>
    </Card>
  );
};
