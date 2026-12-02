-- Database permission and membership-rule tests. Run with `npm run db:test`
-- against the local database. Everything runs in a transaction that is rolled
-- back, so the test leaves no data behind.
--
-- Students: A (organizer), B (member), C (another student), D (no profile yet).

begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'test.a@uconn.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'test.b@uconn.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'test.c@uconn.edu'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'test.d@uconn.edu');

-- Browser roles cannot reach app data ------------------------------------------

select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.profiles'::regclass, 'public.study_locations'::regclass,
                 'public.study_groups'::regclass, 'public.memberships'::regclass)),
  'Row Level Security is on for every app table'
);

set local role anon;
select throws_ok('select * from public.study_groups', '42501', null, 'anon cannot read groups');
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok('select * from public.profiles', '42501', null, 'a signed-in browser cannot read profiles');
select throws_ok('select * from public.memberships', '42501', null, 'a signed-in browser cannot read memberships');
select throws_ok('select * from public.study_group_summaries', '42501', null, 'a signed-in browser cannot read group summaries');
select throws_ok(
  $$update public.profiles set display_name = 'x'$$, '42501', null,
  'a signed-in browser cannot write profiles directly'
);
select throws_ok(
  $$select public.join_study_group('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid())$$,
  '42501', null, 'a signed-in browser cannot call the server functions'
);
reset role;

-- Emails stay hidden -----------------------------------------------------------

select hasnt_column('public', 'profiles', 'email', 'profiles store no email');
select hasnt_column('public', 'study_group_summaries', 'email', 'group summaries expose no email');

-- Profiles: users edit only their own -----------------------------------------

select lives_ok(
  $$select public.upsert_profile('aaaaaaaa-0000-4000-8000-000000000001', '  Test A ', 'CS', 2027)$$,
  'A creates their own profile'
);
select is(
  (select display_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'Test A', 'display name is trimmed'
);
select public.upsert_profile('aaaaaaaa-0000-4000-8000-000000000002', 'Test B', 'Biology', 2028);
select public.upsert_profile('aaaaaaaa-0000-4000-8000-000000000003', 'Test C', 'Finance', 2026);
select public.upsert_profile('aaaaaaaa-0000-4000-8000-000000000001', 'Test A edited', 'CS', 2027);
select is(
  (select display_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'Test B', 'A editing their profile leaves B''s profile unchanged'
);
select throws_ok(
  $$select public.upsert_profile('aaaaaaaa-0000-4000-8000-000000000002', '   ', 'Biology', 2028)$$,
  '23514', null, 'a blank display name is rejected'
);

-- Creating a group --------------------------------------------------------------

create temp table t_group as
select (public.create_study_group(
  'aaaaaaaa-0000-4000-8000-000000000001', 'Test group', 'CSE 2050', '', 'student-union',
  null, now() + interval '1 day', now() + interval '1 day 2 hours', 2
)).id as id;

select is(
  (select array_agg(profile_id) from public.memberships where group_id = (select id from t_group)),
  array['aaaaaaaa-0000-4000-8000-000000000001'::uuid],
  'creating a group also makes the organizer a member'
);
select is(
  (select open_spots from public.study_group_summaries where id = (select id from t_group)),
  1, 'the organizer takes one spot: capacity 2 leaves 1 open'
);
select throws_ok(
  $$select public.create_study_group('aaaaaaaa-0000-4000-8000-000000000004', 'x', 'x', '',
    'student-union', null, now() + interval '1 day', now() + interval '1 day 1 hour', 4)$$,
  'P0001', 'profile_required', 'a student without a profile cannot create a group'
);
select throws_ok(
  $$select public.create_study_group('aaaaaaaa-0000-4000-8000-000000000001', 'x', 'x', '',
    'student-union', null, now() - interval '1 hour', now() + interval '1 hour', 4)$$,
  'P0001', 'validation_error', 'a group cannot start in the past'
);
select throws_ok(
  $$select public.create_study_group('aaaaaaaa-0000-4000-8000-000000000001', 'x', 'x', '',
    'not-a-place', null, now() + interval '1 day', now() + interval '1 day 1 hour', 4)$$,
  'P0001', 'validation_error', 'a group needs a supported location'
);

-- Table constraints ---------------------------------------------------------------

select throws_ok(
  $$insert into public.study_groups (title, course, location_id, starts_at, ends_at, capacity, organizer_id)
    values ('x', 'x', 'student-union', now() + interval '1 day', now() + interval '1 day 1 hour', 0,
            'aaaaaaaa-0000-4000-8000-000000000001')$$,
  '23514', null, 'capacity must be above zero (at least 2)'
);
select throws_ok(
  $$insert into public.study_groups (title, course, location_id, starts_at, ends_at, capacity, organizer_id)
    values ('x', 'x', 'student-union', now() + interval '1 day', now() + interval '23 hours', 4,
            'aaaaaaaa-0000-4000-8000-000000000001')$$,
  '23514', null, 'the end time must be after the start time'
);
select throws_ok(
  $$insert into public.memberships (group_id, profile_id)
    select id, 'aaaaaaaa-0000-4000-8000-000000000001' from t_group$$,
  '23505', null, 'the same student cannot have two memberships in one group'
);

-- Only the organizer edits or cancels --------------------------------------------

select throws_ok(
  $$select public.update_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group), p_title => 'Hijacked')$$,
  'P0001', 'forbidden', 'another student cannot edit the group'
);
select throws_ok(
  $$select public.cancel_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group))$$,
  'P0001', 'forbidden', 'another student cannot cancel the group'
);
select is(
  (select (public.update_study_group('aaaaaaaa-0000-4000-8000-000000000001', (select id from t_group), p_title => 'Renamed')).title),
  'Renamed', 'the organizer can edit the group'
);

