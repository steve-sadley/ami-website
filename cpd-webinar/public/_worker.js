// =============================================================================
// AMI seminar recordings: watch, answer, earn CPD
//
// The Pages project ami-cpd-webinar. This Worker serves the page's three
// endpoints and hands everything else to the static files.
//
//   GET  /api/questions   the three videos and their questions, WITHOUT the
//                         answers. The answers are in ../questions.js, which is
//                         bundled into this Worker and is not a file the site
//                         serves, so the page cannot give them away.
//   POST /api/status      { email } -> how this address has got on with each video
//   POST /api/submit      { name, email, number, video, answers } -> marks one
//                         video, records the attempt, emails the member and the
//                         office, and answers with the result
//
// The rules, all decided here and not in the browser:
//   - each video is marked on its own; 80% passes; a pass earns 1 core point
//   - two attempts per video per email address, and none after a pass
//   - the attempt is recorded BEFORE any email is sent, so a mail failure can
//     never hand somebody a free extra attempt
//
// It awards nothing itself. The office email tells Matthew what to add to the
// member's record, because the new website, which can award points directly,
// does not go live until January.
//
// Bindings (wrangler.toml, beside this folder):
//   ATTEMPTS        KV namespace ami-cpd-webinar-attempts
//   FROM_EMAIL      no-reply@ami.uk.com
//   FROM_NAME       AMI CPD
//   ADMIN_EMAIL     matthew.boulton@ami.uk.com
//   SITE_URL        https://ami-cpd-webinar.pages.dev
// Secret, set in the Cloudflare dashboard and NEVER in this repository:
//   SMTP2GO_API_KEY the same SMTP2GO key as the AMI site uses. Until it is set,
//                   /api/submit refuses (503) and records nothing.
// =============================================================================

import { EVENT, VIDEOS } from '../questions.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');

    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      if (path === '/api/questions' && request.method === 'GET') return questions();
      if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

      // Only this site's own page may post here.
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return json({ error: 'Not from this site.' }, 403);

      let body;
      try { body = await request.json(); } catch { return json({ error: 'That was not readable.' }, 400); }

      if (path === '/api/status') return status(body, env);
      if (path === '/api/submit') return submit(body, env, url.origin);
      return json({ error: 'Not found.' }, 404);
    } catch (err) {
      // Never a 502 or 504: Cloudflare would swap the body for its own page.
      console.error('cpd-webinar: threw', err && err.stack || err);
      return json({ error: 'Something went wrong on our side. Please try again in a minute.' }, 500);
    }
  },
};

// -----------------------------------------------------------------------------
// The questions, with the answers taken out
// -----------------------------------------------------------------------------
function questions() {
  const videos = VIDEOS.map(v => ({
    id: v.id, title: v.title, speaker: v.speaker, role: v.role, youtube: v.youtube,
    questions: v.questions.map(q => ({ q: q.q, opts: q.opts })),
  }));
  const { code, title, subtitle, pointsPerVideo, pointType, passMark, maxAttempts, closes, closesText } = EVENT;
  return json({ event: { code, title, subtitle, pointsPerVideo, pointType, passMark, maxAttempts, closes, closesText,
                         closed: isClosed() }, videos },
              200, { 'Cache-Control': 'public, max-age=300' });
}

const isClosed = (now = Date.now()) => now > Date.parse(EVENT.closes);

// -----------------------------------------------------------------------------
// Where an address has got to
// -----------------------------------------------------------------------------
async function status(body, env) {
  const email = cleanEmail(body.email);
  if (!email) return json({ error: 'Please enter a valid email address.' }, 400);
  const out = {};
  for (const v of VIDEOS) {
    const rec = await readRecord(env, v.id, email);
    out[v.id] = summary(rec);
  }
  return json({ videos: out });
}

function summary(rec) {
  if (!rec) return { attempts: 0, passed: false, left: EVENT.maxAttempts };
  const best = rec.attempts.reduce((b, a) => (a.percentage > b ? a.percentage : b), 0);
  return {
    attempts: rec.attempts.length,
    passed: !!rec.passed,
    best,
    left: rec.passed ? 0 : Math.max(EVENT.maxAttempts - rec.attempts.length, 0),
  };
}

