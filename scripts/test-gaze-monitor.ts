// Run: node --experimental-strip-types scripts/test-gaze-monitor.ts
import { GazeMonitor, type GazeEpisode, type GazeFrame } from '../src/services/proctoring/GazeMonitor.ts';

let fail = 0;
function check(name: string, cond: boolean, detail: unknown = '') {
    if (!cond) fail++;
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : ' -> ' + JSON.stringify(detail)}`);
}

type Step = [seconds: number, frame: Partial<GazeFrame>];

/** Plays the steps at 7 frames a second after a normal start. */
function run(steps: Step[], start: Partial<GazeFrame> = {}, coding = false) {
    const episodes: GazeEpisode[] = [];
    const started: string[] = [];
    const monitor = new GazeMonitor((type) => started.push(type), (episode) => episodes.push(episode));
    monitor.allowLookingDown = coding;
    let time = 1_000_000;
    for (const [seconds, frame] of [[4, start] as Step, ...steps]) {
        for (let i = 0; i < seconds * 7; i++) {
            time += 1000 / 7;
            monitor.addFrame({ time, faceVisible: true, yaw: 0, pitch: 0, eyeX: 0, eyeY: 0, blinking: false, ...start, ...frame });
        }
    }
    monitor.finish();
    return { episodes, types: episodes.map((e) => e.type).join(','), started };
}

let r = run([[60, {}]]);
check('looking at the screen records nothing', r.types === '', r);
r = run([[1, { yaw: 30 }], [3, {}]]);
check('a one-second glance is ignored', r.types === '', r);
r = run([[3, { yaw: 30 }], [3, {}], [3, { yaw: -30 }], [3, {}]]);
check('head turned left, then right', r.types === 'LOOK_LEFT,LOOK_RIGHT', r);
check('duration is close to 3 seconds', Math.abs(r.episodes[0]?.durationMs - 3000) < 400, r);
r = run([[3, { eyeX: 0.8 }], [2, {}], [3, { eyeX: -0.8 }]]);
check('eyes alone, head still', r.types === 'LOOK_LEFT,LOOK_RIGHT', r);
r = run([[3, { yaw: 28, eyeX: -0.43 }]]);
check('a turned head is not hidden by the eye reading', r.types === 'LOOK_LEFT', r);
r = run([[3, { yaw: 12, eyeX: 0.45 }]]);
check('part head, part eyes', r.types === 'LOOK_LEFT', r);
r = run([[3, { yaw: 14, eyeX: 0.1 }]]);
check('the edge of the screen is fine', r.types === '', r);
r = run([[30, {}]], { yaw: 11, pitch: -15 });
check('a camera beside or above the screen is fine', r.types === '', r);
r = run([[3, {}]], { yaw: 40 });
check('starting the interview turned to a second screen is still caught', r.types.startsWith('LOOK_LEFT'), r);
r = run([[2, { pitch: -30 }], [2, {}], [5, { pitch: -30 }]]);
check('only a long look down counts', r.types === 'LOOK_DOWN', r);
r = run([[10, { pitch: -30 }]], {}, true);
check('looking at the keyboard while coding is fine', r.types === '', r);
r = run([[5, { pitch: 28 }]]);
check('a long look up', r.types === 'LOOK_UP', r);
r = run([[5, { faceVisible: false }], [2, {}]]);
check('face missing', r.types === 'FACE_NOT_VISIBLE', r);
r = run([[2, { yaw: 30 }], [0.3, { blinking: true }], [0.3, {}], [2, { yaw: 30 }], [2, {}]]);
check('a blink or flicker does not split one look', r.episodes.length === 1 && r.started.length === 1, r);

process.exit(fail ? 1 : 0);
