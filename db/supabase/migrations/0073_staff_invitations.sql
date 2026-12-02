-- =============================================================================
-- 0073  Inviting a member of staff from the admin app
--
-- Steve, 2 December 2026, after Matthew could not sign in: "we need a way for
-- this to be done through the site, we can't keep going to Supabase."
--
-- New sign ups are switched off in Supabase on purpose, so a stranger cannot
-- make an account. That also stopped anybody granted a role on "Who holds
-- which role" (0072) from getting in: asking for a sign in link for an address
-- with no account is refused. Until now the only way round was to create the
-- account by hand in the Supabase dashboard.
--
-- The site's Worker now does it, at /api/admin/invite, because creating an
-- account needs the service key and that never goes in a browser. Before it
-- does anything it asks the database, AS THE SUPER USER who pressed the
-- button, through this function:
--
--   public.staff_invite_check(p_email) returns what the Worker needs to know
--   and refuses unless:
--     the caller is a super user (the same people who grant roles), and
--     the address belongs to a person who holds at least one role.
--   So the Worker can only ever invite staff the super user has already
--   given a role to. It cannot be used to make accounts for anybody else.
--
--   It stamps people.invited_at, so the screen can say when one was sent.
--   It answers linked = true for somebody who has signed in already; the
--   Worker then sends nothing.
--
-- Safe to run twice.
-- =============================================================================

create or replace function public.staff_invite_check(p_email text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  p       public.people;
  v_roles text;
begin
  if not app.is_super_user() then
    raise exception 'Only a super user may invite a member of staff.' using errcode = '42501';
  end if;

  select * into p from public.people
   where lower(email) = v_email or lower(alt_email) = v_email
   order by (lower(email) = v_email) desc, created_at
   limit 1;

  select string_agg(r.name, ', ' order by r.name) into v_roles
    from public.role_grants g join public.app_roles r on r.code = g.role_code
   where g.person_id = p.id;

  if p.id is null or v_roles is null then
    raise exception '% holds no role. Grant a role first, then invite them.', v_email using errcode = '22023';
  end if;

  if p.auth_user_id is null then
    update public.people set invited_at = now() where id = p.id;
  end if;

  return jsonb_build_object('person_id', p.id, 'email', lower(p.email),
                            'name', btrim(concat_ws(' ', p.given_name, p.family_name)),
                            'roles', v_roles, 'linked', p.auth_user_id is not null);
end;
$$;

revoke all on function public.staff_invite_check(text) from public, anon;
grant execute on function public.staff_invite_check(text) to authenticated;
