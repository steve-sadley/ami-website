# AMI website: project handover

Last updated: 2 December 2026, 12:55. Sixteen sessions.

RULE FOR HANDOVERS, confirmed by Steve on 31 July 2026 and repeated after it was
missed. Follow this EVERY time:

- Every handover MUST be delivered as a downloadable Word .docx. Never as text in
  the chat, never as a .md file, and never only written into the project.
- Deliver it WITHOUT BEING ASKED AGAIN. Any time this note is updated, or any
  time a session is wrapping up, produce the .docx and send it.
- It needs no branding. `pandoc handover.md -o AMI-Website-Handover.docx` is
  enough. No table of contents.
- Keep the markdown copy in the project at `claude/ami-website-handover.md`,
  and at `handover.md` in the repo.

# NEW ON 29 NOVEMBER: SEMINAR RECORDINGS CPD PAGE (LIVE)

https://ami-cpd-webinar.pages.dev, Cloudflare Pages project `ami-cpd-webinar`,
code in `cpd-webinar/` in the repo, deployed by the `webinar` job in
`deploy.yml`. Built so members who missed the AMI online seminar of 26
November 2026 can earn its CPD before the new site goes live. Tested end to
end by Steve at 15:25: both emails delivered (member and
matthew.boulton@ami.uk.com). That test pass on the Emery recording is Steve's
and Matthew should NOT add a point for it.

- Three tabs, one per recording (YouTube UYlQKS_a5mQ Cherrie, cPoT30aDXHo
  Emery, aq1vk9YhhWw Lord). Five questions each, written from the transcript.
- The questions are HIDDEN until the whole recording has played (Steve's
  choice; he first said "110%", read as 100%). Each second counted once, read
  four times a second, a jump counts nothing, any speed counts, last three
  seconds allowed. Progress kept in the browser per email and recording. A
  browser gate, not proof.
- Marking is in the Worker (`public/_worker.js`); the answers are in
  `questions.js`, bundled in and never served. 80% (4 of 5) passes, 1 core
  point per recording, two attempts per recording per email, none after a
  pass. Recorded in KV `ami-cpd-webinar-attempts` (id
  b8da99989a654dc0aef2117e797288b7) BEFORE any email.
- Every attempt emails the member and Matthew. A pass tells Matthew to add the
  point after checking they are a member and did not attend live.
- Secret `SMTP2GO_API_KEY` set by Steve in the dashboard; without it
  `/api/submit` answers 503 and records nothing. Sent from no-reply@ami.uk.com.
- Tests: `node cpd-webinar/test/worker.spec.mjs` (30) and
  `node cpd-webinar/test/page.spec.mjs` (48, Chromium, stand-in YouTube
  player). Both seen to fail with their rules removed.
- Reset an attempt: KV key
  `attempt:ami-seminar-2026-11-26:<cherrie|emery|lord>:<email>`.
- CLOSES 28 FEBRUARY 2027 (enforced in the Worker, 410 after). Then load the same videos and questions into "CPD to read and watch"
  (0041) with event key `ami-seminar-2026-11-26` if wanted, and retire this page. 0041
  has `vimeo_id` only and the /learn watcher speaks Vimeo, so YouTube support
  is needed there first, or the recordings move to Vimeo.

Lesson: a stylesheet edit cut out a block of rules and the browser suite still
passed; the screenshots showed it. Two checks now cover it (details form
hidden, badge styled). Look at the screenshots, not just the count.

Also on 29 November: the four members Steve put back into Dynamics came
through on the sync of 22 November, but Jason Bennett and Jamie Carraher have
no email on their Dynamics contacts, so the load skips them. James Abbott and
Ian Pain are ready. Add the two emails, sync, then unlock, Create website
members, lock.

Zoom advice given: record to the cloud with "Record active speaker with shared
screen" (or shared screen only, with "Record thumbnails when sharing" off), set
in both account and personal settings; stop recording before the closing photo.

# NEW ON 2 DECEMBER: STAFF INVITATIONS (site 93, admin 55, database 0073)

Matthew could not sign in: Supabase sign ups are off, so a new role holder had
no account. Granting a role now also invites them through the site, and each
grant shows whether the person has signed in, with an Invite button. Never go
to the Supabase dashboard to make staff accounts again. `db/README-0073.md`.
Test 19 expects v55. Database tests 1,084.

# NEW ON 2 DECEMBER: ROLES BY TYPED EMAIL (admin 54, database 0072)

