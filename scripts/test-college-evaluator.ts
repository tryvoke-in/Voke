// Run: node --experimental-strip-types scripts/test-college-evaluator.ts
import { CODE_ID, evaluate, scoreReply, type AnswerInput } from '../supabase/functions/college-interview-evaluator/core.ts';

let fail = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -> ' + JSON.stringify(detail)}`); };
const answers: AnswerInput[] = [
  { questionId: 'intro', question: 'Introduce yourself.', studentAnswer: 'I am Asha, I built a library app with React and Postgres and forty students in my hostel use it every single week.' },
  { questionId: 'repeat', question: 'What is an index?', studentAnswer: 'Sorry, can you repeat that?' },
  { questionId: 'index', question: 'What is a database index?', studentAnswer: 'It is a separate sorted structure, like a B-tree, so the database can find rows without reading the whole table.' },
  { questionId: 'skip', question: 'Explain deadlock.', studentAnswer: 'I do not know.' },
];
const good = {
  answers: [
    { number: 1, is_answer: true, quote: 'forty students in my hostel', feedback: 'Specific.', score: 80 },
    { number: 2, is_answer: false, quote: '', feedback: '', score: 0 },
    { number: 3, is_answer: true, quote: 'I reduced latency by half', feedback: 'Correct.', score: 90 },
    { number: 4, is_answer: true, quote: '', feedback: 'You skipped it.', score: 0 },
  ],
  technical_accuracy: 60, problem_solving: null, communication: 75, summary: 'You explained indexes well.',
  strengths: [{ point: 'You gave a real result.', quote: '“Forty students, in my hostel”' }, { point: 'You know indexes.', quote: 'hash maps are constant time' }],
  improvements: [{ point: 'Learn about deadlock.', quote: '' }],
};
const drive = { targetRole: 'SDE', collegeName: 'Test College', passingScore: 55 };
const r = scoreReply(good, answers, 55);
check('overall is the average of the answers', r.overallScore === 57 && r.verdict === 'SELECTED', r.overallScore);
check('a zero stays zero', r.perAnswerScores.find((a) => a.questionId === 'skip')?.score === 0);
check('asking to repeat is not scored', r.notScored[0] === 'repeat' && r.perAnswerScores.length === 3);
check('a real quote is kept', r.strengths[0].includes('You said:') && r.perAnswerScores[0].quote !== '', r.strengths);
check('an invented quote is removed', r.strengths[1] === 'You know indexes.' && r.perAnswerScores[1].quote === '', r.strengths);
check('an untested skill has no score', r.metrics.problem_solving === null && r.metrics.technical_accuracy === 60);
const throws = (reply: unknown) => { try { scoreReply(reply, answers, 55); return false; } catch { return true; } };
check('a missing answer score is an error, not a guess', throws({ ...good, answers: good.answers.slice(0, 3) }) && throws({}) && throws({ ...good, summary: '' }));
check('silence scores zero whatever the AI says', scoreReply({ ...good, answers: [{ number: 1, is_answer: true, score: 95 }] }, [{ ...answers[0], studentAnswer: ' ' }], 55).overallScore === 0);
check('a few words cannot score high', scoreReply({ ...good, answers: [{ number: 1, is_answer: true, score: 95 }] }, [{ ...answers[0], studentAnswer: 'I like coding.' }], 55).overallScore === 20);
const code = [...answers, { questionId: CODE_ID, question: 'Code', studentAnswer: 'def solve(): return 1' }];
check('submitted code is scored', scoreReply({ ...good, answers: [...good.answers, { number: 5, is_answer: false, score: 70 }] }, code, 55).perAnswerScores.at(-1)?.score === 70);
let seen = '';
const second = await evaluate(code, drive, [async () => '{"answers": []}', async (_s, u) => { seen = u; return '```json\n' + JSON.stringify({ ...good, answers: [...good.answers, { number: 5, is_answer: true, score: 70 }] }) + '\n```'; }]);
check('an incomplete reply goes to the next model', second.overallScore === 60 && seen.includes("STUDENT'S CODE"), second.overallScore);
check('no model means an error', await evaluate(answers, drive, [async () => { throw new Error('down'); }]).then(() => false, () => true));
console.log(fail ? `${fail} failed` : 'college evaluator tests passed');
process.exit(fail ? 1 : 0);
