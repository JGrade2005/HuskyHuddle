# Application authentication and profiles

The existing account screens use the team's shared hosted Supabase project in
development and production. Demo sign-in and simulated six-digit verification
are no longer active. No shared database or deployment changes are included.

## Configuration

Use Node 24.11+ within version 24 and run `npm ci`. Copy the existing environment
templates only if local files do not exist; preserve existing configuration.

| Frontend `.env.local` | Server `server/.env` |
| --- | --- |
| `VITE_SUPABASE_URL` | `SUPABASE_URL` |
| `VITE_SUPABASE_ANON_KEY` | `SUPABASE_ANON_KEY` |

Both use the same hosted project. The key accepts a public publishable key or
legacy anon key. Never put a secret or service-role key in frontend variables.
Authentication does not read `DATABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY`.
Profiles require `DATABASE_URL` in the server environment. Hosted PostgreSQL
connections verify TLS with `server/certs/prod-ca-2021.crt` by default. Set
`DATABASE_SSL_CA_FILE` to a different path if needed (relative to `server/` or
absolute). Download the public CA through Database Settings > SSL Configuration;
no database password belongs in frontend variables.

`npm run db:check` inspects migration history, tables, RLS, function definitions,
and privileges in a read-only transaction. It never applies migrations or reads
student records. Shared migrations require separate approval.

Leave `VITE_API_BASE_URL` empty locally to use Vite's `/api` proxy. Run
`npm run dev:server` and `npm run dev` in separate terminals. The API defaults to
port 3000 and `CLIENT_ORIGIN=http://localhost:5173`. Restart after env changes.
Missing server auth configuration fails closed while keeping `/api/health` public.

## Accounts and sessions

1. Sign up with an exact `@uconn.edu` address and a password of at least ten
   characters. Passwords go only to Supabase Auth. Profile fields become a
   whitelisted metadata draft, not a completed database profile.
2. If confirmation is needed, follow the real link delivered by Supabase. The verification
   screen can resend confirmation; there is no local code-verification shortcut.
3. PKCE uses the browser's stored verifier. Open the link in the browser where
   signup started. If another browser confirmed the email, sign in normally.
4. The callback `/?auth_callback=1` receives a code query parameter. The client
   removes callback material from history, exchanges the code once, and resumes
   the hash router. Invalid or expired links show a safe error.
5. Supabase handles session persistence, refresh, and cross-tab auth events.
   Sign-out targets this browser session; other devices are unaffected.

Protected routes and internal-only `returnTo` validation remain. Confirmation in
the same tab preserves the requested destination; another tab can fall back to
Discover. Browser guards are UI behavior; the backend authorizes each request.
Local demo storage is never promoted into real identities.

## Duplicate signup and confirmation resend

Supabase can return an obfuscated success response for an existing confirmed
email, or an explicit duplicate error depending on project settings. The app
normalizes both to the same result as a new signup. It never inspects identities
or queries whether an account exists. Empty identities do not trigger a
duplicate-specific message. The post-signup page says "New accounts require
email confirmation before sign-in" and puts clickable Sign in and Reset password
buttons before the resend form. It does not claim account creation or email delivery.

The normal sign-in page shows Forgot password?, not a permanent resend link.
Confirmation resend is available only after a signup submission or a Supabase
`email_not_confirmed` sign-in error, and only for that context's email. Directly
opening `#/verify` without context asks the user to sign up or try signing in.
Refreshing clears this temporary context; an unconfirmed user can sign in again
to recover the confirmation option.

Signup and resend share a 60-second cooldown per normalized email in memory.
Recovery requests have their own cooldown. Reservation happens before the SDK
call to prevent concurrent submissions. Navigating between screens does not
reset it; a full reload resets the UI timer, but Supabase's server rate limits
still apply. Provider failures and rate limits remain visible without exposing
missing-account or already-confirmed details.

## Forgot password and recovery

- `#/forgot-password` requests a link with `resetPasswordForEmail`. Successful
  and missing-account results use the same conditional inbox message.
- The new callback is `/?auth_callback=recovery`, separate from signup's
  `/?auth_callback=1`. Neither callback uses a hash fragment for tokens.
- Before cleaning the callback URL, the app captures the PKCE code and optional
  SDK `sb_flow_id`; it passes the flow ID to `exchangeCodeForSession` if present.
- A successful SDK `PASSWORD_RECOVERY` event establishes recovery UI state.
  A query parameter or an ordinary signed-in session alone does not activate it.
- Recovery routing takes priority over normal signed-in redirects, so the user
  reaches `#/reset-password` instead of being redirected to Discover.
- The reset form validates ten-character minimum/nonblank passwords and matching
  confirmation, then calls `updateUser({ password })` for the expected account.
  Provider password-policy errors allow retry; invalid/expired sessions require
  a new link. No passwords enter profile metadata, URLs, logs, or app storage.
- A short-lived sessionStorage marker stores only the user ID and deadline for
  refresh continuity. It is UI state, not an authentication credential. Supabase
  still authorizes the password change. It expires no later than one hour or the
  original access token expiry, and clears on sign-out, account change, failure,
  or completion. Successful reset leaves the user signed in with a Continue link.
- Open recovery links in the browser and site origin where the request started.
  Used, invalid, expired, or missing-verifier links offer a new recovery request.

## Profiles and group compatibility

