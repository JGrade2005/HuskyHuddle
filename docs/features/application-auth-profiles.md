# Application Layout, Authentication UI, and Profiles

Implemented on `feature-authentication-profiles`, using the Classic wireframes in
`docs/design/`: navy borders, blue actions, offset shadows, pixel display headings,
a split account screen, and bottom navigation below 640px. The existing paw and
sleeping-husky artwork are reused. Registration and profile editing use expected
graduation year as requested, rather than the wireframe's academic-year selector.

## Run locally

Use Node 24.11+ within version 24. From the repository root:

```sh
npm ci
npm run dev
```

Open the URL Vite prints. In Windows PowerShell, use `npm.cmd` if `npm.ps1` is
blocked. No Supabase settings or backend server are needed. Google Fonts supplies
Inter and Pixelify Sans; system fonts remain available when offline.

## Routes and shared components

Routes use the URL hash, such as `http://localhost:5173/#/profile/edit`, so refreshes
and direct links work on static hosts without rewrite configuration or a routing
dependency. Browser Back/Forward work normally.

| Route | Access | Page |
| --- | --- | --- |
| `#/sign-in` | Public | Email/password form and development login |
| `#/sign-up` | Public | UConn email, password, confirmation, graduation year |
| `#/profile` | Protected | Saved profile and public-card preview |
| `#/profile/edit` | Protected | Validated profile editor and live preview |
| `#/discover` | Protected | Discover Groups placeholder |
| `#/map` | Protected | Map placeholder matching shared navigation |
| `#/my-groups` | Protected | My Groups placeholder |
| `#/groups/new` | Protected | Create Group placeholder |

An empty hash opens Discover. Unknown routes show a not-found page. Protected
routes redirect to sign-in with a whitelisted `returnTo`; successful development
login returns there. Arbitrary external return URLs are ignored.

- `src/components/layout/`: shared shell, account disclosure, mobile tabs, auth
  layout, and brand. The create-page placeholder hides mobile tabs per wireframes.
- `src/components/ui/`: labeled fields with associated hints/errors and status notices.
- `src/components/auth/`: shared sign-in/registration form and validation feedback.
- `src/auth/`: auth context/provider, adapter contract, unconfigured adapter, and
  separate development-only adapter. Teammates read `user` through `useAuth()`.
- `src/types/user.ts`: account/profile types. `ProfileEdits` permits changing only
  display name, major, and graduation year, keeping account id and email separate.
- `src/styles/application.css`: Classic design tokens and responsive layouts.

The prior `HomePage`, `LoginPage`, `ProfilePage`, group/map components, services,
and styles remain untouched for their owners. They are not mounted by this shell.
Group routes deliberately contain no discovery, membership, or management logic.
No dependencies, database tables, APIs, or Supabase connections were added.

## Development mock

Select **Continue as Alex Chen** on either account form when using `npm run dev`:
Alex Chen / `alex.chen@uconn.edu` / Computer Science / graduation 2027. This is a
fictional account, not a usable email/password login. The mock id remains stable
when profile fields change.

- Session flag: `husky-huddle.dev-session.v1` in sessionStorage, surviving refresh
  in the same tab. Sign out clears this flag and returns to sign-in.
- Profile: `husky-huddle.dev-profile.v1` in localStorage, retained across sign-outs.
  Remove these two keys to reset the development account. Older prototype keys
  are neither read nor migrated. Changes do not synchronize across tabs/devices.
- Profile saves show pending, validation, success, and storage-error states. A
  failed save keeps the draft and leaves the previous saved profile intact.
- Mock loading and actions are guarded by Vite's `import.meta.env.DEV`. Production
  builds omit the mock adapter/account and login button; their adapter always
  restores a null session. Forged browser-storage flags cannot unlock routes.
- `npm run build` plus `npm run preview` intentionally has no working login yet.
  Do not deploy the Vite development server as a production authentication system.

Regular sign-in/sign-up forms validate locally, show a short pending state, then
explain that authentication is not connected. They send no requests and do not
store passwords, create accounts, claim to verify email, or send confirmation
messages. Registration requires a matching confirmation and a 10+ character
password. Graduation year accepts the current year through ten years ahead.
These are UI policies, not server-side enforcement.

## Supabase and API work remaining

1. Replace the unconfigured adapter with Supabase Auth session restoration,
   sign-in, sign-up, email confirmation, password recovery, and session-change
   handling. Preserve pending/error states and safe return navigation.
2. Enforce `@uconn.edu` eligibility and email confirmation server-side. Client
   validation and route guards are not an authorization boundary.
3. Follow `docs/planning/ARCHITECTURE.md`: load/save app profiles through the
   Express API with verified access tokens, not direct browser table writes.
   Confirm the graduation-year schema with the team before creating migrations.
4. Handle first-login profile creation, expired sessions, authorization failures,
   and production sign-out. Keep email out of public group/roster DTOs.
5. Group owners can replace the three group placeholders and map placeholder
   inside the shared shell without changing account pages or adding auth checks.

## Verification

Run `npm run format`, `npm run check`, `npm run build`, and
`npm run typecheck:server`. The build also type-checks the complete frontend,
including preserved prototype files. There is no application `test` script or
automated test runner; `resources/ui-demo/source/*test.js` targets the static
design prototypes, not this React app.

Manual browser checks cover protected deep links, safe return paths, malformed
and non-UConn emails, password confirmation, year validation, pending states,
profile persistence and storage failure, sign-out, keyboard account controls,
visible input labels, placeholders, and 320/390px layouts. Also check a production
preview with forged old/new session keys: it must stay signed out with no mock
button. Formal screen-reader, cross-browser, and live Supabase tests remain open.

Verified on 2026-11-18: formatting, lint, frontend type-check/build, and server
type-check pass. Lint reports three existing specificity warnings in the preserved
`global.css`/`demo.css`, with no new warnings. Headless Chrome checks passed for
the flows above, including storage failures and forged-session rejection in a
production preview. Production assets contain no mock account or session key.
