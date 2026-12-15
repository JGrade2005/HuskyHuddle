-- Floor, pin, and table for groups that meet in a building with a floor plan. All three are set by
-- the API, which checks the pin against the floor plans (src/services/floorPlans.ts) and works out
-- the table from it. They stay fixed after creation, like the building and time.
--
-- Safe to apply before the matching API is deployed: the new columns are optional, the new
-- create_study_group parameters have defaults, and the view only gains columns at the end.

create extension if not exists btree_gist with schema extensions;

alter table public.study_groups
  add column floor_code text check (floor_code ~ '^[A-Z0-9]{1,3}$'),
  add column pin_x double precision check (pin_x between 0 and 100),
  add column pin_y double precision check (pin_y between 0 and 100),
  -- Such as '1-5'. Unique within a building (src/services/planTableData.ts).
  add column table_code text check (table_code ~ '^[A-Z0-9]{1,3}-[0-9]{1,4}$'),
  add constraint study_groups_pin_complete check (num_nulls(floor_code, pin_x, pin_y) in (0, 3)),
  add constraint study_groups_table_needs_pin check (table_code is null or floor_code is not null),
  -- A table holds one scheduled group at a time. Cancelling frees it. Back to back is allowed.
  add constraint study_groups_table_free exclude using gist (
    location_id with =,
    table_code with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status = 'scheduled' and table_code is not null);

create or replace view public.study_group_summaries
with (security_invoker = true)
as
select
  g.id, g.marker_type, g.title, g.course, g.description, g.location_id, g.room_spot,
  g.starts_at, g.ends_at, g.capacity, g.organizer_id, g.status, g.cancelled_at,
  g.created_at, g.updated_at,
  coalesce(m.member_count, 0)::integer as member_count,
  (g.capacity - coalesce(m.member_count, 0))::integer as open_spots,
  case
    when g.status = 'cancelled' then 'cancelled'
    when g.starts_at <= now() then 'expired'
    else 'upcoming'
  end as api_status,
  g.floor_code, g.pin_x, g.pin_y, g.table_code
from public.study_groups g
left join (
  select group_id, count(*) as member_count
  from public.memberships
  group by group_id
) m on m.group_id = g.id;

-- A new parameter list makes a second overload, so the old function is replaced.
drop function public.create_study_group(
  uuid, text, text, text, text, text, timestamptz, timestamptz, integer, text
);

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
  p_marker_type text default 'quiet',
  p_floor_code text default null,
  p_pin_x double precision default null,
  p_pin_y double precision default null,
  p_table_code text default null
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

  -- Two requests for one table go one after the other. Without this, inserting at the same moment
  -- can deadlock on the exclusion constraint instead of raising table_taken.
  if p_table_code is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(p_location_id || '/' || p_table_code, 0)
    );
  end if;

  begin
    insert into public.study_groups (
      title, course, description, location_id, room_spot,
      starts_at, ends_at, capacity, marker_type, organizer_id,
      floor_code, pin_x, pin_y, table_code
    )
    values (
      trim(p_title), trim(p_course), coalesce(trim(p_description), ''), p_location_id,
      nullif(trim(p_room_spot), ''), p_starts_at, p_ends_at, p_capacity,
      coalesce(p_marker_type, 'quiet'), p_actor,
      p_floor_code, p_pin_x, p_pin_y, p_table_code
    )
    returning * into v_group;
  exception when exclusion_violation then
    perform public.hh_raise(
      'table_taken', 'Another group has that table at this time. Choose another table.'
    );
  end;

  insert into public.memberships (group_id, profile_id) values (v_group.id, p_actor);

  return v_group;
end;
$$;

revoke all on function public.create_study_group(
  uuid, text, text, text, text, text, timestamptz, timestamptz, integer, text,
  text, double precision, double precision, text
) from public, anon, authenticated;

grant execute on function public.create_study_group(
  uuid, text, text, text, text, text, timestamptz, timestamptz, integer, text,
  text, double precision, double precision, text
) to service_role;

-- Existing groups in these buildings get a free table, starting with the main floor. Their old spot
-- text is replaced, because it may name a walkway or another floor. The list matches
-- src/services/planTableData.ts when this migration was written.
create temporary table hh_tables (
  preference integer, location_id text, floor_code text, table_code text,
  x double precision, y double precision, spot text
);