`useAuth()` exposes `user` and `session` separately from `profile`, `profileStatus`,
and `profileDraft`. Profiles load through Express after sign-in. States distinguish
loading, missing, ready, unavailable, and signed out. An API outage never becomes
a missing-profile result. Signup metadata is a draft, not proof of completeness.

The existing view/edit screens load saved details, create a missing profile on
explicit Save, and persist edits through `PATCH /api/profile`. Failed saves keep
the draft. Validation errors identify fields. Account changes invalidate pending
responses, and requests check their expected identity before sending a token.
Header names and local group presentation use the saved profile when available.

The local group store, membership/organizer rules, and sample presentation remain
available in development. The acting ID now comes from the Supabase session.
Fictional fixture names are display data, never authentication. Existing local
groups and memberships remain intact; real accounts do not inherit demo ownership.
Production group APIs remain a separate feature.

## Backend authorization

All `/api` routes except `GET /api/health` require a bearer access token.
Supabase `auth.getUser(token)` verifies it and retrieves current email confirmation
state. Future routes must use `res.locals.auth.userId`, never a body-supplied actor.
`GET /api/auth/session` returns `{ "authenticated": true }` without requiring a
database profile. It does not expose account identifiers.

| Status | Error code | Meaning |
| --- | --- | --- |
| 401 | `unauthenticated` | Missing, malformed, invalid, expired, or anonymous identity |
| 403 | `email_domain_not_allowed` | Email is not exactly `@uconn.edu` |
| 403 | `email_not_verified` | Email is not confirmed |
| 503 | `auth_unavailable` | Missing server config, Auth outage, or rate limit |

Profiles use `GET /api/profile` and `PATCH /api/profile`. GET returns only the
owner's email and editable details, without account IDs; a missing row returns
`404 profile_missing`. PATCH accepts only `displayName`, `major`, and
`graduationYear`, requires all fields for initial creation, and merges partial
updates under a row lock before calling the existing `public.upsert_profile`.
The actor comes only from server token verification. Invalid input returns
`400 validation_error` with fields; database failures return `503 database_unavailable`.
Profile responses disable caching. Browser access to app tables remains denied.

Errors use `{ "error": { "code": "...", "message": "..." } }`.
Bearer-token CORS allows the configured `CLIENT_ORIGIN`. `src/services/api.ts`
provides authenticated fetches for later API integration, gets the current token
per request, and refuses redirects. App tables remain behind Express and RLS.

## Manual dashboard configuration

No hosted settings were changed by this feature.

- Keep Email auth, signup, and Confirm email enabled. Align the password minimum
  with the UI's ten-character minimum.
- Set Site URL to the intended production frontend origin when ready.
- Allow exact callbacks: `http://localhost:5173/?auth_callback=1`,
  `http://127.0.0.1:5173/?auth_callback=1` if used, and the production origin plus
  `/?auth_callback=1`. Also allow `http://localhost:5173/?auth_callback=recovery`,
  `http://127.0.0.1:5173/?auth_callback=recovery` if used, and the production
  origin plus `/?auth_callback=recovery`. Register any different development
  port explicitly. These are query URLs, not `#/reset-password` hash routes.
- Keep the signup and password-recovery templates' Supabase confirmation links
  intact for the PKCE flow (normally `{{ .ConfirmationURL }}`). Do not replace
  them with direct hash links to the reset page. Hosted password policies can be
  stricter than the UI; their errors remain visible. No setting is changed here.
- Configure production SMTP and a verified sender for delivery beyond project
  team addresses. Verify inbox and spam delivery with a UConn address.
- Ask the database owner to implement and enable a Before User Created hook
  allowing only the exact `uconn.edu` domain. Frontend validation and API rejection
  do not stop direct calls to Supabase signup. No hook migration is included
  because shared database changes are outside this feature's scope.

Cloudflare is unchanged. Future deployment needs public Vite variables at build
time and matching server auth variables on the backend host.

## Verification

Run `npm run test:auth`, `npm run test:groups`, `npm run check`, `npm run build`,
and `npm run typecheck:server`. Also run `npm run test:profiles` and
`npm run test:database`. Tests mock writes and exercise Express
over HTTP without creating hosted accounts or modifying the database.

Manual checks need a real UConn inbox: signup, confirmation delivery/link,
wrong password, resend/expired link, sign-in, refresh, two-tab sign-out, protected
return navigation, API token rejection, and explicit profile save/reload. Automated
checks against the shared database are read-only; a live write walkthrough is
left to the account owner.

Additional manual checks for the auth UX changes (use test UConn accounts):

1. Submit signup with a new address and an existing verified address. Both must
   show neutral guidance; no account-existence lookup or guaranteed delivery claim.
2. Confirm normal Sign in has Forgot password? and no resend link. Attempt an
   unconfirmed sign-in, then verify contextual resend, countdown, expiry of the
   countdown, server rate-limit feedback, and successful confirmation.
3. Request recovery for an existing and a nonexistent eligible address. Verify
   the same conditional response; check real inbox/spam delivery for the former.
4. Follow a fresh recovery link in the requesting browser. Verify reset appears
   even though the SDK establishes a session; refresh the reset page, validate
   short/mismatched/same-password failures, save, and sign in using the new password.
5. Test reused/expired links, missing verifier (another browser or cleared site
   data), direct `#/reset-password` without recovery, cancellation, and sign-out
   or account switching during recovery. No stale session should enable a reset.

Automated tests mock these Auth operations and render UI without sending email
or updating real users. No automated test changes hosted passwords or settings.
