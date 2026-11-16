# Husky Huddle — Technical Stack Decisions


## 1. Authentication and Student Eligibility

UConn officially supports Single Sign-On integration for university web applications. Microsoft Entra ID is the preferred solution for new applications, but integration requires a request through UConn's Technology Support Center.

We have not confirmed whether our student project can receive approval.

For the MVP, we propose limiting registration to users with verified `@uconn.edu` email addresses. This verifies ownership of a UConn email address but does not necessarily confirm current student enrollment.

**Fallback:** If official UConn SSO is unavailable, we will use Supabase Auth with email/password authentication and mandatory email confirmation. Server-side signup restrictions will prevent unsupported email domains from registering.

## 2. Multi-Factor Authentication

MFA will be optional for regular students during the MVP to keep registration simple. We will consider requiring MFA for administrative accounts.

Supabase Auth supports authenticator-app-based MFA using TOTP.

## 3. Backend

We compared Flask and Node.js with Express.

Flask is lightweight and works well for Python-based APIs. Node.js with Express allows us to use TypeScript across both the frontend and backend.

**Recommendation:** Node.js + Express + TypeScript.

This keeps our development stack consistent and makes it easier to share data types between frontend and backend.

## 4. Database

We compared self-managed PostgreSQL with Supabase PostgreSQL.

Self-managed PostgreSQL provides more infrastructure control but requires additional maintenance, security configuration, and backup management.

**Recommendation:** Supabase PostgreSQL.

It provides managed PostgreSQL and integrates with our proposed authentication system, reducing setup time for the MVP.

## 5. Hosting

- Frontend: Cloudflare Pages
- Backend: Node.js-compatible hosting provider (to be selected)
- Database: Supabase

Cloudflare Pages supports React/Vite applications and automated deployments from GitHub.

## 6. System Integration

1. The student registers and verifies their UConn email through Supabase Auth.
2. The frontend obtains an authenticated session.
3. The frontend sends requests to the Node.js backend.
4. The backend validates authentication and permissions.
5. The backend processes group operations and accesses PostgreSQL.
6. The frontend displays updated group and location information.

## 7. Open Questions

- Can our student project receive approval for UConn SSO?
- Should the MVP include only verified UConn email users?
- Is email verification sufficient, or do we need additional proof of enrollment?
- Should MFA be required for administrators?
- Which backend hosting provider best fits our budget?
- Who will manage the Supabase project and production credentials?

## References

- UConn SSO Integration: https://iam.uconn.edu/uconn-single-sign-on-integration/
- Supabase Authentication: https://supabase.com/docs/guides/auth
- Supabase MFA: https://supabase.com/docs/guides/auth/auth-mfa
- Supabase Email Configuration: https://supabase.com/docs/guides/auth/auth-smtp
- Cloudflare React Deployment: https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/