-- Joining and leaving --------------------------------------------------------------

select is(
  public.join_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group)),
  true, 'B joins the group'
);
select is(
  public.join_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group)),
  false, 'joining again changes nothing'
);
select is(
  (select open_spots from public.study_group_summaries where id = (select id from t_group)),
  0, 'the group is now full'
);
select throws_ok(
  $$select public.join_study_group('aaaaaaaa-0000-4000-8000-000000000003', (select id from t_group))$$,
  'P0001', 'group_full', 'C cannot join a full group'
);
select throws_ok(
  $$select public.update_study_group('aaaaaaaa-0000-4000-8000-000000000001', (select id from t_group), p_capacity => 1)$$,
  'P0001', 'capacity_below_members', 'capacity cannot drop below the member count'
);
select throws_ok(
  $$select public.leave_study_group('aaaaaaaa-0000-4000-8000-000000000001', (select id from t_group))$$,
  'P0001', 'organizer_cannot_leave', 'the organizer cannot leave'
);

-- Roster -------------------------------------------------------------------------------

select is(
  (select array_agg(display_name order by display_name)
   from public.group_roster('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group))),
  array['Test A edited', 'Test B'], 'members see the roster as display names'
);
select throws_ok(
  $$select * from public.group_roster('aaaaaaaa-0000-4000-8000-000000000003', (select id from t_group))$$,
  'P0001', 'not_found', 'non-members cannot see the roster'
);

select is(
  public.leave_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group)),
  true, 'B leaves the group'
);
select is(
  public.leave_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group)),
  false, 'leaving again changes nothing'
);

-- Cancelled groups -------------------------------------------------------------------

select is(
  (select (public.cancel_study_group('aaaaaaaa-0000-4000-8000-000000000001', (select id from t_group))).status),
  'cancelled', 'the organizer cancels the group'
);
select throws_ok(
  $$select public.join_study_group('aaaaaaaa-0000-4000-8000-000000000002', (select id from t_group))$$,
  'P0001', 'not_found', 'a former member cannot find the cancelled group'
);
select throws_ok(
  $$select public.update_study_group('aaaaaaaa-0000-4000-8000-000000000001', (select id from t_group), p_title => 'Again')$$,
  'P0001', 'group_cancelled', 'a cancelled group cannot be edited'
);
select is(
  (select api_status from public.study_group_summaries where id = (select id from t_group)),
  'cancelled', 'the summary reports the group as cancelled'
);

select * from finish();
rollback;