Who holds which role now takes a typed email address (and an optional name)
instead of a drop down of the member list. A new address makes a person record
that waits for their first sign in. `db/README-0072.md`. Applied on staging
with approval, admin 54 deployed; test 19 expects v54. Database tests 1,076.

# NEW ON 2 DECEMBER: MEMBER DIRECTORY (admin 53, database 0071)

A Member directory screen in the admin app (Today): a table of every member
with both emails, mobile, business and home address, employer, job title and
office notes, with Export to Excel. Membership staff only. Notes are stamped
with the writer by the database, never edited, deletable by the writer or a
super user, and copied to the audit log. Every export is written to the audit
log first; if it cannot be, nothing downloads. Detail: `db/README-0071.md`.
Applied on staging with Steve's approval and checked; admin 53 deployed.
Tests: 1,062 database (75 has 20), admin browser 76 (28), all 12 admin suites;
test 19 now expects v53.

Mobile and addresses are empty for all 120 members: members enter them on
/profile. Offered: bring phone and address from Dynamics with the sync (awaiting
Steve).

Supabase approval prompts: twice the apply_migration prompt timed out unseen.
Tell Steve to watch for it before calling, and it went through.

# AGREED 30 NOVEMBER: CPD INTEGRITY FOR JANUARY

Steve asked how to make read and watch CPD hard to answer with AI. Seven
measures agreed for the new site's CPD section at launch: questions only the
item can answer, domain-locked Vimeo, questions inside the recording with a
time limit, a bank of 10 to 12 drawn and shuffled, a short reflection, a Code
of Conduct declaration, and AI triage of every submission (a flag means a
person looks; AI never fails anybody). Full plan and order of work:
`db/README-cpd-integrity-plan.md` and the project doc
`claude/ami-cpd-integrity-plan.md`. Needs the seminar speakers' slides.

Also on 29 November: the non-attendee list (63) went to the mailer; 9 were
held back by suppressions (8 Dynamics "do not bulk email" flags, Calum Grant's
address hard bounced). Eight personal drafts were put in Steve's Outlook for
him to send from info@ami.uk.com at 10:00 on 30 November. Calum Grant's
address and Robert Ferry's membership to check.

# START HERE: STATE AT 22 NOVEMBER, 21:50

This section supersedes anything older below that disagrees with it. Nothing
in site/, admin/ or db/ changed on 29 November.

| Part | Version | State |
| --- | --- | --- |
| Site | **93** | deployed from GitHub 2 December (staff invitations, Worker only) |
| Admin app | **55** | deployed from GitHub 2 December (staff invitations) |
| Database | 0001 to **0073** | all run on staging by Claude through the Supabase connection, with Steve's agreement, plus the old site content import (data, `db/seeds/old-site-import.sql`) |
| GitHub | steve-sadley/ami-website | a push to main deploys site/, admin/, the dynamics-sync Worker and cpd-webinar/ |
| Security check | **9** | 570 of 571 passed, 1 skipped (needs a members-only guidance document on staging). Covers 0064 to 0067 |

## What was done on 22 November (afternoon and evening)

- Site 84 to 86: contact page boxes the same depth; the background is now flat
  grey with the netting top left (no moving spotlights); security fixes found by
  check 9 (0066 media library staff only, 0067 public_article no longer shows
  storage_path; the Worker answers a refused sign in with a told 401).
- Privacy notice: the interview and Outlook line, Microsoft as a processor,
  contact enquiries kept 12 months (0068 deletes older ones).
- CSCS page: the leaflet button now links to
  https://www.arca.org.uk/support/cscs-cards/ instead of a PDF.
- Site 87, admin 49, 0069: /rules, the Rules of Membership (V6 0325 PDF too),
  linked from Membership and the footer. Corrections made in the web text:
  RPSH to RSPH, "his or her", 9.1 links to the register.
- Site 88, admin 50: videos play from YouTube as well as Vimeo, including
  unlisted Vimeo links with a hash (`videoEmbed` in site.js). Test 72.
- Site 89, admin 51, 0070: the old site's content migrated. 36 news stories
  back to 2021 with their original pictures, 29 videos, one event, and a new
  /resources page (HSE publications, Asbestos Network appendices, forms, useful
  links, HR support). Old ami.uk.com addresses redirect 301 to the new ones
  (`OLD_SITE` in `_worker.js`, test 73). The builder is
  `db/tools/old-site-import.py`; its working files were in /home/claude/migrate
  and are not kept.
