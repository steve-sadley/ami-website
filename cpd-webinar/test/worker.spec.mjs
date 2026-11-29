// Runs the real Worker with a stub KV store, a stub ASSETS and a stub fetch
// standing in for SMTP2GO. node cpd-webinar/test/worker.spec.mjs
import worker from '../public/_worker.js';
import { VIDEOS } from '../questions.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

const store = new Map();
const sent = [];
globalThis.fetch = async (url, init) => {
  sent.push(JSON.parse(init.body));
  return new Response(JSON.stringify({ data: { succeeded: 1 } }), { status: 200 });
};
const env = {
  ATTEMPTS: { get: async k => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } },
  ASSETS: { fetch: async () => new Response('static', { status: 200 }) },
  FROM_EMAIL: 'no-reply@ami.uk.com', FROM_NAME: 'AMI CPD', ADMIN_EMAIL: 'office@test.invalid',
  SITE_URL: 'https://x.test', SMTP2GO_API_KEY: 'k\n',
};
const O = 'https://x.test';
const get = p => worker.fetch(new Request(O + p), env);
const post = (p, b, origin = O) => worker.fetch(new Request(O + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(b) }), env);
const right = v => v.questions.map(q => q.correct);
const wrongN = (v, n) => v.questions.map((q, i) => i < n ? (q.correct + 1) % q.opts.length : q.correct);

// 1. The questions go out without their answers.
let r = await get('/api/questions'); let j = await r.json();
ok(r.status === 200 && j.videos.length === 3, 'three videos');
ok(!JSON.stringify(j).includes('"correct"'), 'no answers in /api/questions');
ok(j.videos.every(v => v.questions.length === 5 && v.questions.every(q => q.opts.length === 4)), 'five questions of four options each');

// 2. Every answer key points at a real option, and they are not all in one place.
ok(VIDEOS.every(v => v.questions.every(q => q.correct >= 0 && q.correct < q.opts.length)), 'answer keys in range');
ok(new Set(VIDEOS.flatMap(v => v.questions.map(q => q.correct))).size >= 3, 'answers spread across positions');

// 3. Static files fall through.
ok((await (await get('/')).text()) === 'static', 'static passthrough');

// 4a. With no mail key nothing is marked or recorded.
const key0 = env.SMTP2GO_API_KEY; delete env.SMTP2GO_API_KEY;
r = await post('/api/submit', { name: 'A B', email: 'nokey@test.invalid', video: 'cherrie', answers: right(VIDEOS[0]) });
ok(r.status === 503 && store.size === 0, 'no mail key: refused, nothing recorded');
env.SMTP2GO_API_KEY = key0;

// 4. Validation.
const me = { name: 'Test Person', email: 'Test@Test.invalid', number: 'TEST-1' };
r = await post('/api/submit', { ...me, video: 'cherrie', answers: [0, 1] }); ok(r.status === 400, 'short answers refused');
r = await post('/api/submit', { ...me, email: 'nope', video: 'cherrie', answers: right(VIDEOS[0]) }); ok(r.status === 400, 'bad email refused');
r = await post('/api/submit', { ...me, video: 'nobody', answers: right(VIDEOS[0]) }); ok(r.status === 400, 'unknown video refused');
r = await post('/api/submit', { ...me, video: 'cherrie', answers: right(VIDEOS[0]) }, 'https://evil.test'); ok(r.status === 403, 'other origin refused');
r = await post('/api/submit', { ...me, video: 'cherrie', answers: right(VIDEOS[0]), website: 'x' });
j = await r.json(); ok(j.ignored && store.size === 0 && sent.length === 0, 'honeypot records and sends nothing');

// 5. Three of five is a fail; one attempt left.
r = await post('/api/submit', { ...me, video: 'cherrie', answers: wrongN(VIDEOS[0], 2) }); j = await r.json();
ok(r.status === 200 && j.passed === false && j.score === 3 && j.left === 1 && j.points === 0, '3/5 fails with one left');
ok(sent.length === 2, 'two emails on an attempt');
ok(sent.every(m => m.sender === 'AMI CPD <no-reply@ami.uk.com>'), 'sender named');
ok(sent.some(m => m.to[0] === 'test@test.invalid') && sent.some(m => m.to[0] === 'office@test.invalid'), 'member and office both emailed');

