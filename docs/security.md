# Security

## Secrets

- Local: `.env` at the repo root (git-ignored; never read or print it). Names of secrets and where each lives: production values are Heroku config vars on app `sweevil` (`MONGODB_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET`, `MAILING_SERVICE_*`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SENTRY_DSN`, `REDIS_URL` and the non-secret branding and feature vars); GitHub Actions secrets `HEROKU_API_KEY`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `VITE_SENTRY_DSN`.

## Per-phase review

Written in each phase's spec before the first dispatch (`phase-planning` skill):

- Entry points, with who may call each and the data it touches.
- Threats per component, each with a mitigation or a SEC- acceptance criterion.
- Security acceptance criteria: every new entry point has a deny case and, where it parses input, an invalid-input case.

## Security gate

At phase close-out: `/security-review` on the phase diff, then this gate before the phase is called done.

- No secrets or `.env` values in the diff, logs or reports.
- Every admin route guarded by `isAuth` and `isAdmin`; public routes rate-limited where they write.
- `npm audit` for root and `frontend/` has no new high or critical finding (Snyk MCP when available).
- Stripe amounts computed on the server; webhook signatures verified.

## Security checklist

What reviewers and builders check on every task (`AGENTS.md` "Security checklist"): admin routes behind `isAuth`/`isAdmin` with a deny-case test; input validated (zod or explicit checks) with an invalid-input test; prices, totals and stock computed on the server; no client-facing login; uploads limited in type and size; no personal or payment data in logs or Sentry extras; Helmet and CORS settings unchanged unless the spec says so.