- Site 90: long lists page eight at a time (news and events, guidance), with
  numbered pages shared with the register (which stays at 25). The page is
  kept in the address (?page=2). Test 74 (26 checks).
- Site 91: video cards play. `public_content` carries no video link, so the
  library reads it from `public_article` by slug. Every card had been falling
  back to /news?kind=video.
- Site 92: the video grid pages in nines (three rows of three), the featured
  recording above it on page one.
- Video pictures: the old site had none. All 29 use the AMI title card, which
  is the recordings' own YouTube thumbnail, saved as
  `/assets/video-title-card.webp`. Steve chose this over a frame from each talk.
- Admin 52: test 36 fixed. Chrome files a script-src-attr report whenever
  HTML holding an inline handler is parsed, even into an inert template. The
  sanitiser now renames on...= attributes inside tags before parsing; the walk
  removes them as before. Words are never touched (checked in test 36).

## Lessons from that session

- **Page scripts carry their own ?v= numbers.** Bumping `v=89` to `v=90`
  across the site does not touch `page-news.js?v=70`. Bump the page script's
  own number whenever it changes, or browsers keep the old one for a year.
- **A test's stub must match the real view.** Test 74 first fed the video link
  through `public_content`, which the real view does not have, so it passed
  while every card on staging was broken.
- **`&&` after `| tail` does not stop on a failed test.** The deploy went out
  with one failing (a stale test expectation, not a site fault). Check the
  count before pushing.

## Still to do

For Steve: confirm one of the four unlisted Vimeo recordings plays (HSE,
Landman Economics, NASC, TSPT, webinar of 16 November 2023); the three AGM
agenda PDFs that only existed on the old site, if wanted; whether the register
should drop to eight a page; fees; the fourth hero statement; privacy notice
ICO number, address and solicitor review; emails for Jason Bennett and Jamie
Carraher in Dynamics.

Closed: youtu.be/mqhU5vozN9k is a deleted YouTube video and stays out.

Data and integrations: ARCA course counts, Associate CPD, Zoom OAuth, a
members-only guidance document on staging for the skipped security check.

Before go-live: DMARC for ami.uk.com, the independent penetration test, cutover
on 1 January (list below).

# EARLIER: STATE AT 22 NOVEMBER, 11:35

| Part | Version at 11:35 |
| --- | --- |
| Site | 83 |
| Admin app | 48 |
| Database | 0001 to 0065 |
| Security check | 8 (501 of 501 on 1 November) |

Deploying from GitHub: a push to main deploys site/, admin/ and the
ami-dynamics-sync Worker to the existing Pages projects (wrangler pages deploy,
branch main is production). Secrets CLOUDFLARE_API_TOKEN (Pages Edit, Workers
Scripts Edit legacy, account token, one year) and CLOUDFLARE_ACCOUNT_ID. Run it
by hand from Actions to publish everything. The sync Worker's code was taken
from Cloudflare on 22 November and deploys from GitHub; `--keep-vars` keeps its
secrets. Its schedule lives in wrangler.toml as `20 7,12,17 * * MON-FRI`: the
dashboard's old `1-5` ran Sunday to Thursday, because Cloudflare counts Sunday
as 1. Never use day numbers in a Cloudflare cron.

## 0065 and site 83 (22 November)

Steve asked for: a media library for documents, images and other files; a fix
for "can't see the existing images when selecting a photograph"; a dedicated
guidance page; "On application" aligned on the grade cards; the footer line
"Every entry on the register is checked against the AMI record" removed;
Professional Conduct and Committees pages from the old site; and every grade
card grey at rest and red on hover. All done; `README-0065.md` has the detail.

The chooser fault, worth remembering: the chooser borrowed `.card`, the sign in
box, capped at 430 pixels, and each picture tile clips its contents, so a grid
row could shrink to nothing. Test 69 uses 33 pictures and measures the TILE,
not the picture inside it, because a crushed tile still holds a full size
picture nobody can see.

Found on the way: guidance downloads never worked for a visitor (signing a
storage link needs a session); now served by the Worker at
`/api/guidance/<slug>`. A second `kindOf` in the admin app stopped it starting;
test 19 caught it. Adding a section to Membership shifted two `@n` selectors in
the generator onto the wrong headings; the questions section now has an id.

## 0064: applicants book their professional interview (3 November)

The interview applicants take as part of joining was booked on a Doodle poll
linked to Steve's Outlook calendar. It moves onto the site. Interviews are on
**Microsoft Teams**. Slots are **1 hour 15 minutes** by default. The calendar
is Steve's **arca.org.uk** Outlook, in ARCA's tenant.

