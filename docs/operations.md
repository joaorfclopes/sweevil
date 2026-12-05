# Operations

Environments, deploys, backups and owner access.

## Environments

- Local: `npm start` (Express backend with nodemon, Vite frontend on port 3000) against the developer's own MongoDB (`docker compose up` or a local URL in `.env`). Agents use only this.
- Production: https://sweevil.pt, Heroku app `sweevil` (one web dyno, no add-ons), production MongoDB, Stripe live, S3. Only the owner touches its data or config; agents read logs and releases only (`heroku logs -a sweevil`, `heroku releases -a sweevil`). There is no staging.

## Deploys and backups

- Deploy: every push to `master` runs `.github/workflows/deploy.yml` (backend tests, frontend build, push to Heroku, Sentry release). A PR merged by the `automerge` workflow (with `GITHUB_TOKEN`, which does not trigger push workflows) dispatches `deploy.yml` itself; it can also be run by hand with `gh workflow run deploy.yml --ref master`. `npm run deploy` (local push to Heroku) is the fallback only when the workflow is unusable.
- Verify a deploy: the run is green, `heroku releases -a sweevil` shows a new `Deploy <sha>` release, `heroku logs -a sweevil` shows the app up without errors, and https://sweevil.pt serves the new `assets/index-*.js` bundle.
- Backups: `npm run export-prod` exports production data (owner runs it). Never delete or rewrite production data to verify a change.

## Owner access

Raw files, admin logins and other access only the owner holds, and how an agent asks for them: the admin passkeys, the Heroku, Stripe, MongoDB, AWS and Google accounts, and the `.env` values. An agent asks the owner (through the orchestrator) for one exact action, such as checking a page in the admin panel or running an export, and never asks for a secret value.
