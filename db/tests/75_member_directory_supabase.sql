-- =============================================================================
-- 0071, the member directory, office notes and the export record.
--
--   Supabase SQL editor: paste the whole file and run it, Run without RLS
--
-- What must hold: membership staff see every member's contact details and the
-- notes; an editor, a member and a stranger see none of either, though an
-- editor can still use the ordinary Members list; an address shows as one line
-- whatever shape it was stored in; a note is stamped with the person who wrote
-- it, whatever the browser claimed, and cannot be edited; only its writer or a
-- super user can delete it; adding and deleting go into the audit log; an export
-- writes one line naming the PERSON (not the login); and nobody but membership
-- staff can record one. Nothing is kept: it all rolls back.
-- =============================================================================
create extension if not exists pgtap with schema extensions;

begin;
set local search_path = public, extensions, pg_temp;
select plan(20);

create or replace function sign_in_as(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  execute 'set local role authenticated';
end $$;

-- Person ids and login ids differ on purpose: a person is not a login.
insert into auth.users (id, email) values
  ('75750000-0000-0000-0000-000000000001', 'md.office@test.invalid'),
  ('75750000-0000-0000-0000-000000000002', 'md.office2@test.invalid'),
  ('75750000-0000-0000-0000-000000000003', 'md.editor@test.invalid'),
  ('75750000-0000-0000-0000-000000000004', 'md.member@test.invalid'),
  ('75750000-0000-0000-0000-000000000005', 'md.super@test.invalid');
insert into public.people (id, auth_user_id, given_name, family_name, email, alt_email, mobile, home_address, business_address) values
  ('75751111-0000-0000-0000-000000000001', '75750000-0000-0000-0000-000000000001', 'Olu', 'Office', 'md.office@test.invalid', null, null, null, null),
  ('75751111-0000-0000-0000-000000000002', '75750000-0000-0000-0000-000000000002', 'Ola', 'Officetwo', 'md.office2@test.invalid', null, null, null, null),
  ('75751111-0000-0000-0000-000000000003', '75750000-0000-0000-0000-000000000003', 'Eda', 'Editor', 'md.editor@test.invalid', null, null, null, null),
  ('75751111-0000-0000-0000-000000000004', '75750000-0000-0000-0000-000000000004', 'Mo', 'Member', 'md.member@test.invalid',
     'mo.private@test.invalid', '07700 900123',
     '{"lines":["1 Home Street","Burton upon Trent","DE13 0BY"]}'::jsonb,
     '{"line1":"Unit 2","town":"Stretton","postcode":"DE13 0AA"}'::jsonb),
  ('75751111-0000-0000-0000-000000000005', '75750000-0000-0000-0000-000000000005', 'Sue', 'Super', 'md.super@test.invalid', null, null, null, null);
insert into public.role_grants (person_id, role_code) values
  ('75751111-0000-0000-0000-000000000001', 'membership'),
  ('75751111-0000-0000-0000-000000000002', 'membership'),
  ('75751111-0000-0000-0000-000000000003', 'editor'),
  ('75751111-0000-0000-0000-000000000005', 'super_user');
insert into public.members (id, person_id, membership_number, grade_id, joined_on, is_active, status)
select '75752222-0000-0000-0000-000000000004', '75751111-0000-0000-0000-000000000004',
       'TEST-MD-4', g.id, date '2020-01-01', true, 'current'::public.member_status
  from public.membership_grades g where g.code = 'member';

-- 1. Membership staff see the contact details, in one line each
select sign_in_as('75750000-0000-0000-0000-000000000001');
select is((select count(*)::int from admin_member_directory where membership_number = 'TEST-MD-4'), 1,
          'membership staff see the member in the directory');
select is((select mobile || ' | ' || private_email from admin_member_directory where membership_number = 'TEST-MD-4'),
          '07700 900123 | mo.private@test.invalid', 'with the mobile and the private email');
select is((select home_address from admin_member_directory where membership_number = 'TEST-MD-4'),
          '1 Home Street, Burton upon Trent, DE13 0BY', 'a home address stored as lines reads as one line');
select is((select business_address from admin_member_directory where membership_number = 'TEST-MD-4'),
          'Unit 2, Stretton, DE13 0AA', 'a business address stored as named parts reads as one line');

-- 2. A note is stamped with its real writer and cannot be edited
insert into member_notes (member_id, body, created_by)
values ('75752222-0000-0000-0000-000000000004', '  Rang about renewal.  ', '75751111-0000-0000-0000-000000000005');
select is((select created_by from member_notes where member_id = '75752222-0000-0000-0000-000000000004'),
          '75751111-0000-0000-0000-000000000001'::uuid,
          'a note is stamped with the person signed in, not whoever the browser named');
select is((select body from member_notes where member_id = '75752222-0000-0000-0000-000000000004'),
          'Rang about renewal.', 'and its words are trimmed');
select is((select notes_count || ' ' || last_note from admin_member_directory where membership_number = 'TEST-MD-4'),
          '1 Rang about renewal.', 'the directory shows how many notes and the latest');
select is((select written_by from admin_member_notes where member_id = '75752222-0000-0000-0000-000000000004'),
          'Olu Office', 'the notes list names who wrote it');
select throws_ok($$update member_notes set body = 'changed' where member_id = '75752222-0000-0000-0000-000000000004'$$,
                 null, null, 'a note cannot be edited');
select throws_ok($$insert into member_notes (member_id, body) values ('75752222-0000-0000-0000-000000000004', '   ')$$,
                 '23514', null, 'an empty note is refused');

-- 3. The export record names the person, not the login
select lives_ok($$select record_member_export(120, 'directory')$$, 'membership staff can record an export');
reset role;
select is((select actor_id from audit_log where action = 'EXPORT' and table_name = 'admin_member_directory'
            order by occurred_at desc limit 1),
          '75751111-0000-0000-0000-000000000001'::uuid,
          'the export is written down against the person who did it');
select ok(exists (select 1 from audit_log where table_name = 'member_notes' and action = 'INSERT'
                   and row_id = (select id::text from member_notes where member_id = '75752222-0000-0000-0000-000000000004')),
          'adding a note is in the audit log');

-- 4. Only the writer or a super user deletes a note
select sign_in_as('75750000-0000-0000-0000-000000000002');
delete from member_notes where member_id = '75752222-0000-0000-0000-000000000004';
reset role;
select is((select count(*)::int from member_notes where member_id = '75752222-0000-0000-0000-000000000004'), 1,
          'another member of staff cannot delete somebody else''s note');
select sign_in_as('75750000-0000-0000-0000-000000000005');
delete from member_notes where member_id = '75752222-0000-0000-0000-000000000004';
reset role;
select is((select count(*)::int from member_notes where member_id = '75752222-0000-0000-0000-000000000004'), 0,
          'a super user can');
select ok(exists (select 1 from audit_log where table_name = 'member_notes' and action = 'DELETE'
                   and before ->> 'body' = 'Rang about renewal.'),
          'and the deleted note is kept in the audit log');

-- 5. Nobody else sees any of it
insert into member_notes (member_id, body) values ('75752222-0000-0000-0000-000000000004', 'Second note.');
select sign_in_as('75750000-0000-0000-0000-000000000003');
select is((select count(*)::int from admin_member_directory) + (select count(*)::int from admin_member_notes)
          + (select count(*)::int from member_notes), 0,
          'an editor sees no directory and no notes');
select throws_ok($$select record_member_export(1)$$, '42501', null, 'and cannot record an export');
reset role;
select sign_in_as('75750000-0000-0000-0000-000000000004');
select is((select count(*)::int from admin_member_directory) + (select count(*)::int from admin_member_notes)
          + (select count(*)::int from member_notes), 0,
          'a member sees no directory and no notes, not even their own');
reset role;
set local role anon;
select throws_ok($$select count(*) from member_notes$$, '42501', null, 'signed out, the notes cannot even be named');
reset role;

do $$
declare v_failed int := num_failed();
begin
  if v_failed > 0 then
    raise exception 'TESTS FAILED: % of 20. Do not go on until it is fixed.', v_failed;
  end if;
end $$;

select 'ALL 20 TESTS PASSED' as result;

rollback;
