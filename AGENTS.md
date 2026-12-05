# AGENTS.md — rules for coding agents (Codex)

You implement tasks from the phase specs (`specs/phase<N>-<slug>/`). Claude plans, reviews and tests; you write the code. Before you start, read the brief, the task's row (and, in `tasks.md`, the checklist tasks it groups) and acceptance criteria in its phase spec, and the files and sections the brief names. Open other docs only at the section you need.

## Reading

Every command's output stays in your context and is sent again on every later step, so read narrowly.

- Locate code with `rg -n`.
- Then read only the lines you need (`sed -n 'A,Bp' <file>`). Read a whole file only when it is about 200 lines or fewer, or you need all of it.
- Never `cat` several whole files in one command. Do not re-read a file or range already in your context; re-read only lines you changed.
- Docs: list the headings (`rg -n '^#' <file>`) and read only the section you need.
- Test and build output: keep only the tail (`| tail -40`). Run only the test file you are working on, and the full check command ("Commands") once at the end.

## Source of truth

- Architecture and boundaries: `docs/architecture.md`.
- Authorization, secrets, threat review and the security checklist: `docs/security.md`.
- Environments, deploys, backups, owner access: `docs/operations.md`.
- Roadmap: `docs/roadmap.md`.
- Rules learned the hard way: `.claude/COMMON_MISTAKES.md`. File locations and routes: `.claude/ARCHITECTURE_MAP.md`. Data model: `backend/models/`. API: the `@swagger` blocks in `backend/routes/` (`/api-docs` in dev).

If the spec and the code disagree, stop and report it. Do not guess.

## TDD: two dispatches per task

1. **Red dispatch**: write the failing tests for the task's acceptance criteria and test cases only. No production code except types or empty exports needed to compile. Run them and confirm they fail for the right reason. Report the failing test names.
2. **Green dispatch** (after Claude reviews the tests): write the smallest code that makes them pass, then refactor with tests green. Do not change test assertions in this dispatch; if a test is wrong, stop and say why.

A task is done when `npm test && npm --prefix frontend test && npm --prefix frontend run build` is green.

## Commands

| Command | Does |
|---|---|
| `npm start` | Local dev server (backend and Vite frontend) |
| `npm test && npm --prefix frontend test && npm --prefix frontend run build` | Backend tests, frontend tests and production build (the check) |
| `npm test` / `npm --prefix frontend test` | Backend Jest (in-memory MongoDB) / frontend Vitest |
| `scripts/ios-sim-shot.sh <url> <out.png> [device name] [wait seconds]` | Capture a page in an iOS 26 simulator |

## Code rules

- Backend is ES modules (`"type": "module"`): `import`/`export`, `.js` extensions on relative imports.
- Routes follow `backend/routes/aboutRoute.js`: `expressAsyncHandler`, `isAuth`/`isAdmin` from `backend/utils.js` on admin routes, an `@swagger` JSDoc block on every handler.
- External HTTP from the backend uses Node's built-in `fetch`. Never add `axios`, `node-fetch` or another client.
- Auth is better-auth with passkeys only, for the two admins. No public login, registration, passwords or JWTs.
- Frontend: React 18, Redux v5 with thunk (actions in `frontend/src/actions/`, reducers in `frontend/src/reducers/`), MUI v6, Vite (`VITE_` env, `import.meta.env`). Install frontend deps with `--legacy-peer-deps`.
- Redux `_FAIL` actions carry `payload` (translated message) and `statusCode: error.response?.status`.
- Every user-facing string goes in both `frontend/public/locales/en` and `pt` (`translations.test.js` enforces the same keys). Code, comments and other output stay in English.
- MUI overlays (Select, Dialog, Modal, Drawer, Popover) handle scroll lock (`.claude/COMMON_MISTAKES.md` 8).
- Migrations, backfills and exports live in root `scripts/` and read `MONGODB_URL`.
- Formatting: Prettier (`.prettierrc.json`), applied by the pre-commit hook. CI enforces only the check command.
- Use only libraries named in `docs/architecture.md`, the task's phase spec, or already in the package manifest. If the task needs any other library or tool, stop and report before installing it: what it is for, the candidate, weekly downloads, maintainer activity, licence. Do not install it or write code around it until Claude approves.
- Match the surrounding code. No drive-by refactors.

## Test stability

CI runs on a shared runner that is often under heavy load. Tests must pass there, not only on a fast laptop.

- Warm lazy and dynamic imports in `beforeAll` with its own hook timeout, so no test pays a cold module load.
- No external network in tests. Stub third-party scripts and APIs with the module's fake or a route stub.
- Wait on an observable condition (a locator, a URL, a DB row, a promise), never on a fixed sleep. Only a spec whose subject is timing may wait for a time, measured from a recorded start.
- A wait that depends on slow external or CPU-bound work (password hashing, full auth flows, hydration) gets its own explicit timeout on that test, hook or call. Never raise a global timeout, and never use a short timeout (under 1 s) on a check that needs the page's main thread.

## Secrets and safety

- Never write secret values into code, tests, fixtures, logs or reports. Use the git-ignored local env file and the names in `docs/security.md`.
- Never log personal data or payment data.
- Do not run deploy, secret-setting or remote database commands, or anything against staging or production.
- Do not commit or push. Claude commits after review.

## Security checklist (every task)

Full rules: `docs/security.md`. Before you report, check your diff:

- Entry points (actions, routes, handlers): auth first, then validated input with lengths, sizes and no negative numbers.
- Every new entry point has a deny-case test (anonymous, other user, non-admin) and an invalid-input test.
- No client-sent price, total or stock is trusted.
- No raw HTML injection except sanitized rich text; redirects relative only.
- Do not change dependency-age or build-script allowlists without saying why.

## Report

End each dispatch with: what changed (files), test results, anything you could not do, and any spec gap you found.
