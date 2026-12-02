-- =============================================================================
-- 0072, a role is granted by typing an email address.
--
--   Supabase SQL editor: paste the whole file and run it, Run without RLS
--
-- What must hold: a super user grants a role to an address nobody holds, which
-- makes a waiting person record (no membership) named from the address, or
-- from the name given; an address already on the website, work or private, is
-- used rather than duplicated; the grant names the super user who made it;
-- a role already held, a bad address and a missing role are refused in words;
-- the new person is joined to their sign in the first time they sign in, and
-- then holds the role; and nobody but a super user can do any of it. Nothing
-- is kept: it all rolls back.
-- =============================================================================
create extension if not exists pgtap with schema extensions;

begin;
set local search_path = public, extensions, pg_temp;
select plan(14);

create or replace function sign_in_as(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  execute 'set local role authenticated';
end $$;

insert into auth.users (id, email) values
  ('77770000-0000-0000-0000-000000000001', 'gr.super@test.invalid'),
  ('77770000-0000-0000-0000-000000000002', 'gr.office@test.invalid');
insert into public.people (id, auth_user_id, given_name, family_name, email, alt_email) values
  ('77771111-0000-0000-0000-000000000001', '77770000-0000-0000-0000-000000000001', 'Sue', 'Super', 'gr.super@test.invalid', null),
  ('77771111-0000-0000-0000-000000000002', '77770000-0000-0000-0000-000000000002', 'Olu', 'Office', 'gr.office@test.invalid', null),
  ('77771111-0000-0000-0000-000000000003', null, 'Pat', 'Private', 'gr.pat.work@test.invalid', 'gr.pat.home@test.invalid');
insert into public.role_grants (person_id, role_code) values
  ('77771111-0000-0000-0000-000000000001', 'super_user'),
  ('77771111-0000-0000-0000-000000000002', 'membership');

-- 1. A new address makes a waiting person and grants the role
select sign_in_as('77770000-0000-0000-0000-000000000001');
select is((grant_role_by_email('  Matthew.Boulton@Test-77.invalid ', 'membership') ->> 'created'), 'true',
          'an address nobody holds is granted, making a person record for it');
reset role;
select is((select given_name || ' ' || family_name from people where email = 'matthew.boulton@test-77.invalid'),
          'Matthew Boulton', 'named from the address when no name is given');
select ok(not exists (select 1 from members m join people p on p.id = m.person_id where p.email = 'matthew.boulton@test-77.invalid'),
          'the record is not a membership');
select is((select granted_by from role_grants g join people p on p.id = g.person_id
            where p.email = 'matthew.boulton@test-77.invalid'),
          '77771111-0000-0000-0000-000000000001'::uuid, 'the grant names the super user who made it');

select sign_in_as('77770000-0000-0000-0000-000000000001');
select lives_ok($$select grant_role_by_email('x7@test-77.invalid', 'editor', 'Reena  Munir')$$, 'a name can be given');
reset role;
select is((select given_name || '|' || family_name from people where email = 'x7@test-77.invalid'), 'Reena|Munir',
          'and is used for the new record');

-- 2. An address already on the website is used, work or private
select sign_in_as('77770000-0000-0000-0000-000000000001');
select is((grant_role_by_email('GR.PAT.HOME@test.invalid', 'moderator') ->> 'person_id'),
          '77771111-0000-0000-0000-000000000003', 'a private email already held finds that person, not a new one');
select is((select count(*)::int from people where lower(email) = 'gr.pat.home@test.invalid'), 0, 'and no duplicate is made');

-- 3. Refused in words
select throws_ok($$select grant_role_by_email('gr.pat.work@test.invalid', 'moderator')$$, '23505', null,
                 'a role already held is refused');
select throws_ok($$select grant_role_by_email('not an address', 'editor')$$, '22023', null, 'a bad address is refused');
select throws_ok($$select grant_role_by_email('ok@test-77.invalid', 'no_such_role')$$, '22023', null, 'a missing role is refused');
reset role;

-- 4. The new person signs in for the first time and holds the role
insert into auth.users (id, email) values ('77770000-0000-0000-0000-000000000009', 'matthew.boulton@test-77.invalid');
select sign_in_as('77770000-0000-0000-0000-000000000009');
-- Two statements, as in life: the sign in links first, the role is read after.
-- In one statement the second call would see the snapshot from before the link.
select app.link_account();
select is(app.is_membership_staff(), true,
          'on first sign in they are joined to the record and hold the role');
reset role;

-- 5. Nobody else can do it
select sign_in_as('77770000-0000-0000-0000-000000000002');
select throws_ok($$select grant_role_by_email('y@test-77.invalid', 'super_user')$$, '42501', null,
                 'membership staff cannot grant a role, not even to make themselves anything');
reset role;
set local role anon;
select throws_ok($$select grant_role_by_email('y@test-77.invalid', 'editor')$$, '42501', null, 'signed out, it cannot be called');
reset role;

do $$
declare v_failed int := num_failed();
begin
  if v_failed > 0 then
    raise exception 'TESTS FAILED: % of 14. Do not go on until it is fixed.', v_failed;
  end if;
end $$;

select 'ALL 14 TESTS PASSED' as result;

rollback;
