-- Functions the API calls to change data. Each one takes the acting student's id
-- (p_actor, from the verified Supabase token, never from the request body) and
-- enforces the ownership and membership rules in docs/mvp-requirements/mvp.md
-- and docs/planning/API.md inside one transaction.
--
-- Errors: each rule violation raises SQLSTATE P0001 with the API error code as
-- the message (for example 'group_full') and a readable explanation as the
-- detail. The API maps the message straight to its JSON error code.
--
-- Only server roles can run these functions. The browser roles cannot.

-- Shared helpers ---------------------------------------------------------------

create function public.hh_raise(p_code text, p_detail text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = p_detail;
end;
$$;

-- Locks the group row so concurrent joins, leaves, edits, and cancels on the same
-- group run one after another. Cancelled or expired groups are hidden from
-- students who are not current members, so those get not_found.
create function public.hh_lock_group(p_actor uuid, p_group_id uuid)
returns public.study_groups
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
begin
  select * into v_group from public.study_groups where id = p_group_id for update;

  if not found then
    perform public.hh_raise('not_found', 'This group does not exist.');
  end if;

  if (v_group.status = 'cancelled' or v_group.starts_at <= now())
     and not exists (
       select 1 from public.memberships
       where group_id = p_group_id and profile_id = p_actor
     ) then
    perform public.hh_raise('not_found', 'This group does not exist.');
  end if;

  return v_group;
end;
$$;

create function public.hh_require_profile(p_actor uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_actor is null or not exists (select 1 from public.profiles where id = p_actor) then
    perform public.hh_raise('profile_required', 'Complete your profile first.');
  end if;
end;
$$;

-- Rejects changes to a group that is no longer upcoming.
create function public.hh_require_upcoming(p_group public.study_groups)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_group.status = 'cancelled' then
    perform public.hh_raise('group_cancelled', 'This group has been cancelled.');
  end if;
  if p_group.starts_at <= now() then
    perform public.hh_raise('group_expired', 'This group has already started.');
  end if;
end;
$$;

-- Profiles ---------------------------------------------------------------------

-- Creates or updates the actor's own profile. A student can only ever write the
-- row whose id is their own account id.
create function public.upsert_profile(
  p_actor uuid,
  p_display_name text,
  p_major text,
  p_graduation_year integer
)
returns public.profiles
language plpgsql
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if p_actor is null then
    perform public.hh_raise('unauthenticated', 'Sign in first.');
  end if;

  insert into public.profiles (id, display_name, major, graduation_year)
  values (p_actor, trim(p_display_name), trim(p_major), p_graduation_year)
  on conflict (id) do update
    set display_name    = excluded.display_name,
        major           = excluded.major,
        graduation_year = excluded.graduation_year
  returning * into v_profile;

  return v_profile;
end;
$$;

-- Groups -----------------------------------------------------------------------

-- Creates a group and the organizer's membership together. If either insert
-- fails, neither row is kept.
create function public.create_study_group(
  p_actor uuid,
  p_title text,
  p_course text,
  p_description text,
  p_location_id text,
  p_room_spot text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_marker_type text default 'quiet'
)
returns public.study_groups
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
begin
  perform public.hh_require_profile(p_actor);

  if not exists (
    select 1 from public.study_locations where id = p_location_id and is_active
  ) then
    perform public.hh_raise('validation_error', 'Choose a supported campus location.');
  end if;

  if p_starts_at <= now() then
    perform public.hh_raise('validation_error', 'The start time must be in the future.');
  end if;

  insert into public.study_groups (
    title, course, description, location_id, room_spot,
    starts_at, ends_at, capacity, marker_type, organizer_id
  )
  values (
    trim(p_title), trim(p_course), coalesce(trim(p_description), ''), p_location_id,
    nullif(trim(p_room_spot), ''), p_starts_at, p_ends_at, p_capacity,
    coalesce(p_marker_type, 'quiet'), p_actor
  )
  returning * into v_group;

  insert into public.memberships (group_id, profile_id) values (v_group.id, p_actor);

  return v_group;
end;
$$;

-- Edits a group's title, course, description, capacity, or marker type. Null
-- arguments leave that field unchanged. Meeting time and building cannot change.
create function public.update_study_group(
  p_actor uuid,
  p_group_id uuid,
  p_title text default null,
  p_course text default null,
  p_description text default null,
  p_capacity integer default null,
  p_marker_type text default null
)
returns public.study_groups
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
  v_members integer;
begin
  v_group := public.hh_lock_group(p_actor, p_group_id);

  if v_group.organizer_id is distinct from p_actor then
    perform public.hh_raise('forbidden', 'Only the organizer can edit this group.');
  end if;

  perform public.hh_require_upcoming(v_group);

  if p_capacity is not null then
    select count(*) into v_members from public.memberships where group_id = p_group_id;
    if p_capacity < v_members then
      perform public.hh_raise(
        'capacity_below_members',
        format('Capacity cannot be lower than the %s current members.', v_members)
      );
    end if;
  end if;

  update public.study_groups
  set title       = coalesce(trim(p_title), title),
      course      = coalesce(trim(p_course), course),
      description = coalesce(trim(p_description), description),
      capacity    = coalesce(p_capacity, capacity),
      marker_type = coalesce(p_marker_type, marker_type)
  where id = p_group_id
  returning * into v_group;

  return v_group;
end;
$$;

-- Cancels an upcoming group. The row is kept so members still see Cancelled.
create function public.cancel_study_group(p_actor uuid, p_group_id uuid)
returns public.study_groups
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
begin
  v_group := public.hh_lock_group(p_actor, p_group_id);

  if v_group.organizer_id is distinct from p_actor then
    perform public.hh_raise('forbidden', 'Only the organizer can cancel this group.');
  end if;

  perform public.hh_require_upcoming(v_group);

  update public.study_groups
  set status = 'cancelled', cancelled_at = now()
  where id = p_group_id
  returning * into v_group;

  return v_group;
end;
$$;

-- Memberships ------------------------------------------------------------------

-- Joins a group. Returns true when a new membership was created and false when
-- the student was already a member (a repeated join is not an error, even if the
-- group has since filled). The row lock means two students competing for the last
-- spot are handled one after the other, and exactly one succeeds.
create function public.join_study_group(p_actor uuid, p_group_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
  v_members integer;
begin
  perform public.hh_require_profile(p_actor);
  v_group := public.hh_lock_group(p_actor, p_group_id);
  perform public.hh_require_upcoming(v_group);

  if exists (
    select 1 from public.memberships where group_id = p_group_id and profile_id = p_actor
  ) then
    return false;
  end if;

  select count(*) into v_members from public.memberships where group_id = p_group_id;
  if v_members >= v_group.capacity then
    perform public.hh_raise('group_full', 'This group has no spots left.');
  end if;

  insert into public.memberships (group_id, profile_id) values (p_group_id, p_actor);
  return true;
end;
$$;

-- Leaves a group. Returns true when a membership was removed and false when the
-- student was not a member (a repeated leave has no further effect). The
-- organizer cannot leave and must cancel instead.
create function public.leave_study_group(p_actor uuid, p_group_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_group public.study_groups;
begin
  v_group := public.hh_lock_group(p_actor, p_group_id);

  if v_group.organizer_id = p_actor then
    perform public.hh_raise('organizer_cannot_leave', 'Organizers cancel the group instead of leaving.');
  end if;

  perform public.hh_require_upcoming(v_group);

  delete from public.memberships where group_id = p_group_id and profile_id = p_actor;
  return found;
end;
$$;

-- Roster -------------------------------------------------------------------------

-- Display names of a group's members, for current members only. Returns no
-- account ids or emails. Non-members get not_found, matching the API.
create function public.group_roster(p_actor uuid, p_group_id uuid)
returns table (display_name text, is_organizer boolean, joined_at timestamptz)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships where group_id = p_group_id and profile_id = p_actor
  ) then
    perform public.hh_raise('not_found', 'This group does not exist.');
  end if;

  return query
    select p.display_name, (p.id = g.organizer_id), m.joined_at
    from public.memberships m
    join public.profiles p on p.id = m.profile_id
    join public.study_groups g on g.id = m.group_id
    where m.group_id = p_group_id
    order by (p.id = g.organizer_id) desc, m.joined_at;
end;
$$;

-- Permissions --------------------------------------------------------------------

-- Postgres lets everyone run new functions by default. Only the server may.
revoke all on function
  public.hh_raise(text, text),
  public.hh_lock_group(uuid, uuid),
  public.hh_require_profile(uuid),
  public.hh_require_upcoming(public.study_groups),
  public.upsert_profile(uuid, text, text, integer),
  public.create_study_group(uuid, text, text, text, text, text, timestamptz, timestamptz, integer, text),
  public.update_study_group(uuid, uuid, text, text, text, integer, text),
  public.cancel_study_group(uuid, uuid),
  public.join_study_group(uuid, uuid),
  public.leave_study_group(uuid, uuid),
  public.group_roster(uuid, uuid)
from public, anon, authenticated;

-- The helpers run as the caller, so the server role needs them too.
grant execute on function
  public.hh_raise(text, text),
  public.hh_lock_group(uuid, uuid),
  public.hh_require_profile(uuid),
  public.hh_require_upcoming(public.study_groups),
  public.upsert_profile(uuid, text, text, integer),
  public.create_study_group(uuid, text, text, text, text, text, timestamptz, timestamptz, integer, text),
  public.update_study_group(uuid, uuid, text, text, text, integer, text),
  public.cancel_study_group(uuid, uuid),
  public.join_study_group(uuid, uuid),
  public.leave_study_group(uuid, uuid),
  public.group_roster(uuid, uuid)
to service_role;
