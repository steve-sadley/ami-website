# Seminar recordings CPD page

Live at https://ami-cpd-webinar.pages.dev (Cloudflare Pages project `ami-cpd-webinar`).

Built 29 November 2026 so members who missed the AMI online seminar of
26 November 2026 can earn its CPD before the new website goes live. Each of
the three recordings (Cherrie, Emery, Lord) has five questions. 80% (four of
five) passes and earns 1 core point. Two attempts per recording per email
address. A pass emails the member and matthew.boulton@ami.uk.com, who adds the
point to the member's record.

| File | What it is |
| --- | --- |
| `questions.js` | The videos, questions AND answers. Bundled into the Worker, never served. |
| `public/_worker.js` | `/api/questions` (no answers), `/api/status`, `/api/submit` (marks, records, emails). |
| `public/index.html`, `app.js`, `style.css` | The page. Knows no answers. |
| `public/_headers` | CSP; only youtube-nocookie.com may be framed. |
| `wrangler.toml` | Bindings: KV `ami-cpd-webinar-attempts`, sender, office address. |
| `test/worker.spec.mjs` | 27 checks on the Worker. `node cpd-webinar/test/worker.spec.mjs` |
| `test/page.spec.mjs` | 16 checks in Chromium at 1440 and 420. |

## The one secret

`SMTP2GO_API_KEY`, the same key as the AMI site's `SMTP2GO_KEY`, set in the
dashboard on `ami-cpd-webinar` (Settings, Variables and Secrets, type Secret),
then the Deploy workflow run again, because Pages reads bindings at deploy.
Until it is set, `/api/submit` answers 503 and records nothing.

## Resetting somebody's attempts

Cloudflare, KV, `ami-cpd-webinar-attempts`, delete the key
`attempt:ami-seminar-2026-11-26:<video>:<email>` where video is `cherrie`,
`emery` or `lord`.

## In January

Load the same three videos and questions into "CPD to read and watch" on the
new site (0041) with event key `ami-seminar-2026-11-26`, and retire this page.
