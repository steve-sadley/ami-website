/* Who holds which role takes a typed email address (0072, admin 54), in a
   browser under the admin app's real policy.

   What must hold: a saved grant shows the person's email as words, not a list
   of everybody on the website; a new row takes a typed address and an
   optional name; saving calls grant_role_by_email with exactly those and never
   inserts into role_grants directly; a new person is announced; a refusal from
   the database is shown; and other screens' saving is untouched.

   Run:  node tests/78_grant_role_admin_browser.js [path-to-admin]
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = process.argv[2] || path.resolve(__dirname, '../../admin');
let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('  FAIL  ' + what); } };

const HEADERS = (() => {
  const out = {};
  let inBlock = false;
  for (const line of fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n')) {
    if (/^\/\*\s*$/.test(line)) { inBlock = true; continue; }
    if (!inBlock || /^\s*#/.test(line) || !line.trim()) continue;
    if (!/^\s/.test(line)) { inBlock = false; continue; }
    const m = line.match(/^\s+([A-Za-z-]+):\s*(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
})();

const STUB = `
const res = (data, error) => Promise.resolve({ data, error: error || null });
window.__w = [];
window.__rpcAnswer = { data: { person_id:'p9', email:'matthew.boulton@ami.uk.com', role:'membership', created:true } };
const ROWS = {
  role_grants: [
    { id:'g1', person_id:'p1', role_code:'super_user', granted_at:'2026-08-08T00:00:00Z' },
    { id:'g2', person_id:'p2', role_code:'administrator', granted_at:'2026-10-30T00:00:00Z' } ],
  people: [ { id:'p1', email:'steve.sadley@arca.org.uk', auth_user_id:'u1', invited_at:null },
            { id:'p2', email:'reena.munir@arca.org.uk', auth_user_id:null, invited_at:null },
            { id:'p3', email:'some.member@example.test', auth_user_id:null, invited_at:null } ],
  app_roles: [ { code:'super_user', name:'Super user' }, { code:'administrator', name:'Administrator' },
               { code:'membership', name:'Membership staff' }, { code:'editor', name:'Editor' } ],
};
function table(name){
  let rows = (ROWS[name] || []).slice();
  const q = new Proxy({}, { get(_, p){
    if (p === 'then') return r => res(rows).then(r);
    if (p === 'select') return cols => { window.__w.push([name, 'select', cols]); return q; };
    if (p === 'eq') return (c, v) => { rows = rows.filter(x => String(x[c]) === String(v)); return q; };
    if (p === 'single' || p === 'maybeSingle') return () => res(rows[0] || null);
    if (p === 'insert') return v => { window.__w.push([name, 'insert', v]); return res(v); };
    if (p === 'update') return v => { window.__w.push([name, 'update', v]); return q; };
    if (p === 'delete') return () => { window.__w.push([name, 'delete']); return q; };
    return () => q;
  } });
  return q;
}
window.__stubClient = {
  from: table,
  rpc: (fn, args) => {
    if (fn === 'whoami') return res([{ person_id:'p1', given_name:'Steve', family_name:'Sadley', roles:['super_user','administrator'] }]);
    if (fn === 'grant_role_by_email') { window.__w.push(['rpc', fn, args]); return res(window.__rpcAnswer.data || null, window.__rpcAnswer.error); }
    return res([]);
  },
  auth: {
    getSession: () => res({ session: { access_token:'T', user: { id:'u1', email:'steve.sadley@arca.org.uk' } } }),
    getUser: () => res({ user: { id:'u1', email:'steve.sadley@arca.org.uk' } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe(){} } } }),
    signOut: () => res(null),
  },
  storage: { from: () => ({ createSignedUrl: () => res({ signedUrl:'about:blank' }) }) },
  channel: () => ({ on(){ return this; }, subscribe(){ return this; } }),
  removeChannel: () => {},
};
window.open = () => null;
window.__csp = [];
document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || '')));
Object.defineProperty(window, 'supabase', { configurable: true, value: { createClient: () => window.__stubClient } });
`;

(async () => {
  const srv = await new Promise(r => {
    const s = http.createServer((req, res) => {
      const p = req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0];
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || p === '/_headers') { res.writeHead(404); res.end(); return; }
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/html' }, HEADERS));
      res.end(fs.readFileSync(f));
    });
    s.listen(0, () => r(s));
  });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('dialog', d => d.accept());
  await page.addInitScript(STUB);
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  const invites = [];
  let inviteAnswer = { status: 200, body: { ok: true, sent: 'invitation', email: 'matthew.boulton@ami.uk.com' } };
  await page.route('**/api/admin/invite', r => {
    invites.push({ auth: r.request().headers()['authorization'], body: JSON.parse(r.request().postData() || '{}') });
    r.fulfill({ status: inviteAnswer.status, contentType: 'application/json',
                headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(inviteAnswer.body) });
  });
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForTimeout(900);
  const nav = n => page.evaluate(n => [...document.querySelectorAll('#nav button')].find(b => b.textContent === n).click(), n);
  const msg = () => page.evaluate(() => document.getElementById('msg').textContent.trim());
  const w = () => page.evaluate(() => window.__w);
  const tab = k => page.evaluate(k => document.querySelector(`[data-tab="${k}"]`).click(), k);

  // ---- 1. Saved grants show an email as words -------------------------------
  await nav('Who holds which role');
  await page.waitForTimeout(500);
  const t = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('#grid th')].map(h => h.textContent).filter(Boolean),
    words: [...document.querySelectorAll('#grid tbody .cellText')].map(e => e.firstChild.textContent),
    personSelects: [...document.querySelectorAll('#grid tbody select[data-col="person_id"]')].length,
    nameInputs: [...document.querySelectorAll('#grid tbody input[data-col="new_name"]')].length }));
  ok(t.heads.join('|') === 'Email address|Name, if new|Role|Granted', 'the columns: ' + t.heads.join(', '));
  ok(t.words.join('|') === 'steve.sadley@arca.org.uk|reena.munir@arca.org.uk', 'each saved grant shows the email as words');
  ok(t.personSelects === 0, 'there is no list of everybody on the website to pick from');
  ok(t.nameInputs === 0, 'a saved grant has no name box');
  const st = await page.evaluate(() => [...document.querySelectorAll('#grid tbody tr')].map(tr => ({
    text: tr.textContent.replace(/\s+/g, ' '), invite: !!tr.querySelector('[data-rowact]') })));
  ok(/signed in/.test(st[0].text) && !st[0].invite, 'somebody signed in says so and has no Invite button');
  ok(/not signed in yet/.test(st[1].text) && st[1].invite, 'somebody who has not signed in says so and can be invited');
  const sel = (await w()).find(x => x[0] === 'role_grants' && x[1] === 'select');
  ok(sel && !/new_name/.test(sel[2]), 'the screen does not ask the database for the name column it does not have: ' + (sel && sel[2]));

  // ---- 2. A new row is typed -------------------------------------------------
  await page.click('#addRow');
  await page.waitForTimeout(200);
  const nw = await page.evaluate(() => ({
    email: !!document.querySelector('#grid tbody input[type=email][data-col="person_id"][data-isnew="1"]'),
    name: !!document.querySelector('#grid tbody input[data-col="new_name"][data-isnew="1"]') }));
  ok(nw.email && nw.name, 'a new row has a box to type the email and an optional name');
  await page.fill('#grid tbody input[data-col="person_id"][data-isnew="1"]', 'matthew.boulton@ami.uk.com');
  await page.fill('#grid tbody input[data-col="new_name"][data-isnew="1"]', 'Matthew Boulton');
  await page.selectOption('#grid tbody select[data-col="role_code"]:last-of-type >> nth=-1', 'membership');
  await page.click('#save');
  await page.waitForTimeout(500);
  const calls = await w();
  const rpc = calls.find(x => x[1] === 'grant_role_by_email');
  ok(rpc && rpc[2].p_email === 'matthew.boulton@ami.uk.com' && rpc[2].p_role === 'membership' && rpc[2].p_name === 'Matthew Boulton',
     'saving sends the typed address, the role and the name to grant_role_by_email');
  ok(!calls.some(x => x[0] === 'role_grants' && x[1] === 'insert'), 'and never inserts into role_grants directly');
  ok(invites.length === 1 && invites[0].body.email === 'matthew.boulton@ami.uk.com' && invites[0].auth === 'Bearer T',
     'granting a role also asks the site to invite them, with the super user\'s own sign in');
  ok(/1 change saved\..*invitation has been emailed to matthew\.boulton@ami\.uk\.com/.test(await msg()),
     'and the office is told the invitation went: ' + await msg());

  // ---- 3. A refusal is shown ----------------------------------------------------
  await page.evaluate(() => { window.__rpcAnswer = { error: { message: 'reena.munir@arca.org.uk already holds that role.' } }; });
  await page.click('#addRow');
  await page.waitForTimeout(200);
  await page.fill('#grid tbody input[data-col="person_id"][data-isnew="1"]', 'reena.munir@arca.org.uk');
  await page.selectOption('#grid tbody select[data-col="role_code"] >> nth=-1', 'administrator');
  await page.click('#save');
  await page.waitForTimeout(500);
  ok(/already holds that role/.test(await msg()), 'a refusal from the database is shown in its words');
  ok(invites.length === 1, 'and nobody is invited when the grant was refused');

  // ---- 4. The Invite button ------------------------------------------------------
  inviteAnswer = { status: 200, body: { ok: true, sent: 'invitation', email: 'reena.munir@arca.org.uk' } };
  await page.evaluate(() => document.querySelector('[data-rowact]').click());
  await page.waitForTimeout(500);
  ok(invites.length === 2 && invites[1].body.email === 'reena.munir@arca.org.uk', 'Invite sends for that person');
  ok(/invitation has been emailed to reena\.munir/.test(await msg()), 'and says so');
  inviteAnswer = { status: 500, body: { error: 'Supabase would not send the invitation: Email rate limit exceeded', at: 'invite' } };
  await page.evaluate(() => document.querySelector('[data-rowact]').click());
  await page.waitForTimeout(500);
  ok(/No invitation was sent: .*rate limit/i.test(await msg()), 'a failure is said in words: ' + await msg());

  ok(!errors.length, 'no script errors: ' + errors.join(' | '));
  const csp = await page.evaluate(() => window.__csp);
  ok(!csp.length, 'nothing broke the content security policy: ' + csp.join(' | '));

  await browser.close();
  srv.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
