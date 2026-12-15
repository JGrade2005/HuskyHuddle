-- Local development seed data.
--
-- `npm run db:reset` runs this file after the migrations, against the LOCAL
-- database only. `supabase db push` does not run it unless --include-seed is
-- passed, so never pass that flag when pushing to production: sample users and
-- groups must stay out of the production database.
--
-- Campus locations are not seeded here. They come from a migration, so
-- production gets them too.
--
-- Sample accounts (local only). Each one can sign in with the password
-- `password123`. The names end in "(sample)" so they are never mistaken for
-- real students.
--
--   alex.sample@uconn.edu     Alex Chen (sample)     organizer of two groups
--   jordan.sample@uconn.edu   Jordan Lee (sample)
--   sam.sample@uconn.edu      Sam Patel (sample)
--   riley.sample@uconn.edu    Riley Gomez (sample)

-- Accounts ---------------------------------------------------------------------

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(),
  '', '', '', '', '', '', '', ''
from (values
  ('11111111-1111-4111-8111-111111111111'::uuid, 'alex.sample@uconn.edu'),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'jordan.sample@uconn.edu'),
  ('33333333-3333-4333-8333-333333333333'::uuid, 'sam.sample@uconn.edu'),
  ('44444444-4444-4444-8444-444444444444'::uuid, 'riley.sample@uconn.edu')
) as u (id, email);

-- Supabase Auth needs an email identity for each account to allow password sign-in.
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now()
from auth.users
where email like '%.sample@uconn.edu';

-- Profiles ---------------------------------------------------------------------

insert into public.profiles (id, display_name, major, graduation_year) values
  ('11111111-1111-4111-8111-111111111111', 'Alex Chen (sample)', 'Computer Science', 2027),
  ('22222222-2222-4222-8222-222222222222', 'Jordan Lee (sample)', 'Biology', 2028),
  ('33333333-3333-4333-8333-333333333333', 'Sam Patel (sample)', 'Finance', 2026),
  ('44444444-4444-4444-8444-444444444444', 'Riley Gomez (sample)', 'Psychology', 2029);

-- Groups -----------------------------------------------------------------------

-- Times are relative to when the seed runs, so the upcoming samples stay upcoming.
-- Meetings start on the hour in UConn local time (America/New_York).
with day as (
  select (date_trunc('day', now() at time zone 'America/New_York')) as d
)
insert into public.study_groups (
  id, marker_type, title, course, description, location_id, room_spot,
  floor_code, pin_x, pin_y, table_code,
  starts_at, ends_at, capacity, organizer_id, status, cancelled_at
)
select
  g.id, g.marker_type, g.title, g.course, g.description, g.location_id, g.room_spot,
  g.floor_code, g.pin_x, g.pin_y, g.table_code,
  ((select d from day) + g.starts) at time zone 'America/New_York',
  ((select d from day) + g.starts + g.length) at time zone 'America/New_York',
  g.capacity, g.organizer_id, g.status,
  case when g.status = 'cancelled' then now() end
from (values
  -- Upcoming, with open spots.
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'exam', 'CSE 2050 midterm review (sample)', 'CSE 2050',
   'Going over practice problems for the data structures midterm.', 'homer-babbidge-library',
   '4-182 A·B, Table 4-4', '4', 96.0, 21.7, '4-4', interval '1 day 18 hours', interval '2 hours', 6,
   '11111111-1111-4111-8111-111111111111'::uuid, 'scheduled'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'talk', 'Intro bio study group (sample)', 'BIOL 1107',
   '', 'student-union', 'Student Lounges, Table 1-2', '1', 50.3, 54.4, '1-2',
   interval '2 days 14 hours', interval '90 minutes', 8,
   '22222222-2222-4222-8222-222222222222'::uuid, 'scheduled'),
  -- Upcoming and full (capacity 2, two members): visible with zero open spots.
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'help', 'Finance homework help (sample)', 'FNCE 3101',
   'Working through problem set 6.', 'student-union', 'Student Lounges, Table 1-1',
   '1', 35.5, 54.4, '1-1', interval '1 day 16 hours', interval '1 hour', 2,
   '33333333-3333-4333-8333-333333333333'::uuid, 'scheduled'),
  -- Cancelled: hidden from discovery; members still see Cancelled.
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'quiet', 'Quiet study session (sample)', 'PSYC 1100',
   '', 'homer-babbidge-library', '24-hour study P-169, Table P-11',
   'P', 78.8, 39.8, 'P-11', interval '3 days 10 hours', interval '2 hours', 4,
   '11111111-1111-4111-8111-111111111111'::uuid, 'cancelled'),
  -- Expired: started yesterday; members still see Expired.
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'quiet', 'Yesterday''s reading group (sample)', 'ENGL 1010',
   '', 'student-union', 'Meeting Room, Table 1-5', '1', 66.1, 54.9, '1-5',
   interval '-1 day 15 hours', interval '1 hour', 5,
   '44444444-4444-4444-8444-444444444444'::uuid, 'scheduled')
) as g (id, marker_type, title, course, description, location_id, room_spot,
        floor_code, pin_x, pin_y, table_code, starts, length, capacity, organizer_id, status);

-- Memberships ------------------------------------------------------------------

-- Every organizer is a member of their own group.
insert into public.memberships (group_id, profile_id)
select id, organizer_id from public.study_groups;

insert into public.memberships (group_id, profile_id) values
  ('a0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222'),
  ('a0000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444444'),
  ('a0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('a0000000-0000-4000-8000-000000000004', '33333333-3333-4333-8333-333333333333'),
  ('a0000000-0000-4000-8000-000000000005', '22222222-2222-4222-8222-222222222222');