// -----------------------------------------------------------------------------
// Mark one video
// -----------------------------------------------------------------------------
async function submit(body, env, origin) {
  // A field no person sees. Anything in it is a robot: answer as if all is well.
  if (body.website) return json({ ok: true, ignored: true });

  // Without the mail key nobody would tell the office about a pass, so the
  // point would be lost. Refuse before anything is recorded or used up.
  if (isClosed())
    return json({ error: `This closed on ${EVENT.closesText}, so no more points can be earned here.` }, 410);

  if (!env.SMTP2GO_API_KEY)
    return json({ error: 'The assessment is not open yet. Please try again later today.' }, 503);

  const name = cleanLine(body.name, 120);
  const email = cleanEmail(body.email);
  const number = cleanLine(body.number, 20);
  if (!name || name.length < 2) return json({ error: 'Please enter your full name.' }, 400);
  if (!email) return json({ error: 'Please enter a valid email address.' }, 400);

  const video = VIDEOS.find(v => v.id === body.video);
  if (!video) return json({ error: 'That video was not recognised.' }, 400);

  const answers = Array.isArray(body.answers) ? body.answers : [];
  if (answers.length !== video.questions.length ||
      answers.some((a, i) => !Number.isInteger(a) || a < 0 || a >= video.questions[i].opts.length))
    return json({ error: 'Please answer every question.' }, 400);

  const rec = (await readRecord(env, video.id, email)) ||
              { video: video.id, email, attempts: [], passed: false };
  if (rec.passed)
    return json({ error: 'You have already passed this one, so the point is on its way.', status: summary(rec) }, 409);
  if (rec.attempts.length >= EVENT.maxAttempts)
    return json({ error: 'You have used both attempts at this one.', status: summary(rec) }, 409);

  // Mark it.
  const detail = video.questions.map((q, i) => ({
    question: q.q,
    chosen: q.opts[answers[i]],
    right: q.opts[q.correct],
    correct: answers[i] === q.correct,
  }));
  const score = detail.filter(d => d.correct).length;
  const total = detail.length;
  const percentage = Math.round((score / total) * 100);
  const passed = score >= Math.ceil(total * EVENT.passMark / 100);
  const at = new Date().toISOString();

  // Record first, email second.
  rec.name = name;
  if (number) rec.number = number;
  rec.attempts.push({ at, score, total, percentage, passed });
  if (passed) { rec.passed = true; rec.passedAt = at; }
  await env.ATTEMPTS.put(key(video.id, email), JSON.stringify(rec));

  const left = passed ? 0 : Math.max(EVENT.maxAttempts - rec.attempts.length, 0);
  const result = { name, email, number: rec.number || '', video, score, total, percentage, passed,
                   attempt: rec.attempts.length, left, at, detail };

  const [m, o] = await Promise.all([
    send(env, { to: email, replyTo: env.ADMIN_EMAIL, subject: memberSubject(result),
                html: memberHtml(result, origin, env), text: memberText(result, env) }),
    send(env, { to: env.ADMIN_EMAIL, replyTo: email, subject: officeSubject(result),
                html: officeHtml(result, origin), text: officeText(result) }),
  ]);
  const mailed = { member: m, office: o };
  if (!o) console.error('cpd-webinar: the office email failed for', email, video.id, passed ? 'PASSED' : 'not passed');

  return json({
    ok: true, score, total, percentage, passed, left,
    points: passed ? EVENT.pointsPerVideo : 0,
    mailed: mailed.member,
    status: summary(rec),
  });
}

// -----------------------------------------------------------------------------
// Storage
// -----------------------------------------------------------------------------
const key = (videoId, email) => `attempt:${EVENT.code}:${videoId}:${email}`;

