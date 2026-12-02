-- =============================================================================
-- 0073, the database's half of inviting a member of staff.
--
--   Supabase SQL editor: paste the whole file and run it, Run without RLS
--
-- What must hold: a super user is told the work email, name and roles of a
-- role holder, found by either email, and the invitation time is stamped;
-- somebody already signed in is reported as linked and not re-stamped; an
-- address with no role, or no person, is refused; and nobody but a super user
-- can ask. Nothing is kept: it all rolls back.
-- =============================================================================
create extension if not exists pgtap with schema extensions;

begin;
set local search_path = public, extensions, pg_temp;
select plan(8);

create or replace function sign_in_as(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  execute 'set local role authenticated';
end $$;

insert into auth.users (id, email) values
  ('80800000-0000-0000-0000-000000000001', 'si.super@test.invalid'),
  ('80800000-0000-0000-0000-000000000002', 'si.office@test.invalid');
insert into public.people (id, auth_user_id, given_name, family_name, email, alt_email) values
  ('80801111-0000-0000-0000-000000000001', '80800000-0000-0000-0000-000000000001', 'Sue', 'Super', 'si.super@test.invalid', null),
  ('80801111-0000-0000-0000-000000000002', '80800000-0000-0000-0000-000000000002', 'Olu', 'Office', 'si.office@test.invalid', null),
  ('80801111-0000-0000-0000-000000000003', null, 'New', 'Starter', 'si.new@test.invalid', 'si.new.home@test.invalid'),
  ('80801111-0000-0000-0000-000000000004', null, 'No', 'Role', 'si.norole@test.invalid', null);
insert into public.role_grants (person_id, role_code) values
  ('80801111-0000-0000-0000-000000000001', 'super_user'),
  ('80801111-0000-0000-0000-000000000002', 'membership'),
  ('80801111-0000-0000-0000-000000000003', 'administrator');

select sign_in_as('80800000-0000-0000-0000-000000000001');
select is((staff_invite_check('SI.NEW.HOME@test.invalid') ->> 'email'), 'si.new@test.invalid',
          'found by the private email, it answers with the work email the invitation goes to');
select is((staff_invite_check('si.new@test.invalid') ->> 'linked'), 'false', 'and says they have not signed in');
reset role;
select ok((select invited_at is not null from people where id = '80801111-0000-0000-0000-000000000003'),
          'the invitation time is stamped');
select sign_in_as('80800000-0000-0000-0000-000000000001');
select is((staff_invite_check('si.office@test.invalid') ->> 'linked'), 'true', 'somebody signed in is reported as linked');
reset role;
select ok((select invited_at is null from people where id = '80801111-0000-0000-0000-000000000002'),
          'and is not stamped as invited');
select sign_in_as('80800000-0000-0000-0000-000000000001');
select throws_ok($$select staff_invite_check('si.norole@test.invalid')$$, '22023', null, 'a person with no role is refused');
select throws_ok($$select staff_invite_check('nobody@test.invalid')$$, '22023', null, 'an address nobody has is refused');
reset role;
select sign_in_as('80800000-0000-0000-0000-000000000002');
select throws_ok($$select staff_invite_check('si.new@test.invalid')$$, '42501', null, 'only a super user can ask');
reset role;

do $$
declare v_failed int := num_failed();
begin
  if v_failed > 0 then
    raise exception 'TESTS FAILED: % of 8. Do not go on until it is fixed.', v_failed;
  end if;
end $$;

select 'ALL 8 TESTS PASSED' as result;

rollback;
