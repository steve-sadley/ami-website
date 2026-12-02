-- =============================================================================
-- 0072  A role is granted by typing an email address
--
-- Steve, 2 December 2026, on "Who holds which role": the person was a drop down
-- of everybody on the website, which is the member list. Staff are mostly not
-- members, so it should be free text.
--
-- public.grant_role_by_email(p_email, p_role, p_name) does it in one call, for
-- super users only:
--
--   finds the person whose work or private email is that address (ignoring
--   case), or, when nobody has it, creates a person record for it. That record
--   is not a membership: it puts nobody on the register and gives nobody a
--   card. It waits, as every record made by the office does (0017), for the
--   first time somebody signs in with that address, when link_account() joins
--   the sign in to it. So the role works from their first sign in.
--
--   The name is taken from p_name when given ("Matthew Boulton"), otherwise
--   made from the address ("matthew.boulton@..." becomes Matthew Boulton). It
--   is only used for a new record; an existing person keeps their own name.
--
--   then grants the role, stamped with the super user who granted it, and the
--   audit trigger from 0005 records both people. A role already held is
--   refused in words rather than as a duplicate key.
--
-- DEFINER, because a super user cannot otherwise create a person; the super
-- user check is the first thing it does. Nothing here changes who may remove a
-- role or the rule that a super user cannot remove their own (0002).
--
-- Safe to run twice.
-- =============================================================================

create or replace function public.grant_role_by_email(
  p_email text,
  p_role  text,
  p_name  text default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_role    text := btrim(coalesce(p_role, ''));
  v_name    text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_person  uuid;
  v_created boolean := false;
  v_given   text;
  v_family  text;
  v_local   text;
begin
  if not app.is_super_user() then
    raise exception 'Only a super user may grant a role.' using errcode = '42501';
  end if;

  if v_email !~ '^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$' then
    raise exception 'That is not an email address: %', coalesce(nullif(btrim(p_email), ''), '(nothing typed)')
      using errcode = '22023';
  end if;

  if not exists (select 1 from public.app_roles where code = v_role) then
    raise exception 'Choose a role.' using errcode = '22023';
  end if;

  -- Somebody already on the website with that address, work email first.
  select id into v_person from public.people
   where lower(email) = v_email
   order by created_at limit 1;
  if v_person is null then
    select id into v_person from public.people
     where lower(alt_email) = v_email
     order by created_at limit 1;
  end if;

  -- Nobody: make the record that will wait for their first sign in.
  if v_person is null then
    if v_name <> '' and position(' ' in v_name) > 0 then
      v_family := regexp_replace(v_name, '^.* ', '');
      v_given  := btrim(left(v_name, length(v_name) - length(v_family)));
    elsif v_name <> '' then
      v_given := v_name; v_family := '';
    else
      v_local := split_part(v_email, '@', 1);
      v_local := regexp_replace(v_local, '\+.*$', '');          -- steve+amistaff becomes steve
      v_given  := initcap(split_part(regexp_replace(v_local, '[._-]+', ' ', 'g'), ' ', 1));
      v_family := initcap(btrim(substr(regexp_replace(v_local, '[._-]+', ' ', 'g'), length(v_given) + 1)));
    end if;
    insert into public.people (given_name, family_name, email)
    values (left(coalesce(nullif(v_given, ''), v_email), 100), left(coalesce(v_family, ''), 100), v_email)
    returning id into v_person;
    v_created := true;
  end if;

  if exists (select 1 from public.role_grants where person_id = v_person and role_code = v_role) then
    raise exception '% already holds that role.', v_email using errcode = '23505';
  end if;

  insert into public.role_grants (person_id, role_code, granted_by)
  values (v_person, v_role, app.person_id());

  return jsonb_build_object('person_id', v_person, 'email', v_email, 'role', v_role, 'created', v_created);
end;
$$;

revoke all on function public.grant_role_by_email(text, text, text) from public, anon;
grant execute on function public.grant_role_by_email(text, text, text) to authenticated;
