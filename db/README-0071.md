# 0071: the member directory, office notes and the export record

Database 0071, admin 53. Steve, 2 December 2026: a section listing every member
with their contact details, email addresses, contact addresses and a notes
section, with a button to export to Excel.

- **Member directory** (admin, Today): a table of every member with both emails
  (the one AMI writes to marked), mobile, business and home address, employer,
  job title and the latest note. Tabs: Active, Inactive, No phone or address,
  With notes, Everyone. Search reaches addresses and notes. Super user,
  administrator and membership only (`app.is_membership_staff()`), not editors
  or moderators, because it holds home addresses.
- **Notes** (`member_notes`): the writer and time are stamped by a trigger from
  the session, never from the browser. Never edited: delete and write again.
  Only the writer or a super user can delete one. Every note added or deleted
  is copied to the audit log. Members never see notes.
- **Export to Excel**: a real .xlsx built in the browser from the rows on screen
  (tab and search), every note in full, bold frozen header, filters. Every cell
  is an inline string, never a formula. `record_member_export` writes one
  audit log line (person, rows, tab) BEFORE the download; if that fails,
  nothing downloads.
- Mobile and addresses are the member's own (/profile, 0025). On 2 December
  none of the 120 members on staging had entered them.

Done on staging by Claude, 2 December: applied through the Supabase connection
with Steve's approval; checked in a rolled back transaction (staff see 120,
note stamped with the real person, export recorded against the person, a member
sees nothing, signed out refused). Mirror: 1,062 tests, migration and staging
order. Test 75 (20) fails with the gate widened, the stamp removed or the login
id written. Test 76 (28 browser checks) fails when the export is not recorded first.
