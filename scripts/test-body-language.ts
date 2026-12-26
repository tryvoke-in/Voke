// Run: node --experimental-strip-types scripts/test-body-language.ts
import { BodyLanguageAnalyzer, type BodyFrame } from '../src/services/vision/BodyLanguageAnalyzer.ts';

let fail = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -> ' + JSON.stringify(detail)}`); };
const near = (value: number | undefined, wanted: number, by: number) => value !== undefined && Math.abs(value - wanted) <= by;

// A normal person: camera above the screen (head reads 10 degrees down), small natural movement, a blink every 4 seconds.
const usual = (t: number): Partial<BodyFrame> => ({
  faceVisible: true, yaw: 2 * Math.sin(t / 3), pitch: -10 + 2 * Math.sin(t / 2), eyeX: 0.05 * Math.sin(t), eyeY: -0.1, blinking: t % 4 < 0.2,
  x: 0.6 * Math.sin(t / 2), y: 0.6 * Math.sin(t * 1.7), distance: 55, roll: 2 * Math.sin(t / 5), isCoding: false, lighting: 'optimal',
});
function report(seconds: number, change: (t: number) => Partial<BodyFrame> = () => ({}), fps = 7) {
  const body = new BodyLanguageAnalyzer();
  for (let i = 0; i < seconds * fps; i++) { const t = i / fps; body.addFrame({ time: 1e12 + t * 1000, ...usual(t), ...change(t) } as BodyFrame); }
  return body.getReport();
}
const during = (from: number, to: number, change: Partial<BodyFrame>) => (t: number) => (t >= from && t < to ? change : {});

const calm = report(120)!;
check('a normal sitter gets full marks', calm.overallNonVerbalScore === 100 && calm.areasOfImprovement.length === 0, calm);
const side = report(100, (t) => (t % 10 < 3 ? { yaw: 40 } : {}))!;
check('looking away 30% of the time measures 70% eye contact', near(side.eyeContactPercentage, 70, 2), side.eyeContactPercentage);
check('each look away is counted', side.lookAwayCount === 10, side.lookAwayCount);
check('advice names the correct side', side.areasOfImprovement.some((a) => a.includes('to your left')), side.areasOfImprovement);
const eyes = report(100, (t) => (t % 10 < 3 ? { eyeX: -0.9 } : {}))!;
check('eyes alone count, to the right', near(eyes.eyeContactPercentage, 70, 2) && eyes.areasOfImprovement.some((a) => a.includes('to your right')), eyes);
const long = report(200, during(130, 139, { yaw: -40 }))!;
check('the longest look away has its length and time', long.longestLookAwaySeconds === 9 && long.areasOfImprovement.some((a) => a.includes('2:10')), long);
check('quick glances are not counted as looking away', report(100, (t) => (t % 10 < 0.8 ? { yaw: 40 } : {}))!.lookAwayCount === 0);
check('a camera off to one side is not looking away', report(100, () => ({ yaw: 12, pitch: -20 }))!.eyeContactPercentage === 100);
check('facing a second screen is never normal', report(100, () => ({ yaw: 45 }))!.eyeContactPercentage === 0);
check('looking down counts, except while coding', report(100, during(40, 60, { pitch: -45 }))!.eyeContactPercentage < 85 && report(100, during(40, 60, { pitch: -45, isCoding: true }))!.eyeContactPercentage === 100);
const sank = report(200, during(100, 160, { y: -9 }))!;
check('sinking in the chair is timed', near(sank.slouchDurationSeconds, 60, 2) && sank.postureScore < 50 && sank.areasOfImprovement.some((a) => a.includes('1:40')), sank);
check('sitting low in the picture from the start is not slouching', report(120, () => ({ y: -12 }))!.postureScore === 100);
check('a tilted head is timed', near(report(120, during(60, 90, { roll: 25 }))!.headTiltSeconds, 30, 2));
const rocking = report(120, (t) => (t >= 60 && t < 80 ? { x: 6 * Math.sin(t * 2) } : {}))!;
check('rocking lowers steadiness and is one event', rocking.fidgetEventsCount === 1 && rocking.steadinessScore! < 100 && rocking.steadinessScore! > 50, rocking);
check('changing position once or twice is not fidgeting', sank.fidgetEventsCount === 0 && report(120, (t) => ({ x: t > 60 ? 8 : 0 }))!.fidgetEventsCount === 0, sank.fidgetEventsCount);
check('turning the head is not fidgeting', side.steadinessScore === 100, side.steadinessScore);
const gone = report(100, during(50, 75, { faceVisible: false }))!;
check('time out of view is reported, not scored as eye contact', near(gone.inFramePercentage, 75, 1) && gone.eyeContactPercentage === 100, gone);
check('too little video gives no score', report(20) === null && report(100, () => ({ faceVisible: false })) === null);
check('a slow camera gives the same result', near(report(100, (t) => (t % 10 < 3 ? { yaw: 40 } : {}), 3)!.eyeContactPercentage, 70, 4));
const paused = new BodyLanguageAnalyzer();
for (let i = 0; i < 700; i++) { const t = i / 7 + (i > 350 ? 300 : 0); paused.addFrame({ time: 1e12 + t * 1000, ...usual(t) } as BodyFrame); }
check('a paused camera is not counted as measured time', near(paused.getReport()!.measuredSeconds, 100, 1), paused.getReport()!.measuredSeconds);
check('dark video is mentioned but not scored', (() => { const r = report(100, () => ({ lighting: 'underexposed' }))!; return r.overallNonVerbalScore === 100 && r.areasOfImprovement.length === 1; })());
const started = performance.now(); report(3600); const took = performance.now() - started;
check('an hour of video is worked out quickly', took < 1500, took);
console.log(fail ? `${fail} failed` : 'body language tests passed');
process.exit(fail ? 1 : 0);
