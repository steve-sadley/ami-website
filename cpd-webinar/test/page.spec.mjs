// Serves public/ through the real Worker (stub KV, no mail) and drives the
// page in Chromium. node cpd-webinar/test/page.spec.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import worker from '../public/_worker.js';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node-tools/node_modules/playwright');

const root = new URL('../public/', import.meta.url).pathname;
const store = new Map();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
// The real _headers CSP, so the page is checked under it.
const csp = fs.readFileSync(root + '_headers', 'utf8').match(/Content-Security-Policy: (.*)/)[1];
const env = {
  ATTEMPTS: { get: async k => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } },
  ASSETS: { fetch: async req => {
    let p = new URL(req.url).pathname; if (p === '/') p = '/index.html';
    const f = path.join(root, p);
    if (!fs.existsSync(f) || p.startsWith('/_')) return new Response('nf', { status: 404 });
    return new Response(fs.readFileSync(f), { headers: { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Content-Security-Policy': csp } });
  } },
  FROM_EMAIL: 'a@b.c', ADMIN_EMAIL: 'o@test.invalid', SMTP2GO_API_KEY: 'k',
};
globalThis.fetch = async () => new Response('{"data":{}}');
const srv = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://127.0.0.1:8789' + req.url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8789);


const FAKE_YT = `
window.__plays = {};
window.YT = { Player: function (el, o) {
  var f = document.createElement('iframe'); f.src = 'about:blank'; el.replaceWith(f);
  var id = o.videoId, t = 0;
  this.getIframe = function () { return f; };
  this.getDuration = function () { return 12; };
  this.getPlayerState = function () { return window.__plays[id] ? 1 : 2; };
  this.getCurrentTime = function () { if (window.__plays[id]) t += (window.__plays[id] === 'seek' ? 4 : 0.6); return t; };
  setTimeout(function () { o.events.onReady(); }, 50);
} };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();`;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux/chrome', args: ['--no-sandbox'] }).catch(() => chromium.launch({ args: ['--no-sandbox'] }));
for (const [w, h] of [[1440, 900], [420, 860]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/youtube/.test(m.text())) errs.push(m.text()); });
  await page.route('https://www.youtube.com/iframe_api', r => r.fulfill({ status: 200, body: FAKE_YT, contentType: 'text/javascript' }));
  await page.goto('http://127.0.0.1:8789/');
  await page.click('#go'); ok((await page.textContent('#whoerr')).includes('full name'), 'asks for a name');
  await page.fill('#name', 'Pat Tester'); await page.fill('#email', `pat${w}@test.invalid`); await page.fill('#number', '010101');
  await page.click('#go');
  await page.waitForSelector('#v-lord', { state: 'attached' });
  ok(await page.locator('.video').count() === 3, 'three recordings drawn');
  ok(await page.locator('#v-cherrie iframe').count() === 1, 'Cherrie player drawn');
  // Folded: the first is open, the other two closed, and the tally shows three.
  ok(await page.locator('#p-cherrie').isVisible() && !(await page.locator('#p-emery').isVisible()) && !(await page.locator('#p-lord').isVisible()), 'only the first recording open');
  ok(await page.locator('[role=tab]').count() === 3, 'three tabs');
  ok(!(await page.locator('#details').isVisible()), 'details form hidden once past it');
  ok(await page.locator('#v-cherrie .badge').evaluate(b => getComputedStyle(b).borderRadius !== '0px'), 'badge styled');
  ok(await page.locator('[role=tab]').evaluateAll(ts => ts[0].getBoundingClientRect().top === ts[2].getBoundingClientRect().top), 'tabs side by side');
  ok((await page.locator('#v-lord .eyebrow').textContent()) === 'Recording 3 of 3', 'says 3 of 3');
  await page.locator('#t-cherrie').focus(); await page.keyboard.press('ArrowLeft');
  ok(await page.locator('#p-lord').isVisible() && !(await page.locator('#p-cherrie').isVisible()), 'arrow key changes tab');
  ok(await page.locator('#t-lord').getAttribute('aria-selected') === 'true', 'aria-selected set');
  // Locked until watched.
  const card = page.locator('#v-lord');
  ok(await card.locator('fieldset.qs').evaluate(f => f.disabled && f.hidden), 'questions hidden before watching');
  ok(await card.locator('.question').first().evaluate(q => !q.checkVisibility()), 'no question shows before watching');
  ok((await card.locator('.gate .note').textContent()).includes('whole recording'), 'says why it is locked');
  await page.evaluate(() => { window.__plays.aq1vk9YhhWw = true; });
  await card.locator('.question').first().waitFor({ state: 'visible', timeout: 15000 });
  ok(!(await card.locator('fieldset.qs').evaluate(f => f.disabled || f.hidden)), 'questions appear after the whole recording');
  // Skipping through in jumps never opens them.
  await page.evaluate(() => { window.__plays.cPoT30aDXHo = 'seek'; });
  await page.waitForTimeout(2500);
  ok(await page.locator('#v-emery fieldset.qs').evaluate(f => f.disabled && f.hidden), 'other recordings stay hidden');
  await page.screenshot({ path: `/tmp/webinar-${w}.png`, fullPage: true });
  // A missing answer is caught before sending.
  await card.locator('button[type=submit]').click();
  ok((await card.locator('.err').textContent()).includes('question 1'), 'missing answer caught');
  // Answer: first option on every question (Lord answers are 1,2,2,2,1 so this fails).
  for (let q = 0; q < 5; q++) await card.locator(`input[name="lord-q${q}"]`).first().check();
  await card.locator('button[type=submit]').click();
  await card.locator('.result.fail').waitFor();
  ok((await card.locator('.badge').textContent()) === '1 attempt left', 'badge after a fail');
  await card.getByText('Try again').click();
  const key = [1, 2, 2, 2, 1];
  for (let q = 0; q < 5; q++) await card.locator(`input[name="lord-q${q}"]`).nth(key[q]).check();
  await card.locator('button[type=submit]').click();
  await card.locator('.result.pass').waitFor();
  ok((await card.locator('.badge').textContent()) === 'Passed, 1 point', 'badge after a pass');
  ok((await page.locator('.tally-head').textContent()).includes('1 of 3 points'), 'tally counts the pass');
  await card.getByText('Go to the next recording').click();
  ok(await page.locator('#p-cherrie').isVisible() && !(await page.locator('#p-lord').isVisible()), 'next recording opens');
  await page.screenshot({ path: `/tmp/webinar-${w}-fold.png`, fullPage: true });
  // Reload: the pass is remembered by the server.
  await page.reload(); await page.click('#go'); await page.waitForSelector('#v-lord', { state: 'attached' });
  await page.locator('#t-lord').click();
  ok(await page.locator('#v-lord .result.pass').count() === 1, 'pass shown after reload');
  ok(await page.locator('#v-lord iframe').count() === 1, 'passed recording still plays');
  // Nothing a visitor typed became markup.
  ok(errs.length === 0, 'no page errors or CSP reports: ' + errs.join(' | '));
  await page.screenshot({ path: `/tmp/webinar-${w}-done.png`, fullPage: true });
  await page.close();
}
await browser.close(); srv.close();
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