insert into hh_tables values
  (1, 'homer-babbidge-library', '1', '1-1', 12.3, 2.8, '1106 A·B, Table 1-1'),
  (2, 'homer-babbidge-library', '1', '1-2', 24.2, 2.8, '1106 A·B, Table 1-2'),
  (3, 'homer-babbidge-library', '1', '1-3', 43.3, 2.8, '1107 A-D, Table 1-3'),
  (4, 'homer-babbidge-library', '1', '1-4', 56.3, 2.8, '1107 A-D, Table 1-4'),
  (5, 'homer-babbidge-library', '1', '1-5', 43.3, 12.8, 'Study Space 1107, Table 1-5'),
  (6, 'homer-babbidge-library', '1', '1-6', 50, 12.8, 'Study Space 1107, Table 1-6'),
  (7, 'homer-babbidge-library', '1', '1-7', 56.7, 12.8, 'Study Space 1107, Table 1-7'),
  (8, 'homer-babbidge-library', '1', '1-8', 43.3, 24.3, 'Study Space 1107, Table 1-8'),
  (9, 'homer-babbidge-library', '1', '1-9', 50, 24.3, 'Study Space 1107, Table 1-9'),
  (10, 'homer-babbidge-library', '1', '1-10', 56.7, 24.3, 'Study Space 1107, Table 1-10'),
  (11, 'homer-babbidge-library', '1', '1-11', 12.8, 34, '1105 A·B, Table 1-11'),
  (12, 'homer-babbidge-library', '1', '1-12', 24.9, 34, '1105 A·B, Table 1-12'),
  (13, 'homer-babbidge-library', '1', '1-13', 12.4, 64.8, '1104 A·B, Table 1-13'),
  (14, 'homer-babbidge-library', '1', '1-14', 24.9, 64.8, '1104 A·B, Table 1-14'),
  (15, 'homer-babbidge-library', '1', '1-15', 2.3, 63.2, '1104 C-F, Table 1-15'),
  (16, 'homer-babbidge-library', '1', '1-16', 2.3, 83.8, '1104 C-F, Table 1-16'),
  (17, 'homer-babbidge-library', '1', '1-17', 11.2, 97.3, '1103 A·B, Table 1-17'),
  (18, 'homer-babbidge-library', '1', '1-18', 23.2, 97.3, '1103 A·B, Table 1-18'),
  (19, 'homer-babbidge-library', '1', '1-19', 23, 18.8, '1128, Table 1-19'),
  (20, 'homer-babbidge-library', '1', '1-20', 21.7, 44, 'Booth, Table 1-20'),
  (21, 'homer-babbidge-library', '1', '1-21', 21.7, 54.5, 'Booth, Table 1-21'),
  (22, 'homer-babbidge-library', '1', '1-22', 29.7, 64.5, 'Booth, Table 1-22'),
  (23, 'homer-babbidge-library', '1', '1-23', 72, 46.1, 'Booth, Table 1-23'),
  (24, 'homer-babbidge-library', '4', '4-1', 49.6, 51.8, 'Booth, Table 4-1'),
  (25, 'homer-babbidge-library', '4', '4-2', 4.3, 71.8, '4-134 A·B, Table 4-2'),
  (26, 'homer-babbidge-library', '4', '4-3', 3.3, 97.5, '4-129, Table 4-3'),
  (27, 'homer-babbidge-library', '4', '4-4', 96, 21.7, '4-182 A·B, Table 4-4'),
  (28, 'homer-babbidge-library', '4', '4-5', 96.8, 2.5, '4-177, Table 4-5'),
  (29, 'homer-babbidge-library', '4', '4-6', 77.9, 79.3, '4-200, Table 4-6'),
  (30, 'homer-babbidge-library', '4', '4-7', 96.8, 97.5, '4-100, Table 4-7'),
  (31, 'homer-babbidge-library', '3', '3-1', 49.9, 24, 'Graduate Study Commons, Table 3-1'),
  (32, 'homer-babbidge-library', '3', '3-2', 11.6, 42.9, 'Group booth, Table 3-2'),
  (33, 'homer-babbidge-library', '3', '3-3', 23.9, 43.5, 'Booth, Table 3-3'),
  (34, 'homer-babbidge-library', '3', '3-4', 11.6, 63.6, 'Group booth, Table 3-4'),
  (35, 'homer-babbidge-library', '3', '3-5', 23.9, 64.5, 'Booth, Table 3-5'),
  (36, 'homer-babbidge-library', '3', '3-6', 97.3, 21.3, '3-166 A·B, Table 3-6'),
  (37, 'homer-babbidge-library', '3', '3-7', 77.9, 79.4, '3-182, Table 3-7'),
  (38, 'homer-babbidge-library', '2', '2-1', 89.9, 33, 'Quiet Study, Art & Design, Table 2-1'),
  (39, 'homer-babbidge-library', '2', '2-2', 96.7, 33, 'Quiet Study, Art & Design, Table 2-2'),
  (40, 'homer-babbidge-library', '2', '2-3', 89.9, 41.1, 'Quiet Study, Art & Design, Table 2-3'),
  (41, 'homer-babbidge-library', '2', '2-4', 96.7, 41.1, 'Quiet Study, Art & Design, Table 2-4'),
  (42, 'homer-babbidge-library', '2', '2-5', 89.9, 57.3, 'Quiet Study, Art & Design, Table 2-5'),
  (43, 'homer-babbidge-library', '2', '2-6', 96.7, 57.3, 'Quiet Study, Art & Design, Table 2-6'),
  (44, 'homer-babbidge-library', '2', '2-7', 89.9, 65.4, 'Quiet Study, Art & Design, Table 2-7'),
  (45, 'homer-babbidge-library', '2', '2-8', 96.7, 65.4, 'Quiet Study, Art & Design, Table 2-8'),
  (46, 'homer-babbidge-library', '2', '2-9', 3, 2.5, '2-149, Table 2-9'),
  (47, 'homer-babbidge-library', '2', '2-10', 97, 2.5, '2-177, Table 2-10'),
  (48, 'homer-babbidge-library', '2', '2-11', 97, 97.5, '2-100, Table 2-11'),
  (49, 'homer-babbidge-library', '2', '2-12', 83.5, 45.8, 'Booth, Table 2-12'),
  (50, 'homer-babbidge-library', '2', '2-13', 77.2, 78.1, '2-200, Table 2-13'),
  (51, 'homer-babbidge-library', '2', '2-14', 93.5, 75.9, 'Jausz Room, Table 2-14'),
  (52, 'homer-babbidge-library', 'P', 'P-1', 26.8, 5.5, 'Bookworms Cafe · 24-hour study, Table P-1'),
  (53, 'homer-babbidge-library', 'P', 'P-2', 33.2, 5.5, 'Bookworms Cafe · 24-hour study, Table P-2'),
  (54, 'homer-babbidge-library', 'P', 'P-3', 39.5, 5.5, 'Bookworms Cafe · 24-hour study, Table P-3'),
  (55, 'homer-babbidge-library', 'P', 'P-4', 45.8, 5.5, 'Bookworms Cafe · 24-hour study, Table P-4'),
  (56, 'homer-babbidge-library', 'P', 'P-5', 14.2, 16.5, 'Bookworms Cafe · 24-hour study, Table P-5'),
  (57, 'homer-babbidge-library', 'P', 'P-6', 20.5, 16.5, 'Bookworms Cafe · 24-hour study, Table P-6'),
  (58, 'homer-babbidge-library', 'P', 'P-7', 26.8, 16.5, 'Bookworms Cafe · 24-hour study, Table P-7'),
  (59, 'homer-babbidge-library', 'P', 'P-8', 33.2, 16.5, 'Bookworms Cafe · 24-hour study, Table P-8'),
  (60, 'homer-babbidge-library', 'P', 'P-9', 39.5, 16.5, 'Bookworms Cafe · 24-hour study, Table P-9'),
  (61, 'homer-babbidge-library', 'P', 'P-10', 45.8, 16.5, 'Bookworms Cafe · 24-hour study, Table P-10'),
  (62, 'homer-babbidge-library', 'P', 'P-11', 78.8, 39.8, '24-hour study P-169, Table P-11'),
  (63, 'homer-babbidge-library', 'P', 'P-12', 78.8, 30.6, '24-hour study P-169, Table P-12'),
  (64, 'homer-babbidge-library', 'P', 'P-13', 54.4, 97.4, 'Auriemma Family Reading Room, Table P-13'),
  (65, 'homer-babbidge-library', 'P', 'P-14', 54.4, 88.2, 'Auriemma Family Reading Room, Table P-14'),
  (66, 'homer-babbidge-library', 'P', 'P-15', 17.3, 5.3, 'Booth, Table P-15'),
  (67, 'homer-babbidge-library', 'P', 'P-16', 64.2, 21.2, '24-hour quiet study, Table P-16'),
  (68, 'homer-babbidge-library', 'P', 'P-17', 64.2, 57.5, 'Booths, Table P-17'),
  (69, 'homer-babbidge-library', 'B', 'B-1', 24, 26.3, 'B-149 A·B, Table B-1'),
  (70, 'homer-babbidge-library', 'B', 'B-2', 55.6, 53.3, 'Booth, Table B-2'),
  (71, 'homer-babbidge-library', 'B', 'B-3', 55.6, 61.2, 'Booth, Table B-3'),
  (72, 'homer-babbidge-library', 'B', 'B-4', 16.3, 55.3, 'B-144 A·B, Table B-4'),
  (73, 'homer-babbidge-library', 'B', 'B-5', 24.4, 79.6, 'B-141 A·B, Table B-5'),
  (74, 'homer-babbidge-library', 'B', 'B-6', 56.2, 70.8, 'Leisure Reading Room, Table B-6'),
  (75, 'student-union', '1', '1-1', 35.5, 54.4, 'Student Lounges, Table 1-1'),
  (76, 'student-union', '1', '1-2', 50.3, 54.4, 'Student Lounges, Table 1-2'),
  (77, 'student-union', '1', '1-3', 40.5, 31.5, 'Small meeting room, Table 1-3'),
  (78, 'student-union', '1', '1-4', 59.6, 54.9, 'Student Lounges, Table 1-4'),
  (79, 'student-union', '1', '1-5', 66.1, 54.9, 'Meeting Room, Table 1-5'),
  (80, 'student-union', '4', '4-1', 73.2, 33.8, 'Small meeting room, Table 4-1'),
  (81, 'student-union', '4', '4-2', 50.3, 53.1, 'Meeting Room, Table 4-2'),
  (82, 'student-union', '3', '3-1', 16.4, 22.7, 'Meeting Rooms, Table 3-1'),
  (83, 'student-union', '3', '3-2', 20.1, 22.7, 'Meeting Rooms, Table 3-2'),
  (84, 'student-union', '3', '3-3', 23.8, 22.7, 'Meeting Rooms, Table 3-3'),
  (85, 'student-union', '3', '3-4', 27.5, 22.7, 'Meeting Rooms, Table 3-4'),
  (86, 'student-union', '3', '3-5', 31.2, 22.7, 'Meeting Rooms, Table 3-5'),
  (87, 'student-union', '3', '3-6', 27.5, 35.7, 'Meeting Rooms, Table 3-6'),
  (88, 'student-union', '3', '3-7', 31.2, 35.7, 'Meeting Rooms, Table 3-7'),
  (89, 'student-union', '3', '3-8', 43.3, 57.6, 'Table 3-8'),
  (90, 'student-union', '3', '3-9', 47.2, 61.2, 'Meeting Rooms, Table 3-9'),
  (91, 'student-union', '3', '3-10', 50.8, 61.2, 'Meeting Rooms, Table 3-10'),
  (92, 'student-union', '3', '3-11', 68.6, 61.2, 'Meeting Rooms, Table 3-11'),
  (93, 'student-union', '3', '3-12', 72.2, 61.2, 'Meeting Rooms, Table 3-12'),
  (94, 'student-union', '2', '2-1', 44.7, 57.6, 'Meeting Room, Table 2-1');

do $$
declare
  v_group record;
  v_table record;
begin
  for v_group in
    select g.id, g.location_id, g.starts_at, g.ends_at
    from public.study_groups g
    where g.floor_code is null
      and g.location_id in (select t.location_id from hh_tables t)
    -- Upcoming meetings choose first.
    order by (g.status = 'scheduled' and g.starts_at > now()) desc, g.starts_at, g.id
  loop
    select t.* into v_table
    from hh_tables t
    where t.location_id = v_group.location_id
      and not exists (
        select 1 from public.study_groups other
        where other.location_id = t.location_id
          and other.table_code = t.table_code
          and tstzrange(other.starts_at, other.ends_at)
              && tstzrange(v_group.starts_at, v_group.ends_at)
      )
    order by t.preference
    limit 1;

    if not found then
      raise exception 'No free table for group %', v_group.id;
    end if;

    update public.study_groups
    set floor_code = v_table.floor_code, pin_x = v_table.x, pin_y = v_table.y,
        table_code = v_table.table_code, room_spot = v_table.spot
    where id = v_group.id;
  end loop;
end;
$$;

drop table hh_tables;
