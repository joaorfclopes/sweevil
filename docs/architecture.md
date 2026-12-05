# Architecture

Boundaries, module layout and the approved package list. `AGENTS.md` "Code rules" points here. File locations and routes: `.claude/ARCHITECTURE_MAP.md`.

## Stack

- Backend: Node (>= 18, CI and deploy on 24), Express 5 in ES modules, MongoDB with Mongoose 8, Redis (`ioredis`) cache when `REDIS_URL` is set. Entry `backend/server.js`, app in `backend/createApp.js`.
- Auth: better-auth with the passkey plugin, cookie sessions, two admin users only. Clients are anonymous.
- Payments: Stripe (checkout and webhooks). Images: AWS S3 with `sharp`. Email: Nodemailer with Gmail OAuth2. Errors: Sentry (backend and frontend).
- Frontend: React 18, React Router, Redux v5 with thunk, MUI v6, i18next (English and Portuguese), built by Vite into `frontend/build/` and served by Express in production.

## Boundaries

- `frontend/` never imports from `backend/` and calls the API only under `/api/` (Axios in the frontend is the existing client).
- Backend routes live in `backend/routes/`, models in `backend/models/`, auth guards in `backend/utils.js`; external HTTP uses native `fetch`.
- One-off data scripts live in root `scripts/`, never `backend/scripts/`.
- CI enforces only the check command (`AGENTS.md` "Commands"); the rest is review.

## Approved packages

- Everything already in `package.json` and `frontend/package.json`. Anything else is an owner decision before dispatch (`AGENTS.md` "Code rules").
- Never: `axios` or another HTTP client in the backend, password or JWT auth libraries.
