// Run: node --experimental-strip-types scripts/test-captioner.ts
import { createCaptioner } from '../src/utils/captioner.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let shown: string[] = [];
let fail = 0;
const check = (name: string, ok: boolean) => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} -> ${JSON.stringify(shown.at(-1))}`); };
const c = createCaptioner((t) => shown.push(t));

c.start('Hi there. How are you?', 4);
check('first word shows at once', shown.at(-1) === 'Hi');
await wait(600);
check('the rest fill in, in order', shown.join('|') === 'Hi|Hi there.|Hi there. How|Hi there. How are|Hi there. How are you?');

shown = [];
c.start('one two three four', 1);
c.word(4);
check('a word position from the voice wins', shown.at(-1) === 'one two');
await wait(600);
check('and stops the guessed pacing', shown.at(-1) === 'one two');

c.queue('still shown', 4);
check('nothing before the voice starts', shown.at(-1) === '');
await wait(2000);
check('shows anyway if the voice never reports starting', shown.at(-1) === 'still shown');

c.start('a long line that is cut off', 1);
c.showAll('the whole line');
await wait(500);
check('a failed voice leaves the full line', shown.at(-1) === 'the whole line');
c.stop();
console.log(fail ? `${fail} failed` : 'captioner tests passed');