async function readRecord(env, videoId, email) {
  const raw = await env.ATTEMPTS.get(key(videoId, email));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// -----------------------------------------------------------------------------
// Small helpers
// -----------------------------------------------------------------------------
function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

function cleanEmail(e) {
  const s = String(e || '').trim().toLowerCase();
  return /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/.test(s) ? s : '';
}

// A name goes into a Subject line, so carriage returns and angle brackets go.
function cleanLine(s, max) {
  return String(s || '').replace(/[\r\n<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const when = iso => new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'long', timeStyle: 'short' });

async function send(env, { to, replyTo, subject, html, text }) {
  try {
    const res = await fetch('https://api.smtp2go.com/v3/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Smtp2go-Api-Key': String(env.SMTP2GO_API_KEY).trim(), accept: 'application/json' },
      body: JSON.stringify({
        sender: `${env.FROM_NAME || 'AMI CPD'} <${env.FROM_EMAIL}>`,
        to: [to], subject, html_body: html, text_body: text,
        custom_headers: replyTo ? [{ header: 'Reply-To', value: replyTo }] : [],
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || (out.data && out.data.error)) { console.error('cpd-webinar: SMTP2GO refused', JSON.stringify(out)); return false; }
    return true;
  } catch (err) {
    console.error('cpd-webinar: SMTP2GO unreachable', err.message);
    return false;
  }
}

// -----------------------------------------------------------------------------
// The emails
// -----------------------------------------------------------------------------
function frame(origin, strap, inner) {
  return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1A1A1A;margin:0;padding:20px;background:#F5F5F5;">
<div style="max-width:660px;margin:0 auto;background:#FFFFFF;">
  <div style="background:#000000;color:#FFFFFF;padding:20px;border-bottom:4px solid #E40613;text-align:center;">
    <img src="${origin}/ami-logo.png" alt="AMI" width="150" style="display:inline-block;background:#FFFFFF;padding:6px 10px;border-radius:4px;margin-bottom:10px;">
    <h1 style="margin:0;font-size:19px;">ASBESTOS MANAGEMENT INSTITUTE</h1>
    <p style="margin:4px 0 0 0;font-size:13px;opacity:.85;">${esc(strap)}</p>
  </div>
  <div style="padding:24px;">${inner}</div>
  <div style="padding:14px 24px;background:#F5F5F5;font-size:12px;color:#808080;text-align:center;">Sent automatically by the AMI CPD assessment for the seminar recordings.</div>
</div></body></html>`;
}

const plural = n => (n === 1 ? 'point' : 'points');

function memberSubject(r) {
  return r.passed
    ? `You passed: ${r.video.speaker} (${r.percentage}%), ${EVENT.pointsPerVideo} AMI CPD ${plural(EVENT.pointsPerVideo)}`
    : `Your result: ${r.video.speaker} (${r.percentage}%)`;
}

function memberLines(r, env) {
  const need = Math.ceil(r.total * EVENT.passMark / 100);
  if (r.passed) return [
    `You scored ${r.score} out of ${r.total} (${r.percentage}%) and passed.`,
    `You have earned ${EVENT.pointsPerVideo} ${EVENT.pointType} AMI CPD ${plural(EVENT.pointsPerVideo)}. The AMI office has been told and will add it to your CPD record.`,
  ];
  if (r.left > 0) return [
    `You scored ${r.score} out of ${r.total} (${r.percentage}%). The pass mark is ${need} out of ${r.total}, so this was not a pass.`,
    `You have one more attempt. Watch the recording again, then answer the questions at ${env.SITE_URL || ''}.`,
  ];
  return [
    `You scored ${r.score} out of ${r.total} (${r.percentage}%). The pass mark is ${need} out of ${r.total}, so this was not a pass.`,
    `That was your last attempt at this recording, so no point can be awarded for it. If you think something has gone wrong, reply to this email and the AMI office will look into it.`,
  ];
}

function memberHtml(r, origin, env) {
  const colour = r.passed ? '#1B5E20' : '#E40613';
  const [a, b] = memberLines(r, env);
  return frame(origin, EVENT.title, `
    <p style="margin:0 0 12px 0;">Dear ${esc(r.name)},</p>
    <p style="margin:0 0 16px 0;">Thank you for answering the questions on <b>${esc(r.video.title)}</b> by ${esc(r.video.speaker)}.</p>
    <div style="text-align:center;padding:18px;background:${r.passed ? '#E8F5E9' : '#FFEBEE'};border-radius:4px;margin-bottom:18px;">
      <div style="color:${colour};font-size:20px;font-weight:700;">${r.passed ? 'Passed' : 'Not passed'}</div>
      <div style="font-size:32px;font-weight:700;margin:6px 0;">${r.score} / ${r.total}</div>
      <div style="font-size:14px;color:#555;">${r.percentage}%, pass mark ${EVENT.passMark}%</div>
    </div>
    <p style="margin:0 0 12px 0;">${esc(a)}</p>
    <p style="margin:0 0 12px 0;">${esc(b)}</p>
    <p style="margin:20px 0 0 0;">Kind regards,<br><b>The Asbestos Management Institute</b></p>`);
}

function memberText(r, env) {
  return [`Dear ${r.name},`, '',
    `Thank you for answering the questions on "${r.video.title}" by ${r.video.speaker}.`, '',
    ...memberLines(r, env), '', 'Kind regards,', 'The Asbestos Management Institute'].join('\n');
}

function officeSubject(r) {
  return r.passed
    ? `CPD to add: ${r.name}, ${EVENT.pointsPerVideo} core, ${r.video.speaker} recording`
    : `CPD attempt, not passed: ${r.name}, ${r.video.speaker} recording (${r.left} left)`;
}

function officeAction(r) {
  return r.passed
    ? `Add ${EVENT.pointsPerVideo} ${EVENT.pointType} CPD ${plural(EVENT.pointsPerVideo)} to this member's record for watching "${r.video.title}" (seminar of 26 November 2026). Check first that they are an AMI member and did not attend the seminar live: anyone who attended already receives the 3 points for it.`
    : `Nothing to add. ${r.left > 0 ? 'They have one attempt left.' : 'That was their last attempt at this recording.'}`;
}

function officeHtml(r, origin) {
  const colour = r.passed ? '#1B5E20' : '#E40613';
  const row = (k, v) => `<tr><td style="padding:6px 10px;background:#F5F5F5;width:170px;"><b>${k}</b></td><td style="padding:6px 10px;">${v}</td></tr>`;
  const answers = r.detail.map((d, i) => `
    <tr><td style="padding:6px 10px;border-bottom:1px solid #E8E8E8;vertical-align:top;font-size:13px;">
      <b>Q${i + 1}.</b> ${esc(d.question)}<br>
      <span style="color:#555;">Chosen: ${esc(d.chosen)}</span><br>
      <span style="color:#555;">Correct: ${esc(d.right)}</span></td>
    <td style="padding:6px 10px;border-bottom:1px solid #E8E8E8;text-align:right;vertical-align:top;font-weight:700;color:${d.correct ? '#1B5E20' : '#E40613'};">${d.correct ? '&#10003;' : '&#10007;'}</td></tr>`).join('');
  return frame(origin, 'Seminar recording CPD: result for the office', `
    <h2 style="color:${colour};margin:0 0 12px 0;font-size:20px;">${r.passed ? 'Passed' : 'Not passed'}: ${esc(r.video.speaker)}</h2>
    <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
      ${row('Name', esc(r.name))}
      ${row('Email', esc(r.email))}
      ${row('Membership number', esc(r.number || 'not given'))}
      ${row('Recording', esc(r.video.title))}
      ${row('Score', `${r.score} / ${r.total} (${r.percentage}%)`)}
      ${row('Attempt', `${r.attempt} of ${EVENT.maxAttempts}`)}
      ${row('Submitted', esc(when(r.at)))}
    </table>
    <div style="background:${r.passed ? '#E8F5E9' : '#FFEBEE'};border-left:4px solid ${colour};padding:12px 16px;margin-bottom:20px;"><b>Action:</b> ${esc(officeAction(r))}</div>
    <h3 style="color:#E40613;border-bottom:2px solid #E40613;padding-bottom:4px;font-size:15px;">Answers</h3>
    <table style="width:100%;border-collapse:collapse;">${answers}</table>`);
}

function officeText(r) {
  const lines = [
    `${r.passed ? 'PASSED' : 'NOT PASSED'}: ${r.video.speaker} recording`, '',
    `Name:              ${r.name}`,
    `Email:             ${r.email}`,
    `Membership number: ${r.number || 'not given'}`,
    `Recording:         ${r.video.title}`,
    `Score:             ${r.score} / ${r.total} (${r.percentage}%)`,
    `Attempt:           ${r.attempt} of ${EVENT.maxAttempts}`,
    `Submitted:         ${when(r.at)}`, '',
    `ACTION: ${officeAction(r)}`, '', 'Answers:',
  ];
  r.detail.forEach((d, i) => lines.push(`Q${i + 1}. ${d.question}`, `   Chosen:  ${d.chosen}`, `   Correct: ${d.right}`, `   ${d.correct ? 'RIGHT' : 'WRONG'}`, ''));
  return lines.join('\n');
}
