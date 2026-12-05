# Orchestration profile: sweevil: Review checklist

Read by reviewers, instead of the core profile.

## Review checklist

Read before reviewing:

- `AGENTS.md` from "Source of truth" on (code rules, test stability, security checklist) and the phase spec (profile "Work units"): the unit's row in the "Work units" table of `tasks.md` and the checklist tasks it groups, every FR, AC and SEC item they name, the threats for its components, "Decisions before dispatch" and the unit's own "<unit> decisions" block if present.
- The docs the task links, `docs/architecture.md` (boundaries, approved packages) and `docs/security.md` (security checklist).

Check, on top of the generic checks:

- Each AC and SEC item the task names gets a status line.
- Entry points: auth guard before input parsing, strict input validation, consistent result shape, no mass assignment, ownership checks, audit rows where the project keeps them.
- Boundaries: imports follow `docs/architecture.md`; new packages are on its approved list.
- Test stability (`AGENTS.md` "Test stability"): no external network; waits on observable conditions, no fixed sleeps; slow waits carry their own explicit timeout; no global timeout raised.
- Docs: decisions that changed are recorded in the spec ("Keep the spec true" in `CLAUDE.md`).
- Backend: ES modules with `.js` extensions; routes follow `backend/routes/aboutRoute.js` with `expressAsyncHandler`; admin routes guarded by `isAuth`/`isAdmin` (`backend/utils.js`); `@swagger` JSDoc updated; external HTTP with native `fetch`, never `axios` or other clients; migrations and backfills in root `scripts/` reading `MONGODB_URL`.
- Data: Mongoose schema changes keep existing production documents valid; no destructive migration without an owner decision.
- Frontend: every new string in both `frontend/public/locales/en` and `pt` (`translations.test.js`); MUI overlays handle scroll lock (`.claude/COMMON_MISTAKES.md` 8); Redux `_FAIL` actions carry `statusCode` so `frontend/src/utils/sentryMiddleware.js` can skip expected rejections.
- No public user login or registration (`.claude/COMMON_MISTAKES.md` 2); auth stays better-auth passkeys, no passwords or JWTs.
- Skip what the project's formatter, linter, type checker or boundary checker already catches.