How it works: the office adds times on Interview slots; Invite to interview on
an application emails a private link (`/interview#t=<token>`, 32 random bytes,
only the SHA-256 stored, the token after the # so it never reaches a server
log); the page asks the Worker, which asks the database for open slots and
hides any with something busy, tentative or out of office in Outlook; booking
holds the slot in the database (unique index, one holder), checks Outlook
again, writes a Teams event with the applicant invited and a transactionId
from the booking, then confirms, queuing an email to the applicant and one to
`interview_notify` (Reply-To the applicant), sent at once through
`drainQueue`. A hold never confirmed lapses after five minutes. Change and
cancel from the same link up to 24 hours ahead; changing cancels the old
Outlook event. The office cancels on Interviews with a reason, which cancels
the Outlook event too. Every applicant facing function is granted to the
service role only; the office's two are membership staff only.

New: tables `interview_slots`, `interview_invitations`, `interview_bookings`;
functions `interview_invite`, `interview_page`, `interview_hold`,
`interview_confirm`, `interview_release`, `interview_cancel`,
`interview_office_cancel`; views `admin_interview_slots` and five interview
columns on the application queue; five service templates; settings
`interview_notice_hours` 24, `interview_days_ahead` 90, `interview_notify`
steve.sadley@arca.org.uk. Site bindings MS_TENANT_ID, MS_CLIENT_ID,
MS_CLIENT_SECRET, MS_CALENDAR.

The Microsoft side is ONE app registration in ARCA's Entra (AMI interview
booking, client d0d5fcb7-9269-4f9c-b400-1c1eccf24ef2) with NO API permissions
in Entra, and Exchange RBAC for Applications granting "Application
Calendars.ReadWrite" scoped to steve.sadley@arca.org.uk only.
`README-0064.md` has every step. The invitation landed in junk at a personal
address: check ami.uk.com has a DMARC record.

Decisions taken, flag if wrong: Teams; 24 hours notice; working elsewhere is
not a clash, tentative is; the office is not emailed when an invitation goes,
only on booked, changed and cancelled; deciding an application does not cancel
its interview (the link stops working).

## State at 1 November, still true

**Real member data is on staging.** The automated security check passed clean
before the load and after it. 118 AMI members were created from Dynamics, each
keeping their number and joining date from the old site's register. The load
is locked again (`dynamics_member_load` = off). The independent human
penetration test is still to come before go-live.

Supabase custom SMTP: mail-eu.smtp2go.com, 587, user auth@ami.uk.com, sender
no-reply@ami.uk.com. Redirect URLs include https://staging.ami.uk.com/**; AT
CUTOVER add https://ami.uk.com/** too. ZAP scan: no high. SSL Labs A+.
Supabase Security Advisor: deliberate definer views only. Supabase Auth: leaked
password protection on, 12 characters, capital, small letter and digit.

Security check notes, all low: before live remove TEST-SEC-MEMBER from the
register; the public register downloads whole (public by design, Steve to
confirm); the sync Worker's workers.dev route could be switched off.

Dynamics: views filter on active contacts; the three attendance views on
Delegate Name (Contact) AMI Member? = Yes and Status = Active, training also
course End in the last 13 months. Numbering (0058): order of admission in the
month then MMYY; `legacy_register` holds the old site's 121 entries.

Open questions still with Steve: daily sync cron, renaming Competent Person
Qualification, making AMI Category values match grade names, employer on the
public register, whether the office wants who switched a membership on the
member card.

## Read these in this order

1. This document.
2. `claude/ami-email-system-design.md`.
3. `claude/ami-phase1-build-log.md`.
4. `claude/ami-phase1-decisions.md`.
5. `claude/ami-phase1-data-model-and-security.md`.
6. `claude/ami-website-architecture-and-security.md`.
7. `claude/ami-website-rebuild-plan.md`.

There is also a skill, `ami-website-build`. Load it first. Each migration's
README (`db/README-00NN.md`) has its own detail, order and checks.

# FOUR HABITS THIS PROJECT KEEPS PAYING FOR

**The mirror runs things in a different order from staging.** `run_tests.sh`
seeds AFTER every migration. `db/tools/replay-staging-order.sh <last on
staging>` replays the real order. Run it before handing over any migration.

**Assert by shape, not by value.** A check expecting `AMI-2026-0001` passes on
an empty mirror and fails on a database with real rows in it.

