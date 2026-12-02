-- Core tables for Husky Huddle: profiles, study locations, study groups, and
-- memberships. Matches docs/planning/SCHEMA.md.
--
-- Access model (docs/planning/ARCHITECTURE.md): the browser never reads or
-- writes these tables. Every table has Row Level Security enabled with no
-- policies, and the browser roles (anon, authenticated) have no privileges, so
-- the public anon key cannot reach any app data. The Express API connects with
-- server credentials and changes data through the functions in the
-- group_functions migration, which enforce ownership and membership rules.

-- Profiles -------------------------------------------------------------------

-- One row per student. Email stays in auth.users and is never copied here, so
-- profile, group, and roster queries cannot expose it by accident.
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  display_name    text not null check (char_length(trim(display_name)) between 1 and 40),
  major           text not null check (char_length(trim(major)) between 1 and 60),
  -- Wide safety net. The API enforces the current year through ten years ahead.
  graduation_year integer not null check (graduation_year between 2000 and 2100),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Study locations ------------------------------------------------------------

-- Predefined meeting places. Students cannot create locations.
create table public.study_locations (
  id         text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null unique,
  latitude   double precision not null check (latitude between -90 and 90),
  longitude  double precision not null check (longitude between -180 and 180),
  details    text not null default '',
  hours_url  text,
  -- Inactive locations are hidden from new groups but keep existing groups valid.
  is_active  boolean not null default true
);

-- Study groups ---------------------------------------------------------------

create table public.study_groups (
  id            uuid primary key default gen_random_uuid(),
  marker_type   text not null default 'quiet'
                  check (marker_type in ('quiet', 'talk', 'exam', 'help')),
  title         text not null check (char_length(trim(title)) between 1 and 80),
  course        text not null check (char_length(trim(course)) between 1 and 40),
  description   text not null default '' check (char_length(description) <= 500),
  location_id   text not null references public.study_locations (id),
  room_spot     text check (char_length(trim(room_spot)) between 1 and 80),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  -- Capacity includes the organizer, so the smallest useful group is two.
  capacity      integer not null check (capacity between 2 and 50),
  organizer_id  uuid not null references public.profiles (id) on delete cascade,
  -- "expired" is derived from starts_at, never stored.
  status        text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint study_groups_ends_after_starts check (ends_at > starts_at),
  constraint study_groups_cancelled_at_matches_status
    check ((status = 'cancelled') = (cancelled_at is not null))
);

-- Memberships ----------------------------------------------------------------

-- The organizer also has a row, so member counts need no special cases.
-- The composite primary key lets each student join a group only once.
create table public.memberships (
  group_id    uuid not null references public.study_groups (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (group_id, profile_id)
);

-- Indexes ----------------------------------------------------------------------

create index study_groups_starts_at_idx   on public.study_groups (starts_at);
create index study_groups_location_id_idx on public.study_groups (location_id);
create index study_groups_organizer_idx   on public.study_groups (organizer_id);
create index memberships_profile_id_idx   on public.memberships (profile_id);

-- updated_at -------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger study_groups_set_updated_at
  before update on public.study_groups
  for each row execute function public.set_updated_at();

-- Derived values ---------------------------------------------------------------

-- Member count, open spots, and the API status, computed from the stored rows so
-- they cannot get out of sync. Discovery shows rows where api_status = 'upcoming'.
-- Full groups stay visible with open_spots = 0.
create view public.study_group_summaries
with (security_invoker = true)
as
select
  g.*,
  coalesce(m.member_count, 0)::integer as member_count,
  (g.capacity - coalesce(m.member_count, 0))::integer as open_spots,
  case
    when g.status = 'cancelled' then 'cancelled'
    when g.starts_at <= now() then 'expired'
    else 'upcoming'
  end as api_status
from public.study_groups g
left join (
  select group_id, count(*) as member_count
  from public.memberships
  group by group_id
) m on m.group_id = g.id;

-- Security ---------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.study_locations enable row level security;
alter table public.study_groups    enable row level security;
alter table public.memberships     enable row level security;

-- Supabase grants new public tables to the browser roles by default. Remove
-- those grants so the anon key has nothing to read even if RLS were turned off.
revoke all on table
  public.profiles,
  public.study_locations,
  public.study_groups,
  public.memberships,
  public.study_group_summaries
from anon, authenticated;

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Apply the same rule to tables, views, sequences, and functions that later
-- migrations create, so a new table is never exposed by accident.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
