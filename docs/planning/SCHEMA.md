# Husky Huddle: Database Schema

**Status:** Implemented in `supabase/migrations/` (2026-12-01); open questions below still need team review  
**Database:** Supabase PostgreSQL  
**Related:** `ARCHITECTURE.md`, `API.md`, `docs/mvp-requirements/mvp.md` (membership and meeting rules), `docs/design/LOCATIONS.md` (locations), `docs/features/` (Phase 2 frontend behavior)

Field names and limits match the Phase 2 frontend types in `src/types/` so the API can replace the local data layer without reshaping data.

This is the relational model for the MVP. The migrations in `supabase/migrations/` implement it. The SQL below shows the design; the migrations are the source of truth if they differ.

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
    int graduation_year
  }
  STUDY_LOCATIONS {
    text id PK
    text name
    float latitude
    float longitude
    text details
    text hours_url
    boolean is_active
  }
  STUDY_GROUPS {
    uuid id PK
    text marker_type
    text title
    text course
    text description
    text location_id FK
    text room_spot
    text floor_code
    float pin_x
    float pin_y
    text table_code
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
  display_name    text not null check (char_length(trim(display_name)) between 1 and 40),
  major           text not null check (char_length(trim(major)) between 1 and 60),
  graduation_year integer not null check (graduation_year between 2000 and 2100),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
```

- **Fields match the frontend profile** (`src/types/user.ts`): display name 1 to 40 characters, major 1 to 60, and an expected graduation year. All three are required at registration.
- **Graduation year range:** the API enforces the current year through ten years ahead, matching `validateGraduationYear` in `src/services/accountValidation.ts`. The database check is a wide safety net, because a check based on the current year would reject older rows as time passes.
- **No email column.** Email stays in `auth.users`, so it is never returned with profiles or groups by accident.
- **Same id as the auth user.** Deleting an account removes the profile.
- **The earlier `academic_year` and `bio` fields are dropped.** The Phase 2 frontend uses graduation year and has no bio.

### study_locations

Predefined meeting places. Students cannot create locations.

```sql
create table study_locations (
  id         text primary key,             -- readable slug, e.g. 'homer-babbidge-library'
  name       text not null unique,
  latitude   double precision not null check (latitude between -90 and 90),
  longitude  double precision not null check (longitude between -180 and 180),
  details    text not null default '',     -- short student-facing notes
  hours_url  text,                         -- official hours page
  is_active  boolean not null default true
);
```

- **Seeded from `docs/design/LOCATIONS.md`** (card 3). The team decided on 2026-12-01 to support two locations for the MVP: `homer-babbidge-library` and `student-union`, with the prototype coordinates.
- **`hours_url` instead of hours text.** Hours change by semester, so the app links to the official page rather than storing times that go stale (`LOCATIONS.md`, Decision 3).
- **`is_active`** hides a location from new groups without breaking existing groups that reference it.
- **Other buildings** (Herbst Hall, McHugh Hall, School of Business, Gentry Building, ITE) are not in the MVP. Adding one later is a new migration.

### study_groups

```sql
create table study_groups (
  id            uuid primary key default gen_random_uuid(),
  marker_type   text not null default 'quiet'
                  check (marker_type in ('quiet', 'talk', 'exam', 'help')),
  title         text not null check (char_length(trim(title)) between 1 and 80),
  course        text not null check (char_length(trim(course)) between 1 and 40),
  description   text not null default '' check (char_length(description) <= 500),
  location_id   text not null references study_locations (id),
  room_spot     text check (char_length(room_spot) between 1 and 80),
  floor_code    text,                    -- with pin_x and pin_y: all set or all null
  pin_x         double precision check (pin_x between 0 and 100),
  pin_y         double precision check (pin_y between 0 and 100),
  table_code    text,                    -- such as '1-5', unique within a building
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  capacity      integer not null check (capacity between 2 and 50),
  organizer_id  uuid not null references profiles (id) on delete cascade,
  status        text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  check (ends_at > starts_at),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
```

- **`marker_type`** is the group's type, matching `src/types/markerTypes.ts`: `quiet` (Quiet study), `talk` (Group discussion), `exam` (Exam review), `help` (Homework help). Groups without a type use `quiet`, as the frontend does.
- **`status` values match the frontend's stored values,** `scheduled` and `cancelled`. Expired is derived, not stored (see Derived values).
- **`room_spot`** is the optional "spot inside" text, such as "Level 4, north tables" (`LOCATIONS.md`, Decision 1, and the wireframes). Null means no spot was given. The booking status idea (`room_status` in `docs/ideas/room-locations.md`) stays a stretch goal and is not in the MVP schema.
- **Floor, pin, and table** (2026-12-03) place a group on a floor plan. The API requires a pin on a table in buildings with a floor plan and works out `table_code` from it. The migration gives existing groups there a free table. An exclusion constraint (`btree_gist`) lets a table hold one scheduled group at a time; cancelling frees it. `create_study_group` takes an advisory lock per table first, so simultaneous requests get `table_taken` instead of a deadlock. Table numbers live in `src/services/planTableData.ts` and must never be reused.
- **Time and building are fixed after creation.** The organizer editor only changes title, course, description, capacity, and marker type (`docs/features/group-organizer-management.md`). The API rejects changes to `starts_at`, `ends_at`, and `location_id`.

- **Times are stored in UTC** (`timestamptz`). The browser shows them in UConn local time (`America/New_York`), as `mvp.md` requires.
- **Description is optional** (`mvp.md`, Create a group). An empty string means no description.
- **Capacity includes the organizer** (`mvp.md`, Capacity). The 2 to 50 range comes from the prototype. `mvp.md` only sets the minimum.
- **Cancelled, not deleted** (`mvp.md`, Cancellation). Current members, including the organizer, can still open the group and see Cancelled.
- **Expired groups need no status.** A group expires at its **start time**: `starts_at <= now()`, using the database server's clock (`mvp.md`, Expiration). The API reports it as `expired`.
- **`ends_at` is required.** The Phase 2 create form asks for start and end times, and the end must be after the start.
- **"Starts in the future" is checked by the API, not the database**, because a database check using the current time would also reject valid edits to older rows.

### memberships

```sql
create table memberships (
  group_id    uuid not null references study_groups (id) on delete cascade,
  profile_id  uuid not null references profiles (id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (group_id, profile_id)
);
```

- **The primary key prevents joining the same group twice.** A repeated join finds the existing row and returns it without error (`mvp.md`, Duplicate join).
- **The organizer has a membership row**, created in the same transaction as the group. Member counts then include the organizer without special cases.
- **Leaving deletes the row.** A former member has no row, so they are treated as a non-member and cannot see the group once it is cancelled or expired. They can join again while it is upcoming and has space.

## 3. Derived values

Not stored, so they cannot get out of sync:

| Value | How it is computed |
|---|---|
| Member count | `count(*)` of memberships for the group |
| Remaining spots | `capacity - member count` |
| API status | `cancelled` if `status = 'cancelled'`, otherwise `expired` if `starts_at <= now()`, otherwise `upcoming` |
| Shown in discovery and on the map | `status = 'scheduled'` and `starts_at > now()` |
| Is member / organizer | Membership row exists / `organizer_id` matches the signed-in student |
| Roster | Display names from `profiles` joined through `memberships`, returned only to current members |

## 4. Capacity and concurrency

The database cannot express "member count is at most capacity" as a simple check. The `join_study_group` database function, which the API calls, does this in one transaction:

```sql
begin;
select capacity, status, starts_at from study_groups where id = $1 for update;
-- API checks: status = 'scheduled' and starts_at > now(), otherwise reject
select 1 from memberships where group_id = $1 and profile_id = $2;
-- already a member: commit and return the group unchanged
select count(*) from memberships where group_id = $1;
-- API checks: count < capacity, otherwise reject as full
insert into memberships (group_id, profile_id) values ($1, $2);
commit;
```

`update_study_group`, `cancel_study_group`, and `leave_study_group` take the same lock. Each function takes the student's id from the verified token and raises an error whose message is the API error code (`group_full`, `forbidden`, and so on), so the API can pass it straight through.

`for update` locks the group row, so two students trying to take the last spot are handled one after the other and exactly one succeeds. The member check comes before the capacity check, so repeating a join on a group that has since filled still returns the existing membership. Editing capacity uses the same lock and rejects a capacity below the current member count.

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

- **Enable Row Level Security on all four tables with no policies,** and revoke the browser roles' privileges on the tables, the `study_group_summaries` view, and the functions. This blocks access through Supabase's public anon key. The API connects with server credentials that are not limited by these policies.
- **Ownership rules live in database functions** (`supabase/migrations/*_group_functions.sql`): only the organizer can edit or cancel, students can only write their own profile, the organizer cannot leave, and rosters are returned only to members, as display names without ids or emails.
- **Tests:** `supabase/tests/database/permissions_and_rules.test.sql` checks these rules with several students. Run it with `npm run db:test`.
- **Service role key and `DATABASE_URL` stay on the server only.** Never in `VITE_` variables.
- **Cascade deletes** remove a student's profile, organized groups, and memberships when their account is deleted.

## 7. Seed data

- **Study locations are a migration** (`*_seed_study_locations.sql`), not seed data, so production receives them. It holds the two MVP locations the team chose: Homer Babbidge Library and the Student Union.
- **`supabase/seed.sql`** holds development-only sample accounts, profiles, and groups, labeled "(sample)". It runs on `npm run db:reset` and is never loaded in production.

## 8. Open questions

- **Course name and topic:** the frontend has optional `courseName` and `topic` fields for sample data and search. Store them, or derive course names from a course list later?
- **Organizer account deletion:** the group and its memberships are currently deleted with the account. Should it be cancelled instead, so members see Cancelled?
- Should `course` be free text, as now, or validated against a course list?
