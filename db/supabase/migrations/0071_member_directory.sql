-- =============================================================================
-- 0071  The member directory: every member's contact details, office notes,
--       and a record of every export
--
-- Steve, 2 December 2026: "a section where all members are listed with their
-- contact details, email addresses, contact addresses and a notes section with
-- a button to export to Excel".
--
-- Three things:
--
--   1. public.member_notes. Notes the office keeps about a member. A note is a
--      record, not a scratch pad: each one carries who wrote it and when, it is
--      never edited, and the audit trigger from 0005 keeps a copy of every one
--      added or removed. To correct a note, delete it and write it again. The
--      writer is stamped by a trigger from the signed in person, never taken
--      from what the browser sends. Membership staff read and add them; the
--      writer or a super user may delete one. Members never see them: they are
--      not in any view a member can read, and the policy is staff only.
--
--   2. public.admin_member_directory. One row per member with everything the
--      website holds for contacting them: both emails and which is preferred,
--      the mobile, the home and business addresses flattened to one line, the
--      employer and job title, and the number of notes with the latest one.
--      MEMBERSHIP STAFF ONLY (super user, administrator, membership), not the
--      wider staff gate that admin_member_list uses, because this holds home
--      addresses and mobile numbers, which an editor or moderator has no need
--      to see. security_invoker, so the caller's own rights apply underneath.
--
--   3. public.record_member_export(p_rows, p_what). The admin app calls it
--      every time somebody exports the directory, and it writes one line to
--      the audit log: who, when, how many rows and which view. A spreadsheet of
--      home addresses leaving the system is exactly the thing somebody may one
--      day have to account for. The export itself is built in the browser from
--      rows the person can already see, so this adds a record, not a door.
--
-- Note: the mobile and addresses are owned by the member (/profile, 0025).
-- None of the 120 members on staging has entered them yet, so those columns
-- are empty until members sign in. Nothing here lets the office change them.
--
-- Safe to run twice.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- An address as one line, whichever shape it was stored in. The profile page
-- writes {lines:[...]}; older rows may carry line1, line2, town, county,
-- postcode, or a plain string.
-- -----------------------------------------------------------------------------
create or replace function app.address_text(a jsonb) returns text
language sql immutable set search_path = ''
as $$
  select nullif(btrim(case
    when a is null or a = 'null'::jsonb then ''
    when jsonb_typeof(a) = 'string' then a #>> '{}'
    when jsonb_typeof(a -> 'lines') = 'array' then
      (select string_agg(btrim(l), ', ') from jsonb_array_elements_text(a -> 'lines') l where btrim(l) <> '')
    else concat_ws(', ', nullif(btrim(a ->> 'line1'), ''), nullif(btrim(a ->> 'line2'), ''),
                         nullif(btrim(a ->> 'town'), ''), nullif(btrim(a ->> 'county'), ''),
                         nullif(btrim(a ->> 'postcode'), ''))
  end), '');
$$;

-- -----------------------------------------------------------------------------
-- 1. The notes
-- -----------------------------------------------------------------------------
create table if not exists public.member_notes (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  created_by  uuid references public.people(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists member_notes_member on public.member_notes (member_id, created_at desc);

-- Who wrote it comes from the session, whatever the browser sent; and a note,
-- once written, is not rewritten.
create or replace function app.member_note_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'A note is not edited. Delete it and write it again.' using errcode = '42501';
  end if;
  new.created_by := app.person_id();
  new.created_at := now();
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists member_notes_stamp on public.member_notes;
create trigger member_notes_stamp before insert or update on public.member_notes
  for each row execute function app.member_note_stamp();

drop trigger if exists member_notes_audit on public.member_notes;
create trigger member_notes_audit after insert or delete on public.member_notes
  for each row execute function app.audit_row();

alter table public.member_notes enable row level security;
revoke all on public.member_notes from anon, authenticated;
grant select, insert, delete on public.member_notes to authenticated;

drop policy if exists member_notes_read on public.member_notes;
create policy member_notes_read on public.member_notes
  for select to authenticated using ((select app.is_membership_staff()));

drop policy if exists member_notes_add on public.member_notes;
create policy member_notes_add on public.member_notes
  for insert to authenticated with check ((select app.is_membership_staff()));

drop policy if exists member_notes_remove on public.member_notes;
create policy member_notes_remove on public.member_notes
  for delete to authenticated
  using ((select app.is_membership_staff())
         and (created_by = (select app.person_id()) or (select app.is_super_user())));

-- The notes as the admin app lists them, with the writer's name.
drop view if exists public.admin_member_notes;
create view public.admin_member_notes
with (security_invoker = true) as
select q.* from (
  select n.id, n.member_id, n.body, n.created_at, n.created_by,
         nullif(btrim(concat_ws(' ', w.given_name, w.family_name)), '') as written_by,
         n.created_by = app.person_id() as mine
    from public.member_notes n
    left join public.people w on w.id = n.created_by
) q, lateral (select app.is_membership_staff() as staff_gate) g
where g.staff_gate;
grant select on public.admin_member_notes to authenticated;

-- -----------------------------------------------------------------------------
-- 2. The directory
-- -----------------------------------------------------------------------------
drop view if exists public.admin_member_directory;
create view public.admin_member_directory
with (security_invoker = true) as
select q.* from (
  select m.id, m.membership_number, m.is_active, m.status,
         p.given_name, p.family_name, p.post_nominals,
         g.name as grade,
         o.name as employer, m.current_job_title, m.joined_on,
         p.email as work_email,
         p.alt_email as private_email,
         p.preferred_email,
         app.contact_email(p.id) as contact_email,
         p.mobile,
         app.address_text(p.business_address) as business_address,
         app.address_text(p.home_address)     as home_address,
         p.auth_user_id is not null as has_account,
         (select count(*)::int from public.member_notes n where n.member_id = m.id) as notes_count,
         (select n.body from public.member_notes n where n.member_id = m.id
           order by n.created_at desc limit 1) as last_note,
         (select n.created_at from public.member_notes n where n.member_id = m.id
           order by n.created_at desc limit 1) as last_note_at
    from public.members m
    join public.people p on p.id = m.person_id
    join public.membership_grades g on g.id = m.grade_id
    left join public.organisations o on o.id = m.employer_id
) q, lateral (select app.is_membership_staff() as staff_gate) g
where g.staff_gate;
grant select on public.admin_member_directory to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Every export is written down
-- -----------------------------------------------------------------------------
create or replace function public.record_member_export(p_rows int, p_what text default 'directory')
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not app.is_membership_staff() then
    raise exception 'Only membership staff may export the member directory.' using errcode = '42501';
  end if;
  insert into public.audit_log (actor_id, actor_role, action, table_name, row_id, before, after, note)
  -- The person, not the account (0025): actor_id is a people id, and a login id
  -- here would fail the foreign key and take the export record with it.
  values (app.person_id(), 'authenticated', 'EXPORT', 'admin_member_directory', null, null,
          jsonb_build_object('rows', greatest(coalesce(p_rows, 0), 0),
                             'what', left(coalesce(nullif(btrim(p_what), ''), 'directory'), 60)),
          'Member directory exported to Excel');
end;
$$;
revoke all on function public.record_member_export(int, text) from public, anon;
grant execute on function public.record_member_export(int, text) to authenticated;
