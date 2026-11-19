# Application Layout and Local Demo Accounts

The React app follows the Classic wireframes under `docs/design/`, including
shared navigation, mobile tabs, account forms, and profile previews. Accounts in
this prototype exist only in the current browser. No Supabase, API, migration,
real email, or genuine authentication is involved.

## Run and create your own account

Use Node 24.11+ within version 24:

```sh
npm ci
npm run dev
```

Open the Vite URL. PowerShell users can substitute `npm.cmd` for `npm`.

1. Choose **Create account**. Enter a UConn email, made-up password and matching
   confirmation, display name, major, and expected graduation year.
2. Select **Create account**. A pending account is saved and the demo
   verification page opens. No email is sent.
3. Enter any six ASCII digits, such as `000000`, and complete demo verification.
   This changes the local account's status to registered. It does not establish
   email ownership or automatically sign you in.
4. Verification automatically returns to Sign In with your email prefilled, an
   empty password field, and "Account created! You can now sign in." You are not
   automatically signed in. Select **Sign In** to continue.
5. Open My profile / Edit profile, save changes, and refresh to confirm they persist.
6. Sign out from the account menu. Repeat registration with a second email to
   develop with separate profiles. There is no predefined account or shortcut login.

Email matching trims whitespace and ignores case. Registration requires a valid
exact `@uconn.edu` domain; subdomains and lookalike domains are rejected. Duplicate
emails are blocked, including pending registrations. If you leave verification,
enter that email on Sign In, submit it, and use **Resume demo verification**.
Registration password fields are UI-only: they require 10+ characters and matching
confirmation, but never leave the form or reach the storage adapter. Sign In has
an optional password field for the future authentication UI; its value is ignored
in demo mode and cleared after submission. Do not use real passwords.
Display names allow 1–40 characters, majors 1–60, and graduation years run from the
current year through ten years ahead. Whitespace-only required text is rejected.

## Routes and layout

All routes use hash URLs, support refresh and Back/Forward, and need no hosting
rewrites or additional router dependency.

| Route | Access | Purpose |
| --- | --- | --- |
| `#/sign-in` | Public | Enter a locally registered email; no account picker/list |
| `#/sign-up` | Public | Create a pending local demo account |
| `#/verify?accountId=...` | Public | Simulated six-digit confirmation |
| `#/profile` | Demo session | View the selected account |
| `#/profile/edit` | Demo session | Edit display name, major, graduation year |
| `#/discover` | Demo session | Existing Discover placeholder |
| `#/map` | Demo session | Existing Map placeholder |
| `#/my-groups` | Demo session | Existing My Groups placeholder |
| `#/groups/new` | Demo session | Existing Create Group placeholder |

Protected links redirect to Sign In with an approved `returnTo` destination.
Registration and verification preserve that destination until explicit sign-in.
External return URLs are ignored. Empty hashes open Discover; unknown routes show
a not-found page. The prior group/map source and current placeholders are preserved.

The verification-to-sign-in email handoff uses one-use React context state, not
URL parameters, history state, or browser storage. The password is always empty
on arrival. The success message disappears when editing the form or leaving it.
Refreshing before sign-in clears this temporary email prefill and message; enter
your email again. A session already signed in still survives refresh normally.
Signing out returns to a blank form without listing other local accounts. The
form retains the Classic styling, labeled email/password fields, account-creation
link, and one short simulation notice.

## Persistence and limitations

- `localStorage['husky-huddle.local-demo-accounts.v1']` contains an array of
  non-sensitive demo records: generated UUID, email, display name, major,
  graduation year, and status (`pending-verification` or `registered`).
- `sessionStorage['husky-huddle.local-demo-session.v1']` contains the explicitly
  selected registered account ID. It survives refresh in the same tab; Sign out
  removes it without removing accounts. Old fixed-account keys are ignored.
- Each profile update targets the selected ID and preserves the other accounts.
  A changed-session check prevents accidentally applying an in-flight save to a
  different account. This is an app consistency check, not secure authorization.
- When no accounts are saved yet, the list starts with eight fictional registered
  sample accounts from `src/services/demoFixtures.ts` (`<name>.demo@uconn.edu`).
  The Sign In page lists them in development so presenters can fill in an email.
- Passwords, hashes, verification codes, tokens, and real authentication secrets
  are not stored. Account serialization explicitly whitelists the fields above.
- Storage failures show errors. Failed profile saves retain the draft and prior
  saved profile. Unreadable account data is reported and never silently replaced.
- Anyone with access to the same browser can enter a known account email or edit storage.
  Browser data provides neither secure ownership nor verified identity. Use
  fictional details, especially when sharing a computer.
- Data stays on this site origin/device and is not synchronized between tabs.
  Refresh to see changes made in another tab. Concurrent tab writes have no
  transaction guarantees; use one tab for this prototype.

To reset, use browser DevTools to remove just the two keys above, then refresh.
Resetting removes all local demo accounts and their saved profiles. Preserve or
inspect unreadable data before removing it if you need it for debugging.

## Context and replaceable data layer

- `src/services/localDemoAccounts.ts`: storage, field validation, duplicate-email
  checks, account state transitions, session selection, and per-account updates.
- `src/auth/localDemoAuth.ts`: asynchronous demo adapter, with short UI-only delays
  to expose pending states. `authAdapter.ts` defines the replacement boundary.
- `AuthProvider` retains the existing context. Feature owners use `useAuth().user`
  for the selected profile/ID and `useAuth().sessionKind === 'local-demo'` to
  identify a demo session. No backend access token is provided.
- `VerificationForm` accepts an asynchronous verification handler and completion
  callback. The demo adapter, not the reusable form, decides to accept any code.
- Existing shared UI, Classic styles, protected routing, and profile editing
  feedback remain in use. Group business logic is unchanged.

## Production guard

The demo adapter is dynamically imported only when Vite's `import.meta.env.DEV`
is true, and the data layer also checks that flag. Production assets omit the
local account implementation and storage keys. Production session restoration
always returns null, even with forged local account/session records.

`npm run build` and `npm run preview` intentionally cannot sign in or register.
The verification route explains that demo verification is disabled there.
Neither local IDs nor demo sessions may authorize protected backend operations.
Do not deploy the Vite dev server as a production authentication system.

## Supabase transition

Replace the development adapter with Supabase Auth sign-up, genuine confirmation,
password sign-in/recovery, session restoration/subscriptions, and sign-out.
The real credential flow must go through the supported auth SDK, never a custom
local password check. Replace simulated verification with the provider's actual
link or code flow; do not retain the any-six-digits behavior.

Enforce email eligibility/confirmation and ownership server-side, using verified
Supabase identities and appropriate database RLS policies. Reconcile policies
with the team's Express API plan in `docs/planning/ARCHITECTURE.md`; profile data
should follow that approved API boundary. Add real profile persistence and
first-login setup once the schema is agreed. Local demo IDs/data are not trusted
identity evidence and must not be silently promoted into real accounts.

## Verification

Run `npm run format`, `npm run check`, `npm run build`, and
`npm run typecheck:server`. There is no application test runner configured.
The static prototype scripts under `resources/ui-demo/` do not test this React app.

Browser checks cover the complete two-account registration/verification/sign-in/
profile/save/refresh/sign-out cycle, duplicate and pending-account rejection,
input validation, automatic verification redirect, one-use email prefill, blank
passwords, no account listing, password-free storage, failed saves, corrupt-data preservation,
keyboard controls, 320px/390px layouts, and forged-session rejection in production.
Formal screen-reader, cross-browser, and real Supabase integration tests remain open.
