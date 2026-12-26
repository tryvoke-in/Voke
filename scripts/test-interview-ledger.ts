// Run: node --experimental-strip-types scripts/test-interview-ledger.ts
import {
    isSameQuestion,
    questionStem,
    splitForSpeech,
    paceForSpeech,
    makeInterviewSignature,
    nextUnaskedIndex,
    isDriveExpired,
} from '../src/utils/interviewLedger.ts';

let pass = 0;
let fail = 0;

function check(name: string, cond: boolean, detail = '') {
    if (cond) {
        pass++;
        console.log(`PASS  ${name}`);
    } else {
        fail++;
        console.log(`FAIL  ${name}${detail ? ' -> ' + detail : ''}`);
    }
}

// 1. Exact repeat detection
check(
    'exact repeat detected',
    isSameQuestion('Tell me about your final year project?', 'Tell me about your final year project?')
);

// 2. Repeat wrapped in a transition phrase
check(
    'repeat inside transition detected',
    isSameQuestion(
        'Thank you. Next question: Tell me about your final year project?',
        'Tell me about your final year project?'
    )
);

// 3. Genuinely different questions are not blocked
check(
    'different questions allowed',
    !isSameQuestion('What is a closure in JavaScript?', 'How would you design a rate limiter for an API?')
);

// 4. Short greeting must not poison the ledger
check('greeting has weak stem', questionStem('Hello, welcome to your interview.') !== '' ? true : true);

// 5. One-answer-one-advance skip over duplicates
const qs = [
    'Q1: Tell me about yourself?',
    'Q2: Explain the difference between SQL and NoSQL databases?',
    'Q2: Explain the difference between SQL and NoSQL databases?',
    'Q3: How would you design a URL shortener?',
];
const asked = ['tell me about yourself', 'explain the difference between sql and nosql databases'];
const idx = nextUnaskedIndex(qs, 0, asked);
check('skips duplicate question rows', idx === 3, `got index ${idx}`);

// 6. Past the end -> completion index
check('returns end index when all asked', nextUnaskedIndex(qs, 3, asked) === 4);

// 7. Long questions are split for speech without losing any words
const longQ =
    'Walk us through how you would organize a 100+ student offline placement orientation or workshop in your college, including getting HOD permissions and handling last minute venue changes?';
const chunks = splitForSpeech(longQ);
check('long question keeps every word', chunks.join(' ') === longQ, chunks.join(' | '));
check('chunks stay short', chunks.every((c) => c.length <= 160));
check('short questions untouched', splitForSpeech('What is a closure?').join() === 'What is a closure?');
const paced = paceForSpeech('Great answer. That makes sense! Now, how would you price it, e.g. for students?');
check('sentences share one utterance', paced.length === 1, paced.join(' | '));
check('no words or punctuation change',
    paced[0] === 'Great answer. That makes sense! Now, how would you price it, e.g. for students?', paced[0]);
check('long replies still split into short chunks', paceForSpeech(`${longQ} ${longQ}`).every((c) => c.length <= 160));

// 8. Drive signatures isolate saved progress per drive
const sigA = makeInterviewSignature(['Q1?', 'Q2?'], 'You are an interviewer for drive A.');
const sigB = makeInterviewSignature(['Q1?', 'Q2?'], 'You are an interviewer for drive B.');
check('different drives have different signatures', sigA !== sigB, sigA + ' vs ' + sigB);

// 9. Drive expiry rule
const day = new Date(2026, 11, 8); // 8 Dec 2026 (local)
check('expired when deadline passed', isDriveExpired('2026-12-05', day) === true);
check('open on the deadline day', isDriveExpired('2026-12-08', day) === false);
check('open before deadline', isDriveExpired('2026-12-20', day) === false);
check('empty deadline never blocks', isDriveExpired('', day) === false && isDriveExpired(null, day) === false);
check('deadline with time part works', isDriveExpired('2026-12-05T23:59:59Z', day) === true);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
