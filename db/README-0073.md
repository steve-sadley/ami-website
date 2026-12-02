# 0073: inviting staff from the admin app

Database 0073, site 93 (Worker only), admin 55. Steve, 2 December 2026, after
Matthew could not sign in: "we need a way for this to be done through the site,
we can't keep going to Supabase."

Why it was needed: new sign ups are off in Supabase (deliberately), so somebody
granted a role had no account and their sign in link was refused
("Signups not allowed", auth log 13:06 to 13:07 on 2 December).

- Granting a role on Who holds which role now also invites the person.
- Each grant shows "signed in", "invited <date>, not signed in yet" or "not
  signed in yet", with Invite / Invite again for those not signed in.
- The admin app calls `/api/admin/invite` on the site with the super user's own
  token. The Worker first calls `staff_invite_check(p_email)` AS that user: it
  refuses anybody but a super user and any address that holds no role, stamps
  `people.invited_at`, and gives back the WORK email (what link_account matches).
- Then the Worker calls Supabase `/auth/v1/invite` with the service key, landing
  on the admin app that asked (only ever one of ADMIN_ORIGINS). If the account
  exists but was never joined, it sends a sign in link instead (`/otp` with the
  publishable key, create_user false). Already signed in: nothing sent.
- The invitation email is Supabase's "Invite user" template, sent through the
  project's SMTP (SMTP2GO, no-reply@ami.uk.com). Worth wording it for AMI in
  Authentication, Email templates.

Tests: 80 (8, database), 79 (16, Worker), 78 (19, browser) all fail when their
rule is taken out. Database 1,084.

At cutover: add the live admin host to ADMIN_ORIGINS (already listed:
admin.ami.uk.com) and to Supabase Auth redirect URLs.
