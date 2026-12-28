// Run: deno run --no-lock scripts/test-college-score.ts
// A student's browser must not be able to decide the student's score.
import { handleCollegeRequest, type Deps } from '../supabase/functions/college-portal/handler.ts';
import { keepDriveScore, scoreKey } from '../supabase/functions/_shared/drive-score.ts';
import { toDriveScore } from '../supabase/functions/college-interview-evaluator/core.ts';

let fail = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -> ' + JSON.stringify(detail)}`); };
// deno-lint-ignore-file no-explicit-any
let rows: any[] = [];
class Query {
  tests: ((r: any) => boolean)[] = []; op = 'select'; payload: any;
  select() { return this; } order() { return this; } limit() { return this; } range() { return this; }
  like(k: string, v: string) { const re = new RegExp('^' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i'); this.tests.push((r) => re.test(r[k])); return this; }
  eq(k: string, v: any) { this.tests.push((r) => r[k] === v); return this; }
  in(k: string, v: any[]) { this.tests.push((r) => v.includes(r[k])); return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  then(done: (v: any) => void) {
    const hit = (r: any) => this.tests.every((t) => t(r));
    if (this.op === 'upsert') { rows = rows.filter((r) => r.email !== this.payload.email); rows.push({ ...this.payload }); }
    if (this.op === 'delete') rows = rows.filter((r) => !hit(r));
    done({ data: this.op === 'select' ? rows.filter(hit) : null, error: null });
  }
}
const db = { from: () => new Query() };
let user = 'asha@nst.edu.in';
const deps = { db, secret: 's', ip: '1', isVokeAdmin: () => false, allow: () => Promise.resolve(true), getUser: () => Promise.resolve({ id: 'u', email: user }) } as unknown as Deps;
const drive = (id: string) => rows.push({ email: `${id}@drives.voke.internal`, status: 'college_drive_record', phone_number: JSON.stringify({ id, passingScore: 75, collegeName: 'C' }) });
const said = [{ role: 'assistant', text: 'Q?' }, { role: 'user', text: 'My answer' }];
const submit = async (driveId: string, result: object) => (await handleCollegeRequest({ action: 'submit_result', driveId, result: { transcript: said, ...result } }, deps) as any).result;
const real = { score: 82, feedback: 'Real feedback', detailedScores: { thinking: [{ label: 'Structure', score: 82 }] }, answers: [{ question: 'Q', studentAnswer: 'A', score: 82, aiFeedback: '' }] };
const fake = { score: 100, isPassed: true, scorePending: false, selectionVerdict: 'SELECTED', feedback: 'Outstanding', detailedScores: { communication: 100 }, answers: [{ score: 100 }] };
['a', 'b', 'c', 'd', 'e', 'f'].forEach(drive);

const forged = await submit('a', fake);
check('a made-up score with no scoring behind it never passes', forged.isPassed === false && forged.scorePending === true && forged.score === 0 && forged.selectionVerdict === 'PENDING' && !/Outstanding/.test(JSON.stringify(forged)), forged);

await keepDriveScore(db, 'b', user, 'C', { ...real, score: 30 });
const raised = await submit('b', fake);
check('raising a real 30 to 100 does nothing', raised.score === 30 && raised.isPassed === false && raised.feedback === 'Real feedback' && raised.answers[0].score === 82, raised);

await keepDriveScore(db, 'c', ' Asha@NST.edu.in ', 'C', real);
const honest = await submit('c', { score: 82, isPassed: true });
check('an honest result passes as before', honest.score === 82 && honest.isPassed === true && honest.selectionVerdict === 'SELECTED' && honest.scorePending === false, honest);
check('the temporary score is cleaned up', !rows.some((r) => r.email === scoreKey('c', user)));
const again = await submit('c', { ...fake, videoUrl: 'https://x.com/v.webm' });
check('a late recording is added without touching the score', again.videoUrl === 'https://x.com/v.webm' && again.score === 82, again);
await keepDriveScore(db, 'c', user, 'C', { ...real, score: 99 });
check('scoring again after saving changes nothing', (await submit('c', fake)).score === 82);

await keepDriveScore(db, 'd', 'friend@nst.edu.in', 'C', real);
check("another student's score cannot be used", (await submit('d', fake)).isPassed === false);
const empty = await submit('e', { transcript: [], score: 100 });
check('an interview with no answers is a plain 0', empty.score === 0 && empty.scorePending === false && empty.selectionVerdict === 'NOT_SELECTED', empty);
await keepDriveScore(db, 'a', user, 'C', real);
check('a waiting result is completed once it is really scored', (await submit('a', {})).score === 82);
await keepDriveScore(db, 'f', user, 'C', real);
const review = await submit('f', { proctoring: { endedByWarnings: true } });
check('three warnings still wait for the college', review.isPassed === false && review.selectionVerdict === 'PENDING' && review.score === 82, review);
const other = toDriveScore({ overallScore: 60, overallFeedback: 'S', strengths: ['A'], improvements: [], perAnswerScores: [{ questionId: 'q1', score: 60, aiFeedback: 'ok', quote: '' }], notScored: ['q2'], metrics: { technical_accuracy: null, communication: 50, problem_solving: 40 } } as any,
  [{ questionId: 'q1', question: 'Q1', studentAnswer: 'x' }, { questionId: 'q2', question: 'Q2', studentAnswer: 'repeat?' }]);
check('the other interview types save the same way', other.score === 60 && other.answers.length === 1 && other.feedback === 'S\n\nWhat went well: A', other);

// Finding the reports again.
rows = []; user = 'asha@nst.edu.in';
const put = (id: string, info: object, email: string, result: object | null) => {
  rows.push({ email: `${id}@drives.voke.internal`, status: 'college_drive_record', phone_number: JSON.stringify({ id, title: `T ${id}`, collegeName: 'C', interviewType: 'business_thinking', deadlineDate: '2020-01-01', ...info }) });
  if (result) rows.push({ email: `${id}__${email}@candidate.voke.internal`, status: 'college_candidate_result', phone_number: JSON.stringify({ status: 'Completed', completedAt: '2026-12-01', ...result }) });
};
put('r1', {}, user, { score: 64, detailedScores: { communication: 70 }, completedAt: '2026-12-05' });
put('r2', { interviewType: 'campus_ambassador' }, user, { score: 55 });
put('r3', {}, user, { score: 0, scorePending: true });
put('r4', {}, user, { score: 90, proctoring: { review: 'pending' } });
put('r5', {}, 'dev@nst.edu.in', { score: 99 });
put('r6', {}, user, null);
put('r7', {}, 'ashaXnst@edu.in', { score: 77 });
put('r8', {}, 'x__asha@nst.edu.in', { score: 78 });
const list = (await handleCollegeRequest({ action: 'my_results' }, deps) as any).results;
const by = (id: string) => list.find((x: any) => x.driveId === id);
check('a student sees all their own finished interviews and nobody else\'s', JSON.stringify(list.map((x: any) => x.driveId).sort()) === '["r1","r2","r3","r4"]', list);
check('newest first, with the real score', list[0].driveId === 'r1' && list[0].score === 64 && list[0].communication === 70);
check('a waiting score is never shown as 0', by('r3').state === 'checking' && by('r3').score === null);
check('no score leaks while it is hidden or under review', by('r2').state === 'submitted' && by('r2').score === null && by('r4').state === 'review' && by('r4').score === null);
const reopened = (await handleCollegeRequest({ action: 'my_result', driveId: 'r1' }, deps) as any).result;
check('the full report can be opened again after the deadline', reopened.score === 64 && !!(await handleCollegeRequest({ action: 'get_drive', driveId: 'r1' }, deps) as any).drive);
console.log(fail ? `${fail} failed` : 'college score tests passed');
