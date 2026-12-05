
## Security *(mandatory)*

<!--
  Written before the first dispatch, as the project's security doc says
  (the project profile's "Planning and close-out" names it).
-->

### Entry points

| Entry point | Kind (page, action, route, webhook, cron, CLI) | Who may call it | Data touched (PII, payments, other sensitive data) |
|---|---|---|---|
| [entry point] | [kind] | [role] | [data] |

### Threats

- **[Threat]**: [Where it applies] → [Mitigation, or the SEC- ID that covers it]

### Security acceptance criteria

Each new entry point has at least one deny case (anonymous, another user, a non-admin) and, where it parses input, one invalid-input case.

- **SEC-001**: Given [caller], when [action], then [denied result]

## Decisions before dispatch

<!--
  Each decision that is the owner's (security, data format, UX the design
  does not cover): the answer and the date, or the default used and why.
  Clarify's answers stay in its Clarifications section; do not repeat them.
-->

- [Decision]: [answer] ([date], owner | default)

## Project sections

<!--
  The extra sections the project profile's "Planning and close-out" lists
  (for example a copy table for new strings). Remove this note.
-->

## Unit decisions

<!--
  Each work unit's pull request adds its "<unit> decisions (<date>)" block here.
-->

## State

[Draft | Planned <date> in PR #<n> | In progress | Closed <date>, report: <path>]
