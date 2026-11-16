# Husky Huddle: Database Schema

**Status:** Draft for team review  
**Database:** Supabase PostgreSQL  
**Related:** `ARCHITECTURE.md`, `API.md`

This is the relational model for the MVP. The SQL below is a draft for review, not a migration. Migrations will live in `supabase/migrations/` once the Supabase project exists.

## 1. Overview

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : "has"
  PROFILES ||--o{ STUDY_GROUPS : "organizes"
  PROFILES ||--o{ MEMBERSHIPS : "joins"
  STUDY_GROUPS ||--o{ MEMBERSHIPS : "has"
  STUDY_LOCATIONS ||--o{ STUDY_GROUPS : "hosts"

  PROFILES {
    uuid id PK
    text display_name
    text major
    text academic_year
    text bio
  }
  STUDY_LOCATIONS {
    text id PK
    text name
    float latitude
    float longitude
    text details
    boolean is_active
  }
  STUDY_GROUPS {
    uuid id PK
    text title
    text course
    text description
    text location_id FK
    timestamptz starts_at
    timestamptz ends_at
    int capacity
    uuid organizer_id FK
    text status
  }
  MEMBERSHIPS {
    uuid group_id PK
    uuid profile_id PK
    timestamptz joined_at
  }
```

`AUTH_USERS` is Supabase's built-in `auth.users` table. It holds email and password data and is managed by Supabase Auth.

## 2. Tables

### profiles

One row per student, created on first sign-in.

```sql
create table profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(trim(display_name)) between 1 and 60),
  major         text not null check (char_length(trim(major)) between 1 and 80),
  academic_year text not null check (academic_year in
                  ('First year', 'Sophomore', 'Junior', 'Senior', 'Graduate', 'Other')),
  bio           text not null default '' check (char_length(bio) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
```

- **No email column.** Email stays in `auth.users`, so it is never returned with profiles or groups by accident.
- **Same id as the auth user.** Deleting an account removes the profile.
- Limits match the prototype's `validateProfile`.

### study_locations

Predefined meeting places. Students cannot create locations.

```sql
create table study_locations (
  id         text primary key,             -- readable slug, e.g. 'homer-babbidge-library'
  name       text not null unique,
  latitude   double precision not null check (latitude between -90 and 90),
  longitude  double precision not null check (longitude between -180 and 180),
  details    text not null default '',     -- pending card 3
  is_active  boolean not null default true
);
```

- **Seeded** with the six prototype locations and coordinates from `src/services/locations.ts`.
- **`is_active`** hides a location from new groups without breaking existing groups that reference it.
- **Pending card 3:** which extra details to store, such as hours, amenities, or accessibility.

### study_groups

```sql
create table study_groups (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(trim(title)) between 1 and 80),
  course        text not null check (char_length(trim(course)) between 1 and 40),
  description   text not null check (char_length(trim(description)) between 1 and 500),
  location_id   text not null references study_locations (id),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  capacity      integer not null check (capacity between 2 and 50),
  organizer_id  uuid not null references profiles (id) on delete cascade,
  status        text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  check (ends_at > starts_at),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
```

- **Times are stored in UTC** (`timestamptz`). The browser shows them in the student's local timezone, as the prototype does.
- **Capacity includes the organizer**, matching the prototype (pending card 1).
- **Cancelled, not deleted** (pending card 1). Members can still see that a group was cancelled, and history is kept.
- **"Starts in the future" is checked by the API, not the database**, because a database check using the current time would also reject valid edits to older rows.
- **Past groups** need no status. A group has ended when `ends_at <= now()`.

**Proposed optional columns** (from `docs/ideas/room-locations.md`, pending team decision):

```sql
  room_spot     text check (char_length(room_spot) <= 80),
  room_status   text check (room_status in ('booked', 'unconfirmed', 'meetup')),
```

Both are nullable, so they can be added later without changing existing rows.

### memberships

```sql
create table memberships (
  group_id    uuid not null references study_groups (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (group_id, profile_id)
);
```

- **The primary key prevents joining the same group twice.**
- **The organizer has a membership row**, created in the same transaction as the group. Member counts then include the organizer without special cases.

## 3. Derived values

Not stored, so they cannot get out of sync:

| Value | How it is computed |
|---|---|
| Member count | `count(*)` of memberships for the group |
| Remaining spots | `capacity - member count` |
| Has started | `starts_at <= now()` |
| Has ended | `ends_at <= now()` |
| Is member / organizer | Membership row exists / `organizer_id` matches the signed-in student |

## 4. Capacity and concurrency

The database cannot express "member count is at most capacity" as a simple check, so the API enforces it inside a transaction:

```sql
begin;
select capacity, status, starts_at from study_groups where id = $1 for update;
select count(*) from memberships where group_id = $1;
-- API checks: status = 'active', starts_at > now(), count < capacity
insert into memberships (group_id, profile_id) values ($1, $2);
commit;
```

`for update` locks the group row, so two students trying to take the last spot are handled one after the other. Editing capacity uses the same lock and rejects a capacity below the current member count.

## 5. Indexes

The primary keys and unique constraints already create indexes. Add:

```sql
create index study_groups_starts_at_idx   on study_groups (starts_at);
create index study_groups_location_id_idx on study_groups (location_id);
create index study_groups_organizer_idx   on study_groups (organizer_id);
create index memberships_profile_id_idx   on memberships (profile_id);   -- "my groups"
```

Text search uses `ilike` on title, course, and description. That is fine at MVP size. Add a trigram index (`pg_trgm`) later if search becomes slow.

## 6. Security

- **Enable Row Level Security on all four tables with no policies.** This blocks access through Supabase's public anon key. The API connects with server credentials that are not limited by these policies.
- **Service role key and `DATABASE_URL` stay on the server only.** Never in `VITE_` variables.
- **Cascade deletes** remove a student's profile, organized groups, and memberships when their account is deleted.

## 7. Seed data

`supabase/seed.sql` will contain:

- The six study locations with their coordinates.
- Development-only sample profiles and groups, clearly labeled as samples, like the prototype's "(sample)" names. Never loaded in production.

## 8. Open questions

- **Pending card 1:** does the organizer count toward capacity? Can a cancelled group be restored? What happens to a group if its organizer deletes their account (currently: the group is deleted)?
- **Pending card 1:** should members be listed by name, or only counted? This affects whether the API joins memberships to profiles.
- **Pending card 3:** extra location details, and whether `room_spot` and `room_status` are added.
- Should `course` be free text, as now, or validated against a course list?
