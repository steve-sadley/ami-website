/* Inviting a member of staff, the Worker's half (0073, site 93), actually run.

   Proved here: nothing happens without a sign in; the database is asked AS the
   caller (their token, never the service key) and a refusal there stops
   everything; somebody already signed in is sent nothing; otherwise Supabase's
   invite is called with the service key, for the address the DATABASE gave
   (not the one typed), landing back on the admin app that asked; an account
   that exists but was never joined gets an ordinary sign in link with the
   publishable key and create_user off; the admin app may read the answer and
   another website may not.

   Run:  node tests/79_staff_invite_worker.mjs [path-to-site]
*/
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = process.argv[2] || path.resolve(HERE, '../../site');
let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('  FAIL  ' + what); } };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ami-inv-'));
fs.copyFileSync(path.join(SITE, '_worker.js'), path.join(TMP, 'worker.mjs'));

const J = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let calls = [], check, invite;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  calls.push({ url, headers, body: init.body ? JSON.parse(init.body) : null });
  if (url.endsWith('/rest/v1/rpc/staff_invite_check')) return check();
  if (url.includes('/auth/v1/invite')) return invite();
  if (url.includes('/auth/v1/otp')) return J({});
  return new Response('unexpected ' + url, { status: 599 });
};

const W = await import(pathToFileURL(path.join(TMP, 'worker.mjs')).href);
const worker = W.default;
const SECRET = 'x.eyJyZWYiOiJ0dGp2d3h4dG9pZGlpZWp5cW1iYyJ9.x';
const ENV = {
  SUPABASE_URL: 'https://ttjvwxxtoidiiejyqmbc.supabase.co',
  SUPABASE_SECRET: SECRET + '\n',
  SUPABASE_ANON: 'sb_publishable_x',
  ASSETS: { fetch: async () => new Response('page') },
};
const ADMIN = 'https://admin-staging.ami.uk.com';
const post = (body, { token = 'MEMBER-TOKEN', origin = ADMIN } = {}) => worker.fetch(new Request('https://staging.ami.uk.com/api/admin/invite', {
  method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Origin: origin },
                                          token ? { Authorization: 'Bearer ' + token } : {}),
  body: JSON.stringify(body) }), ENV);
const out = async r => { try { return JSON.parse(await r.text()); } catch { return {}; } };
const find = k => calls.find(c => c.url.includes(k));
const reset = () => {
  calls = [];
  check = () => J({ person_id: 'p9', email: 'matthew.boulton@arca.org.uk', name: 'Matthew Boulton', roles: 'Administrator', linked: false });
  invite = () => J({ id: 'u9' });
};

// 1. No sign in, nothing
reset();
let r = await post({ email: 'matthew.boulton@arca.org.uk' }, { token: null });
ok(r.status === 401 && !calls.length, 'with no sign in it refuses and asks nobody');

// 2. The database is asked as the caller, and its refusal stops everything
reset();
check = () => J({ code: '42501', message: 'Only a super user may invite a member of staff.' }, 403);
r = await post({ email: 'matthew.boulton@arca.org.uk' });
let o = await out(r);
const c1 = find('staff_invite_check');
ok(c1 && c1.headers.authorization === 'Bearer MEMBER-TOKEN' && c1.headers.apikey === 'sb_publishable_x',
   'the database is asked with the caller\'s own token, not the service key');
ok(r.status === 403 && /super user/.test(o.error) && !find('/auth/v1/'), 'a refusal there is passed on and nothing is sent');
reset();
check = () => J({ code: '22023', message: 'x@test.invalid holds no role. Grant a role first, then invite them.' }, 400);
r = await post({ email: 'x@test.invalid' });
o = await out(r);
ok(r.status === 400 && /holds no role/.test(o.error) && !find('/auth/v1/'), 'an address with no role is not invited');

// 3. Already signed in: nothing sent
reset();
check = () => J({ person_id: 'p1', email: 'steve.sadley@arca.org.uk', linked: true });
r = await post({ email: 'steve.sadley@arca.org.uk' });
o = await out(r);
ok(r.status === 200 && o.already && !find('/auth/v1/'), 'somebody already signed in is sent nothing');

// 4. The invitation
reset();
r = await post({ email: 'MATTHEW.Boulton@ARCA.org.uk ' });
o = await out(r);
const inv = find('/auth/v1/invite');
ok(r.status === 200 && o.ok && o.sent === 'invitation', 'an invitation is sent');
ok(inv && inv.headers.apikey === SECRET && inv.headers.authorization === 'Bearer ' + SECRET,
   'with the service key, trimmed, on both headers');
ok(inv && inv.body.email === 'matthew.boulton@arca.org.uk', 'to the address the database gave, not the one typed');
ok(inv && decodeURIComponent(inv.url.split('redirect_to=')[1]) === ADMIN + '/', 'landing back on the admin app that asked');
ok(r.headers.get('Access-Control-Allow-Origin') === ADMIN, 'the admin app may read the answer');

// 5. An account that exists but was never joined gets a sign in link
reset();
invite = () => J({ error_code: 'email_exists', msg: 'A user with this email address has already been registered' }, 422);
r = await post({ email: 'matthew.boulton@arca.org.uk' });
o = await out(r);
const otp = find('/auth/v1/otp');
ok(o.ok && o.sent === 'link', 'an account that exists already gets a sign in link instead');
ok(otp && otp.headers.apikey === 'sb_publishable_x' && !otp.headers.authorization && otp.body.create_user === false,
   'sent with the publishable key and create_user off, so it can never make an account');

// 6. Supabase refusing is said in words, never a 502
reset();
invite = () => J({ msg: 'Email rate limit exceeded' }, 429);
r = await post({ email: 'matthew.boulton@arca.org.uk' });
o = await out(r);
ok(r.status === 500 && /rate limit/.test(o.error), 'a Supabase refusal is reported in its words, as a 500 not a 502');

// 7. Another website may not read it, and may not land the link on itself
reset();
r = await post({ email: 'matthew.boulton@arca.org.uk' }, { origin: 'https://evil.example' });
ok(!r.headers.get('Access-Control-Allow-Origin'), 'another website cannot read the answer');
const inv2 = find('/auth/v1/invite');
ok(inv2 && decodeURIComponent(inv2.url.split('redirect_to=')[1]) === ADMIN + '/', 'and the link still lands on our admin app, not theirs');

// 8. Only POST
r = await worker.fetch(new Request('https://staging.ami.uk.com/api/admin/invite'), ENV);
ok(r.status === 405, 'a GET is refused');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