// 6. Four of five passes on the second attempt.
r = await post('/api/submit', { ...me, video: 'cherrie', answers: wrongN(VIDEOS[0], 1) }); j = await r.json();
ok(j.passed === true && j.score === 4 && j.percentage === 80 && j.points === 1, '4/5 passes at exactly 80%');
const office = sent.filter(m => m.to[0] === 'office@test.invalid').pop();
ok(/^CPD to add: Test Person, 1 core/.test(office.subject), 'office subject says what to add');
ok(office.text_body.includes('TEST-1') && office.text_body.includes('did not attend the seminar live'), 'office told number and to check live attendance');

// 7. After a pass, no more.
r = await post('/api/submit', { ...me, video: 'cherrie', answers: right(VIDEOS[0]) }); ok(r.status === 409, 'no attempt after a pass');

// 8. Two fails and the video is closed; the email differs only by case.
await post('/api/submit', { ...me, email: 'two@test.invalid', video: 'emery', answers: wrongN(VIDEOS[1], 5) });
r = await post('/api/submit', { ...me, email: 'TWO@test.invalid', video: 'emery', answers: wrongN(VIDEOS[1], 5) }); j = await r.json();
ok(j.passed === false && j.left === 0, 'second fail leaves none');
r = await post('/api/submit', { ...me, email: 'two@test.invalid', video: 'emery', answers: right(VIDEOS[1]) }); ok(r.status === 409, 'third attempt refused');

// 9. Videos are separate: failing one does not touch another.
r = await post('/api/submit', { ...me, email: 'two@test.invalid', video: 'lord', answers: right(VIDEOS[2]) }); j = await r.json();
ok(j.passed && j.score === 5, 'other video still open');

// 10. Status reports each video.
r = await post('/api/status', { email: 'two@test.invalid' }); j = await r.json();
ok(j.videos.emery.left === 0 && j.videos.lord.passed && j.videos.cherrie.attempts === 0, 'status per video');

// 11. A name cannot add a header, and HTML in a name is escaped.
sent.length = 0;
await post('/api/submit', { name: 'Eve\r\nBcc: x@y <b>', email: 'eve@test.invalid', video: 'lord', answers: right(VIDEOS[2]) });
ok(sent.every(m => !/[\r\n]/.test(m.subject)), 'no newline in subjects');
ok(sent.every(m => !m.html_body.includes('<b>Eve') && !m.html_body.includes('Bcc: x@y <b>')), 'name escaped in html');

// 12. The attempt is kept even when mail fails.
globalThis.fetch = async () => { throw new Error('down'); };
r = await post('/api/submit', { ...me, email: 'down@test.invalid', video: 'lord', answers: right(VIDEOS[2]) }); j = await r.json();
ok(j.passed && j.mailed === false && store.has('attempt:ami-seminar-2026-11-26:lord:down@test.invalid'), 'recorded despite mail failure');

// 13. After the closing date nothing is marked or recorded.
globalThis.fetch = async () => new Response('{"data":{}}');
const realNow = Date.now; Date.now = () => Date.parse('2027-03-01T00:00:01Z');
const before = store.size;
r = await post('/api/submit', { ...me, email: 'late@test.invalid', video: 'cherrie', answers: right(VIDEOS[0]) });
ok(r.status === 410 && store.size === before, 'closed after 28 February: refused, nothing recorded');
j = await (await get('/api/questions')).json(); ok(j.event.closed === true, 'questions say closed');
Date.now = () => Date.parse('2027-02-28T23:59:00Z');
r = await post('/api/submit', { ...me, email: 'late@test.invalid', video: 'cherrie', answers: right(VIDEOS[0]) });
ok(r.status === 200, 'still open at 23:59 on 28 February');
Date.now = realNow;

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
