// Run: deno run --no-lock scripts/test-college-roster.ts
import { handleCollegeRequest, type Deps } from '../supabase/functions/college-portal/handler.ts';

let fail = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -> ' + JSON.stringify(detail)}`); };

// A small stand-in for the waitlist table and the account lookup.
let rows: any[] = [];
let accounts: { email: string; full_name: string; created_at: string }[] = [];
let nextId = 1;
class Query {
  tests: ((r: any) => boolean)[] = [];
  op = 'select'; payload: any; from = 0; to = Infinity;
  select() { return this; }
  order() { return this; }
  eq(k: string, v: any) { this.tests.push((r) => r[k] === v); return this; }
  in(k: string, v: any[]) { this.tests.push((r) => v.includes(r[k])); return this; }
  like(k: string, v: string) { this.tests.push((r) => String(r[k]).includes(v.replace(/%/g, ''))); return this; }
  limit(n: number) { this.to = n - 1; return this; }
  range(a: number, b: number) { this.from = a; this.to = b; return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = [p].flat(); return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  then(done: (v: any) => void) {
    const hit = (r: any) => this.tests.every((t) => t(r));
    if (this.op === 'upsert') for (const p of this.payload) {
      const old = rows.find((r) => r.email === p.email);
      if (old) Object.assign(old, p); else rows.push({ id: String(nextId++), created_at: '2026-01-01', ...p });
    }
    if (this.op === 'update') rows.filter(hit).forEach((r) => Object.assign(r, this.payload));
    if (this.op === 'delete') rows = rows.filter((r) => !hit(r));
    done({ data: this.op === 'select' ? rows.filter(hit).slice(this.from, this.to + 1) : null, error: null });
  }
}
const db = {
  from: () => new Query(),
  rpc: (_name: string, { p_domains }: { p_domains: string[] }) => ({
    range: (a: number, b: number) => Promise.resolve({
      data: accounts.filter((u) => p_domains.some((d) => u.email.endsWith('@' + d) || u.email.endsWith('.' + d))).slice(a, b + 1), error: null,
    }),
  }),
};
let user: string | null = null;
const deps = {
  db, secret: 's', ip: '1', isVokeAdmin: () => false, allow: () => Promise.resolve(true),
  getUser: () => Promise.resolve(user ? { id: 'u', email: user } : null),
} as unknown as Deps;
const call = (action: string, body = {}) => handleCollegeRequest({ action, ...body }, deps);
const register = (name: string, domains: string[]) =>
  call('register', { college: { name, password: 'secret1', adminEmail: `${name.replace(/\W/g, '')}@x.com`, domains } });
const refused = (p: Promise<unknown>) => p.then(() => false, () => true);
const signUp = (email: string, full_name = '') => accounts.push({ email, full_name, created_at: '2026-05-01T00:00:00Z' });
const roster = async (token: string) => (await call('students', { token })).students as any[];
const emails = async (token: string) => (await roster(token)).map((s) => s.email).sort();

signUp('asha@nst.edu.in', 'Asha Rao');
signUp('dev@cs.nst.edu.in');
signUp('someone@gmail.com');
signUp('eve@notnst.edu.in');
// Left behind by a college that no longer exists.
const leftover = (email: string) => rows.push({ id: String(nextId++), email, status: 'registered_student', college_name: 'Old', phone_number: JSON.stringify({ email, collegeId: 'college-old', enrollmentType: 'manual', fullName: 'Old Entry' }) });
leftover('left@nst.edu.in');

const { token, college } = await register('Test College', ['nst.edu.in']);
check('a new college sees existing accounts straight away', JSON.stringify(await emails(token)) === '["asha@nst.edu.in","dev@cs.nst.edu.in","left@nst.edu.in"]', await emails(token));
check('the name comes from the account', (await roster(token)).some((s) => s.fullName === 'Asha Rao'));

signUp('new@nst.edu.in', 'New Student');
check('a later sign-up appears without opening the app', (await emails(token)).includes('new@nst.edu.in'));

user = 'new@nst.edu.in';
await call('register_student', { student: { fullName: 'New Student', branch: 'CSE' } });
user = null;
const after = (await roster(token)).filter((s) => s.email === 'new@nst.edu.in');
check('opening the app does not list them twice', after.length === 1 && after[0].branch === 'CSE', after);

await call('remove_students', { token, emails: ['asha@nst.edu.in', 'left@nst.edu.in'] });
check('removed students stay removed', !(await emails(token)).some((e) => e.startsWith('asha') || e.startsWith('left')), await emails(token));
await call('save_students', { token, students: [{ email: 'asha@nst.edu.in' }] });
check('a removed student can be added back', (await emails(token)).includes('asha@nst.edu.in'));

const other = await register('Other College', []);
check('a college without a domain sees nobody', (await emails(other.token)).length === 0);
await call('update_profile', { token: other.token, updates: { domains: ['notnst.edu.in'] } });
check('adding a domain later works too', JSON.stringify(await emails(other.token)) === '["eve@notnst.edu.in"]', await emails(other.token));
await call('save_students', { token: other.token, students: [{ email: 'dev@cs.nst.edu.in' }] });
check('a student another college added stays with it', !(await emails(token)).includes('dev@cs.nst.edu.in'));

check('two colleges cannot share a domain', await refused(register('Copycat', ['nst.edu.in'])));
const wide = await register('Wide College', ['edu.in', 'ac.in', 'gmail.com', 'yahoo.co.in']);
check('shared endings and public mail are ignored', wide.college.domains.length === 0 && (await emails(wide.token)).length === 0, wide.college.domains);

for (let i = 0; i < 450; i++) signUp(`s${i}@nst.edu.in`);
check('large colleges load in full', (await emails(token)).filter((e) => /^s\d+@/.test(e)).length === 450);
check('the college keeps its domain', college.domains[0] === 'nst.edu.in');

console.log(fail ? `${fail} failed` : 'All passed');
if (fail) throw new Error('Tests failed');
