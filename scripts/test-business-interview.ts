// Run: node --experimental-strip-types scripts/test-business-interview.ts
import { buildTurnPrompt, nextTurn, planStep, readTopics, type InterviewContext, type Message } from '../supabase/functions/business-interview/core.ts';

let fail = 0;
const check = (name: string, ok: boolean, detail = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -> ' + detail}`); };
const ctx: InterviewContext = { studentName: 'Asha', collegeName: 'Test College', focus: '', durationSeconds: 1200, elapsedSeconds: 0, seed: 's', resume: 'Internship at Acme Foods: ran a sampling campaign.' };

// Plays a whole interview, moving on as soon as each topic allows.
async function play(context: InterviewContext) {
  const said: Message[] = [{ role: 'assistant', content: 'Tell me about yourself?' }];
  let n = 0;
  for (let turn = 0; turn < 30; turn++) {
    said.push({ role: 'user', content: 'Here is my answer, skip it, next question' });
    const { text } = await nextTurn(said, { ...context, elapsedSeconds: turn * 40 }, async () => JSON.stringify({ say: `Question number ${++n}?`, new_topic: true }));
    said.push({ role: 'assistant', content: text });
    if (/INTERVIEW_COMPLETE/.test(text)) break;
  }
  return readTopics(said).map((t) => t.kind);
}

const kinds = await play(ctx);
check('experience comes first after the intro', kinds[1] === 'resume', kinds.join(','));
check('a guesstimate follows', kinds[2] === 'guesstimate', kinds.join(','));
check('experience is asked about more than once', kinds.filter((k) => k === 'resume').length >= 2, kinds.join(','));
check('there are still at least two guesstimates', kinds.filter((k) => k === 'guesstimate').length >= 2, kinds.join(','));

const topics = readTopics([{ role: 'assistant', content: 'Tell me about yourself?' }, { role: 'user', content: 'I am Asha.' }]);
const step = planStep(topics, ctx);
const withResume = buildTurnPrompt(topics, { ...step, mode: 'advance' }, ctx);
check('the résumé reaches the interviewer', withResume.includes('Acme Foods') && withResume.includes('internship or work experience'));
const without = buildTurnPrompt(topics, { ...step, mode: 'advance' }, { ...ctx, resume: '' });
check('without a résumé it still asks about experience', without.includes('NOT SHARED A RÉSUMÉ') && step.next === 'resume');
const offline = await nextTurn([{ role: 'assistant', content: 'Hello?' }, { role: 'user', content: 'Hi' }], ctx, async () => { throw new Error('down'); });
check('an experience question is asked even if the AI is down', offline.text.startsWith('[TOPIC:resume]') && offline.text.includes('internship'), offline.text);
console.log(fail ? `${fail} failed` : 'business interview tests passed');
