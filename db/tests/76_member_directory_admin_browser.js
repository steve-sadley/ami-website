/* The member directory (0071, admin 53), in a browser under the admin app's
   real policy.

   What must hold: it is a table with every contact detail; the tabs count;
   search reaches addresses and notes; words from the database are words, not
   markup; the notes dialog lists notes, offers delete only on your own (or to
   a super user) and sends only the words when adding one (the database stamps
   the writer); a delete the database refused says so; Export records the
   export FIRST and downloads nothing if that fails; the file is a real .xlsx
   holding exactly the rows on screen, every note in full, and no cell that
   Excel would run as a formula.

   Run:  node tests/76_member_directory_admin_browser.js [path-to-admin]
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
window.__failLog = false;
const D = (o) => Object.assign({ is_active:true, status:'current', post_nominals:null, preferred_email:'work',
  private_email:null, mobile:null, business_address:null, home_address:null, employer:null, current_job_title:null,
  joined_on:'2020-01-01', has_account:true, notes_count:0, last_note:null, last_note_at:null, grade:'Member' }, o);
const ROWS = {
  admin_member_directory: [
    D({ id:'m1', membership_number:'010524', given_name:'Ann', family_name:'Able', work_email:'ann@work.test',
        private_email:'ann@home.test', preferred_email:'private', contact_email:'ann@home.test', mobile:'07700 900001',
        business_address:'Unit 1, Stretton, DE13 0BY', home_address:'1 High Street, Burton, DE14 1AA',
        employer:'Able Ltd', current_job_title:'Director', notes_count:2,
        last_note:'=HYPERLINK("http://evil.test","click")', last_note_at:'2026-12-01T10:00:00Z' }),
    D({ id:'m2', membership_number:'020524', given_name:'<img src=x id=pwn>', family_name:'Baker', work_email:'b@work.test',
        contact_email:'b@work.test' }),
    D({ id:'m3', membership_number:'030524', given_name:'Cal', family_name:'Cole', work_email:'cal@work.test',
        contact_email:'cal@work.test', is_active:false, status:'lapsed', home_address:'9 Quiet Lane, Leek' }),
  ],
  admin_member_notes: [
    { id:'n1', member_id:'m1', body:'=HYPERLINK("http://evil.test","click")', created_at:'2026-12-01T10:00:00Z', written_by:'Olive Office', mine:true },
    { id:'n2', member_id:'m1', body:'Rang about renewal.', created_at:'2026-11-20T09:00:00Z', written_by:'Sam Someone', mine:false },
  ],
  member_notes: [],
};
function table(name){
  let rows = (ROWS[name] || []).slice();
  const q = new Proxy({}, { get(_, p){
    if (p === 'then') return r => res(rows).then(r);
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
    if (fn === 'whoami') return res([{ person_id:'p1', given_name:'Olive', family_name:'Office', roles:['membership'] }]);
    if (fn === 'record_member_export') {
      window.__w.push(['rpc', fn, args]);
      return window.__failLog ? res(null, { message: 'Only membership staff may export the member directory.' }) : res(null);
    }
    return res([]);
  },
  auth: {
    getSession: () => res({ session: { access_token:'T', user: { id:'u1', email:'office@test.invalid' } } }),
    getUser: () => res({ user: { id:'u1', email:'office@test.invalid' } }),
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
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await page.waitForTimeout(900);
  const nav = n => page.evaluate(n => [...document.querySelectorAll('#nav button')].find(b => b.textContent === n).click(), n);
  const msg = () => page.evaluate(() => document.getElementById('msg').textContent.trim());
  const w = () => page.evaluate(() => window.__w);
  const tab = k => page.evaluate(k => document.querySelector(`[data-tab="${k}"]`).click(), k);

  // ---- 1. The screen is there for the membership role, as a table --------------
  ok(await page.evaluate(() => [...document.querySelectorAll('#nav button')].some(b => b.textContent === 'Member directory')),
     'Member directory is on the menu for membership staff');
  await nav('Member directory');
  await page.waitForTimeout(500);
  const t = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('table.dir th')].map(h => h.textContent),
    rows: document.querySelectorAll('table.dir tbody tr').length,
    first: document.querySelector('table.dir tbody tr').textContent.replace(/\s+/g, ' '),
    tabs: [...document.querySelectorAll('[data-tab]')].map(b => b.textContent.replace(/\s+/g, ' ').trim()),
    exp: document.getElementById('qExport') && document.getElementById('qExport').textContent }));
  ok(t.heads.join('|') === 'Member|Emails|Mobile|Business address|Home address|Employer|Notes', 'a table with the contact columns: ' + t.heads.join(', '));
  ok(t.rows === 2, 'the Active tab shows the two active members');
  ok(/ann@work\.test work/.test(t.first) && /ann@home\.test private, used/.test(t.first),
     'both emails show, with the one AMI writes to marked');
  ok(/07700 900001/.test(t.first) && /Unit 1, Stretton/.test(t.first) && /1 High Street, Burton/.test(t.first),
     'with the mobile and both addresses');
  ok(/2 notes/.test(t.first), 'and the latest note with how many there are');
  ok(t.tabs.join('|') === 'Active 2|Inactive 1|No phone or address 1|With notes 1|Everyone 3', 'the tabs count: ' + t.tabs.join(', '));
  ok(t.exp === 'Export 2 to Excel', 'the export button says how many rows it will take');
  ok(!(await page.$('#pwn')), 'a name holding markup is shown as words, not run');

  // ---- 2. Search reaches the addresses ----------------------------------------
  await tab('all');
  await page.fill('#qSearch', 'Quiet Lane');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelectorAll('table.dir tbody tr').length) === 1, 'search finds a member by their home address');
  await page.fill('#qSearch', '');
  await page.waitForTimeout(200);

  // ---- 3. Notes -----------------------------------------------------------------
  await page.click('[data-notes="m1"]');
  await page.waitForTimeout(400);
  const nd = await page.evaluate(() => ({ items: document.querySelectorAll('.note-item').length,
    dels: document.querySelectorAll('[data-delnote]').length,
    del: document.querySelector('[data-delnote]') && document.querySelector('[data-delnote]').dataset.delnote,
    text: document.querySelector('.notes-list').textContent }));
  ok(nd.items === 2 && /Olive Office/.test(nd.text) && /Sam Someone/.test(nd.text), 'the notes are listed with who wrote them');
  ok(nd.dels === 1 && nd.del === 'n1', 'delete is offered only on your own note');
  await page.click('[data-delnote="n1"]');
  await page.waitForTimeout(400);
  ok(/was not deleted/.test(await page.evaluate(() => document.getElementById('mMsg').textContent)),
     'a delete the database refused says so, rather than pretending');
  await page.fill('#m_note', '   ');
  await page.click('#mOk');
  await page.waitForTimeout(200);
  ok(/Write the note first/.test(await page.evaluate(() => document.getElementById('mMsg').textContent)), 'an empty note is not sent');
  await page.fill('#m_note', 'Prefers phone calls.');
  await page.click('#mOk');
  await page.waitForTimeout(400);
  const ins = (await w()).find(x => x[0] === 'member_notes' && x[1] === 'insert');
  ok(ins && JSON.stringify(Object.keys(ins[2]).sort()) === '["body","member_id"]' && ins[2].body === 'Prefers phone calls.',
     'adding a note sends only the member and the words; the database names the writer');

  // ---- 4. Export: recorded first, nothing if it cannot be recorded --------------
  await tab('active');
  await page.evaluate(() => { window.__failLog = true; });
  let downloaded = false;
  page.once('download', () => { downloaded = true; });
  await page.click('#qExport');
  await page.waitForTimeout(600);
  ok(!downloaded && /could not be recorded/.test(await msg()), 'if the export cannot be recorded, nothing is downloaded');
  await page.evaluate(() => { window.__failLog = false; window.__w = []; });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('#qExport')]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ami-dir-')), dl.suggestedFilename());
  await dl.saveAs(file);
  const calls = await w();
  ok(calls[0] && calls[0][1] === 'record_member_export' && calls[0][2].p_rows === 2 && /Active/.test(calls[0][2].p_what),
     'the export is recorded first, with how many rows and which tab');
  ok(/^AMI-member-directory-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()), 'the file is named for the day: ' + dl.suggestedFilename());
  ok(/Exported 2 members/.test(await msg()), 'and the office is told');

  // ---- 5. The file is a real workbook with the right contents --------------------
  const read = execFileSync('python3', ['-c', `
import zipfile, sys, json, re
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
s = z.read('xl/worksheets/sheet1.xml').decode()
rows = re.findall(r'<row r="(\\d+)">(.*?)</row>', s, re.S)
cells = [[re.sub(r'&quot;','"',re.sub(r'&amp;','&',re.sub(r'&lt;','<',t))) for t in re.findall(r'<t xml:space="preserve">(.*?)</t>', r[1], re.S)] for r in rows]
print(json.dumps({'bad': bad, 'names': z.namelist(), 'rows': cells, 'formula': '<f>' in s, 'types': sorted(set(re.findall(r'<c [^>]* t="(\\w+)"', s)))}))
`, file]).toString();
  const x = JSON.parse(read);
  ok(x.bad === null && x.names.includes('xl/workbook.xml') && x.names.includes('[Content_Types].xml'), 'the file is a sound .xlsx');
  ok(x.rows.length === 3, 'it holds the header and exactly the two rows on screen');
  ok(x.rows[0][0] === 'Membership number' && x.rows[0].includes('Home address') && x.rows[0].includes('Notes'), 'the header names the columns');
  const ann = x.rows.find(r => r[0] === '010524');
  ok(ann && ann.includes('ann@home.test') && ann.includes('1 High Street, Burton, DE14 1AA') && ann.includes('07700 900001'),
     'a row carries the emails, mobile and addresses');
  const notes = ann ? ann[ann.length - 1] : '';
  ok(/Olive Office: =HYPERLINK/.test(notes) && /Sam Someone: Rang about renewal\./.test(notes), 'every note goes in, in full, with who wrote it');
  ok(!x.formula && x.types.every(t => t === 'inlineStr'), 'no cell is a formula: a note beginning = stays words');
  ok(!x.rows.some(r => r[0] === '030524'), 'the lapsed member, not on screen, is not in the file');

  ok(!errors.length, 'no script errors: ' + errors.join(' | '));
  const csp = await page.evaluate(() => window.__csp);
  ok(!csp.length, 'nothing broke the content security policy: ' + csp.join(' | '));

  await browser.close();
  srv.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