**A green suite is not proof.** A suite is only evidence once it has been seen
to fail with the rule taken out. Every new test is broken on purpose first.

**This container is not the archive.** Everything lives in GitHub.

# PICKING THIS UP IN THE NEXT CHAT

**Load the `ami-website-build` skill first.**

**Do not ask Steve for zips.** Everything is in steve-sadley/ami-website
(site/, admin/, db/, dynamics-sync/, security/, cpd-webinar/), which is the
deployed state. Attach it with add_repo (access push) and clone it to
/home/claude/ami-website. Database migrations are run on staging through the
Supabase connection (project ami-staging, ref ttjvwxxtoidiiejyqmbc) with
Steve's agreement. pgTAP is not installed on staging: run tests there as plain
SQL that raises with its result, so the transaction rolls back.

**Run the database suites here.** `apt-get update`, then
`apt-get install -y postgresql-16-pgtap`, `pg_ctlcluster 16 main start`, set
loopback auth to trust in `pg_hba.conf`, then `./run_tests.sh` (1,042 at 0070).

**Run the browser suites here too.** Playwright and Chromium are preinstalled:
`node db/tests/<n>_*.js site` for site tests (admin tests take no argument).
The Worker suites (`*.mjs`) need nothing.

**Admin edits:** run `python3 db/tools/admin-csp.py admin` after every change
to the admin app, or it will not start. APP_VERSION is near line 477; test 19
expects the current version (v52).

**Page copy:** `db/tools/extract-page-copy.py site --out /tmp/gen --admin
admin/index.html` regenerates blocks.js, the admin PAGES list and the seed.

# AT CUTOVER: each silent when forgotten

```sql
update public.system_settings set value = 'live'               where key = 'environment';
update public.system_settings set value = 'https://ami.uk.com' where key = 'site_url';
select cron.schedule('ami-mail-drain', '*/5 * * * *', $$
  select net.http_post(url := 'https://ami.uk.com/api/mail/drain');
$$);
```

Plus `ADMIN_ORIGINS` in `_worker.js`, `SITE` in the admin app's `index.html`,
`cpd_feeds_from` = 2027-01-01, Supabase Auth redirect URLs, Cloudflare HSTS,
and removing TEST-SEC-MEMBER and the `zz-demo-` news and events. The old site
redirects are already in the Worker. Interview links already sent carry the
staging address; send them again after `site_url` changes. Move the seminar
recordings CPD into the new site and retire ami-cpd-webinar.

# THE RULES THAT MUST NOT BE BROKEN

The firewall: positives recorded, negatives kept private. Assessments unannounced
but declinable on the day with no consequence. Only conforming audit answers
transferring. Assessor tier always shown. AMI speaking about individuals and
never certifying a company. Assessed and unassessed visibly distinguishable. Even
numbered rating scales with no midpoint. Conduct staying with the employer.

On the build side: no secret key ever goes in a browser and none is ever pasted
into chat; never read Steve's security.config.json; the banned word list is
visible to super users only; the independent penetration test is required
before go-live; CPD answers are never sent to a browser.

**`app.queue_system_email` must never be granted to `authenticated`**, and **a
membership notice is not a preference**. **Nothing goes into a pass that has not
been sniffed first.** **A column a member must not read is hidden with a column
grant on an allow list**, as 0059 does on `members`. **Every applicant facing
interview function is granted to the service role only.**

# THE APPLE WALLET CERTIFICATE

Enrolment J52ZS3Z387 on `admin@ami.uk.com`, D-U-N-S 219169746, Pass Type ID
`pass.uk.com.ami.membership`. The card is on Steve's phone.

# EARLIER HISTORY

The full history from August to 1 November (the CMS, the security check, the
member load, Dynamics, the monthly CPD email, Zoom, Earn CPD, the Apple Wallet
card, the email system) is in the earlier Word handovers in the project
(AMI-Website-Handover_6.docx and before) and in each `db/README-00NN.md`.

## Dummy content

```sql
delete from public.news_articles where slug like 'zz-demo-%';
delete from public.events        where slug like 'zz-demo-%';
```

## Decisions waiting on the office from August

The Rules say seven grades and list eight. Whether Entrant and Affiliate appear
on the public register. Whether the CSCS page should say the scheme is
administered by ARCA on behalf of AMI. A fee against each of the eight grades;
the office telephone number and address; a fourth hero statement; a second
super user. Forum email notifications, Google Wallet, the Apple pass update
service, the ALFA supervisor and contract manager question sets.
