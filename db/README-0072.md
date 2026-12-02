# 0072: a role is granted by typing an email address

Database 0072, admin 54. Steve, 2 December 2026: on Who holds which role the
person was a drop down of everybody on the website, the member list. It should
be free text, because staff are mostly not members.

- The person column is a typed email on a new row, with an optional "Name, if
  new". Saved grants show the email as words; nobody can be re-pointed.
- `grant_role_by_email(p_email, p_role, p_name)`, super users only: finds the
  person by work or private email, or creates a person record (not a
  membership) that waits for their first sign in, named from p_name or from
  the address. Grants the role stamped with the granter. A role already held,
  a bad address or no role is refused in words.
- The new person must sign in with exactly that address; link_account() (0017)
  joins them and the role applies from then.

Done on staging by Claude, 2 December, with Steve's approval; checked in a
rolled back transaction. Mirror 1,076 tests, staging order too; test 77 fails
with the super user check removed. Browser test 78 (12) fails with the old
drop down put back.
